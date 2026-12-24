import LoadingSkeleton from './LoadingSkeleton';
import { useEffect, useState } from 'react';

const stations = ['Cocina', 'Bebidas', 'Postres', 'Barra'];
const movementKinds = ['Entrada', 'Salida', 'Ajuste', 'Merma'];
const paymentMethods = ['Transferencia', 'Efectivo', 'Tarjeta', 'Otro'];
const orderStates = ['Recibido', 'En proceso', 'Esperando repuesto', 'Listo para entregar', 'Entregado'];

function Choice({ label, name, options, placeholder, required = false }) {
  return <label>{label}<select name={name} required={required} defaultValue={placeholder ? '' : undefined}>
    {placeholder && <option value="">{placeholder}</option>}
    {options.map(option => typeof option === 'string'
      ? <option key={option}>{option}</option>
      : <option key={option.id} value={option.id}>{option.name}</option>)}
  </select></label>;
}

function Amount({ label, name, initial, step = '0.01', minimum = '0' }) {
  return <label>{label}<input name={name} type="number" required step={step} min={minimum} defaultValue={initial} /></label>;
}

function Description({ label = 'Concepto', name = 'description' }) {
  return <label>{label}<input name={name} required maxLength={300} /></label>;
}

function RecordForm({ onSave, label, children, busy }) {
  return <form className="card" onSubmit={async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (await onSave(Object.fromEntries(new FormData(form)))) form.reset();
  }}><fieldset disabled={busy}>{children}<button className="btn primary">{label}</button></fieldset></form>;
}

const scopes = {
  inventory_levels: [
    ['products', 'id,name,sku,price,cost,station,inventory_levels(quantity)'],
    ['inventory_movements', 'id,kind,quantity,resulting_quantity,reason,products(name)'],
  ],
  sales: [
    ['sales', 'id,description,total,currency,voided_at,sale_payments(amount)'],
    ['products', 'id,name,price'],
    ['customers', 'id,name'],
    ['cash_sessions', 'id,closed_at,cash_registers(name)'],
  ],
  cash_registers: [
    ['cash_registers', 'id,name'],
    ['cash_sessions', 'id,register_id,closed_at,opening_amount,counted_amount,cash_registers(name),sale_payments(amount)'],
  ],
  pos_orders: [
    ['pos_tables', 'id,name'],
    ['pos_orders', 'id,status,channel,table_id,pos_tables(name),pos_lines(units,price,product_id,station,ready,products(name))'],
    ['products', 'id,name,price'],
    ['cash_sessions', 'id,closed_at,cash_registers(name)'],
  ],
  quotes: [
    ['quotes', 'id,description,total,valid_until,sale_id,customers(name)'],
    ['customers', 'id,name'],
  ],
  work_orders: [
    ['work_orders', 'id,description,status,customers(name)'],
    ['customers', 'id,name'],
  ],
};

