const fs = require('fs');
const path = require('path');

// Egyszerű .env betöltés, külön dotenv csomag nélkül.
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
    for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const separator = line.indexOf('=');
        if (separator < 1) continue;
        const key = line.slice(0, separator).trim();
        let value = line.slice(separator + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        if (process.env[key] === undefined) process.env[key] = value;
    }
}

const express = require('express');
const session = require('express-session');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const { attachWordleRoutes } = require('./wordle');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const FRONTEND_ORIGINS = (process.env.FRONTEND_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'magyar_more_or_less',
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: 10
});

app.disable('x-powered-by');
app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && FRONTEND_ORIGINS.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || 'Content-Type');
        return res.sendStatus(204);
    }
    return next();
});
app.use(express.json());

// Mindkét játék ugyanazt a sessiont és felhasználói fiókot használja.
app.use(session({
    name: 'moreorless.sid',
    secret: process.env.SESSION_SECRET || 'development-only-change-this-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 24 * 60 * 60 * 1000,
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production'
    }
}));

// A Wordle saját adatbázisban tárolja a szavakat és eredményeket, de a közös sessiont használja.
const wordlePool = attachWordleRoutes(app, { mysql, env: process.env });

async function ensureWordleAccount(username, passwordHash) {
    const [existing] = await wordlePool.query(
        'SELECT id FROM users WHERE username = ?',
        [username]
    );
    if (existing.length) return existing[0].id;

    const [result] = await wordlePool.query(
        'INSERT INTO users (username, password_hash) VALUES (?, ?)',
        [username, passwordHash]
    );
    return result.insertId;
}

// A frontend külön szerveren fut. Ez a végpont ellenőrzi az API és az adatbázis állapotát.
app.get('/api/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({ status: 'ok', database: 'connected' });
    } catch (error) {
        console.error('Adatbázis-kapcsolati hiba:', error.message);
        res.status(503).json({
            status: 'error',
            database: 'disconnected',
            message: 'A backend fut, de a MySQL-adatbázis nem érhető el.'
        });
    }
});

// --- FELHASZNÁLÓKEZELÉS ---

app.post('/api/auth/check', async (req, res) => {
    if (!req.session.userId) {
        return res.json({ loggedIn: false });
    }

    try {
        const [rows] = await pool.query(
            'SELECT username, password_hash, best_streak FROM users WHERE id = ?',
            [req.session.userId]
        );

        if (rows.length > 0) {
            try {
                await ensureWordleAccount(rows[0].username, rows[0].password_hash);
            } catch (syncError) {
                // A fiókellenőrzés ettől még sikeres; a Wordle eredménymentésnél külön naplózzuk a hibát.
                console.error('Wordle-fiók szinkronizálása sikertelen:', syncError.message);
            }
            return res.json({
                loggedIn: true,
                username: rows[0].username,
                bestStreak: rows[0].best_streak
            });
        }

        return res.json({ loggedIn: false });
    } catch (error) {
        console.error('Bejelentkezési állapot ellenőrzése sikertelen:', error.message);
        return res.status(503).json({ error: 'Az adatbázis jelenleg nem érhető el.' });
    }
});

app.post('/api/auth/logout', (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            console.error('Kijelentkezési hiba:', error.message);
            return res.status(500).json({ success: false, message: 'Nem sikerült kijelentkezni.' });
        }

        res.clearCookie('moreorless.sid');
        res.clearCookie('wordle.sid');
        return res.json({ success: true });
    });
});

