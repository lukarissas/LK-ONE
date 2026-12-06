import React, { useState } from 'react';

export function OrderBrand({ brand, busy, change }) {
  return <section className="lk-order-card">
    <h3>Marca, caja y comprobantes</h3>
    <form className="lk-order-form" onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      change('brand_full', {
        p_name: fields.get('name'), p_welcome: fields.get('welcome'), p_accent: fields.get('accent'),
        p_logo: fields.get('logo'), p_checkout: fields.get('checkout'), p_footer: fields.get('footer'),
      });
    }}>
      <label>Nombre visible <input name="name" maxLength={100} required defaultValue={brand.name} /></label>
      <label>Mensaje de bienvenida <input name="welcome" maxLength={240} defaultValue={brand.welcome} /></label>
      <label>Color de la carta <input name="accent" type="color" defaultValue={brand.accent} /></label>
      <label>URL HTTPS del logo <input name="logo" type="url" pattern="https://.+" maxLength={500} defaultValue={brand.logo_url} /></label>
      <label>Nombre de la caja <input name="checkout" maxLength={60} defaultValue={brand.checkout_title} /></label>
      <label>Pie del comprobante <textarea name="footer" maxLength={240} defaultValue={brand.receipt_footer} /></label>
      <button className="btn primary" disabled={busy}>Guardar presentación</button>
    </form>
  </section>;
}

export function CatalogDetails({ item, busy, change }) {
  return <details><summary>Descripción y categoría</summary>
    <form className="lk-order-form" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      change('catalog_details', { p_item: item.id, p_category: data.get('category'), p_description: data.get('description') });
    }}>
      <label>Categoría <input name="category" maxLength={60} defaultValue={item.category} /></label>
      <label>Descripción <textarea name="description" maxLength={240} defaultValue={item.description} /></label>
      <button className="btn" disabled={busy}>Guardar detalles</button>
    </form>
  </details>;
}

function StockAdjustment({ item, busy, change }) {
  const [action, setAction] = useState(item.stock == null ? 'set' : 'add');
  function adjust(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const qty = Number(data.get('quantity'));
    const next = action === 'unlimited' ? null : action === 'set' ? qty
      : item.stock + (action === 'add' ? qty : -qty);
    change('stock', { p_item: item.id, p_previous: item.stock, p_stock: next, p_reason: data.get('reason') }, () => form.reset());
  }
  return <details>
    <summary>Ajustar existencias</summary>
    <form className="lk-order-form" onSubmit={adjust}>
      <label>Operación <select value={action} onChange={event => setAction(event.target.value)}>
        {item.stock != null && <><option value="add">Agregar unidades</option><option value="remove">Retirar unidades</option></>}
        <option value="set">Fijar existencia</option><option value="unlimited">Sin límite</option>
      </select></label>
      {action !== 'unlimited' && <label>Cantidad <input type="number" name="quantity" min={action === 'set' ? 0 : 1}
        max={action === 'remove' ? item.stock : action === 'add' ? 1000000 - item.stock : 1000000} step="1" required /></label>}
      <label>Motivo <input name="reason" placeholder="Ej. reposición o merma" maxLength={120} required /></label>
      <button className="btn primary" disabled={busy}>Guardar ajuste</button>
    </form>
  </details>;
}

const stockText = value => value == null ? 'Sin límite' : value + (value === 1 ? ' unidad' : ' unidades');

export function OrderInventory({ items, movements, busy, change }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const shown = items.filter(item => (item.name + ' ' + item.merchant).toLocaleLowerCase('es')
    .includes(query.trim().toLocaleLowerCase('es')) && (filter === 'all' || (filter === 'empty' ? item.stock === 0 : item.stock != null)));
  return <section>
    <div className="lk-order-section-heading"><h3>Inventario del negocio</h3></div>
    <div className="lk-order-filters">
      <label>Buscar producto o local <input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <label>Existencias <select value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">Todos los productos</option><option value="tracked">Con stock controlado</option><option value="empty">Agotados</option>
      </select></label>
    </div>
    {!shown.length && <p>No hay productos con ese filtro.</p>}
    <div className="lk-order-grid">{shown.map(item => <article className="lk-order-card" key={item.id}>
      <h4>{item.name}</h4><p>{item.merchant} · {stockText(item.stock)}{item.active ? '' : ' · Pausado'}</p>
      <StockAdjustment key={item.stock == null ? 'unlimited' : 'tracked'} item={item} busy={busy} change={change} />
    </article>)}</div>
    <details><summary>Movimientos de inventario</summary>
      {movements.length ? <ul className="lk-stock-log">{movements.map(entry => <li key={entry.id}>
        <strong>{entry.name}</strong> · {stockText(entry.previous_stock)} → {stockText(entry.next_stock)} · {entry.reason}
        <small>{new Date(entry.created_at).toLocaleString('es')}</small>
      </li>)}</ul> : <p>Todavía no hay movimientos.</p>}
    </details>
  </section>;
}
