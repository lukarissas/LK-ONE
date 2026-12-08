import { useEffect, useState } from 'react';
import SubscriptionSelection, { saveSubscriptionRequest, subscriptionProducts } from './SubscriptionSelection';

export default function SubscriptionRequests({ client, organizationId }) {
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    client.from('subscription_requests').select('product,plan,billing_period')
      .eq('organization_id', organizationId).then(result => {
        if (!active) return;
        if (result.error) setError('No se pudieron consultar las solicitudes.');
        else setRequests(result.data);
      });
    return () => { active = false; };
  }, [client, organizationId]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      const { error } = await saveSubscriptionRequest(client, data, organizationId);
      if (error) throw error;
      const product = data.get('product');
      setRequests(current => [...current.filter(item => item.product !== product), {
        product, plan: data.get('plan'), billing_period: data.get('period'),
      }]);
      setSaved(true);
    } catch {
      setError('No se pudo guardar la solicitud.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="lk-product-access" aria-labelledby="subscription-requests-heading">
    <h2 id="subscription-requests-heading">Solicitudes de suscripción</h2>
    {!!requests.length && <ul>{requests.map(item => <li key={item.product}>
      {subscriptionProducts[item.product][0]} · {item.plan} · {item.billing_period === 'annual' ? 'Anual' : 'Mensual'} · Pendiente de pago
    </li>)}</ul>}
    <details>
      <summary>Elegir un plan</summary>
      <form onSubmit={submit}>
        <SubscriptionSelection />
        <button className="btn primary" disabled={busy}>Guardar solicitud</button>
      </form>
    </details>
    {saved && <p role="status">Solicitud guardada. El pago aún no está disponible.</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
