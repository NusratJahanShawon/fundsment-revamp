// Builds the shareable static site in docs/ from design/screens/*.dc.html.
// Run from the repo root:  node site-src/build.mjs
//
// Each docs/<Screen>.html is a complete page:
//   - the screen already rendered as plain HTML (readable with JavaScript off),
//   - the shared parts (Topbar, Nav) built in, so nothing is fetched at runtime,
//   - its source template inside an inert <template>, which lite.js uses to make
//     buttons and forms work.
// Pre-rendering uses a local Chrome or Edge in headless mode.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
import http from 'node:http';

const root = process.cwd();
const src = join(root, 'design', 'screens');
const out = join(root, 'docs');
mkdirSync(out, { recursive: true });

const PARTS = ['Topbar', 'Nav'];
const FONT = '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&amp;family=Inter:wght@400;500;600&amp;display=swap" rel="stylesheet">';

const read = (name) => readFileSync(join(src, `${name}.dc.html`), 'utf8').replace(/\.dc\.html/g, '.html');
// The source of one screen: its <x-dc> block plus its component script.
function source(name) {
  const html = read(name);
  const xdc = html.match(/<x-dc>[\s\S]*<\/x-dc>/)[0];
  const script = html.match(/<script type="text\/x-dc"[\s\S]*?<\/script>/)[0];
  return `<template data-dc="${name}">\n${xdc}\n${script}\n</template>`;
}
const title = (name) => (read(name).match(/<title>([\s\S]*?)<\/title>/) || [, name])[1];

const screens = readdirSync(src).filter((f) => f.endsWith('.dc.html')).map((f) => f.replace('.dc.html', ''));
const pages = screens.filter((n) => !PARTS.includes(n));

function page(name, body) {
  const helmet = (read(name).match(/<helmet>([\s\S]*?)<\/helmet>/) || [, ''])[1]
    .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '').trim();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title(name)} · Fundsment redesign</title>
${FONT}
<link rel="stylesheet" href="fs.css">
${helmet}
<script src="lite.js" defer></script>
</head>
<body data-screen="${name}">
<div id="screen">${body}</div>
${source(name)}
${PARTS.map(source).join('\n')}
</body>
</html>
`;
}

// 1. Write unrendered pages (lite.js renders them in the browser).
for (const n of pages) writeFileSync(join(out, `${n}.html`), page(n, ''));
copyFileSync(join(root, 'design', 'fs.css'), join(out, 'fs.css'));
copyFileSync(join(root, 'site-src', 'lite.js'), join(out, 'lite.js'));
copyFileSync(join(root, 'site-src', 'index.html'), join(out, 'index.html'));
writeFileSync(join(out, '.nojekyll'), '');

// 2. Pre-render each page in headless Chrome and save the rendered HTML into it.
const browsers = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);
const browser = browsers.find((p) => existsSync(p));
if (!browser) {
  console.log(`Built ${pages.length} pages (not pre-rendered: no Chrome found; set CHROME=path to enable).`);
  process.exit(0);
}

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
const server = http.createServer((q, r) => {
  const p = join(out, decodeURIComponent(q.url.split('?')[0]));
  if (!existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
  r.end(readFileSync(p));
}).listen(0, '127.0.0.1');
await new Promise((res) => server.once('listening', res));
const port = server.address().port;

const rendered = {};
for (const n of pages) {
  const { stdout: dom } = await run(browser, ['--headless=new', `--user-data-dir=${join(out, '..', '.prerender-profile')}`, '--disable-gpu', '--no-first-run', '--virtual-time-budget=4000',
    '--window-size=1440,1000', '--dump-dom', `http://127.0.0.1:${port}/${n}.html`], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 60000 });
  const m = dom.match(/<div id="screen">([\s\S]*?)<\/div>\s*<template data-dc=/);
  if (!m || !m[1].trim()) throw new Error(`Pre-render produced nothing for ${n}`);
  if (/\{\{/.test(m[1])) throw new Error(`Unfilled {{hole}} left in ${n}`);
  rendered[n] = m[1];
}
server.close();
for (const n of pages) writeFileSync(join(out, `${n}.html`), page(n, rendered[n]));
console.log(`Built and pre-rendered ${pages.length} pages into docs/ with ${browser}`);
