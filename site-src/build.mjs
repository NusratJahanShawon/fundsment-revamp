// Builds the shareable website in docs/ from the design in design/screens/*.dc.html.
// Run from the repo root:  node site-src/build.mjs   (needs a local Chrome or Edge)
//
// Every docs/<Page>.html is a complete, self-contained web page:
//   - plain HTML for the whole page, already rendered (top bar and menu included),
//   - its CSS inside a <style> tag, so it looks right even when opened on its own,
//   - for pages with forms or tabs, a small plain-JavaScript <script> (site-src/bind.js
//     plus the page's own logic) that shows, hides and updates parts of the page.
// Nothing is loaded from other files except the Google web fonts.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import http from 'node:http';
const run = promisify(execFile);

const root = process.cwd();
const src = join(root, 'design', 'screens');
const out = join(root, 'docs');
const tmp = join(root, '.build');
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
mkdirSync(out, { recursive: true });

const PARTS = ['Topbar', 'Nav'];
const FONT = '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&amp;family=Inter:wght@400;500;600&amp;display=swap" rel="stylesheet">';
const CSS = readFileSync(join(root, 'design', 'fs.css'), 'utf8');
const HOOK_CSS = '.if,.each,.it{display:contents}.if[hidden],.it[hidden],[data-proto]{display:none!important}';

const read = (name) => readFileSync(join(src, `${name}.dc.html`), 'utf8').replace(/\.dc\.html/g, '.html');
const title = (name) => (read(name).match(/<title>([\s\S]*?)<\/title>/) || [, name])[1];
const helmetStyles = (name) => [...((read(name).match(/<helmet>([\s\S]*?)<\/helmet>/) || [, ''])[1].matchAll(/<style>([\s\S]*?)<\/style>/g))].map((m) => m[1]);
const logic = (name) => read(name).match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1].trim();
function source(name) {
  const html = read(name);
  return `<template data-dc="${name}">\n${html.match(/<x-dc>[\s\S]*<\/x-dc>/)[0]}\n${html.match(/<script type="text\/x-dc"[\s\S]*?<\/script>/)[0]}\n</template>`;
}

const pages = readdirSync(src).filter((f) => f.endsWith('.dc.html')).map((f) => f.replace('.dc.html', '')).filter((n) => !PARTS.includes(n));

// 1. Temporary pages that the build renderer (site-src/lite.js) can draw.
for (const n of pages) {
  writeFileSync(join(tmp, `${n}.html`), `<!doctype html><html lang="en"><head><meta charset="utf-8">
<style>${CSS}</style><script src="lite.js" defer></script></head>
<body data-screen="${n}"><div id="screen"></div>
${source(n)}
${PARTS.map(source).join('\n')}
</body></html>`);
}
writeFileSync(join(tmp, 'lite.js'), readFileSync(join(root, 'site-src', 'lite.js')));

// 2. Render each page once in headless Chrome.
const browser = [process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean).find((p) => existsSync(p));
if (!browser) throw new Error('No Chrome or Edge found. Set CHROME=<path to the browser> and run again.');

// Day / night mode: the head script applies the saved choice (or the device setting) before the page
// draws, so there is no flash; the body script makes every [data-theme-toggle] button switch it.
const THEME_HEAD = `<script>try{var t=localStorage.getItem("fundsment-theme");if(t!=="dark"&&t!=="light")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}</script>`;
const THEME_JS = `\n<script>(function(){var h=document.documentElement;function sync(){var d=h.dataset.theme==="dark";document.querySelectorAll("[data-theme-toggle]").forEach(function(b){b.setAttribute("aria-pressed",d);b.setAttribute("aria-label",d?"Day mode":"Night mode")})}document.addEventListener("click",function(e){if(!e.target.closest("[data-theme-toggle]"))return;h.dataset.theme=h.dataset.theme==="dark"?"light":"dark";try{localStorage.setItem("fundsment-theme",h.dataset.theme)}catch(x){}sync()});sync()})();</script>`;
// Opens the side menu scrolled so the current page is in view.
const SIDE_JS = `\n<script>(function(){var s=document.querySelector(".side"),a=s&&s.querySelector("[aria-current=page]");if(a&&a.offsetTop+a.offsetHeight>s.clientHeight)s.scrollTop=a.offsetTop-s.clientHeight/2;})();</script>`;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };
const server = http.createServer((q, r) => {
  const p = join(tmp, decodeURIComponent(q.url.split('?')[0]));
  if (!existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
  r.end(readFileSync(p));
}).listen(0, '127.0.0.1');
await new Promise((res) => server.once('listening', res));
const port = server.address().port;

const bindJs = readFileSync(join(root, 'site-src', 'bind.js'), 'utf8').trim();
let interactiveCount = 0;
for (const n of pages) {
  const { stdout: dom } = await run(browser, ['--headless=new', `--user-data-dir=${join(tmp, 'profile')}`, '--disable-gpu', '--no-first-run',
    '--virtual-time-budget=4000', '--window-size=1440,1000', '--dump-dom', `http://127.0.0.1:${port}/${n}.html?export`],
  { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 60000 });
  const body = (dom.match(/<div id="screen">([\s\S]*?)<\/div>\s*<template data-dc=/) || [])[1];
  const meta = JSON.parse((dom.match(/<script type="application\/json" id="export-meta">([\s\S]*?)<\/script>/) || [, 'null'])[1]);
  if (!body || !body.trim() || !meta) throw new Error(`Rendering produced nothing for ${n}`);
  const visible = body.replace(/\sdata-a-[\w-]+="[^"]*"/g, '');
  if (/\{\{/.test(visible)) throw new Error(`Unfilled {{value}} left in ${n}`);

  const styles = [...new Set([...helmetStyles(n), ...meta.partStyles])].join('\n');
  const script = meta.interactive ? `
<script>
${bindJs}

/* This page's logic */
class PageLogic { constructor(props) { this.props = props || {}; this.state = {}; } }
${logic(n).replace(/class Component extends DCLogic/, 'class Screen extends PageLogic')}
FundsmentPage(Screen);
</script>` : '';
  if (meta.interactive) interactiveCount++;

  writeFileSync(join(out, `${n}.html`), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title(n)} · Fundsment redesign</title>
${FONT}
${THEME_HEAD}
<style>
${CSS.trim()}
${styles}
${meta.interactive ? HOOK_CSS : ''}
</style>
</head>
<body>
<div id="screen">${body}</div>${script}${body.includes("class=\"side\"") ? SIDE_JS : ""}${THEME_JS}
</body>
</html>
`);
}
server.close();

// 3. The index page, with its CSS built in too. Remove files the pages no longer need.
writeFileSync(join(out, 'screens.html'), readFileSync(join(root, 'site-src', 'index.html'), 'utf8')
  .replace('<link rel="stylesheet" href="fs.css">', `${THEME_HEAD}\n<style>\n${CSS.trim()}\n</style>`));
// Opening the site starts where a visitor would: the home page.
writeFileSync(join(out, 'index.html'), '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Fundsment redesign</title>\n<meta http-equiv="refresh" content="0; url=Home.html"></head>\n<body><p><a href="Home.html">Open the Fundsment redesign</a> · <a href="screens.html">All screens</a></p></body></html>\n');
for (const old of ['lite.js', 'fs.css']) rmSync(join(out, old), { force: true });
writeFileSync(join(out, '.nojekyll'), '');
try { rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* the browser may still hold its profile */ }
console.log(`Built ${pages.length} self-contained pages into docs/ (${interactiveCount} with page scripts) using ${browser}`);
