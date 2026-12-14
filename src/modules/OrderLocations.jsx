import React, { useEffect, useState } from 'react';

function LocationQR({ location, product }) {
  const link = new URL('/' + product + '/?pedido=' + location.id, window.location.origin).href;
  const [qr, setQr] = useState({ image: '', error: false });
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;
    import('qrcode').then(({ default: encoder }) => encoder.toDataURL(link, { width: 512, margin: 4 }))
      .then(image => { if (active) setQr({ image, error: false }); })
      .catch(() => { if (active) setQr({ image: '', error: true }); });
    return () => { active = false; };
  }, [link]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setFeedback('Enlace copiado.');
    } catch {
      setFeedback('Selecciona el enlace para copiarlo.');
    }
  }

  return <section className="lk-table-qr" aria-label={'QR de ' + location.name}>
    {qr.image ? <img src={qr.image} alt={'QR de ' + location.name} width="168" height="168" />
      : <p role="status">{qr.error ? 'La imagen no se pudo generar. El enlace sigue disponible.' : 'Generando QR…'}</p>}
    <label>Enlace del menú <input readOnly value={link} onFocus={event => event.currentTarget.select()} /></label>
    <div className="lk-order-actions">
      <a className="btn primary" href={link} target="_blank" rel="noreferrer">Abrir menú</a>
      <button className="btn" type="button" onClick={copyLink}>Copiar enlace</button>
      {qr.image && <a className="btn" href={qr.image} download={'LK-' + location.name.replace(/[^\p{L}\p{N}]+/gu, '-') + '.png'}>Descargar QR</a>}
    </div>
    {feedback && <p role="status">{feedback}</p>}
  </section>;
}

export default function OrderLocations({ locations, activity, product, mode, busy, change, viewOrders, qrMerchants = [] }) {
  const [selected, setSelected] = useState('');
  const [editing, setEditing] = useState(false);
  const location = locations.find(item => item.id === selected);
  const order = product === 'order';
  const nightlife = ['bar', 'nightclub'].includes(mode);
  const locationTitle = nightlife ? 'Mapa de mesas y zonas' : 'Mapa de mesas';
  const ordered = locations.slice().sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  const status = item => !item.active ? 'Pausada' : activity[item.id] > 0 ? 'Con pedidos abiertos' : 'Disponible';

  function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get('name') ?? '').trim();
    if (!name) return;
    change('location', { p_location: editing ? location.id : null, p_name: name, p_active: editing ? location.active : true }, () => {
      setEditing(false);
      form.reset();
    });
  }

  return <section className="lk-location-workspace" aria-labelledby="lk-location-title">
    <div className="lk-order-section-heading">
      <div><h3 id="lk-location-title">{order ? locationTitle : 'Enlaces de la tienda'}</h3>
        <p className="lk-muted">{order ? 'Selecciona una mesa para ver su QR o sus pedidos.' : 'Selecciona un enlace para compartir el catálogo.'}</p></div>
      <form className="lk-order-form" key={editing ? location?.id : 'create'} onSubmit={save}>
        <label>{editing ? 'Editar nombre' : order ? nightlife ? 'Nombre de la mesa o zona' : 'Nombre de la mesa' : 'Nombre del enlace'}
          <input name="name" required maxLength={80} defaultValue={editing ? location?.name : ''} />
        </label>
        <button className="btn primary" disabled={busy}>{editing ? 'Guardar nombre' : order ? 'Crear mesa' : 'Crear enlace'}</button>
        {editing && <button className="btn" type="button" onClick={() => setEditing(false)}>Cancelar</button>}
      </form>
    </div>
    {!ordered.length && <p>{order ? 'Todavía no hay mesas.' : 'Todavía no hay enlaces.'}</p>}
    <div className="lk-table-grid" aria-label={order ? 'Mesas disponibles para selección' : 'Enlaces disponibles para selección'}>
      {ordered.map(item => <button className="lk-table-tile" key={item.id} type="button" aria-pressed={selected === item.id}
        onClick={() => { setSelected(item.id); setEditing(false); }}>
        <span className="lk-table-symbol" aria-hidden="true">{order ? '▦' : '↗'}</span>
        <strong>{item.name}</strong>
        <span className="lk-table-status" data-state={!item.active ? 'paused' : activity[item.id] > 0 ? 'busy' : 'free'}>{status(item)}</span>
        {order && activity[item.id] > 0 && <small>{activity[item.id]} {activity[item.id] === 1 ? 'pedido abierto' : 'pedidos abiertos'}</small>}
      </button>)}
    </div>
    {location && <article className="lk-order-card lk-table-detail">
      <header><div><h3>{location.name}</h3><p>{status(location)}</p></div>
        <div className="lk-order-actions">
          {order && <button className="btn" type="button" onClick={() => viewOrders(location.id)}>Ver pedidos</button>}
          <button className="btn" type="button" onClick={() => setEditing(true)}>Editar nombre</button>
          <button className="btn" type="button" disabled={busy} onClick={() => change('location', {
            p_location: location.id, p_name: location.name, p_active: !location.active,
          })}>{location.active ? order ? 'Pausar mesa' : 'Pausar enlace' : order ? 'Activar mesa' : 'Activar enlace'}</button>
        </div>
      </header>
      {qrMerchants.length > 0 && <label className="lk-qr-scope">Menú que abre este QR
        <select value={location.menu_merchant ?? ''} disabled={busy} onChange={event => change('location_scope', {
          p_location: location.id, p_merchant: event.target.value || null,
        })}>
          <option value="">Toda la plazoleta</option>
          {qrMerchants.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>}
      {location.active ? <LocationQR key={location.id} location={location} product={product} />
        : <p>Activa esta ubicación para volver a aceptar pedidos con el mismo QR.</p>}
    </article>}
  </section>;
}
