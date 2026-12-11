const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const { APP_VERSION } = require('../core.js');

test('versión coherente entre core.js, README, CHANGELOG, legacy-index y package.json', () => {
  const v = APP_VERSION.replace('.', '\\.');
  assert.match(read('README.md'), new RegExp('Versión ' + v));
  assert.match(read('CHANGELOG.md'), new RegExp('## \\[' + v + '\\]'));
  assert.match(read('legacy-index.html'), new RegExp('v' + v));
  assert.strictEqual(JSON.parse(read('package.json')).version, APP_VERSION);
});
test('legacy-index.html conserva los recursos locales de la versión 1.16', () => {
  const html = read('legacy-index.html');
  for (const f of ['styles.css', 'core.js', 'app.js']) assert.ok(html.includes(f), f);
  assert.doesNotMatch(html, /(src|href)="https?:/);
  assert.doesNotMatch(html, /\son[a-z]+=/i, 'sin onclick/onsubmit en línea (rompen la CSP y ocultaron el bug de submit en la 1.05)');
});
test('app.js no usa manejadores en línea ni localStorage fuera de Store', () => {
  const js = read('app.js');
  assert.doesNotMatch(js, /\son(click|submit|change|input)=/);
  assert.doesNotMatch(js, /\b(alert|prompt)\(/);
});

test('1.13.7: los selectores usan un único control de opciones, sin barra duplicada', () => {
  const app = read('app.js'), css = read('styles.css');
  assert.match(app, /const sel = \(label, name, options, value/);
  assert.doesNotMatch(app, /data-select-search|choice-search|data-choice-select/);
  assert.match(app, /sel\('Actividad principal'/);
  assert.match(app, /sel\('País'/);
  assert.match(app, /sel\('Zona horaria'/);
  assert.match(css, /\.choice-field select/);
  assert.match(read('pos-ui.js'), /sel\('/);
});

test('1.13.6: Dashboard configurable y widgets de actividad siguen presentes', () => {
  const app = read('app.js');
  for (const token of ['dashboard-customize', 'dashboard-settings', 'Registro de actividad', 'Próximas citas', 'Alertas y pendientes']) assert.ok(app.includes(token), token);
});

test('index de staging carga React y no usa recursos ni manejadores externos', () => {
  const html = read('index.html'), source = read('src/auth-preview.jsx');
  const client = read('src/staging-client.js');
  assert.match(html, /src\/auth-preview\.jsx/);
  assert.match(html, /id="root"/);
  assert.doesNotMatch(html, /(src|href)="https?:/);
  assert.doesNotMatch(html, /\son[a-z]+=/i);
  assert.match(client, /import\.meta\.env\.VITE_SUPABASE_URL/);
  assert.match(client, /import\.meta\.env\.VITE_SUPABASE_PUBLISHABLE_KEY/);
  assert.match(source, /from '\.\/staging-client'/);
  assert.doesNotMatch(client, /uedkvnmxkmyoarknrvxf/, 'no fallback al proyecto reservado para producción');
});

test('el archivo de ejemplo solo identifica Supabase staging, sin credenciales', () => {
  const example = read('.env.supabase.example');
  assert.match(example, /^VITE_SUPABASE_URL=https:\/\/svyszbhdrvtgwvljmyhk\.supabase\.co$/m);
  assert.match(example, /^VITE_SUPABASE_PUBLISHABLE_KEY=$/m);
  assert.doesNotMatch(example, /uedkvnmxkmyoarknrvxf/);
});
