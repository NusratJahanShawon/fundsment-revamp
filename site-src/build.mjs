// Builds the shareable static site in docs/ from design/screens/*.dc.html.
// Run from the repo root:  node site-src/build.mjs
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const src = join(root, 'design', 'screens');
const out = join(root, 'docs');
mkdirSync(out, { recursive: true });

const files = readdirSync(src).filter((f) => f.endsWith('.dc.html'));
for (const f of files) {
  const name = f.replace('.dc.html', '');
  let html = readFileSync(join(src, f), 'utf8');
  html = html
    .replace(/<html lang="en">/, `<html lang="en" data-screen="${name}">`)
    .replace(/<script src="\.\/support\.js"><\/script>/, '<meta name="viewport" content="width=device-width, initial-scale=1">\n<script src="lite.js"></script>\n<style>x-dc{display:none}</style>')
    .replace(/\/_blob\/a250055025faf41bcf34d6000b15c1bb/, 'fs.css')
    .replace(/\.dc\.html/g, '.html')
    .replace(/<x-dc>/, '<div id="screen"></div>\n<x-dc>');
  writeFileSync(join(out, `${name}.html`), html);
}
copyFileSync(join(root, 'design', 'fs.css'), join(out, 'fs.css'));
copyFileSync(join(root, 'site-src', 'lite.js'), join(out, 'lite.js'));
copyFileSync(join(root, 'site-src', 'index.html'), join(out, 'index.html'));
writeFileSync(join(out, '.nojekyll'), '');
console.log(`Built ${files.length} screens into docs/`);
