import LoadingSkeleton from './LoadingSkeleton';
import React,{useEffect,useId,useRef,useState} from 'react';
const codes='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
const names=new Intl.DisplayNames(['es'],{type:'region'});
const money=new Intl.DisplayNames(['es'],{type:'currency'});
const currencies=[...new Set([...Intl.supportedValuesOf('currency'),'VES','USD'])].sort();
const zones=['UTC',...Intl.supportedValuesOf('timeZone')];
const suggestions={VE:['USD','America/Caracas'],CO:['COP','America/Bogota'],MX:['MXN','America/Mexico_City'],US:['USD','America/New_York'],ES:['EUR','Europe/Madrid'],AR:['ARS','America/Argentina/Buenos_Aires'],BR:['BRL','America/Sao_Paulo'],PE:['PEN','America/Lima'],CL:['CLP','America/Santiago'],EC:['USD','America/Guayaquil'],PA:['USD','America/Panama'],CA:['CAD','America/Toronto'],GB:['GBP','Europe/London'],JP:['JPY','Asia/Tokyo'],CN:['CNY','Asia/Shanghai']};
const original='barbershop:Barbería|hairsalon:Peluquería|beautysalon:Salón de belleza|spa:Spa y centro de bienestar|nails:Uñas y estética|gym:Gimnasio y entrenamiento|restaurant:Restaurante|gastrobar:Gastrobar|bar:Bar y discoteca|cafe:Cafetería|bakery:Panadería y pastelería|fastfood:Comidas rápidas|pizzeria:Pizzería|burger:Hamburguesería|icecream:Heladería|smoothies:Granizados y bebidas|juicebar:Juguería|foodtruck:Food truck|catering:Catering y eventos|delivery:Negocio de domicilios|foodother:Otro establecimiento gastronómico|clothing:Tienda de ropa y moda|minimarket:Minimercado|grocery:Abarrotes y tienda de barrio|convenience_store:Tienda de conveniencia|supermarket:Supermercado|butcher:Carnicería y charcutería|stationery:Papelería y librería|florist:Floristería|electronics:Electrónica y tecnología|retail_general:Comercio minorista|wholesale:Comercio mayorista|ecommerce:Ecommerce|hardware:Ferretería|homedecor:Hogar y decoración|pharmacy:Droguería y farmacia|pets:Mascotas y veterinaria|professional_services:Servicios profesionales|legal:Abogados y asesoría legal|accounting:Contabilidad y consultoría|realestate:Inmobiliaria|workshop:Taller y servicio técnico|carwash:Lavado y mantenimiento de vehículos|construction:Construcción e instalaciones|logistics:Logística y transporte|cleaning:Aseo y mantenimiento|clinic:Consultorio y clínica|dentist:Odontología|psychology:Psicología y terapias|school:Academia y educación|hotel:Hotel y alojamiento|tourism:Turismo y agencia de viajes|digital:Negocio digital y suscripciones|agency:Agencia de marketing y diseño|agriculture:Agricultura y agroindustria|other:Otra actividad'.split('|').map(x=>x.split(':'));
const extra='Maquillaje|Depilación|Masajes|Tatuajes|Cosmetología|Centro de yoga|Pilates|Fisioterapia|Óptica|Laboratorio clínico|Pediatría|Dermatología|Nutrición|Veterinaria|Peluquería canina|Joyería|Zapatería|Licorería|Mueblería|Juguetería|Perfumería|Repuestos|Concesionario|Plazoleta de comidas|Discoteca|Cervecería|Comedor|Pastelería|Cocina oculta|Sushi|Marisquería|Hostal|Resort|Camping|Alquiler de vehículos|Mensajería|Almacenamiento|Transporte de carga|Transporte de pasajeros|Software|Ciberseguridad|Telecomunicaciones|Diseño gráfico|Fotografía|Producción audiovisual|Imprenta|Arquitectura|Ingeniería|Electricidad|Plomería|Carpintería|Jardinería|Seguridad privada|Seguros|Consultoría financiera|Recursos humanos|Universidad|Colegio|Guardería|Academia de idiomas|Escuela de música|Centro deportivo|Cine|Teatro|Parque recreativo|Organización de eventos|Alquiler de salones|Manufactura|Textiles|Metalurgia|Plásticos|Reciclaje|Ganadería|Pesca|Avicultura|Apicultura|Cultivos|Cooperativa|Fundación|Asociación|Administración de propiedades|Marketplace|Importación|Exportación'.split('|').map(x=>['ext_'+x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_'),x]);
const activities=[...original,...extra].sort((a,b)=>a[1].localeCompare(b[1],'es'));
const normalizeSearch = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function SearchableSelect({ label, value, options, onChange }) {
 const id = useId();
 const details = useRef(null);
 const summary = useRef(null);
 const search = useRef(null);
 const [query, setQuery] = useState('');
 const selected = options.find(([key]) => key === value);
 const terms = normalizeSearch(query).split(/\s+/);
 const matches = options.filter(([key, title]) => {
   const searchable = normalizeSearch(key + ' ' + title);
   return terms.every(term => searchable.includes(term));
 });

 function choose(nextValue) {
   onChange(nextValue);
   details.current.open = false;
   summary.current.focus();
 }

 return (
   <details ref={details} className="lk-settings-group" aria-labelledby={id}
     onToggle={() => {
       if (details.current.open) search.current?.focus();
       else setQuery('');
     }}
     onKeyDown={event => {
       if (event.key === 'Escape' && details.current.open) {
         event.stopPropagation();
         details.current.open = false;
         summary.current.focus();
       }
     }}>
     <summary ref={summary}><strong id={id}>{label}</strong><small>{selected?.[1] || value || 'Seleccionar'}</small></summary>
     <div>
       <input ref={search} type="search" aria-label={'Buscar en ' + label}
         placeholder="Buscar por nombre o código" value={query} onChange={event => setQuery(event.target.value)}
         onKeyDown={event => {
           if (event.key === 'Enter') {
             event.preventDefault();
             if (matches.length === 1) choose(matches[0][0]);
           }
         }}/>
       <ul aria-label={'Opciones de ' + label} style={{maxHeight:'14rem', overflowY:'auto', listStyle:'none', padding:0}}>
         {!query && value && <li><button type="button" onClick={() => choose('')}>Quitar selección</button></li>}
         {matches.map(([key, title]) => <li key={key}>
           <button type="button" aria-pressed={key === value} onClick={() => choose(key)}>{title}</button>
         </li>)}
       </ul>
       {matches.length === 0 && <p role="status">No se encontraron opciones.</p>}
     </div>
   </details>
 );
}

export default function CompanyProfile({client,org,name,onNameSaved,onBrandSaved}){
 const [form,setForm]=useState(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let live=true;client.from('organization_settings').select('currency,locale,timezone,business_profile').eq('organization_id',org).maybeSingle().then(({data,error})=>{if(!live)return;if(error){setStatus(error.message);return;}setForm({currency:data?.currency||'USD',locale:data?.locale||'es',timezone:data?.timezone||'UTC',profile:{commercial_name:name,...data?.business_profile}});});return()=>{live=false}},[client,org,name]);
 if(!form)return status ? <p role="status">{status}</p> : <LoadingSkeleton label="Cargando datos de la empresa" />;
 const p=form.profile;
 const field=(key,value)=>setForm(f=>({...f,profile:{...f.profile,[key]:value}}));
 const regional=(key,value)=>setForm(f=>({...f,[key]:value}));
 const input=(key,label,type='text')=><label key={key}>{label}<input type={type} maxLength={250} value={p[key]||''} onChange={e=>field(key,e.target.value)}/></label>;
 const select=(label,value,options,change)=>options.length>15 ? <SearchableSelect label={label} value={value} options={options} onChange={change}/> : <label>{label}<select value={value||''} onChange={e=>change(e.target.value)}><option value="">Seleccionar</option>{value&&!options.some(x=>x[0]===value)&&<option value={value}>{value}</option>}{options.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
 async function save(e){e.preventDefault();setBusy(true);setStatus('');try{const {error}=await client.from('organization_settings').upsert({organization_id:org,currency:form.currency,locale:form.locale,timezone:form.timezone,business_profile:p},{onConflict:'organization_id'});if(error)throw error;onBrandSaved?.({logo:p.brand_logo, color:p.brand_color, cashTitle:p.cash_title, posTitle:p.pos_title});onNameSaved?.(p.commercial_name?.trim() || '');setStatus('Datos guardados correctamente.');}catch(e){setStatus(e.message)}finally{setBusy(false)}}
 return <form onSubmit={save} className="lk-company-settings"><h3>Datos de la empresa</h3><p className="sub">Información esencial del negocio. Amplía las secciones para editar datos adicionales.</p><div className="lk-settings-fields">{input('commercial_name','Nombre comercial')}{select('Actividad principal',p.activity,activities,v=>field('activity',v))}{select('País',p.country,codes.map(c=>[c,names.of(c)]).sort((a,b)=>a[1].localeCompare(b[1],'es')),v=>setForm(f=>({...f,profile:{...f.profile,country:v},...(suggestions[v]?{currency:suggestions[v][0],timezone:suggestions[v][1]}:{})})))}{select('Moneda principal',form.currency,currencies.map(c=>[c,c+' — '+money.of(c)]),v=>regional('currency',v))}{select('Zona horaria',form.timezone,zones.map(z=>[z,z]),v=>regional('timezone',v))}</div><details className="lk-settings-group" name="company-settings-sections"><summary><strong>Identidad de marca</strong><small>Portal, espacio de trabajo y caja</small></summary><div className="lk-settings-fields"><label>URL HTTPS del logo<input type="url" pattern="https://.+" maxLength={250} value={p.brand_logo || ''} onChange={e=>field('brand_logo',e.target.value)}/></label><label>Color de marca<input type="color" value={p.brand_color || '#1763a6'} onChange={e=>field('brand_color',e.target.value)}/></label><button type="button" onClick={()=>{field('brand_logo','');field('brand_color','')}}>Restablecer logo y color</button>{input('cash_title','Nombre de Caja')}{input('pos_title','Nombre del punto de venta')}</div></details><details className="lk-settings-group" name="company-settings-sections"><summary><strong>Identidad fiscal</strong><small>Razón social e identificación fiscal</small></summary><div className="lk-settings-fields">{input('legal_name','Razón social')}{input('tax_id','Identificación fiscal')}</div></details><details className="lk-settings-group" name="company-settings-sections"><summary><strong>Organización y actividad</strong><small>Actividades secundarias, tamaño y estructura</small></summary><div className="lk-settings-fields">{input('secondary_activities','Actividades secundarias o personalizadas')}{input('size','Tamaño empresarial')}{input('employee_count','Cantidad de empleados','number')}{select('Estructura empresarial',p.structure,[['single','Empresa individual'],['group','Grupo empresarial'],['both','Ambas']],v=>field('structure',v))}</div></details><details className="lk-settings-group" name="company-settings-sections"><summary><strong>Contacto</strong><small>Teléfono, WhatsApp, correo y redes</small></summary><div className="lk-settings-fields">{input('phone','Teléfono','tel')}{input('whatsapp','WhatsApp','tel')}{input('email','Correo','email')}{input('website','Página web','url')}{input('social','Redes sociales')}</div></details><details className="lk-settings-group" name="company-settings-sections"><summary><strong>Dirección</strong><small>Ciudad, región y dirección postal</small></summary><div className="lk-settings-fields">{input('region','Departamento o estado')}{input('city','Ciudad')}{input('address','Dirección')}{input('postal_code','Código postal')}</div></details><details className="lk-settings-group" name="company-settings-sections"><summary><strong>Preferencias regionales</strong><small>Moneda secundaria, idioma y formatos</small></summary><div className="lk-settings-fields">{select('Moneda secundaria',p.secondary_currency,currencies.map(c=>[c,c+' — '+money.of(c)]),v=>field('secondary_currency',v))}{select('Idioma',form.locale,[['es','Español'],['en','English'],['pt','Português'],['fr','Français']],v=>regional('locale',v))}{select('Formato de hora',p.hour_format,[['24h','24 horas'],['12h','12 horas']],v=>field('hour_format',v))}{select('Formato de fecha',p.date_format,[['DMY','DD/MM/AAAA'],['MDY','MM/DD/AAAA'],['YMD','AAAA-MM-DD'],['auto','Automático']],v=>field('date_format',v))}</div></details><p>Venezuela: USD sugerido; VES disponible. Cambiar moneda no convierte importes históricos.</p><button className="btn primary" disabled={busy}>Guardar datos</button><p role="status">{status}</p></form>
}
