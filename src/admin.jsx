import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { client, configError } from './staging-client';
import ThemeSelector from './theme/EcosystemTheme';
import './admin.css';
import AdminOverview from './AdminOverview';

const pageSize = 20;
const products = { one: 'LK ONE', pos: 'LK POS', order: 'LK ORDER', loyalty: 'LK LOYALTY', commerce: 'LK COMMERCE' };
const states = { active: 'Activo', trial: 'En prueba', past_due: 'Pago vencido', expired: 'Vencido' };
const date = new Intl.DateTimeFormat('es', { dateStyle: 'medium' });
const formatDate = value => date.format(new Date(value));

function SignIn() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  async function signIn(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setMessage('');
    try {
      const { error } = await client.auth.signInWithPassword({
        email: fields.get('email').trim(),
        password: fields.get('password')
      });
      if (error) setMessage('No se pudo iniciar sesión. Revisa tus credenciales.');
    } catch {
      setMessage('No se pudo conectar. Intenta de nuevo.');
    } finally {
      setPending(false);
    }
  }

  return <form className="admin-card admin-login" onSubmit={signIn}>
    <h2>Iniciar sesión</h2>
    <label>Correo <input name="email" type="email" autoComplete="username" required /></label>
    <label>Contraseña <input name="password" type="password" autoComplete="current-password" required /></label>
    <button disabled={pending}>{pending ? 'Ingresando…' : 'Ingresar'}</button>
    {message && <p role="alert">{message}</p>}
  </form>;
}

function Business({ business }) {
  return <article className="admin-card">
    <h3>{business.name}</h3>
    <p className="admin-muted">Alta el {formatDate(business.created_at)}</p>
    <div className="admin-columns">
      <section>
        <h4>Planes solicitados</h4>
        {business.requests.length === 0 ? <p>Sin solicitudes</p> : <ul>{business.requests.map(request =>
          <li key={request.product}>
            <strong>{products[request.product]}</strong> · {request.plan} · {request.billing_period === 'annual' ? 'Anual' : 'Mensual'}
            <small>Actualizado el {formatDate(request.updated_at)}</small>
          </li>
        )}</ul>}
      </section>
      <section>
        <h4>Accesos por producto</h4>
        {business.entitlements.length === 0 ? <p>Sin accesos registrados</p> : <ul>{business.entitlements.map(access => {
          const now = Date.now();
          const scheduled = new Date(access.starts_at).getTime() > now;
          const expired = access.ends_at && new Date(access.ends_at).getTime() <= now;
          const enabledState = access.state === 'active' || access.state === 'trial';
          return <li key={access.product}>
            <strong>{products[access.product]}</strong> · {enabledState && expired ? states.expired : enabledState && scheduled ? 'Programado' : states[access.state]}
            {scheduled && <small>Desde el {formatDate(access.starts_at)}</small>}
            {access.ends_at && <small>Hasta el {formatDate(access.ends_at)}</small>}
          </li>;
        })}</ul>}
      </section>
    </div>
  </article>;
}

