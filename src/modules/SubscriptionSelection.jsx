import { useState } from 'react';

export const subscriptionProducts = {
  one: ['LK ONE', { Starter: 40, Professional: 70, Enterprise: 120 }],
  pos: ['LK POS', { Basic: 20, Professional: 40, Business: 70 }],
  order: ['LK ORDER', { Basic: 15, Professional: 30, Business: 50 }],
  loyalty: ['LK LOYALTY', { Basic: 10, Pro: 20, Business: 40 }],
  commerce: ['LK COMMERCE', { Basic: 20, Pro: 40, Business: 80 }],
};

export function saveSubscriptionRequest(client, data, organizationId = null) {
  return client.rpc('save_subscription_request', {
    requested_product: data.get('product'),
    requested_plan: data.get('plan'),
    requested_period: data.get('period'),
    target_organization: organizationId,
    business_name: data.get('business'),
  });
}

export default function SubscriptionSelection({ initial = {} }) {
  const [product, setProduct] = useState(() => Object.hasOwn(subscriptionProducts, initial?.product) ? initial.product : 'loyalty');
  const plans = subscriptionProducts[product][1];
  const [plan, setPlan] = useState(() => Object.hasOwn(plans, initial?.plan) ? initial.plan : Object.keys(plans)[0]);
  const [period, setPeriod] = useState(initial?.period === 'annual' ? 'annual' : 'monthly');
  const amount = plans[plan] * (period === 'annual' ? 10.8 : 1);
  return <>
    <label>Producto<select name="product" value={product} onChange={event => {
      const next = event.target.value;
      setProduct(next);
      setPlan(Object.keys(subscriptionProducts[next][1])[0]);
    }}>
      {Object.entries(subscriptionProducts).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
    </select></label>
    <label>Plan<select name="plan" value={plan} onChange={event => setPlan(event.target.value)}>
      {Object.keys(plans).map(name => <option key={name}>{name}</option>)}
    </select></label>
    <label>Periodo<select name="period" value={period} onChange={event => setPeriod(event.target.value)}>
      <option value="monthly">Mensual</option><option value="annual">Anual · 10 % de descuento</option>
    </select></label>
    <p aria-live="polite">Precio de referencia: {amount.toLocaleString('es', { style: 'currency', currency: 'USD', currencyDisplay: 'code' })} {period === 'annual' ? 'al año' : 'al mes'}.</p>
  </>;
}
