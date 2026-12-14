import LoadingSkeleton from './LoadingSkeleton';
import { useState } from 'react';

export default function PasswordAccess({ client, mode, email, loading, onClose }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const request = mode === 'request';
  const change = mode === 'change';

  async function submit(event) {
    event.preventDefault();
    if (busy || !client) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (request) {
        const redirect = new URL(window.location.pathname, window.location.origin);
        redirect.searchParams.set('recuperar', '1');
        const { error } = await client.auth.resetPasswordForEmail(data.get('email').trim(), {
          redirectTo: redirect.href,
        });
        if (error) throw error;
        setMessage('Si la cuenta existe, recibirás un enlace. Ábrelo en el mismo navegador donde lo solicitaste.');
        setSent(true);
        return;
      }
      if (data.get('password') !== data.get('confirm')) {
        setError('Las contraseñas no coinciden.');
        return;
      }
      if (change) {
        const { error } = await client.auth.signInWithPassword({ email, password: data.get('current') });
        if (error) throw new Error('No se pudo verificar la contraseña actual.');
      }
      const { error } = await client.auth.updateUser({ password: data.get('password') });
      if (error) throw error;
      form.reset();
      if (!change) {
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) {
          setError('La contraseña se guardó. No se pudo cerrar la sesión automáticamente.');
          setSent(true);
          return;
        }
      }
      setMessage('Contraseña actualizada.');
      setSent(true);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="lk-shell">
    <section className="loginbox lk-login">
      <div className="logo lk-brand-label"><img src="/lk-logo.png" alt="" width="40" height="40" /> LK ONE</div>
      <h2>{request ? 'Recuperar contraseña' : 'Cambiar contraseña'}</h2>
      {mode === 'invalid'
        ? (loading ? <LoadingSkeleton label="Validando enlace" /> : <p>El enlace no es válido en este navegador o ya venció. Solicita uno nuevo.</p>)
        : !sent && <form onSubmit={submit}>
          {request ? <label>Correo<input name="email" type="email" autoComplete="email" defaultValue={email} required /></label> : <>
            {change && <label>Contraseña actual<input name="current" type="password" autoComplete="current-password" required /></label>}
            <label>Nueva contraseña<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
            <label>Confirmar contraseña<input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
          </>}
          <button className="btn primary" disabled={busy}>{request ? 'Enviar enlace' : 'Guardar contraseña'}</button>
        </form>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      <button className="btn" type="button" disabled={busy} onClick={onClose}>{change ? 'Volver a mi cuenta' : 'Volver al ingreso'}</button>
    </section>
  </main>;
}