export default function Operations({ client, org, kind, brand = {} }) {
  const [branches, setBranches] = useState([]);
  const [branch, setBranch] = useState('');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [refreshError, setRefreshError] = useState('');

  useEffect(() => {
    let active = true;
    client.from('branches').select('id,name').eq('organization_id', org).order('name').then(result => {
      if (!active) return;
      if (result.error) { setError(result.error.message); return; }
      setBranches(result.data);
      setBranch(result.data[0]?.id ?? '');
    });
    return () => { active = false; };
  }, [client, org]);

  useEffect(() => {
    if (!branch) return;
    let active = true;
    let inFlight = false;
    async function refresh() {
      if (inFlight) return;
      inFlight = true;
      try {
        const result = await Promise.all(scopes[kind].map(async ([table, fields]) => {
          let query = client.from(table).select(fields).match({ organization_id: org, branch_id: branch });
          if (['cash_registers','products','customers','pos_tables'].includes(table)) query = query.order('name');
          if (['inventory_movements','sales','work_orders','quotes','pos_orders'].includes(table)) query = query.order('created_at', { ascending: false });
          if (table === 'cash_sessions' && kind !== 'cash_registers') query = query.is('closed_at', null);
          if (table === 'cash_sessions' && kind === 'cash_registers') {
            query = query.order('closed_at', { ascending: false, nullsFirst: true })
              .order('created_at', { ascending: false }).limit(50);
          }
          if (['inventory_movements','sales','work_orders','quotes'].includes(table)) query = query.limit(50);
          if (table === 'pos_orders') query = query.in('status', ['Abierta','En preparación','Lista']);
          const { data, error } = await query;
          if (error) throw error;
          return [table, data];
        }));
        if (active) {
          setData(Object.fromEntries(result));
          setRefreshError('');
        }
      } catch (error) {
        if (active) setRefreshError(error.message);
      } finally {
        inFlight = false;
      }
    }
    refresh();
    const timer = kind === 'pos_orders' ? window.setInterval(() => {
      if (!document.hidden) refresh();
    }, 8000) : null;
    return () => {
      active = false;
      if (timer !== null) window.clearInterval(timer);
    };
  }, [client, org, branch, kind, revision]);

  async function run(action) {
    if (busy || !branch || !data) return false;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await action();
      if (result.error) throw result.error;
      setNotice('Registro guardado.');
      setRevision(value => value + 1);
      return true;
    } catch (error) {
      setError(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const insert = (table, fields) => run(() => client.from(table).insert({ organization_id: org, branch_id: branch, ...fields }));
  const rpc = (name, fields) => run(() => client.rpc(name, { p_org: org, p_branch: branch, ...fields }));
  const title = { inventory_levels: 'Inventario', sales: 'Ventas y pagos', cash_registers: brand.cashTitle || 'Caja', work_orders: 'Órdenes', quotes: 'Cotizaciones', pos_orders: brand.posTitle || 'LK POS' }[kind];
  return <section>
    <h2>{title}</h2>
    <label>Sucursal<select value={branch} disabled={busy} onChange={event => {
      setData(null);
      setNotice('');
      setError('');
      setRefreshError('');
      setBranch(event.target.value);
    }}>{branches.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
    {error && <p role="alert">{error}</p>}
    {refreshError && <p role="alert">No se pudieron actualizar los registros: {refreshError}</p>}
    {notice && <p role="status">{notice}</p>}
    {!data ? (branch && !refreshError ? <LoadingSkeleton label="Consultando registros" /> : <p>{branch ? 'Registros no disponibles.' : 'Selecciona una sucursal.'}</p>)
      : <div key={branch}>
        {kind === 'inventory_levels' && <Inventory data={data} busy={busy} insert={insert} rpc={rpc} changeStation={(id, station) => run(() =>
          client.from('products').update({ station }).match({ id, organization_id: org, branch_id: branch }).select('id').single())} />}
        {kind === 'pos_orders' && <PointOfSale data={data} busy={busy} insert={insert} rpc={rpc} />}
        {kind === 'quotes' && <Quotes data={data} busy={busy} insert={insert} rpc={rpc} />}
        {kind === 'sales' && <Sales data={data} busy={busy} rpc={rpc} />}
        {kind === 'cash_registers' && <Cash data={data} busy={busy} insert={insert} rpc={rpc} />}
        {kind === 'work_orders' && <Orders data={data} busy={busy} insert={insert} change={(id, status) => run(() =>
          client.from('work_orders').update({ status }).match({ id, organization_id: org, branch_id: branch }).select('id').single())} />}
      </div>}
  </section>;
}

function Inventory({ data, busy, insert, rpc, changeStation }) {
  return <>
    <RecordForm label="Crear producto" busy={busy} onSave={value => insert('products', {
      name: value.name.trim(), sku: value.sku.trim() || null, price: Number(value.price), cost: Number(value.cost), station: value.station,
    })}>
      <legend>Nuevo producto</legend>
      <Description label="Nombre" name="name" />
      <label>SKU<input name="sku" maxLength={80} /></label>
      <Choice label="Estación de preparación" name="station" options={stations} />
      <Amount label="Costo" name="cost" initial="0" /><Amount label="Precio" name="price" initial="0" />
    </RecordForm>
    <RecordForm label="Guardar movimiento" busy={busy} onSave={value => rpc('lk_move_stock', {
      p_product: value.product, p_kind: value.kind, p_quantity: Number(value.quantity), p_reason: value.reason,
    })}>
      <legend>Movimiento de inventario</legend>
      <Choice label="Producto" name="product" options={data.products} placeholder="Seleccionar producto" required />
      <Choice label="Movimiento" name="kind" options={movementKinds} />
      <Amount label="Cantidad (existencia final si es Ajuste)" name="quantity" step="0.001" />
      <Description label="Motivo" name="reason" />
    </RecordForm>
    <h3>Existencias</h3>
    <div className="lk-cards">{data.products.map(product => <article key={product.id}>
      <strong>{product.name}</strong><p>{product.sku || 'Sin SKU'}</p><p>{product.inventory_levels?.[0]?.quantity ?? 0} disponibles</p>
      <label>Estación<select value={product.station} disabled={busy} onChange={event => changeStation(product.id, event.target.value)}>
        {stations.map(station => <option key={station}>{station}</option>)}
      </select></label>
    </article>)}</div>
    <h3>Últimos movimientos</h3>
    <div className="lk-cards">{data.inventory_movements.map(movement => <article key={movement.id}>
      <strong>{movement.products?.name} · {movement.kind}</strong>
      <p>{movement.quantity} · Existencia posterior {movement.resulting_quantity}</p><p>{movement.reason}</p>
    </article>)}</div>
  </>;
}

function paymentTotal(rows = []) {
  return rows.reduce((total, payment) => total + Math.round(Number(payment.amount) * 100), 0) / 100;
}

function Sales({ data, busy, rpc }) {
  const [product, setProduct] = useState('');
  const cash = data.cash_sessions.filter(session => !session.closed_at)
    .map(session => ({ id: session.id, name: session.cash_registers?.name || 'Caja' }));
  return <>
    <RecordForm label="Guardar venta" busy={busy} onSave={async value => {
      const saved = await rpc('lk_create_sale', {
        p_customer: value.customer || null, p_description: value.description, p_product: product || null,
        p_units: product ? Number(value.units) : null, p_total: product ? null : Number(value.total),
        p_initial: Number(value.initial), p_method: value.method, p_session: value.method === 'Efectivo' ? value.session || null : null,
      });
      if (saved) setProduct('');
      return saved;
    }}>
      <legend>Nueva venta</legend>
      <Choice label="Cliente" name="customer" options={data.customers} placeholder="Consumidor final" />
      <Description />
      <label>Producto<select value={product} onChange={event => setProduct(event.target.value)}>
        <option value="">Venta por concepto</option>
        {data.products.map(row => <option key={row.id} value={row.id}>{row.name} · {row.price}</option>)}
      </select></label>
      {product ? <Amount label="Unidades" name="units" initial="1" step="1" minimum="1" />
        : <Amount label="Total" name="total" />}
      <Amount label="Pago inicial" name="initial" initial="0" />
      <Choice label="Método de pago" name="method" options={paymentMethods} />
      <Choice label="Caja para efectivo" name="session" options={cash} placeholder="Seleccionar caja" />
    </RecordForm>
    <h3>Ventas recientes</h3>
    <div className="lk-cards">{data.sales.map(sale => {
      const paid = paymentTotal(sale.sale_payments);
      const remaining = (Math.round(Number(sale.total) * 100) - Math.round(paid * 100)) / 100;
      const money = amount => new Intl.NumberFormat(undefined, { style: 'currency', currency: sale.currency }).format(amount);
      return <article key={sale.id}>
        <strong>{sale.description || 'Venta registrada'}</strong>
        <p>{money(Number(sale.total))} · {sale.voided_at ? 'Anulada' : remaining <= 0 ? 'Pagada' : paid ? 'Abono parcial' : 'Pendiente'}</p>
        {!sale.voided_at && <p>Saldo: {money(remaining)}</p>}
        {!sale.voided_at && paid===0 && <button disabled={busy} onClick={() => {
          if (window.confirm('¿Anular esta venta?')) rpc('lk_void_sale', { p_sale: sale.id });
        }}>Anular venta</button>}
        {!sale.voided_at && remaining > 0 && <RecordForm label="Guardar abono" busy={busy} onSave={value => rpc('lk_add_sale_payment', {
          p_sale: sale.id, p_amount: Number(value.amount), p_method: value.method,
          p_session: value.method === 'Efectivo' ? value.session || null : null,
        })}>
          <Amount label="Abono" name="amount" minimum="0.01" />
          <Choice label="Método" name="method" options={paymentMethods} />
          <Choice label="Caja para efectivo" name="session" options={cash} placeholder="Seleccionar caja" />
        </RecordForm>}
      </article>;
    })}</div>
  </>;
}

function Cash({ data, busy, insert, rpc }) {
  const open = data.cash_sessions.filter(session => !session.closed_at);
  const available = data.cash_registers.filter(register => !open.some(session => session.register_id === register.id));
  return <>
    <RecordForm label="Crear caja" busy={busy} onSave={value => insert('cash_registers', { name: value.name.trim() })}>
      <Description label="Nombre de la caja" name="name" />
    </RecordForm>
    <RecordForm label="Abrir caja" busy={busy} onSave={value => rpc('lk_open_cash', { p_register: value.register, p_amount: Number(value.amount) })}>
      <Choice label="Caja" name="register" options={available} placeholder="Seleccionar caja" required />
      <Amount label="Base de apertura" name="amount" initial="0" />
    </RecordForm>
    <h3>Turnos recientes</h3>
    <div className="lk-cards">{data.cash_sessions.map(session => {
      const expected = (Math.round(Number(session.opening_amount) * 100) + Math.round(paymentTotal(session.sale_payments) * 100)) / 100;
      return <article key={session.id}>
        <strong>{session.cash_registers?.name || 'Caja'} · {session.closed_at ? 'Cerrada' : 'Abierta'}</strong>
        <p>Efectivo esperado: {expected.toFixed(2)}</p>
        {session.closed_at ? <p>Diferencia: {session.counted_amount === null ? 'Sin arqueo registrado' : (Number(session.counted_amount) - expected).toFixed(2)}</p>
          : <RecordForm label="Cerrar caja" busy={busy} onSave={value => rpc('lk_close_cash', { p_session: session.id, p_amount: Number(value.amount) })}>
            <Amount label="Efectivo contado" name="amount" />
          </RecordForm>}
      </article>;
    })}</div>
  </>;
}

function Orders({ data, busy, insert, change }) {
  return <>
    <RecordForm label="Crear orden" busy={busy} onSave={value => insert('work_orders', {
      description: value.description.trim(), customer_id: value.customer || null,
    })}>
      <Description /><Choice label="Cliente" name="customer" options={data.customers} placeholder="Sin cliente" />
    </RecordForm>
    <h3>Órdenes recientes</h3>
    <div className="lk-cards">{data.work_orders.map(order => <article key={order.id}>
      <strong>{order.description}</strong><p>{order.customers?.name || 'Sin cliente'}</p>
      <label>Estado<select disabled={busy} value={order.status} onChange={event => change(order.id, event.target.value)}>
        {orderStates.map(state => <option key={state}>{state}</option>)}
      </select></label>
    </article>)}</div>
  </>;
}

function Quotes({ data, busy, insert, rpc }) {
  return <>
    <RecordForm label="Guardar cotización" busy={busy} onSave={value => insert('quotes', {
      description: value.description.trim(), customer_id: value.customer || null,
      total: Number(value.total), valid_until: value.valid_until,
    })}>
      <Description />
      <Choice label="Cliente" name="customer" options={data.customers} placeholder="Sin cliente" />
      <Amount label="Total" name="total" minimum="0.01" />
      <label>Vigencia<input type="date" name="valid_until" required /></label>
    </RecordForm>
    <div className="lk-cards">{data.quotes.map(quote => <article key={quote.id}>
      <strong>{quote.description}</strong><p>{quote.customers?.name || 'Sin cliente'}</p>
      <p>{quote.total} · Vigencia {quote.valid_until}</p>
      {quote.sale_id ? <p>Convertida en venta</p>
        : <button disabled={busy} onClick={() => {
          if (window.confirm('¿Convertir esta cotización en venta?')) rpc('lk_convert_quote', { p_quote: quote.id });
        }}>Convertir en venta</button>}
    </article>)}</div>
  </>;
}

function PointOfSale({ data, busy, insert, rpc }) {
  const [channel, setChannel] = useState('Mesa');
  const tables = data.pos_tables.filter(table => !data.pos_orders.some(order => order.table_id === table.id));
  const cash = data.cash_sessions.map(session => ({ id: session.id, name: session.cash_registers?.name || 'Caja' }));

  return <div className="pos-workspace">
    <RecordForm label="Crear mesa" busy={busy} onSave={value => insert('pos_tables', { name: value.name.trim() })}>
      <Description label="Nombre de la mesa" name="name" />
    </RecordForm>
    <RecordForm label="Abrir cuenta" busy={busy} onSave={value => rpc('lk_open_pos_order', {
      p_channel: channel, p_table: channel === 'Mesa' ? value.table : null,
    })}>
      <label>Tipo de cuenta<select value={channel} onChange={event => setChannel(event.target.value)}>
        <option>Mesa</option><option>Para llevar</option><option>Domicilio</option>
      </select></label>
      {channel === 'Mesa' && <Choice label="Mesa" name="table" options={tables} placeholder="Seleccionar mesa libre" required />}
    </RecordForm>
    <h3>Cuentas abiertas y comandas</h3>
    <div className="lk-cards">{data.pos_orders.map(order => {
      const advance = status => rpc('lk_advance_pos_order', { p_order: order.id, p_status: status });
      const lines = order.pos_lines ?? [];
      const total = lines.reduce((sum, line) => sum + Math.round(Number(line.price) * 100) * line.units, 0) / 100;
      return <article key={order.id}>
        <strong>{order.pos_tables?.name || order.channel} · {order.status}</strong>
        {stations.map(station => {
          const group = lines.filter(line => line.station === station);
          if (!group.length) return null;
          const ready = group.every(line => line.ready);
          return <section key={station}>
            <h4>{station}{ready ? ' · Lista' : ''}</h4>
            <ul>{group.map(line => <li key={line.product_id}>{line.units} × {line.products?.name}</li>)}</ul>
            {order.status === 'En preparación' && !ready && <button disabled={busy} onClick={() =>
              rpc('lk_ready_pos_station', { p_order: order.id, p_station: station })}>Marcar {station} lista</button>}
          </section>;
        })}
        <p>Total: {total.toFixed(2)}</p>
        {order.status === 'Abierta' && <>
          <RecordForm label="Actualizar producto" busy={busy} onSave={value => rpc('lk_set_pos_line', {
            p_order: order.id, p_product: value.product, p_units: Number(value.units),
          })}>
            <Choice label="Producto" name="product" options={data.products} placeholder="Seleccionar producto" required />
            <Amount label="Cantidad total (0 para quitar)" name="units" initial="1" step="1" />
          </RecordForm>
          <button disabled={busy || !lines.length} onClick={() => advance('En preparación')}>Enviar a preparar</button>
        </>}
        {order.table_id && tables.length > 0 && <RecordForm label="Trasladar cuenta" busy={busy} onSave={value =>
          rpc('lk_transfer_pos_table', { p_order: order.id, p_table: value.destination })}>
          <Choice label="Mesa de destino" name="destination" options={tables} placeholder="Seleccionar mesa libre" required />
        </RecordForm>}
        {order.status === 'Lista' && <PosPayment order={order.id} total={total} cash={cash} busy={busy} rpc={rpc} />}
        <button disabled={busy} onClick={() => {
          if (window.confirm('¿Cancelar esta cuenta?')) advance('Cancelada');
        }}>Cancelar cuenta</button>
      </article>;
    })}</div>
  </div>;
}

function PosPayment({ order, total, cash, busy, rpc }) {
  const [mixed, setMixed] = useState(false);
  return <RecordForm label="Cobrar y cerrar" busy={busy} onSave={value => {
    const first = { method: value.method, session: value.method === 'Efectivo' ? value.session || null : null };
    if (!mixed) return rpc('lk_checkout_pos', { p_order: order, p_method: first.method, p_session: first.session });
    const amount = Number(value.amount);
    const remaining = (Math.round(total * 100) - Math.round(amount * 100)) / 100;
    return rpc('lk_checkout_pos_split', { p_order: order, p_payments: [
      { ...first, amount },
      { amount: remaining, method: value.secondMethod, session: value.secondMethod === 'Efectivo' ? value.secondSession || null : null },
    ] });
  }}>
    <label><input type="checkbox" checked={mixed} onChange={event => setMixed(event.target.checked)} /> Usar dos métodos de pago</label>
    <Choice label="Método" name="method" options={paymentMethods} />
    <Choice label="Caja para efectivo" name="session" options={cash} placeholder="Seleccionar caja" />
    {mixed && <>
      <Amount label="Importe del primer pago" name="amount" minimum="0.01" />
      <Choice label="Método para el saldo" name="secondMethod" options={paymentMethods} />
      <Choice label="Caja para el saldo en efectivo" name="secondSession" options={cash} placeholder="Seleccionar caja" />
    </>}
  </RecordForm>;
}
