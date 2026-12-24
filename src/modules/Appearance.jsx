import { useEffect, useState } from 'react';
import './appearance.css';
import { useDisplayMode, useResolvedMode, setDisplayMode } from '../theme/EcosystemTheme.jsx';

const options = {
  mode: ['Modo', { system: 'Sistema', light: 'Claro', dark: 'Oscuro' }],
  theme: ['Tema', { graphite: 'Graphite · LUKARIS', emerald: 'Esmeralda', ocean: 'Azul océano', violet: 'Violeta', rose: 'Rosa', slate: 'Pizarra', amber: 'Ámbar', indigo: 'Índigo' }],
  font: ['Tipografía', { inter: 'Inter', system: 'Sistema', serif: 'Serif', mono: 'Monoespaciada' }],
  scale: ['Escala', { compact: 'Compacta', normal: 'Normal', large: 'Grande' }],
  radius: ['Bordes', { normal: 'Normal', soft: 'Suaves', large: 'Redondeados' }],
};
const defaults = { mode: 'system', theme: 'graphite', font: 'inter', scale: 'normal', radius: 'soft' };
const themes = {
  graphite: ['#d5dbe3','#25282d','#08090d','#394452','#e8ebef'],
  emerald: ['#7cd6bd','#19352e','#122b2a','#165d52','#e6f3ef'],
  ocean: ['#8ec6ff','#182e48','#142b45','#245b9b','#e8f1fb'],
  violet: ['#d0adff','#322444','#2b2040','#6941a5','#f0eafb'],
  rose: ['#ffa9cd','#3e2332','#442332','#ad496d','#faeaf0'],
  slate: ['#bacbe2','#293547','#202936','#475569','#edf0f4'],
  amber: ['#ffd090','#422d19','#3b2410','#9a400a','#fdf1e1'],
  indigo: ['#b9b5ff','#2f2b51','#1e1b4b','#4338ca','#ecebfb'],
};
const fonts = { inter: 'Inter, system-ui, sans-serif', system: 'system-ui, sans-serif', serif: 'Georgia, serif', mono: 'ui-monospace, monospace' };

export function useAppearance(userId, client, org) {
  const key = userId ? 'lk-one-appearance:' + userId + ':' + (org || '') : null;
  const [saved, setSaved] = useState(null);
  const mode = useDisplayMode();
  const resolved = useResolvedMode();
  const appearance = { ...(key && saved?.key === key ? saved.value : defaults), mode };

  useEffect(() => {
    if (!key) return;
    let input;
    try { input = JSON.parse(localStorage.getItem(key)); } catch { input = null; }
    const value = { ...defaults };
    for (const [field, [, choices]] of Object.entries(options)) {
      if (Object.hasOwn(choices, input?.[field])) value[field] = input[field];
    }
    setSaved({ key, value });
    let live=true;
    if(client && org) client.from('lk_user_preferences').select('appearance').match({organization_id:org,user_id:userId}).maybeSingle().then(({data,error})=>{
      if(!live||error||!data)return;
      const remote={...defaults};
      for(const [field,[,choices]] of Object.entries(options)) if(Object.hasOwn(choices,data.appearance?.[field])) remote[field]=data.appearance[field];
      setSaved({key,value:remote});
    });
    return()=>{live=false};
  }, [key,client,org,userId]);

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    const [accent, soft, side, lightAccent, lightSoft] = themes[appearance.theme];
    root.dataset.radius = appearance.radius;
    body.style.setProperty('--brand', resolved === 'light' ? lightAccent : accent);
    body.style.setProperty('--soft', resolved === 'light' ? lightSoft : soft);
    body.style.setProperty('--side-bg', resolved === 'light' ? lightSoft : side);
    const active=resolved==='light'?lightAccent:accent;
    const rgb=active.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    const luminance=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
    body.style.setProperty('--on-brand',luminance>.179?'#000':'#fff');
    body.style.fontFamily = fonts[appearance.font];
    body.style.fontSize = { compact: '14px', normal: '15px', large: '17px' }[appearance.scale];
    if (userId && org) {
      try {
        sessionStorage.setItem('lk-ecosystem-theme:' + userId, JSON.stringify({
          mode: resolved,
          radius: appearance.radius,
          '--brand': active,
          '--on-brand': body.style.getPropertyValue('--on-brand'),
          '--soft': body.style.getPropertyValue('--soft'),
          font: body.style.fontFamily,
          scale: body.style.fontSize,
        }));
      } catch { /* Appearance remains active if session storage is disabled. */ }
    }
  }, [appearance.theme, appearance.radius, appearance.font, appearance.scale, resolved, userId, org]);

  return [appearance, async value => {
    setDisplayMode(value.mode);
    setSaved({ key, value });
    try {
      if(!client||!org||!userId)return false;
      const {error}=await client.from('lk_user_preferences').upsert({organization_id:org,user_id:userId,appearance:value},{onConflict:'organization_id,user_id'});
      if(error)return false;
      localStorage.setItem(key,JSON.stringify(value));return true;
    } catch { return false; }
  }];
}

export default function Appearance({ value, save }) {
  const [storageError, setStorageError] = useState(false);
  return <section>
    <h2>Personalización</h2>
    <p>El modo claro u oscuro se comparte en este navegador. Los demás ajustes se guardan para tu cuenta y empresa.</p>
    {Object.entries(options).map(([field, [label, choices]]) => <label key={field}>
      {label}
      <select value={value[field]} onChange={async event => setStorageError(!await save({ ...value, [field]: event.target.value }))}>
        {Object.entries(choices).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>)}
    <button className="btn" onClick={async () => setStorageError(!await save(defaults))}>Restablecer personalización</button>
    {storageError && <p role="alert">Se aplicaron los cambios, pero no se pudo confirmar su guardado.</p>}
  </section>;
}
