import { useCallback, useEffect, useMemo, useState } from 'react';
import LeaderboardModal from '../components/LeaderboardModal';
import { wordleApiFetch } from '../services/api';

const KEYBOARD_ROWS = [
  ['Ö', 'Ü', 'Ó', 'Q', 'W', 'E', 'R', 'T', 'Z', 'U', 'I', 'O', 'P', 'Ő', 'Ú'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'É', 'Á', 'Ű'],
  ['ENTER', 'Í', 'Y', 'X', 'C', 'V', 'B', 'N', 'M', '⌫'],
  ['CS', 'DZ', 'DZS', 'GY', 'LY', 'NY', 'SZ', 'TY', 'ZS'],
];
const DIGRAPHS = ['CS', 'DZ', 'GY', 'LY', 'NY', 'SZ', 'TY', 'ZS'];
const EMPTY_BOARD = () => Array.from({ length: 6 }, () => Array(5).fill(''));

export default function WordleGame({ onBack, username, guestMode = false }) {
  const [board, setBoard] = useState(EMPTY_BOARD);
  const [rowResults, setRowResults] = useState(Array(6).fill(null));
  const [currentRow, setCurrentRow] = useState(0);
  const [currentGuess, setCurrentGuess] = useState([]);
  const [keyStatuses, setKeyStatuses] = useState({});
  const [message, setMessage] = useState('');
  const [gameOver, setGameOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardRows, setLeaderboardRows] = useState([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState('');

  const startNewGame = useCallback(async () => {
    setBoard(EMPTY_BOARD());
    setRowResults(Array(6).fill(null));
    setCurrentRow(0);
    setCurrentGuess([]);
    setKeyStatuses({});
    setMessage('');
    setGameOver(false);
    setBusy(true);
    try {
      const data = await wordleApiFetch('/word', { method: 'GET' });
      if (!data.success) throw new Error(data.message || 'Nem sikerült új szót kérni.');
    } catch (error) {
      setMessage(`Nem sikerült elindítani a Wordle-t: ${error.message} Ellenőrizd a Wordle-adatbázist.`);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    startNewGame();
  }, [startNewGame]);

  const submitGuess = useCallback(async () => {
    if (busy || gameOver) return;
    if (currentGuess.length !== 5) {
      setMessage('Írj be pontosan 5 magyar betűt!');
      return;
    }

    setBusy(true);
    try {
      const data = await wordleApiFetch('/guess', {
        method: 'POST',
        body: JSON.stringify({ letters: currentGuess }),
      });
      if (data.error) throw new Error(data.error);

      setBoard((previous) => {
        const next = previous.map((row) => [...row]);
        next[currentRow] = [...currentGuess];
        return next;
      });
      setRowResults((previous) => {
        const next = [...previous];
        next[currentRow] = data.result;
        return next;
      });
      setKeyStatuses((previous) => {
        const next = { ...previous };
        currentGuess.forEach((letter, index) => {
          const status = data.result[index];
          const priority = { absent: 1, present: 2, correct: 3 };
          if (!next[letter] || priority[status] > priority[next[letter]]) next[letter] = status;
        });
        return next;
      });

      if (data.won) {
        setGameOver(true);
        setMessage(`Gratulálok! Kitaláltad ${data.attempt || currentRow + 1}/6 próbából!`);
      } else if (data.gameOver) {
        setGameOver(true);
        setMessage(`Sajnos nem sikerült! A megoldás: ${data.solution}`);
      } else {
        setCurrentRow((previous) => previous + 1);
        setCurrentGuess([]);
        setMessage('');
      }
    } catch (error) {
      setMessage(error.message || 'Nem sikerült ellenőrizni a tippedet.');
    } finally {
      setBusy(false);
    }
  }, [busy, currentGuess, currentRow, gameOver]);

  const handleKey = useCallback((key) => {
    if (busy || gameOver) return;
    if (key === 'ENTER') {
      submitGuess();
      return;
    }
    if (key === '⌫') {
      setCurrentGuess((previous) => previous.slice(0, -1));
      return;
    }
    const normalized = key.toUpperCase();
    if (currentGuess.length < 5 && /^[A-ZÁÉÍÓÖŐÚÜŰ]{1,3}$/.test(normalized)) {
      setCurrentGuess((previous) => [...previous, normalized]);
      setMessage('');
    }
  }, [busy, currentGuess.length, gameOver, submitGuess]);

  const handlePhysicalKey = useCallback((event) => {
    if (leaderboardOpen || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      handleKey('ENTER');
      return;
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      handleKey('⌫');
      return;
    }
    const char = event.key.toUpperCase();
    if (!/^[A-ZÁÉÍÓÖŐÚÜŰ]$/.test(char)) return;

    if (currentGuess.length > 0) {
      const previous = currentGuess[currentGuess.length - 1];
      let combined = null;
      if (previous === 'DZ' && char === 'S') combined = 'DZS';
      else if (DIGRAPHS.includes(previous + char)) combined = previous + char;
      if (combined) {
        setCurrentGuess((guess) => [...guess.slice(0, -1), combined]);
        return;
      }
    }
    handleKey(char);
  }, [currentGuess, handleKey, leaderboardOpen]);

  useEffect(() => {
    window.addEventListener('keydown', handlePhysicalKey);
    return () => window.removeEventListener('keydown', handlePhysicalKey);
  }, [handlePhysicalKey]);

  async function showLeaderboard() {
    setLeaderboardOpen(true);
    setLeaderboardLoading(true);
    setLeaderboardError('');
    try {
      const rows = await wordleApiFetch('/leaderboard');
      setLeaderboardRows(rows.map((row, index) => ({
        username: row.username,
        cells: [index + 1, row.username, Number(row.wins) || 0, row.avg_attempts ?? '–'],
      })));
    } catch (error) {
      setLeaderboardError(error.message);
    } finally {
      setLeaderboardLoading(false);
    }
  }

  const displayBoard = useMemo(() => board.map((row, rowIndex) => {
    if (rowIndex < currentRow) return row;
    if (rowIndex === currentRow) return currentGuess;
    return row;
  }), [board, currentGuess, currentRow]);

  return (
    <>
      <section id="wordle-stage" className="wordle-stage" aria-label="Magyar Wordle játék">
        <div className="wordle-shell">
          <div className="wordle-topline">
            <div className="wordle-heading">
              <div className="wordle-kicker">MAGYAR SZÓKIRAKÓ</div>
              <h2>MAGYAR <span>WORDLE</span></h2>
              <p>Találd ki az ötbetűs szót hat próbából!</p>
            </div>
            <div className="wordle-userbar">
              <span className="wordle-user-pill">{username && !guestMode ? `Szia, ${username}!` : 'Vendég mód'}</span>
              <button className="wordle-tool-btn wordle-gold-btn" type="button" onClick={showLeaderboard}>🏆 Toplista</button>
            </div>
          </div>

          {message ? <div className="wordle-message" role="status" aria-live="polite">{message}</div> : null}

          <div className="wordle-board" aria-label="A szókirakó táblája">
            {displayBoard.map((row, rowIndex) => (
              <div className="wordle-row" key={rowIndex}>
                {Array.from({ length: 5 }, (_, colIndex) => {
                  const value = row[colIndex] || '';
                  const status = rowResults[rowIndex]?.[colIndex] || '';
                  return (
                    <div className={`wordle-tile ${value ? 'filled' : ''} ${status}`} key={colIndex}>
                      {value}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {gameOver ? (
            <button className="wordle-new-game" type="button" onClick={startNewGame} disabled={busy}>Új szó kérése</button>
          ) : null}

          <div className="wordle-keyboard" aria-label="Virtuális billentyűzet">
            {KEYBOARD_ROWS.map((row, rowIndex) => (
              <div className="wordle-kb-row" key={rowIndex}>
                {row.map((key) => {
                  const classNames = [
                    'wordle-key',
                    key === 'ENTER' || key === '⌫' ? 'wordle-key-wide' : '',
                    rowIndex === 3 ? 'wordle-key-digraph' : '',
                    keyStatuses[key] || '',
                  ].filter(Boolean).join(' ');
                  return (
                    <button className={classNames} type="button" key={key} onClick={() => handleKey(key)} disabled={busy || gameOver}>
                      {key}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="wordle-legend">
            <span><i className="legend-correct" /> Jó betű, jó helyen</span>
            <span><i className="legend-present" /> Jó betű, rossz helyen</span>
            <span><i className="legend-absent" /> Nincs a szóban</span>
          </div>
          <div className="wordle-back-row">
            <button className="btn-glass" type="button" onClick={onBack}>← Főmenü</button>
          </div>
        </div>
      </section>

      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        title="🏆 Wordle toplista"
        columns={['#', 'Név', 'Győzelmek', 'Átlag próba']}
        rows={leaderboardRows}
        loading={leaderboardLoading}
        error={leaderboardError}
        emptyText="Még nincs mentett győzelem!"
      />
    </>
  );
}
