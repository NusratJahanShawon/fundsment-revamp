# Fundsment redesign

A clickable preview of the new Fundsment design: every member, fund, shop and public screen.
Nothing in it is saved or sent anywhere.

The ready-to-host site is in `docs/`. Open `docs/index.html` through any static web server to see it.

## Put it online with GitHub Pages

1. On GitHub, open this repo → **Settings** → **Pages**.
2. Under **Build and deployment**, set **Source** to *Deploy from a branch*.
3. Pick branch **main** and folder **/docs**, then **Save**.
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

This rebuilds `docs/` from `design/screens/*.dc.html` and `design/fs.css`. Commit and push `docs/`
and GitHub Pages updates on its own.

## Preview locally

Any static server works, for example:

```
npx http-server docs
```

Opening the files directly with `file://` will not work, because screens load the shared top bar and
menu with `fetch`.
