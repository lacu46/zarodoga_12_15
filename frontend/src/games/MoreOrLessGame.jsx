import { useCallback, useEffect, useRef, useState } from 'react';
import LeaderboardModal from '../components/LeaderboardModal';
import { apiFetch } from '../services/api';

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
const formatNumber = (value) => Math.round(Number(value) || 0).toLocaleString('hu-HU');

function launchConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const context = canvas.getContext('2d');
  if (!context) return;

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ['#fbbf24', '#38bdf8', '#10b981', '#f43f5e', '#a855f7'];
  const particles = Array.from({ length: 85 }, () => ({
    x: canvas.width / 2,
    y: canvas.height / 2,
    vx: (Math.random() - 0.5) * 16,
    vy: (Math.random() - 0.7) * 16,
    size: Math.random() * 7 + 4,
    color: colors[Math.floor(Math.random() * colors.length)],
    alpha: 1,
  }));

  function draw() {
    context.clearRect(0, 0, canvas.width, canvas.height);
    let active = false;
    particles.forEach((particle) => {
      if (particle.alpha <= 0) return;
      active = true;
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vy += 0.35;
      particle.alpha -= 0.015;
      context.globalAlpha = Math.max(0, particle.alpha);
      context.fillStyle = particle.color;
      context.fillRect(particle.x, particle.y, particle.size, particle.size);
    });
    context.globalAlpha = 1;
    if (active) window.requestAnimationFrame(draw);
    else context.clearRect(0, 0, canvas.width, canvas.height);
  }
  draw();
}

