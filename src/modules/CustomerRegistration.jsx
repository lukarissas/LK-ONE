import { useState } from 'react';
import SubscriptionSelection, { saveSubscriptionRequest } from './SubscriptionSelection';

export default function CustomerRegistration({ client, onClose, onCreated, session, subscription }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const subscriptionChoice = session ? session.user.user_metadata?.lk_subscription_request : subscription;
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy || !client) return;
    const data = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      if (session) {
        const { error } = subscriptionChoice ? await saveSubscriptionRequest(client, data)
          : await client.rpc('create_customer_trial', { business_name: data.get('business').trim() });
        if (error) throw error;
        onCreated();
        return;
      }
      if (data.get('password') !== data.get('confirmation')) {
        setError('Las contraseñas no coinciden.');
        return;
      }
      const redirect = new URL('/?portal=1&vista=aplicaciones', window.location.origin);
      const requested = subscriptionChoice
        ? { product: data.get('product'), plan: data.get('plan'), period: data.get('period') }
        : null;
      const { error } = await client.auth.signUp({
        email: data.get('email').trim(),
        password: data.get('password'),
        options: { emailRedirectTo: redirect.href, data: { lk_customer_signup: true, lk_subscription_request: requested } },
      });
      if (error) throw error;
      setSent(true);
    } catch (reason) {
      setError(reason.code === 'over_email_send_rate_limit'
        ? 'Espera unos minutos antes de solicitar otro correo.'
        : session ? 'No pudimos crear el negocio. Si ya tienes una cuenta de empresa, contacta a soporte.'
          : 'No pudimos completar el registro. Revisa los datos e inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="loginbox lk-login">
    <h1>{session ? 'Crea tu negocio' : 'Crea tu cuenta en Lukaris'}</h1>
    {sent ? <p role="status">Si el correo puede registrarse, recibirás un enlace de confirmación. Ábrelo en este navegador. Si ya tienes cuenta, vuelve al ingreso.</p>
      : <form onSubmit={submit}>
        {subscriptionChoice && <SubscriptionSelection initial={session ? subscriptionChoice : undefined} />}
        {session ? <>
          <p>{subscriptionChoice ? 'Tu solicitud aparecerá como pendiente de pago en Mis aplicaciones.' : 'Activa siete días de prueba de LK ONE sin registrar un medio de pago.'}</p>
          <label>Nombre del negocio<input name="business" autoComplete="organization" minLength={2} maxLength={100} required /></label>
        </> : <>
          <label>Correo<input name="email" type="email" autoComplete="email" required /></label>
          <label>Contraseña<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <label>Confirmar contraseña<input name="confirmation" type="password" autoComplete="new-password" minLength={8} required /></label>
        </>}
        <button className="btn primary" disabled={busy || !client}>{session ? (subscriptionChoice ? 'Guardar solicitud' : 'Activar prueba de LK ONE') : 'Enviar correo de confirmación'}</button>
      </form>}
    {error && <p role="alert">{error}</p>}
    <button type="button" className="btn" disabled={busy} onClick={onClose}>{session ? 'Cerrar sesión' : 'Volver al ingreso'}</button>
    <p className="lk-muted"><a href="https://lukaris.one/">Volver a Lukaris</a></p>
  </section>;
}
