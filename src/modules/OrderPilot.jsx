import React, { useEffect, useRef, useState } from 'react';

const statuses = ['Nuevo', 'Preparando', 'Listo', 'Entregado'];
const names = { order: 'LK ORDER', commerce: 'LK COMMERCE' };
const format = (currency, cents) => new Intl.NumberFormat('es', { style: 'currency', currency }).format(cents / 100);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function call(client, name, args) {
  if (!client) throw Error('El servicio todavía no está configurado.');
  const { data, error } = await client.rpc('lk_order_' + name, args);
  if (error) throw Error(error.code === '22023' ? error.message : 'No se pudo completar la operación. Intenta de nuevo.');
  return data;
}

function useQuery(client, name, args, interval = 0) {
  const key = JSON.stringify(args);
  const [value, setValue] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!args) return;
    let live = true;
    let timer;
    async function run() {
      try {
        const data = await call(client, name, JSON.parse(key));
        if (live) setValue({ key, data });
      } catch (error) {
        if (live) setValue(previous => ({ key, data: previous?.key === key ? previous.data : undefined, error: error.message }));
      } finally {
        if (live && interval) timer = window.setTimeout(run, interval);
      }
    }
    void run();
    return () => { live = false; window.clearTimeout(timer); };
  }, [client, name, key, interval, revision]);
  return { ...(value?.key === key ? value : {}), reload: () => setRevision(n => n + 1) };
}

function Frame({ title, children, staff }) {
  return <main className="lk-order-pilot">
    <header><h1 className="lk-brand-label"><img src="/lk-logo.png" alt="" width="42" height="42" />{title}</h1>
      {staff && <a href="/?portal=1&vista=aplicaciones">Mis aplicaciones</a>}</header>
    {children}
  </main>;
}

function Ticket({ ticket, currency }) {
  return <article className="lk-order-card">
    <strong>{ticket.merchant} · {statuses[ticket.status]}</strong>
    {ticket.location && <p>{ticket.location}</p>}
    {ticket.lines?.map((line, index) => <p key={index}>{line.quantity} × {line.name}</p>)}
    <p>{format(currency, ticket.total)} · {ticket.paid ? 'Pagado en caja' : 'Pendiente de pago'}</p>
  </article>;
}

