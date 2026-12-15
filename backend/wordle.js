const express = require('express');

function splitHungarian(word) {
    const regex = /DZS|CS|DZ|GY|LY|NY|SZ|TY|ZS|[A-ZÁÉÍÓÖŐÚÜŰ]/gu;
    return String(word).toUpperCase().match(regex) || [];
}

/**
 * A Wordle külön adatbázist használ a szavakhoz és az eredményekhez,
 * de a munkamenet és a felhasználói fiók közös a teljes játékközponttal.
 * A server.js gondoskodik arról, hogy minden közös felhasználóhoz legyen
 * megfelelő tükörrekord a Wordle adatbázis users táblájában.
 */
function attachWordleRoutes(app, { mysql, env }) {
    const wordlePool = mysql.createPool({
        host: env.DB_HOST || 'localhost',
        port: Number(env.DB_PORT) || 3306,
        user: env.DB_USER || 'root',
        password: env.DB_PASSWORD || '',
        database: env.WORDLE_DB_NAME || 'magyar_wordle',
        charset: 'utf8mb4',
        waitForConnections: true,
        connectionLimit: 5
    });

    const router = express.Router();

    router.get('/health', async (req, res) => {
        try {
            await wordlePool.query('SELECT 1');
            return res.json({ status: 'ok', database: 'connected', game: 'wordle' });
        } catch (error) {
            console.error('Wordle adatbázis-kapcsolati hiba:', error.message);
            return res.status(503).json({
                status: 'error',
                database: 'disconnected',
                game: 'wordle',
                message: 'A Wordle backend fut, de a magyar_wordle adatbázis nem érhető el.'
            });
        }
    });

    router.get('/word', async (req, res) => {
        try {
            const [rows] = await wordlePool.query('SELECT id, word FROM words');
            // Csak valóban öt magyar betűből álló szavakat sorsolunk.
            const validWords = rows.filter((row) => splitHungarian(row.word).length === 5);
            if (!validWords.length) {
                return res.status(503).json({
                    success: false,
                    message: 'Nincs öt magyar betűből álló szó az adatbázisban. Ellenőrizd a wordle-database.sql fájlt.'
                });
            }
            const selected = validWords[Math.floor(Math.random() * validWords.length)];
            req.session.wordleCurrentWordId = selected.id;
            req.session.wordleCurrentWord = String(selected.word).toUpperCase();
            req.session.wordleAttempts = 0;
            req.session.wordleGameOver = false;
            return res.json({ success: true });
        } catch (error) {
            console.error('Wordle szólekérési hiba:', error.message);
            return res.status(500).json({ success: false, message: 'Nem sikerült szót kérni a Wordle-adatbázisból.' });
        }
    });

    router.post('/guess', async (req, res) => {
        const targetWord = req.session.wordleCurrentWord;
        if (!targetWord) {
            return res.status(400).json({ error: 'Nincs aktív játék! Kérj új szót.' });
        }
        if (req.session.wordleGameOver || (req.session.wordleAttempts || 0) >= 6) {
            return res.status(400).json({ error: 'Ez a kör már véget ért. Kérj új szót!' });
        }

        const guessLetters = req.body.letters;
        if (!Array.isArray(guessLetters) || guessLetters.length !== 5 ||
            guessLetters.some((letter) => typeof letter !== 'string' || splitHungarian(letter).length !== 1)) {
            return res.status(400).json({ error: 'Pontosan 5 magyar betűt adj meg!' });
        }

        const guess = guessLetters.map((letter) => letter.toUpperCase());
        const targetLetters = splitHungarian(targetWord);
        if (targetLetters.length !== 5) {
            return res.status(500).json({ error: 'A sorsolt szó nem öt magyar betűből áll. Kérj új szót!' });
        }

        const attempt = (req.session.wordleAttempts || 0) + 1;
        req.session.wordleAttempts = attempt;
        const result = Array(5).fill('absent');
        const targetCounts = {};
        targetLetters.forEach((letter) => { targetCounts[letter] = (targetCounts[letter] || 0) + 1; });

        for (let index = 0; index < 5; index += 1) {
            if (guess[index] === targetLetters[index]) {
                result[index] = 'correct';
                targetCounts[guess[index]] -= 1;
            }
        }
        for (let index = 0; index < 5; index += 1) {
            if (result[index] === 'absent') {
                const letter = guess[index];
                if (targetCounts[letter] > 0) {
                    result[index] = 'present';
                    targetCounts[letter] -= 1;
                }
            }
        }

        const won = guess.every((letter, index) => letter === targetLetters[index]);
        const gameOver = won || attempt >= 6;
        req.session.wordleGameOver = gameOver;

        // A Wordle eredmény ugyanahhoz a közös fiókhoz kerül, amely a főmenüben bejelentkezett.
        if (gameOver && req.session.userId && req.session.username && req.session.guestMode !== true) {
            try {
                const [users] = await wordlePool.query(
                    'SELECT id FROM users WHERE username = ?',
                    [req.session.username]
                );
                if (users[0]) {
                    await wordlePool.query(
                        'INSERT INTO scores (user_id, word_id, attempts, won) VALUES (?, ?, ?, ?)',
                        [users[0].id, req.session.wordleCurrentWordId, attempt, won ? 1 : 0]
                    );
                } else {
                    console.error(`Hiányzó Wordle-fiók a közös felhasználóhoz: ${req.session.username}`);
                }
            } catch (error) {
                console.error('Wordle eredménymentési hiba:', error.message);
            }
        }

        return res.json({
            result,
            won,
            gameOver,
            attempt,
            solution: gameOver ? targetWord : null
        });
    });

    router.get('/leaderboard', async (req, res) => {
        try {
            const [rows] = await wordlePool.query(`
                SELECT u.username,
                       COUNT(s.id) AS total_games,
                       SUM(s.won) AS wins,
                       ROUND(AVG(CASE WHEN s.won = 1 THEN s.attempts ELSE NULL END), 1) AS avg_attempts
                FROM users u
                LEFT JOIN scores s ON u.id = s.user_id
                GROUP BY u.id, u.username
                HAVING wins > 0
                ORDER BY wins DESC, avg_attempts ASC
                LIMIT 10
            `);
            return res.json(rows);
        } catch (error) {
            console.error('Wordle toplista betöltési hiba:', error.message);
            return res.status(500).json({ error: 'A Wordle toplista jelenleg nem érhető el.' });
        }
    });

    // A közös session middleware a server.js fájlban, a router előtt fut le.
    app.use('/api/wordle', router);
    return wordlePool;
}

module.exports = { attachWordleRoutes, splitHungarian };
