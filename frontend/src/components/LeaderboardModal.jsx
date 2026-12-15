export default function LeaderboardModal({ open, onClose, title, columns, rows, loading, error, emptyText }) {
  if (!open) return null;

  return (
    <div className="modal" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="modal-card glass-panel leaderboard-modal" role="dialog" aria-modal="true" aria-labelledby="leaderboard-title">
        <button className="close-modal" type="button" onClick={onClose} aria-label="Bezárás">×</button>
        <h2 id="leaderboard-title">{title}</h2>
        {loading ? <p className="modal-hint">Toplista betöltése…</p> : null}
        {error ? <p className="error-text">{error}</p> : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr>
            </thead>
            <tbody>
              {!loading && !error && rows.length === 0 ? (
                <tr><td colSpan={columns.length}>{emptyText}</td></tr>
              ) : null}
              {rows.map((row, index) => (
                <tr key={`${row.username}-${index}`}>
                  {row.cells.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