function Directory({ token }) {
  const [query, setQuery] = useState({ name: '', offset: 0 });
  const [result, setResult] = useState(null);

  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const { data, error } = await client.rpc('list_platform_businesses', {
          search_name: query.name, start_at: query.offset
        });
        if (current) setResult({ query, token, rows: data, error: error?.code ?? (error ? 'unknown' : null) });
      } catch {
        if (current) setResult({ query, token, rows: null, error: 'unknown' });
      }
    }
    load();
    return () => { current = false; };
  }, [query, token]);

  const loaded = result?.query === query && result?.token === token;
  if (loaded && result.error === '42501') return <p role="alert">Esta cuenta no tiene acceso a Lukaris Admin.</p>;

  return <section aria-labelledby="directory-title">
    <h2 id="directory-title">Empresas</h2>
    <form className="admin-actions" role="search" onSubmit={event => {
      event.preventDefault();
      const name = new FormData(event.currentTarget).get('business').trim();
      setQuery({ name, offset: 0 });
    }}>
      <label>Nombre de la empresa <input name="business" type="search" maxLength={160} /></label>
      <button>Buscar</button>
      <button type="button" className="admin-secondary" onClick={() => setQuery({ ...query })}>Actualizar</button>
    </form>
    {!loaded && <p role="status">Cargando empresas…</p>}
    {loaded && result.error && <p role="alert">No se pudo cargar el directorio. Usa Actualizar para volver a intentar.</p>}
    {loaded && result.rows && <>
      {result.rows.length === 0 && <p role="status">No hay empresas para esta búsqueda.</p>}
      <div className="admin-results">{result.rows.slice(0, pageSize).map(business => <Business key={business.id} business={business} />)}</div>
      <nav aria-label="Páginas de empresas" className="admin-actions">
        {query.offset > 0 && <button type="button" onClick={() => setQuery({ ...query, offset: query.offset - pageSize })}>Anterior</button>}
        {result.rows.length > pageSize && <button type="button" onClick={() => setQuery({ ...query, offset: query.offset + pageSize })}>Siguiente</button>}
      </nav>
    </>}
  </section>;
}

function InstallApp() {
  const [installEvent, setInstallEvent] = useState(null);
  const [installed, setInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
  );

  useEffect(() => {
    const captureInstall = event => {
      event.preventDefault();
      setInstallEvent(event);
    };
    const finishInstall = () => {
      setInstallEvent(null);
      setInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', captureInstall);
    window.addEventListener('appinstalled', finishInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', captureInstall);
      window.removeEventListener('appinstalled', finishInstall);
    };
  }, []);

  if (installed) return null;
  if (installEvent) return <button type="button" className="admin-secondary" onClick={async () => {
    setInstallEvent(null);
    try {
      const { outcome } = await installEvent.prompt();
      if (outcome === 'accepted') setInstalled(true);
    } catch {
      // The browser's manual installation instructions remain available.
    }
  }}>Instalar app</button>;

  return <details className="admin-install">
    <summary>Instalar app</summary>
    <div className="admin-card">
      <p><strong>iPhone:</strong> abre la página en Safari y elige <b>Compartir</b> → <b>Añadir a pantalla de inicio</b>.</p>
      <p><strong>Android o computador:</strong> busca <b>Instalar app</b> o <b>Añadir a pantalla de inicio</b> en el menú del navegador.</p>
    </div>
  </details>;
}

function Workspace({ token }) {
  const [page, setPage] = useState('overview');
  return <>
    <nav className="admin-actions" aria-label="Lukaris Admin">
      <button type="button" aria-pressed={page === 'overview'} onClick={() => setPage('overview')}>Resumen</button>
      <button type="button" aria-pressed={page === 'businesses'} onClick={() => setPage('businesses')}>Empresas</button>
    </nav>
    {page === 'overview' ? <AdminOverview token={token} products={products} /> : <Directory token={token} />}
  </>;
}

function Admin() {
  const [session, setSession] = useState(undefined);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!client) return;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => subscription.unsubscribe();
  }, []);

  async function signOut() {
    setMessage('');
    try {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) setMessage('No se pudo cerrar sesión. Intenta de nuevo.');
    } catch {
      setMessage('No se pudo cerrar sesión. Intenta de nuevo.');
    }
  }

  return <main className="admin">
    <header className="admin-header">
      <img src="/lk-logo.png" alt="" width="48" height="48" />
      <h1>Lukaris Admin</h1>
      <div className="admin-actions">
        <ThemeSelector />
        <InstallApp />
        {session && <button type="button" className="admin-secondary" onClick={signOut}>Cerrar sesión</button>}
      </div>
    </header>
    {message && <p role="alert">{message}</p>}
    {configError && <p role="alert">{configError}</p>}
    {client && session === undefined && <p role="status">Validando sesión…</p>}
    {client && session === null && <SignIn />}
    {session && <Workspace key={session.user.id} token={session.access_token} />}
  </main>;
}

createRoot(document.getElementById('root')).render(<Admin />);
