# Fundsment redesign

A clickable preview of the new Fundsment design: every member, fund, shop and public screen.
Nothing in it is saved or sent anywhere.

The website is in `docs/`. Each page is one self-contained HTML file: its CSS is built in, and pages with
forms or tabs carry a small plain-JavaScript script. A page looks right even if you open or send it on its own.
Open **`index.html`**: it starts on the home page, like a real visit (Sign in → dashboard). `docs/screens.html` lists every screen.
Or open (or `docs/index.html`) in a browser to look around.

> Don't open the files in `design/screens/` directly: they are the design source and only show
> styles inside the Claude design canvas. The styled pages are in `docs/`.

## Put it online with GitHub Pages

1. On GitHub, open this repo → **Settings** → **Pages**.
2. Under **Build and deployment**, set **Source** to *Deploy from a branch*.
3. Pick branch **main** and folder **/docs** (or **/ (root)**, which forwards to `docs/`), then **Save**.
4. After a minute or two the page shows the address, usually
   `https://<your-github-name>.github.io/fundsment-revamp/`. Share that link.

GitHub Pages on a **private** repo needs a paid GitHub plan (Pro, Team or Enterprise), and even then the
site itself is visible to anyone with the link. On a free plan the repo must be public first.

**Before sharing:** the screens use real figures from the live fund, including member names in the
ledger, officer names, and one member's balance. Replace them with sample data if the link will go
beyond the fund's own members.

## Update the site after changing the design

```
node site-src/build.mjs
```

This rebuilds every page in `docs/` from `design/screens/*.dc.html` and `design/fs.css`, using a local Chrome
or Edge to render each page once (set `CHROME=<path>` if it isn't found). Commit and push `docs/`
and GitHub Pages updates on its own.

## Preview locally

Double-click `docs/index.html`, or use any static server, for example `npx http-server docs`.
