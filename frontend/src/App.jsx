import { useCallback, useEffect, useState } from 'react';
import AuthModal from './components/AuthModal';
import GameStartModal from './components/GameStartModal';
import LeaderboardModal from './components/LeaderboardModal';
import MoreOrLessGame from './games/MoreOrLessGame';
import WordleGame from './games/WordleGame';
import { apiFetch, wordleApiFetch } from './services/api';

const GAMES = [
  {
    id: 'more-or-less',
    icon: '↕️',
    status: 'ELÉRHETŐ',
    title: 'More or Less',
    subtitle: 'Magyar kiadás',
    description: 'Vajon a következő adat nagyobb vagy kisebb? Hasonlítsd össze a magyar érdekességeket, és építs minél hosszabb győzelmi sorozatot!',
    tags: ['Tudás és megérzés', 'Végtelen körök'],
  },
  {
    id: 'wordle',
    icon: '🔤',
    status: 'ELÉRHETŐ',
    title: 'Magyar Wordle',
    subtitle: 'Szókirakó kihívás',
    description: 'Találd ki a titkos magyar szót hat próbából! A zöld és sárga mezők segítenek megtalálni a megfelelő betűket.',
    tags: ['Magyar betűk', '6 próbálkozás'],
  },
];

const EMPTY_LEADERBOARD = {
  open: false,
  title: '',
  columns: [],
  rows: [],
  loading: false,
  error: '',
  emptyText: 'Még nincs mentett eredmény.',
};