export default function MoreOrLessGame({ bestStreak, setBestStreak, username, guestMode = false, onError, onBack }) {
  const [left, setLeft] = useState(null);
  const [right, setRight] = useState(null);
  const [streak, setStreak] = useState(0);
  const [revealedValue, setRevealedValue] = useState(null);
  const [result, setResult] = useState('');
  const [gameOver, setGameOver] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [recordBeaten, setRecordBeaten] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardRows, setLeaderboardRows] = useState([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState('');
  const [loading, setLoading] = useState(true);
  const [animating, setAnimating] = useState(false);
  const mountedRef = useRef(true);
  const animatingRef = useRef(false);

  const startGame = useCallback(async () => {
    setLoading(true);
    setGameOver(false);
    setRecordBeaten(false);
    setRevealedValue(null);
    setResult('');
    setStreak(0);
    animatingRef.current = false;
    setAnimating(false);
    try {
      const data = await apiFetch('/game/start');
      if (!mountedRef.current) return;
      setLeft(data.left);
      setRight(data.right);
      setStreak(data.streak || 0);
      onError('');
    } catch (error) {
      if (mountedRef.current) {
        onError(`Nem sikerült elindítani a játékot. ${error.message} Ellenőrizd, hogy fut-e a backend a 3000-es porton, és elérhető-e a MySQL-adatbázis.`);
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    mountedRef.current = true;
    startGame();
    return () => { mountedRef.current = false; };
  }, [startGame]);

  const makeGuess = useCallback(async (choice) => {
    if (animatingRef.current || gameOver || !right) return;
    animatingRef.current = true;
    setAnimating(true);
    setRevealedValue(null);
    setResult('');

    try {
      const data = await apiFetch('/game/guess', {
        method: 'POST',
        body: JSON.stringify({ choice }),
      });
      onError('');
      setRevealedValue(data.revealedValue);
      await wait(650);
      if (!mountedRef.current) return;

      if (data.correct) {
        setResult('win');
        setStreak(data.streak);
        if (data.bestStreak !== null && data.bestStreak !== undefined) {
          if (data.bestStreak > bestStreak) {
            setRecordBeaten(true);
            launchConfetti();
          }
          setBestStreak((previous) => Math.max(previous, data.bestStreak));
        }
        await wait(950);
        if (!mountedRef.current) return;
        setLeft({ ...right, value: data.revealedValue });
        setRight(data.nextRight);
        setResult('');
        setRevealedValue(null);
      } else {
        setResult('lose');
        await wait(700);
        if (!mountedRef.current) return;
        setFinalScore(data.finalStreak);
        setGameOver(true);
      }
    } catch (error) {
      if (mountedRef.current) onError(`Nem sikerült ellenőrizni a választ. ${error.message}`);
    } finally {
      if (mountedRef.current) {
        animatingRef.current = false;
        setAnimating(false);
      }
    }
  }, [bestStreak, gameOver, onError, right, setBestStreak]);

  async function showLeaderboard() {
    setLeaderboardOpen(true);
    setLeaderboardLoading(true);
    setLeaderboardError('');
    try {
      const rows = await apiFetch('/leaderboard');
      setLeaderboardRows(rows.map((row, index) => ({
        username: row.username,
        cells: [index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`, row.username, row.best_streak],
      })));
    } catch (error) {
      setLeaderboardError(error.message || 'Nem sikerült betölteni a toplistát.');
    } finally {
      setLeaderboardLoading(false);
    }
  }

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (document.querySelector('.modal')) return;
      if (event.key === 'ArrowUp') makeGuess('more');
      if (event.key === 'ArrowDown') makeGuess('less');
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [makeGuess]);

  return (
    <>
      <div className="hud-container">
        <div className="hud-pill">
          <span className="hud-icon">🔥</span>
          <span>Sorozat: <strong className="pulse-num">{streak}</strong></span>
        </div>
        {username && !guestMode ? (
          <div className="hud-pill">
            <span className="hud-icon">👑</span>
            <span>Rekordod: <strong>{bestStreak}</strong></span>
          </div>
        ) : null}
      </div>
      <section id="game-stage" className="more-or-less-stage" aria-label="More or Less játék">
      <div className="cards-wrapper" id="cards-wrapper">
        <article className="card glass-card" id="left-card">
          <div className="card-glow" />
          <span className="category-badge">{left?.category || 'Betöltés'}</span>
          <h2 className="card-title">{left?.title || '...'}</h2>
          <div className="value-display">
            <span className="number-value">{left ? formatNumber(left.value) : '-'}</span>
            <span className="unit-label">{left?.unit || ''}</span>
          </div>
        </article>

        <div className="vs-wrapper">
          <div className={`vs-badge ${result === 'win' ? 'win' : ''} ${result === 'lose' ? 'lose' : ''}`}>
            {result === 'win' ? '✓' : result === 'lose' ? '✗' : 'VS'}
          </div>
        </div>

        <article className="card glass-card" id="right-card">
          <div className="card-glow" />
          <span className="category-badge">{right?.category || 'Betöltés'}</span>
          <h2 className="card-title">{right?.title || (loading ? 'Játék betöltése…' : '...')}</h2>
          {revealedValue === null ? (
            <div className="controls-group">
              <button className="btn-choice btn-more" type="button" disabled={loading || animating || !right || gameOver} onClick={() => makeGuess('more')}>
                <span className="arrow">▲</span> TÖBB
              </button>
              <button className="btn-choice btn-less" type="button" disabled={loading || animating || !right || gameOver} onClick={() => makeGuess('less')}>
                <span className="arrow">▼</span> KEVESEBB
              </button>
              <p className="unit-hint">mértékegység: <strong>{right?.unit || '-'}</strong></p>
            </div>
          ) : (
            <div className="value-display">
              <span className="number-value">{formatNumber(revealedValue)}</span>
              <span className="unit-label">{right?.unit || ''}</span>
            </div>
          )}
        </article>
      </div>

      <div className="game-inline-actions">
        <button className="btn-glass btn-gold-ghost" type="button" onClick={showLeaderboard}>🏆 Toplista</button>
        <button className="btn-glass" type="button" onClick={onBack}>← Főmenü</button>
        {loading ? <span className="game-loading">Játék betöltése…</span> : null}
      </div>

      {gameOver ? (
        <div className="modal" role="presentation">
          <section className="modal-card glass-panel gameover-card" role="dialog" aria-modal="true" aria-labelledby="gameover-title">
            <div className="gameover-emoji">💥</div>
            <h2 id="gameover-title">Vége a sorozatnak!</h2>
            <p className="gameover-sub">Elért pontszámod ebben a körben:</p>
            <div className="final-score-display">{finalScore}</div>
            {recordBeaten ? <p className="record-msg">🎉 Új egyéni rekordot állítottál fel!</p> : null}
            <button className="btn-primary-glow" type="button" onClick={startGame}>Új játék indítása</button>
            <button className="btn-glass gameover-home-btn" type="button" onClick={onBack}>Vissza a főmenübe</button>
          </section>
        </div>
      ) : null}
      </section>
      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        title="🏆 More or Less toplista"
        columns={['Hely', 'Játékos', 'Rekord']}
        rows={leaderboardRows}
        loading={leaderboardLoading}
        error={leaderboardError}
        emptyText="Még nincs mentett rekord!"
      />
    </>
  );
}