export function PublicOrder({ client, location }) {
  const menu = useQuery(client, 'public_menu', uuid.test(location) ? { p_location: location } : null, 8000);
  const storageKey = 'lk-order-request:' + location;
  const [draft, setDraft] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(storageKey)); } catch { return null; }
  });
  const [cart, setCart] = useState(() => draft?.cart ?? {});
  const [receipt, setReceipt] = useState(() => {
    const code = window.location.hash.slice(1);
    return uuid.test(code) ? code : '';
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const tracker = useQuery(client, 'receipt', receipt ? { p_location: location, p_receipt: receipt } : null, 4000);
  const data = menu.data;

  async function submit() {
    if (busy || !Object.values(cart).some(Boolean)) return;
    setBusy(true); setMessage('');
    const request = draft ?? { receipt: crypto.randomUUID(), cart };
    setDraft(request);
    try { sessionStorage.setItem(storageKey, JSON.stringify(request)); } catch {}
    try {
      await call(client, 'submit', { p_location: location, p_receipt: request.receipt, p_cart: request.cart });
      window.history.replaceState(null, '', '#' + request.receipt);
      setReceipt(request.receipt);
      setDraft(null);
      setCart({});
      try { sessionStorage.removeItem(storageKey); } catch {}
    } catch (error) { setMessage(error.message); menu.reload(); }
    finally { setBusy(false); }
  }

  return <Frame title={names[data?.product] ?? 'Lukaris'}>
    {!uuid.test(location) || data === null ? <p>Este menú no está disponible.</p> : null}
    {menu.error && <p role="alert">{menu.error} <button onClick={menu.reload}>Reintentar</button></p>}
    {!menu.error && data === undefined && uuid.test(location) && <p role="status">Cargando menú…</p>}
    {data && <>
      <h2>{data.name} · {data.location}</h2>
      {receipt ? <section>
        <h3>Estado del pedido</h3>
        {tracker.error && <p role="alert">{tracker.error}</p>}
        {!tracker.data && !tracker.error && <p role="status">Buscando pedido…</p>}
        {tracker.data?.length === 0 && <p>Este comprobante no está disponible.</p>}
        <div className="lk-order-grid">{tracker.data?.map(ticket => <Ticket key={ticket.id} ticket={ticket} currency={data.currency} />)}</div>
        <button onClick={() => { window.history.replaceState(null, '', window.location.pathname + window.location.search); setReceipt(''); }}>Hacer otro pedido</button>
      </section> : <>
        <div className="lk-order-grid">{data.items.map(item => <article className="lk-order-card" key={item.id}>
          <h3>{item.name}</h3><p>{item.merchant} · {format(data.currency, item.cents)}</p>
          <label>Cantidad <input type="number" min="0" max="20" value={cart[item.id] || 0} disabled={busy || Boolean(draft)}
            onChange={event => {
              const quantity = Math.max(0, Math.min(20, Math.trunc(Number(event.target.value))));
              setCart(previous => Object.fromEntries(Object.entries({ ...previous, [item.id]: quantity }).filter(([, value]) => value > 0)));
            }} /></label>
        </article>)}</div>
        <p>Total {format(data.currency, data.items.reduce((sum, item) => sum + (cart[item.id] || 0) * item.cents, 0))}</p>
        <button className="btn primary" disabled={busy || !Object.keys(cart).length} onClick={submit}>{draft ? 'Reintentar el mismo pedido' : 'Enviar pedido'}</button>
        {draft && !busy && <button onClick={() => { setDraft(null); setCart({}); setMessage(''); try { sessionStorage.removeItem(storageKey); } catch {} }}>Vaciar carrito</button>}
        <p role="status">{message}</p>
      </>}
    </>}
  </Frame>;
}

function MenuLink({ location, product }) {
  const link = new URL('/' + product + '/?pedido=' + location.id, window.location.origin).href;
  const [image, setImage] = useState('');
  useEffect(() => {
    let live = true;
    import('qrcode').then(({ default: qr }) => qr.toDataURL(link, { width: 300, margin: 4 })).then(value => { if (live) setImage(value); }).catch(() => {});
    return () => { live = false; };
  }, [link]);
  return <details><summary>QR del menú</summary>
    {image && <img src={image} alt={'QR de ' + location.name} width="180" height="180" />}
    <a href={link} target="_blank" rel="noreferrer">Abrir menú de {location.name}</a>
  </details>;
}

function PilotWorkspace({ client, store, product }) {
  const workspace = useQuery(client, 'workspace', { p_store: store.id }, 4000);
  const [tab, setTab] = useState('pedidos');
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [merchant, setMerchant] = useState('');
  const data = workspace.data;

  async function change(name, args, done) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setMessage('');
    try {
      const result = await call(client, name, { p_store: store.id, ...args });
      if (result !== true) throw Error('No se aplicó el cambio. Recarga el estado e inténtalo de nuevo.');
      done?.(); workspace.reload();
    } catch (error) { setMessage(error.message); workspace.reload(); }
    finally { pending.current = false; setBusy(false); }
  }

  if (!data) return <p role="status">{workspace.error ?? (data === null ? 'Acceso no disponible.' : 'Cargando tienda…')}</p>;
  return <>
    <h2>{store.name}</h2>
    <nav aria-label="Operación" className="inline-actions">
      {['pedidos', 'catálogo', product === 'order' ? 'mesas' : 'enlaces'].map(option =>
        <button type="button" key={option} aria-pressed={tab === option} onClick={() => { setTab(option); setMessage(''); }}>{option}</button>)}
    </nav>
    <p role="status">{message || workspace.error}</p>
    {tab === 'pedidos' && <>
      <label>Filtrar por local <select value={merchant} onChange={event => setMerchant(event.target.value)}>
        <option value="">Todos</option>{[...new Set(data.tickets.map(ticket => ticket.merchant))].sort().map(name => <option key={name}>{name}</option>)}
      </select></label>
      {!data.tickets.length && <p>Aún no hay pedidos. Abre un menú para enviar el primero.</p>}
      <div className="lk-order-grid">{data.tickets.filter(ticket => !merchant || merchant === ticket.merchant).map(ticket =>
        <section key={ticket.id} className="lk-order-card">
          <Ticket ticket={ticket} currency={store.currency} />
          {ticket.status < 3 && <button disabled={busy} onClick={() => change('update', { p_ticket: ticket.id, p_status: ticket.status + 1, p_pay: false })}>Marcar {statuses[ticket.status + 1].toLowerCase()}</button>}
          {!ticket.paid && <button disabled={busy} onClick={() => change('update', { p_ticket: ticket.id, p_status: null, p_pay: true })}>Registrar pago en caja</button>}
        </section>)}</div>
    </>}
    {tab === 'catálogo' && <>
      <form key={editing?.id ?? 'new'} className="lk-order-form" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        void change('item', { p_item: editing?.id ?? null, p_name: values.get('name'), p_merchant: values.get('merchant'),
          p_cents: Math.round(Number(values.get('price')) * 100), p_active: editing?.active ?? true }, () => { setEditing(null); form.reset(); });
      }}>
        <label>Producto <input required maxLength={100} name="name" defaultValue={editing?.name} /></label>
        <label>Local o comercio <input required maxLength={80} name="merchant" defaultValue={editing?.merchant ?? (product === 'commerce' ? store.name : '')} /></label>
        <label>Precio ({store.currency}) <input required type="number" min=".01" max="1000000" step=".01" name="price" defaultValue={editing ? editing.cents / 100 : ''} /></label>
        <button disabled={busy}>{editing ? 'Guardar cambios' : 'Crear producto'}</button>
        {editing && <button type="button" onClick={() => setEditing(null)}>Cancelar</button>}
      </form>
      <div className="lk-order-grid">{data.items.map(item => <article className="lk-order-card" key={item.id}>
        <strong>{item.name}</strong><p>{item.merchant} · {format(store.currency, item.cents)}</p>
        <button disabled={busy} onClick={() => setEditing(item)}>Editar</button>
        <button disabled={busy} onClick={() => change('item', { p_item: item.id, p_name: item.name, p_merchant: item.merchant, p_cents: item.cents, p_active: !item.active })}>{item.active ? 'Pausar' : 'Activar'}</button>
      </article>)}</div>
    </>}
    {['mesas', 'enlaces'].includes(tab) && <>
      <form className="lk-order-form" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        void change('location', { p_location: null, p_name: new FormData(form).get('name'), p_active: true }, () => form.reset());
      }}><label>Nombre <input name="name" required maxLength={80} /></label><button disabled={busy}>Crear {product === 'order' ? 'mesa' : 'enlace'}</button></form>
      <div className="lk-order-grid">{data.locations.map(location => <article className="lk-order-card" key={location.id}>
        <strong>{location.name}</strong>
        {location.active && <MenuLink location={location} product={product} />}
        <button disabled={busy} onClick={() => change('location', { p_location: location.id, p_name: location.name, p_active: !location.active })}>{location.active ? 'Pausar' : 'Activar'}</button>
      </article>)}</div>
    </>}
  </>;
}

export default function OrderPilot({ client, product }) {
  const stores = useQuery(client, 'stores', { p_product: product });
  const [selected, setSelected] = useState('');
  const store = stores.data?.find(item => item.id === selected) ?? stores.data?.[0];
  return <Frame title={names[product]} staff>
    {stores.error && <p role="alert">{stores.error} <button onClick={stores.reload}>Reintentar</button></p>}
    {!stores.error && !stores.data && <p role="status">Consultando acceso…</p>}
    {stores.data?.length === 0 && <p>Esta cuenta no tiene un comercio habilitado para este piloto.</p>}
    {stores.data?.length > 1 && <label>Negocio <select value={store?.id ?? ''} onChange={event => setSelected(event.target.value)}>
      {stores.data.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>}
    {store && <PilotWorkspace key={store.id} client={client} store={store} product={product} />}
  </Frame>;
}