export default function App() {
  const [activeGameId, setActiveGameId] = useState(null);
  const [activeGameMode, setActiveGameMode] = useState('account');
  const [username, setUsername] = useState(null);
  const [bestStreak, setBestStreak] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [loginLaunchGameId, setLoginLaunchGameId] = useState(null);
  const [startChoiceGameId, setStartChoiceGameId] = useState(null);
  const [startBusy, setStartBusy] = useState(false);
  const [menuLeaderboard, setMenuLeaderboard] = useState(EMPTY_LEADERBOARD);

  const clearConnectionError = useCallback(() => setConnectionError(''), []);

  useEffect(() => {
    let mounted = true;
    apiFetch('/auth/check', { method: 'POST' })
      .then((data) => {
        if (!mounted) return;
        setUsername(data.loggedIn ? data.username : null);
        setBestStreak(data.bestStreak || 0);
      })
      .catch((error) => {
        if (!mounted) return;
        setUsername(null);
        setBestStreak(0);
        setConnectionError(`Nem sikerült ellenőrizni a bejelentkezési állapotot. Ellenőrizd, hogy fut-e a backend és a MySQL. (${error.message})`);
      })
      .finally(() => {
        if (mounted) setAuthReady(true);
      });
    return () => { mounted = false; };
  }, []);

  async function handleAuth(action, credentials) {
    const data = await apiFetch(`/auth/${action}`, {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    if (!data.success) throw new Error(data.message || 'Nem sikerült a művelet.');
    setUsername(data.username);
    setBestStreak(data.bestStreak || 0);
    setAuthReady(true);
    clearConnectionError();

    // Ha a játékindító ablakból választotta a belépést, sikeres azonosítás után
    // a kiválasztott játék automatikusan fiókos módban indul el.
    if (loginLaunchGameId) {
      setActiveGameMode('account');
      setActiveGameId(loginLaunchGameId);
      setLoginLaunchGameId(null);
    }
  }

  async function logout() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
      setUsername(null);
      setBestStreak(0);
      clearConnectionError();
    } catch (error) {
      setConnectionError(`Nem sikerült kijelentkezni: ${error.message}`);
    }
  }

  function openGame(gameId) {
    if (!authReady || !GAMES.some((game) => game.id === gameId) || startBusy) return;
    setConnectionError('');

    // Bejelentkezett felhasználónál nincs szükség választóablakra:
    // a játék azonnal, automatikus pontmentéssel indul.
    if (username) {
      void startGame(gameId, false);
      return;
    }

    // A választóablak kizárólag kijelentkezett állapotban jelenik meg.
    setStartChoiceGameId(gameId);
  }

  async function startGame(gameId, guestMode) {
    if (!gameId || startBusy) return;
    setStartBusy(true);
    try {
      const data = await apiFetch('/session/game-mode', {
        method: 'POST',
        body: JSON.stringify({ guestMode }),
      });
      if (!data.success) throw new Error(data.message || 'Nem sikerült beállítani a játékmódot.');

      setActiveGameMode(guestMode ? 'guest' : 'account');
      setStartChoiceGameId(null);
      setActiveGameId(gameId);
      setConnectionError('');
    } catch (error) {
      setConnectionError(`Nem sikerült elindítani a játékot: ${error.message}`);
    } finally {
      setStartBusy(false);
    }
  }

  async function launchGame(guestMode) {
    if (!startChoiceGameId) return;
    await startGame(startChoiceGameId, guestMode);
  }

  function openLoginFromGamePrompt() {
    setLoginLaunchGameId(startChoiceGameId);
    setStartChoiceGameId(null);
    setAuthOpen(true);
  }

  function closeAuth() {
    setAuthOpen(false);
    setLoginLaunchGameId(null);
  }

  function goHome() {
    setActiveGameId(null);
    setStartChoiceGameId(null);
    setConnectionError('');
    setMenuLeaderboard(EMPTY_LEADERBOARD);
  }

  async function showMenuLeaderboard(gameId) {
    const isWordle = gameId === 'wordle';
    const game = GAMES.find((item) => item.id === gameId);
    if (!game) return;

    setMenuLeaderboard({
      open: true,
      title: `🏆 ${game.title} toplista`,
      columns: isWordle ? ['#', 'Játékos', 'Győzelmek', 'Átlag próbálkozás'] : ['#', 'Játékos', 'Legjobb sorozat'],
      rows: [],
      loading: true,
      error: '',
      emptyText: isWordle ? 'Még nincs mentett Wordle-győzelem.' : 'Még nincs mentett More or Less rekord.',
    });

    try {
      const rows = isWordle
        ? await wordleApiFetch('/leaderboard')
        : await apiFetch('/leaderboard');
      const mappedRows = rows.map((row, index) => ({
        username: row.username,
        cells: isWordle
          ? [index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`, row.username, Number(row.wins) || 0, row.avg_attempts == null ? '–' : `${row.avg_attempts} próbálkozás`]
          : [index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`, row.username, Number(row.best_streak) || 0],
      }));
      setMenuLeaderboard((previous) => ({ ...previous, rows: mappedRows, loading: false }));
    } catch (error) {
      setMenuLeaderboard((previous) => ({ ...previous, loading: false, error: error.message || 'Nem sikerült betölteni a toplistát.' }));
    }
  }

  const isMoreOrLessActive = activeGameId === 'more-or-less';
  const isWordleActive = activeGameId === 'wordle';
  const activeAsGuest = activeGameMode === 'guest';
  const selectedStartGame = GAMES.find((game) => game.id === startChoiceGameId) || null;

  return (
    <div className="app-shell">
      <div className="bg-orb orb-1" />
      <div className="bg-orb orb-2" />
      <div className="bg-orb orb-3" />
      <canvas id="confetti-canvas" />

      <header className="glass-header">
        <button className="logo logo-button" type="button" onClick={goHome} aria-label="Vissza a főmenübe">
          <span className="logo-flag">🇭🇺</span>
          <h1>MAGYAR <span>JÁTÉKKÖZPONT</span></h1>
        </button>
        <div id="user-bar">
          {activeGameId ? (
            <button className="btn-glass" type="button" onClick={goHome}>← Főmenü</button>
          ) : null}
          <span className="user-pill">
            {activeGameId && activeAsGuest ? 'Vendég mód' : username ? `👤 ${username}` : 'Vendég mód'}
          </span>
          {!activeGameId && username ? (
            <button className="btn-glass btn-danger-ghost" type="button" onClick={logout}>Kilépés</button>
          ) : null}
          {!activeGameId && !username ? (
            <button className="btn-glass" type="button" onClick={() => setAuthOpen(true)} disabled={!authReady}>
              Belépés / Regisztráció
            </button>
          ) : null}
        </div>
      </header>

      {connectionError ? (
        <div className="connection-banner" role="alert" aria-live="polite">{connectionError}</div>
      ) : null}

      {isMoreOrLessActive ? (
        <MoreOrLessGame
          bestStreak={bestStreak}
          setBestStreak={setBestStreak}
          username={username}
          guestMode={activeAsGuest}
          onError={setConnectionError}
          onBack={goHome}
        />
      ) : null}

      {isWordleActive ? <WordleGame onBack={goHome} username={username} guestMode={activeAsGuest} /> : null}

      {!activeGameId ? (
        <main id="main-menu" className="menu-stage">
          <section className="menu-intro" aria-labelledby="menu-title">
            <div className="menu-kicker"><span className="menu-kicker-dot" /> MAGYAR JÁTÉKKÖZPONT</div>
            <h2 id="menu-title">Válassz egy <span>játékot!</span></h2>
            <p>Hívd ki magad, gyűjts pontokat, és döntsd meg a saját rekordodat!</p>
            <div className="menu-count"><strong>{GAMES.length}</strong> elérhető játék</div>
            {!username ? (
              <p className="menu-account-hint">A pontjaid mentéséhez jelentkezz be!</p>
            ) : (
              <p className="menu-account-hint signed-in">Bejelentkezve: <strong>{username}</strong> · a játékaid eredményei automatikusan mentésre kerülnek.</p>
            )}
          </section>

          <section className="games-grid" aria-label="Elérhető játékok">
            {GAMES.map((game) => (
              <article className="game-tile" key={game.id}>
                <div className="game-tile-top">
                  <div className="game-icon" aria-hidden="true">{game.icon}</div>
                  <div className="game-tile-tools">
                    <button
                      className="game-trophy-btn"
                      type="button"
                      title={`${game.title} toplista megnyitása`}
                      aria-label={`${game.title} toplista megnyitása`}
                      onClick={() => showMenuLeaderboard(game.id)}
                    >
                      <span aria-hidden="true">🏆</span>
                    </button>
                    <span className="game-status">{game.status}</span>
                  </div>
                </div>
                <h3>{game.title}</h3>
                <div className="game-subtitle">{game.subtitle}</div>
                <p className="game-description">{game.description}</p>
                <div className="game-meta">
                  {game.tags.map((tag) => <span key={tag}>{tag}</span>)}
                </div>
                <button className="game-launch-btn" type="button" onClick={() => openGame(game.id)} disabled={!authReady || startBusy}>
                  {!authReady ? 'Betöltés…' : startBusy ? 'Indítás…' : 'Játék indítása'} <span aria-hidden="true">→</span>
                </button>
              </article>
            ))}
          </section>

          <aside className="coming-soon-panel">
            <div className="coming-soon-icon">✦</div>
            <div className="coming-soon-copy">
              <strong>További játékok készülnek</strong>
              <span>Ez még csak a kezdet – hamarosan új kihívásokkal bővül a kínálat.</span>
            </div>
            <span className="coming-soon-label">HAMAROSAN</span>
          </aside>
          <p className="menu-footer">Játssz okosan. Tanulj játékosan. 🇭🇺</p>
        </main>
      ) : null}

      {/* A bejelentkezés és a regisztráció kizárólag a főmenüből nyitható meg. */}
      {!activeGameId ? (
        <>
          <AuthModal
            open={authOpen}
            onClose={closeAuth}
            onSubmit={handleAuth}
            title="Közös játékosfiók"
            hint="Egyetlen fiók kell mindkét játékhoz. A felhasználóneved és jelszavad a More or Less és a Wordle eredményeit is összekapcsolja."
          />
          <GameStartModal
            open={!username && Boolean(selectedStartGame)}
            game={selectedStartGame}
            busy={startBusy}
            onClose={() => setStartChoiceGameId(null)}
            onChooseGuest={() => launchGame(true)}
            onLogin={openLoginFromGamePrompt}
          />
          <LeaderboardModal
            open={menuLeaderboard.open}
            onClose={() => setMenuLeaderboard(EMPTY_LEADERBOARD)}
            title={menuLeaderboard.title}
            columns={menuLeaderboard.columns}
            rows={menuLeaderboard.rows}
            loading={menuLeaderboard.loading}
            error={menuLeaderboard.error}
            emptyText={menuLeaderboard.emptyText}
          />
        </>
      ) : null}
    </div>
  );
}
