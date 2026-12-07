import ThemeSelector from '../theme/EcosystemTheme.jsx';
import React, { useEffect, useRef, useState } from 'react';
import OrderCustomerMenu, { orderModes } from './OrderCustomerMenu.jsx';
import { CatalogDetails, OrderBrand, OrderInventory } from './OrderOwnerTools.jsx';
import LoadingSkeleton from './LoadingSkeleton.jsx';
import OrderLocations from './OrderLocations.jsx';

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
      <ThemeSelector />
      {staff && <a href="/?portal=1&vista=aplicaciones">Mis aplicaciones</a>}</header>
    {children}
  </main>;
}

function Ticket({ ticket, currency, nested }) {
  return <article className={nested ? 'lk-order-ticket' : 'lk-order-card'}>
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
    {!menu.error && data === undefined && uuid.test(location) && <LoadingSkeleton label="Cargando menú" />}
    {data && <>
      {receipt ? <section>
        {data.logo_url && <img src={data.logo_url} alt="" width="56" height="56" referrerPolicy="no-referrer" />}
        <h2>{data.name} · {data.location}</h2>
        <h3>Estado del pedido</h3>
        {tracker.error && <p role="alert">{tracker.error}</p>}
        {!tracker.data && !tracker.error && <LoadingSkeleton label="Buscando pedido" />}
        {tracker.data?.length === 0 && <p>Este comprobante no está disponible.</p>}
        <div className="lk-order-grid">{tracker.data?.map(ticket => <Ticket key={ticket.id} ticket={ticket} currency={data.currency} />)}</div>
        {!!tracker.data?.length && data.receipt_footer && <p>{data.receipt_footer}</p>}
        <button className="btn" onClick={() => { window.history.replaceState(null, '', window.location.pathname + window.location.search); setReceipt(''); }}>Hacer otro pedido</button>
      </section> : <OrderCustomerMenu data={data} cart={cart} setCart={setCart} draft={draft} busy={busy} message={message}
        format={format} submit={submit} clearDraft={() => {
          setDraft(null); setCart({}); setMessage('');
          try { sessionStorage.removeItem(storageKey); } catch {}
        }} />}
    </>}
  </Frame>;
}

function OrderModeSettings({ mode, menuMerchant, merchants, busy, change }) {
  const [choice, setChoice] = useState(mode);
  const [selected, setSelected] = useState(menuMerchant ?? '');
  const directory = choice === 'food_court';
  return <section className="lk-order-card">
    <h3>Tipo de negocio</h3>
    <p className="lk-muted">La plazoleta muestra un directorio. Los demás modos abren la carta de un solo local.</p>
    <form className="lk-order-form" onSubmit={event => {
      event.preventDefault();
      change('mode', { p_mode: choice, p_merchant: directory ? null : selected || null });
    }}>
      <label>Modo de LK ORDER <select value={choice} onChange={event => setChoice(event.target.value)}>
        {Object.entries(orderModes).map(([key, details]) => <option key={key} value={key}>{details.label}</option>)}
      </select></label>
      {!directory && merchants.length > 0 && <label>Carta principal <select value={selected} onChange={event => setSelected(event.target.value)}>
        <option value="">Primer menú del catálogo</option>
        {merchants.map(name => <option key={name}>{name}</option>)}
      </select></label>}
      <button className="btn primary" disabled={busy}>Guardar modo</button>
    </form>
  </section>;
}

