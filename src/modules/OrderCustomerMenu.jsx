import React, { useState } from 'react';

export const orderModes = {
  restaurant: { label: 'Restaurante', noun: 'Carta del restaurante', icon: '🍽️' },
  bar: { label: 'Bar', noun: 'Carta del bar', icon: '🍹' },
  nightclub: { label: 'Discoteca', noun: 'Carta de la discoteca', icon: '♫' },
  food_court: { label: 'Plazoleta', noun: 'Restaurantes de la plazoleta', icon: '▦' },
  stall: { label: 'Local en plazoleta', noun: 'Menú del local', icon: '🍴' },
};

export default function OrderCustomerMenu({ data, cart, setCart, draft, busy, message, format, submit, clearDraft }) {
  const [merchant, setMerchant] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [review, setReview] = useState(false);
  const directory = data.product === 'order' && data.mode === 'food_court' && !data.menu_merchant;
  const shops = [...new Set(data.items.map(item => item.merchant))];
  const selected = shops.includes(merchant) ? merchant : '';
  const matches = value => value.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es'));
  const menuItems = data.items.filter(item => !directory || item.merchant === selected);
  const categories = [...new Set(menuItems.map(item => item.category).filter(Boolean))];
  const displayedItems = menuItems.filter(item => (!category || item.category === category) &&
    matches([item.name, item.description, item.category].filter(Boolean).join(' ')));
  const lines = Object.entries(cart).map(([id, qty]) => ({ id, qty, item: data.items.find(product => product.id === id) }));
  const invalid = lines.some(line => !line.item || line.item.available === false);
  const count = lines.reduce((sum, line) => sum + line.qty, 0);
  const total = lines.reduce((sum, line) => sum + (line.item?.cents ?? 0) * line.qty, 0);
  const locked = busy || Boolean(draft);
  const mode = orderModes[data.mode] ?? orderModes.restaurant;
  const inCart = review || Boolean(draft);

  function quantity(id, delta) {
    setCart(current => {
      const next = { ...current };
      const qty = Math.min(20, Math.max(0, (current[id] ?? 0) + delta));
      if (qty) next[id] = qty;
      else delete next[id];
      return next;
    });
  }

  function choose(value) {
    setMerchant(value);
    setSearch('');
    setCategory('');
    setReview(false);
  }

  return <div className="lk-menu" style={{ '--order-brand-accent': data.accent }}>
    <section className="lk-menu-hero">
      <div className="lk-menu-emblem" aria-hidden="true">{data.product === 'commerce' ? '▣' : mode.icon}</div>
      <div><p className="lk-menu-context">{data.location}</p>
        <h2>{data.name}</h2>
        {data.logo_url && <img src={data.logo_url} alt="" width="56" height="56" referrerPolicy="no-referrer" />}<p>{data.product === 'commerce' ? 'Catálogo de la tienda' : mode.noun}</p>{data.welcome && <p className="lk-menu-welcome">{data.welcome}</p>}</div>
    </section>

    {inCart ? <section className="lk-order-card lk-cart-panel">
      <div className="lk-menu-heading"><h3>Tu pedido</h3>
        {!draft && <button className="btn" type="button" onClick={() => setReview(false)}>Seguir viendo el menú</button>}</div>
      {!lines.length && <p>Tu carrito está vacío.</p>}
      {lines.map(({ item, id, qty }) => <article className="lk-cart-line" key={id}>
        <div><strong>{item?.name ?? 'Producto que ya no está disponible'}</strong><p>{item?.merchant}{item?.available === false ? ' · Agotado' : ''} · {qty} {qty === 1 ? 'unidad' : 'unidades'}</p></div>
        {item && <strong>{format(data.currency, item.cents * qty)}</strong>}
        {!locked && <button className="btn" type="button" aria-label={'Quitar ' + (item?.name ?? 'producto sin disponibilidad')}
          onClick={() => quantity(id, -qty)}>Quitar</button>}
      </article>)}
      <div className="lk-menu-heading"><strong>Total {format(data.currency, total)}</strong>
        <button className="btn primary" type="button" disabled={busy || !count || (invalid && !draft)} onClick={submit}>
          {busy ? 'Enviando…' : draft ? 'Reintentar el mismo pedido' : 'Enviar pedido'}
        </button></div>
      {invalid && !draft && <p role="status">Quita los productos sin disponibilidad para enviar tu pedido.</p>}
      {draft && !busy && <button className="btn" type="button" onClick={() => { clearDraft(); setReview(false); }}>Vaciar carrito</button>}
      {message && <p role="status">{message}</p>}
    </section> : directory && !selected ? <section>
      <div className="lk-menu-heading"><h3>Elige un restaurante</h3>
        {shops.length > 4 && <label>Buscar restaurante <input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>}</div>
      {!shops.length && <p>No hay restaurantes con productos disponibles.</p>}
      <div className="lk-menu-directory">
        {shops.filter(matches).map(shop => {
          const items = data.items.filter(item => item.merchant === shop);
          const lowest = Math.min(...items.map(item => item.cents));
          return <button className="lk-menu-shop" key={shop} type="button" onClick={() => choose(shop)}>
            <span className="lk-menu-shop-icon" aria-hidden="true">🍽️</span><strong>{shop}</strong>
            <small>{items.length} {items.length === 1 ? 'producto' : 'productos'} · Desde {format(data.currency, lowest)}</small>
            <span className="lk-menu-shop-link">Ver menú <span aria-hidden="true">→</span></span>
          </button>;
        })}
      </div>
      {shops.length > 0 && !shops.some(matches) && <p>No encontramos restaurantes con ese nombre.</p>}
    </section> : <section>
      <div className="lk-menu-heading">
        <div>{directory && <button className="btn" type="button" onClick={() => choose('')}>← Todos los restaurantes</button>}
          <h3>{selected || data.menu_merchant || (data.product === 'commerce' ? 'Productos' : 'Menú')}</h3></div>
        {data.items.length > 4 && <label>Buscar producto <input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>}
      </div>
      {categories.length > 0 && <nav className="lk-order-tabs" aria-label="Categorías del menú">
        <button type="button" aria-pressed={!category} onClick={() => setCategory('')}>Todas</button>
        {categories.map(name => <button type="button" key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>)}
      </nav>}
      {!displayedItems.length && <p>{search ? 'No encontramos productos con ese nombre.' : 'No hay productos disponibles por ahora.'}</p>}
      <div className="lk-menu-products">{displayedItems.map(item => <article className="lk-order-card lk-menu-product" key={item.id}>
        <div><h4>{item.name}</h4>{item.description && <p>{item.description}</p>}<p>{format(data.currency, item.cents)}</p></div>
        {item.available === false ? <span className="lk-table-status">Agotado</span> : cart[item.id] ? <div className="lk-menu-counter" aria-label={'Cantidad de ' + item.name}>
          <button className="btn" type="button" aria-label={'Restar ' + item.name} onClick={() => quantity(item.id, -1)}>−</button>
          <strong aria-live="polite">{cart[item.id]}</strong>
          <button className="btn" type="button" aria-label={'Sumar ' + item.name} disabled={cart[item.id] >= 20} onClick={() => quantity(item.id, 1)}>+</button>
        </div> : <button className="btn primary" type="button" aria-label={'Agregar ' + item.name} onClick={() => quantity(item.id, 1)}>Agregar</button>}
      </article>)}</div>
    </section>}
    {!inCart && count > 0 && <div className="lk-cart-bar">
      <span>{count} {count === 1 ? 'producto' : 'productos'} · <strong>{format(data.currency, total)}</strong></span>
      <button className="btn primary" type="button" onClick={() => setReview(true)}>Ver pedido</button>
    </div>}
  </div>;
}
