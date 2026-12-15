import { useState } from 'react';

export default function AuthModal({ open, onClose, onSubmit, title = 'Fiók kezelése', hint }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function submit(action) {
    setError('');
    setBusy(true);
    try {
      await onSubmit(action, { username: username.trim(), password });
      setPassword('');
      onClose();
    } catch (submitError) {
      setError(submitError.message || 'Nem sikerült a művelet.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="modal-card glass-panel" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="close-modal" type="button" onClick={onClose} aria-label="Bezárás">×</button>
        <h2 id="auth-title">{title}</h2>
        <p className="modal-hint">{hint || 'Nincs szükség e-mail címre! Válassz egy felhasználónevet a rekordjaid mentéséhez.'}</p>
        <div className="input-group">
          <input
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Felhasználónév (min. 3 karakter)"
            autoComplete="username"
            minLength={3}
          />
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Jelszó (min. 4 karakter)"
            autoComplete="current-password"
            minLength={4}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submit('login');
            }}
          />
        </div>
        <p className="error-text" role="alert">{error}</p>
        <div className="modal-actions">
          <button className="btn-primary-glow" type="button" disabled={busy} onClick={() => submit('login')}>
            Belépés
          </button>
          <button className="btn-secondary-glow" type="button" disabled={busy} onClick={() => submit('register')}>
            Regisztráció
          </button>
        </div>
      </section>
    </div>
  );
}