function PilotWorkspace({ client, store, product }) {
  const workspace = useQuery(client, 'workspace', { p_store: store.id }, 4000);
  const [tab, setTab] = useState('pedidos');
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [merchant, setMerchant] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [historyPage, setHistoryPage] = useState(0);
  const data = workspace.data;
  const history = useQuery(client, 'history', tab === 'historial' && data
    ? { p_store: store.id, p_page: historyPage, p_merchant: merchant || null, p_location: locationFilter || null }
    : null);

  async function change(name, args, done) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setMessage('');
    try {
      const result = await call(client, name, { p_store: store.id, ...args });
      if (result !== true) throw Error('No se aplicó el cambio. Recarga el estado e inténtalo de nuevo.');
      done?.(); setMessage('Cambios guardados.'); workspace.reload();
    } catch (error) { setMessage(error.message); workspace.reload(); }
    finally { pending.current = false; setBusy(false); }
  }

  if (!data) return <p role="status">{workspace.error ?? (data === null ? 'Acceso no disponible.' : 'Cargando tienda…')}</p>;
  const order = product === 'order';
  const merchants = [...new Set(data.items.map(item => item.merchant))].sort();
  const onTickets = ['pedidos', 'cocina', 'caja', 'historial'].includes(tab);
  const ticketSource = tab === 'historial' ? history.data?.tickets ?? [] : data.tickets;
  const ticketList = ticketSource.filter(ticket => (!merchant || ticket.merchant === merchant) &&
    (!locationFilter || ticket.location_id === locationFilter) &&
    (tab !== 'cocina' || ticket.status < 3) && (tab !== 'caja' || !ticket.paid));
  const foodCourt = data.mode === 'food_court';
  const nightlife = ['bar', 'nightclub'].includes(data.mode);
  const locationLabel = nightlife ? 'Mesa o zona' : 'Mesa';
  const sections = order
    ? [['resumen', 'Resumen'], ['pedidos', foodCourt ? 'Pedidos por local' : nightlife ? 'Comandas' : 'Pedidos'],
      ['cocina', nightlife ? 'Barra y preparación' : 'Preparación'], ['caja', 'Caja'],
      ['mesas', nightlife ? 'Zonas y QR' : 'Mesas y QR'], ['catálogo', nightlife ? 'Carta' : 'Catálogo'],
      ...(data.can_configure ? [['inventario', 'Inventario']] : []), ['historial', 'Historial'],
      ...(data.can_configure ? [['modo', 'Tipo de negocio'], ['marca', 'Personalización']] : [])]
    : [['pedidos', 'Pedidos'], ['caja', 'Caja'], ['catálogo', 'Catálogo'], ['enlaces', 'Enlaces'],
      ...(data.can_brand ? [['marca', 'Personalización']] : [])];
  return <>
    {data.brand?.logo_url && <img src={data.brand.logo_url} alt="" width="48" height="48" referrerPolicy="no-referrer" />}
    <h2>{data.brand?.name || store.name}</h2>
    {order && data.mode && <p className="lk-muted">{orderModes[data.mode]?.label}</p>}
    <nav aria-label="Operación" className="lk-order-tabs">
      {sections.map(([key, label]) =>
        <button type="button" key={key} aria-pressed={tab === key} onClick={() => { setTab(key); setHistoryPage(0); setMessage(''); }}>{key === "caja" ? data.brand?.checkout_title || label : label}</button>)}
    </nav>
    <p role="status">{message || workspace.error}</p>
    {tab === 'resumen' && data.summary && <section aria-label="Resumen del modo activo">
      <h3>Actividad de {orderModes[data.mode]?.label ?? 'este negocio'}</h3>
      <div className="lk-order-grid">
        <article className="lk-order-card"><span>Pedidos recibidos</span><h3>{data.summary.orders}</h3></article>
        <article className="lk-order-card"><span>Comandas abiertas</span><h3>{data.summary.open}</h3></article>
        <article className="lk-order-card"><span>Registrado en caja</span><h3>{format(store.currency, data.summary.paid)}</h3></article>
        <article className="lk-order-card"><span>Pendiente de cobro</span><h3>{format(store.currency, data.summary.due)}</h3></article>
      </div>
    </section>}
    {tab === 'inventario' && data.can_configure && <OrderInventory items={data.items} movements={data.inventory_movements ?? []} busy={busy} change={change} />}
    {tab === 'marca' && data.can_brand && data.brand && <OrderBrand key={JSON.stringify(data.brand)} brand={data.brand} busy={busy} change={change} />}
    {onTickets && <>
      <div className="lk-order-filters">
        <label>Local <select value={merchant} onChange={event => { setMerchant(event.target.value); setHistoryPage(0); }}>
          <option value="">Todos los locales</option>{[...new Set([...merchants, ...ticketSource.map(ticket => ticket.merchant), ...(merchant ? [merchant] : [])])].sort().map(name => <option key={name}>{name}</option>)}
        </select></label>
        {order && <label>{locationLabel} <select value={locationFilter} onChange={event => { setLocationFilter(event.target.value); setHistoryPage(0); }}>
          <option value="">Todas las ubicaciones</option>{data.locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
        </select></label>}
      </div>
      {tab === 'historial' && history.error && <p role="alert">{history.error} <button onClick={history.reload}>Reintentar</button></p>}
      {tab === 'historial' && !history.data && !history.error && <LoadingSkeleton label="Cargando historial" />}
      {(merchant || locationFilter) && <div className="lk-order-actions" aria-label="Filtros activos">
        {merchant && <button type="button" className="btn" aria-label={`Quitar filtro de local: ${merchant}`} onClick={() => { setMerchant(''); setHistoryPage(0); }}>{merchant} ×</button>}
        {locationFilter && <button type="button" className="btn" aria-label="Quitar filtro de ubicación" onClick={() => { setLocationFilter(''); setHistoryPage(0); }}>
          {data.locations.find(location => location.id === locationFilter)?.name ?? 'Ubicación seleccionada'} ×
        </button>}
      </div>}
      {(tab !== 'historial' || history.data) && <p role="status" className="lk-muted">
        {ticketList.length} {ticketList.length === 1 ? 'pedido visible' : 'pedidos visibles'}
      </p>}
      {!ticketList.length && (tab !== 'historial' || history.data) && <p>No hay pedidos para esta vista.</p>}
      <div className="lk-order-grid">{ticketList.map(ticket =>
        <section key={ticket.id} className="lk-order-card">
          <Ticket ticket={ticket} currency={store.currency} nested />
          <div className="lk-order-actions">
            {!['caja', 'historial'].includes(tab) && ticket.status < 3 && <button className="btn primary" disabled={busy} onClick={() => change('update', { p_ticket: ticket.id, p_status: ticket.status + 1, p_pay: false })}>Marcar {statuses[ticket.status + 1].toLowerCase()}</button>}
            {tab === 'caja' && !ticket.paid && <button className="btn primary" disabled={busy} onClick={() => change('update', { p_ticket: ticket.id, p_status: null, p_pay: true })}>Registrar pago en caja</button>}
          </div>
        </section>)}</div>
      {tab === 'historial' && history.data && (historyPage > 0 || history.data.total > 25) && <div className="lk-order-actions">
        <button className="btn" type="button" disabled={historyPage === 0} onClick={() => setHistoryPage(page => page - 1)}>Anterior</button>
        <span>Página {historyPage + 1} de {Math.max(1, Math.ceil(history.data.total / 25))}</span>
        <button className="btn" type="button" disabled={(historyPage + 1) * 25 >= history.data.total} onClick={() => setHistoryPage(page => page + 1)}>Siguiente</button>
      </div>}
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
        {data.can_configure && <CatalogDetails key={item.category + ':' + item.description} item={item} busy={busy} change={change} />}
      </article>)}</div>
    </>}
    {tab === 'modo' && data.can_configure && <OrderModeSettings key={data.mode + ':' + data.menu_merchant}
      mode={data.mode} menuMerchant={data.menu_merchant} merchants={merchants} busy={busy}
      change={(name, args) => change(name, args, () => { setMerchant(''); setLocationFilter(''); setHistoryPage(0); })} />}
    {['mesas', 'enlaces'].includes(tab) && <OrderLocations product={product} locations={data.locations}
      activity={data.location_activity ?? {}} mode={data.mode} busy={busy} change={change}
      qrMerchants={data.can_configure && data.mode === 'food_court' ? merchants : []}
      viewOrders={id => { setLocationFilter(id); setMerchant(''); setTab('pedidos'); }} />}
  </>;
}

