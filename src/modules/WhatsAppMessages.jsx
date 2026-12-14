import LoadingSkeleton from './LoadingSkeleton';
import { useEffect, useState } from 'react';

export default function WhatsAppMessages({ client, org, templates = false }) {
  const [branches, setBranches] = useState([]);
  const [branch, setBranch] = useState('');
  const [kind, setKind] = useState('customers');
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState([]);
  const [recipient, setRecipient] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [country, setCountry] = useState('');

  useEffect(() => {
    let active = true;
    client.from('branches').select('id,name').eq('organization_id', org).order('name').then(({ data, error }) => {
      if (!active) return;
      if (error) { setError(error.message); setLoading(false); return; }
      setBranches(data);
      setBranch(data[0]?.id ?? '');
      if (!data.length) setLoading(false);
    });
    return () => { active = false; };
  }, [client, org]);

  useEffect(() => {
    if (!branch) return;
    let active = true;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(async () => {
      let query = client.from(kind).select('id,name,phone')
        .match({ organization_id: org, branch_id: branch }).order('name').limit(50);
      const term = search.trim().replace(/[%_\\]/g, ' ').trim();
      if (term) query = query.ilike('name', '%' + term + '%');
      const { data, error } = await query;
      if (!active) return;
      setPeople(data ?? []);
      setError(error?.message ?? '');
      setLoading(false);
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [client, org, branch, kind, search]);

  function clearRecipient() {
    setRecipient('');
    setPhone('');
  }

  const raw = phone.trim();
  const digits = raw.replace(/[^0-9]/g, '');
  const prefix = country.replace(/[^0-9]/g, '');
  const international = raw.startsWith('+') ? digits
    : raw.startsWith('00') ? digits.slice(2)
    : prefix ? prefix + digits : '';
  const valid = /^[+0-9().\s-]+$/.test(raw) && /^[1-9][0-9]{6,14}$/.test(international);
  const link = valid && message.trim()
    ? 'https://wa.me/' + international + '?text=' + encodeURIComponent(message.trim())
    : null;

  return <section>
    {loading && !error && <LoadingSkeleton label="Consultando destinatarios" />}
    <h2>{templates ? 'Automatizaciones' : 'Mensajes WhatsApp'}</h2>
    {templates && <label>Plantilla<select defaultValue="" onChange={event => {
      if (event.target.value) setMessage(event.target.value);
    }}>
      <option value="">Elegir plantilla</option>
      <option value="Hola, te recordamos tu próxima cita. ¿Puedes confirmar tu asistencia?">Recordatorio de cita</option>
      <option value="Hola, queremos saber cómo te fue con tu servicio. ¿Cómo podemos ayudarte?">Seguimiento de servicio</option>
      <option value="Hola, gracias por contactarnos. ¿En qué podemos ayudarte?">Bienvenida</option>
    </select></label>}
    <p>El mensaje se abre listo para revisar. Confirma el envío desde la cuenta de WhatsApp o WhatsApp Business que tengas abierta. Para usar el número de la empresa, abre su cuenta de WhatsApp Business.</p>
    <label>Sucursal<select value={branch} onChange={event => { clearRecipient(); setPeople([]); setBranch(event.target.value); }}>
      {branches.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
    </select></label>
    <label>Enviar a<select value={kind} onChange={event => { clearRecipient(); setPeople([]); setSearch(''); setKind(event.target.value); }}>
      <option value="customers">Cliente</option>
      <option value="employees">Empleado</option>
    </select></label>
    <label>Buscar por nombre<input type="search" value={search} maxLength={100} onChange={event => { clearRecipient(); setPeople([]); setSearch(event.target.value); }} /></label>
    <label>Destinatario<select value={recipient} disabled={loading} onChange={event => {
      setRecipient(event.target.value);
      setPhone(people.find(row => row.id === event.target.value)?.phone ?? '');
    }}>
      <option value="">Seleccionar persona o escribir número</option>
      {people.map(row => <option key={row.id} value={row.id}>{row.name}{row.phone ? ' · ' + row.phone : ' · Sin teléfono'}</option>)}
    </select></label>
    {error && <p role="alert">{error}</p>}
    <label>Número de WhatsApp<input type="tel" value={phone} maxLength={40} placeholder="+57 300 123 4567" onChange={event => setPhone(event.target.value)} /></label>
    {!raw.startsWith('+') && !raw.startsWith('00') && <label>Código de país para números locales<input inputMode="numeric" value={country} maxLength={3}
      placeholder="57" onChange={event => setCountry(event.target.value.replace(/[^0-9]/g, ''))} /></label>}
    <label>Mensaje<textarea rows={5} maxLength={2000} value={message} onChange={event => setMessage(event.target.value)} /></label>
    {link ? <a className="btn primary" href={link} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
      : <button className="btn primary" disabled>Abrir WhatsApp</button>}
  </section>;
}