app.post('/api/auth/register', async (req, res) => {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    if (username.length < 3 || password.length < 4) {
        return res.status(400).json({
            success: false,
            message: 'A név min. 3, a jelszó min. 4 karakter legyen!'
        });
    }

    let insertedMainUserId = null;
    try {
        const [existingMain] = await pool.query(
            'SELECT id FROM users WHERE username = ?',
            [username]
        );
        const [existingWordle] = await wordlePool.query(
            'SELECT id FROM users WHERE username = ?',
            [username]
        );

        if (existingMain.length || existingWordle.length) {
            return res.status(409).json({
                success: false,
                message: 'Ez a felhasználónév már létezik. Próbálj belépni a korábbi fiókoddal!'
            });
        }

        const hash = await bcrypt.hash(password, 10);
        const [mainResult] = await pool.query(
            'INSERT INTO users (username, password_hash, best_streak) VALUES (?, ?, 0)',
            [username, hash]
        );
        insertedMainUserId = mainResult.insertId;

        // A Wordle adatbázisban csak pontszám-összerendelésre szolgáló tükörrekord jön létre.
        await ensureWordleAccount(username, hash);

        req.session.userId = insertedMainUserId;
        req.session.username = username;
        req.session.guestMode = false;
        return res.json({ success: true, username, bestStreak: 0 });
    } catch (error) {
        if (insertedMainUserId !== null) {
            try {
                await pool.query('DELETE FROM users WHERE id = ?', [insertedMainUserId]);
            } catch (rollbackError) {
                console.error('Regisztráció visszaállítása sikertelen:', rollbackError.message);
            }
        }
        console.error('Regisztrációs hiba:', error.message);
        return res.status(503).json({
            success: false,
            message: 'A regisztrációhoz mindkét játék adatbázisának elérhetőnek kell lennie. Ellenőrizd a MySQL-kapcsolatot!'
        });
    }
});

app.post('/api/auth/login', async (req, res) => {
    const usernameInput = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    try {
        const [rows] = await pool.query(
            'SELECT id, username, password_hash, best_streak FROM users WHERE username = ?',
            [usernameInput]
        );
        let user = rows[0] || null;
        let legacyWordleAccount = false;

        if (user) {
            if (!(await bcrypt.compare(password, user.password_hash))) {
                return res.status(401).json({ success: false, message: 'Hibás felhasználónév vagy jelszó!' });
            }
        } else {
            // Régi Wordle-fiók esetén az első sikeres belépéskor átvesszük a közös felhasználók közé.
            const [legacyRows] = await wordlePool.query(
                'SELECT id, username, password_hash FROM users WHERE username = ?',
                [usernameInput]
            );
            const legacyUser = legacyRows[0];
            if (!legacyUser || !(await bcrypt.compare(password, legacyUser.password_hash))) {
                return res.status(401).json({ success: false, message: 'Hibás felhasználónév vagy jelszó!' });
            }

            const [migrationResult] = await pool.query(
                'INSERT INTO users (username, password_hash, best_streak) VALUES (?, ?, 0)',
                [legacyUser.username, legacyUser.password_hash]
            );
            user = {
                id: migrationResult.insertId,
                username: legacyUser.username,
                password_hash: legacyUser.password_hash,
                best_streak: 0
            };
            legacyWordleAccount = true;
        }

        // Meglévő More or Less-fiókhoz is létrejön a Wordle toplistához szükséges összerendelés.
        await ensureWordleAccount(user.username, user.password_hash);
        req.session.userId = user.id;
        req.session.username = user.username;
        req.session.guestMode = false;
        return res.json({ success: true, username: user.username, bestStreak: user.best_streak || 0, migrated: legacyWordleAccount });
    } catch (error) {
        console.error('Bejelentkezési hiba:', error.message);
        return res.status(503).json({
            success: false,
            message: 'A közös bejelentkezéshez szükséges adatbázisok egyike nem érhető el. Ellenőrizd a MySQL-kapcsolatot!'
        });
    }
});

// --- AKTUÁLIS JÁTÉKMÓD ---
// A vendég mód csak az adott munkamenet eredménymentését tiltja le.
// A bejelentkezett fiók nem kerül kijelentkeztetésre, így a játékos a következő körben
// ismét választhatja a pontok mentését.
app.post('/api/session/game-mode', (req, res) => {
    const { guestMode } = req.body || {};
    if (typeof guestMode !== 'boolean') {
        return res.status(400).json({ success: false, message: 'Érvénytelen játékmód.' });
    }
    if (!guestMode && !req.session.userId) {
        return res.status(401).json({ success: false, message: 'A pontok mentéséhez előbb jelentkezz be!' });
    }
    req.session.guestMode = guestMode;
    return res.json({ success: true, guestMode });
});

