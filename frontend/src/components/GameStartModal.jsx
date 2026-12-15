export default function GameStartModal({
  open,
  game,
  busy = false,
  onClose,
  onChooseGuest,
  onLogin,
}) {
  if (!open || !game) return null;

  return (
    <div className="modal" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) onClose();
    }}>
      <section className="modal-card glass-panel game-start-modal" role="dialog" aria-modal="true" aria-labelledby="game-start-title">
        <button className="close-modal" type="button" onClick={onClose} aria-label="Bezárás" disabled={busy}>×</button>
        <div className="game-start-icon" aria-hidden="true">{game.icon}</div>
        <div className="game-start-heading">
          <p className="game-start-kicker">JÁTÉK INDÍTÁSA</p>
          <h2 id="game-start-title">{game.title}</h2>
        </div>

        <p className="game-start-copy">
          Jelentkezz be vagy regisztrálj, ha szeretnéd elmenteni a pontjaidat és megjelenni a toplistán. Vendégként bejelentkezés nélkül is játszhatsz.
        </p>

        <div className="game-start-actions">
          <button className="btn-primary-glow game-start-account-btn" type="button" onClick={onLogin} disabled={busy}>
            Belépés / Regisztráció
          </button>
          <button className="btn-secondary-glow game-start-guest-btn" type="button" onClick={onChooseGuest} disabled={busy}>
            {busy ? 'Indítás…' : 'Folytatás vendégként'}
          </button>
        </div>
        <p className="game-start-footnote">Vendég módban a pontszámok nem kerülnek mentésre.</p>
      </section>
    </div>
  );
}