export default function OrderPilot({ client, product, organizationId, isOwner }) {
  const stores = useQuery(client, 'stores', { p_product: product });
  const [selected, setSelected] = useState('');
  const [initializing, setInitializing] = useState(false);
  const [initializationError, setInitializationError] = useState('');
  async function initialize() {
    setInitializing(true);
    setInitializationError('');
    try {
      if (!await call(client, 'initialize', { p_org: organizationId, p_product: product })) {
        throw Error('Esta empresa necesita una licencia activa para configurar el negocio.');
      }
      stores.reload();
    } catch (error) {
      setInitializationError(error.message);
    } finally {
      setInitializing(false);
    }
  }
  const store = stores.data?.find(item => item.id === selected) ?? stores.data?.[0];
  return <Frame title={names[product]} staff>
    {stores.error && <p role="alert">{stores.error} <button onClick={stores.reload}>Reintentar</button></p>}
    {!stores.error && !stores.data && <p role="status">Consultando acceso…</p>}
    {stores.data?.length === 0 && <section>
      <p>Esta cuenta aún no tiene un comercio configurado.</p>
      {isOwner && <button className="btn primary" type="button" disabled={initializing} onClick={initialize}>
        {initializing ? 'Configurando…' : 'Configurar negocio'}
      </button>}
      {initializationError && <p role="alert">{initializationError}</p>}
    </section>}
    {stores.data?.length > 1 && <label>Negocio <select value={store?.id ?? ''} onChange={event => setSelected(event.target.value)}>
      {stores.data.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>}
    {store && <PilotWorkspace key={store.id} client={client} store={store} product={product} />}
  </Frame>;
}