// --- MORE OR LESS JÁTÉK ---

app.get('/api/game/start', async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT id, title, category, value, unit FROM items ORDER BY RAND() LIMIT 2'
        );

        if (rows.length < 2) {
            return res.status(503).json({ error: 'Nincs elég elem az adatbázisban! Legalább 2 elem szükséges.' });
        }

        req.session.currentItem = rows[0];
        req.session.nextItem = rows[1];
        req.session.streak = 0;

        return res.json({
            left: rows[0],
            right: {
                id: rows[1].id,
                title: rows[1].title,
                category: rows[1].category,
                unit: rows[1].unit
            },
            streak: 0
        });
    } catch (error) {
        console.error('Játékindítási hiba:', error.message);
        return res.status(500).json({ error: 'Szerverhiba a játék indításakor.' });
    }
});

app.post('/api/game/guess', async (req, res) => {
    try {
        const choice = req.body.choice;
        const left = req.session.currentItem;
        const right = req.session.nextItem;

        if (!left || !right) {
            return res.status(400).json({ error: 'Nincs aktív játék! Indíts új játékot.' });
        }

        if (choice !== 'more' && choice !== 'less') {
            return res.status(400).json({ error: 'Érvénytelen válasz.' });
        }

        const leftVal = Number(left.value);
        const rightVal = Number(right.value);
        const isCorrect = (choice === 'more' && rightVal >= leftVal) ||
                          (choice === 'less' && rightVal <= leftVal);

        if (isCorrect) {
            req.session.streak = (req.session.streak || 0) + 1;
            let newBest = null;

            if (req.session.userId && req.session.guestMode !== true) {
                await pool.query(
                    'UPDATE users SET best_streak = GREATEST(best_streak, ?) WHERE id = ?',
                    [req.session.streak, req.session.userId]
                );
                const [userRows] = await pool.query(
                    'SELECT best_streak FROM users WHERE id = ?',
                    [req.session.userId]
                );
                newBest = userRows[0]?.best_streak ?? null;
            }

            const [nextRows] = await pool.query(
                'SELECT id, title, category, value, unit FROM items WHERE id NOT IN (?, ?) ORDER BY RAND() LIMIT 1',
                [left.id, right.id]
            );

            if (!nextRows.length) {
                return res.status(503).json({ error: 'Nincs elég különböző játékadat az adatbázisban.' });
            }

            const upcoming = nextRows[0];
            req.session.currentItem = right;
            req.session.nextItem = upcoming;

            return res.json({
                correct: true,
                revealedValue: rightVal,
                streak: req.session.streak,
                bestStreak: newBest,
                nextRight: {
                    id: upcoming.id,
                    title: upcoming.title,
                    category: upcoming.category,
                    unit: upcoming.unit
                }
            });
        }

        const finalStreak = req.session.streak || 0;
        req.session.currentItem = null;
        req.session.nextItem = null;

        return res.json({ correct: false, revealedValue: rightVal, finalStreak });
    } catch (error) {
        console.error('Válasz feldolgozási hiba:', error.message);
        return res.status(500).json({ error: 'Szerverhiba a válasz ellenőrzésekor.' });
    }
});

app.get('/api/leaderboard', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT username, best_streak
            FROM users
            WHERE best_streak > 0
            ORDER BY best_streak DESC, created_at ASC
            LIMIT 10
        `);
        return res.json(rows);
    } catch (error) {
        console.error('Toplista betöltési hiba:', error.message);
        return res.status(500).json({ error: 'A toplista jelenleg nem érhető el.' });
    }
});

app.listen(PORT, () => {
    console.log(`\nMagyar Játékközpont backend fut: http://localhost:${PORT}`);
    console.log(`Frontend engedélyezett címe: ${FRONTEND_ORIGINS.join(', ')}`);
    console.log(`Egészségellenőrzés: http://localhost:${PORT}/api/health\n`);
});
