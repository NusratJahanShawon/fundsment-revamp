# Fundsment revamp

Redesign of **Fundsment** (https://www.fundsment.com), a group savings app. Members pay monthly dues
(and optional "boosted" extra amounts) into one shared fund. The fund buys **units** at the current
**NAV per unit**, invests in local businesses, and shares profit by units held. Currency is BDT (৳).
Payments come in via bKash, Nagad or bank transfer and an admin approves each one from the uploaded receipt.

This repo starts as a **design-only** project. There is no app code yet.

## What's here

```
design/
  fs.css              Shared stylesheet for every screen (tokens, cards, buttons, chips, tables)
  screens/
    canvas.json       Layout of the design canvas (pages and artboard positions)
    *.dc.html         One file per screen, in the Claude Design canvas format
```

The source of truth for the design is the Claude artifact "Fundsment redesign":
https://claude.ai/artifact/XHQFRe8b1iM53yequ5Ax94. The files in `design/` are a downloaded copy.
If the artifact is edited, download again rather than editing both by hand.

### Shareable site (`docs/`, GitHub Pages)

- `docs/` is **generated**: run `node site-src/build.mjs` after any change to `design/`, and commit the
  result. Never edit `docs/` by hand.
- Each `docs/<Page>.html` is self-contained: pre-rendered HTML (Topbar and Nav included), `fs.css` plus the
  page's own styles in a `<style>` tag, and, for pages with state, one inline `<script>`.
- How it's built: `site-src/lite.js` runs only at build time, in headless Chrome, with `?export`. For pages with
  `setState`, it renders every `sc-if` branch (inactive ones `hidden`) and marks dynamic values with
  `data-if`, `data-t`, `data-a-*`, `data-on-*` and `data-each` hooks.
- In the browser, `site-src/bind.js` (inlined into the page) runs the page's own `renderVals()` logic, renamed
  `class Screen extends PageLogic`, and pushes the values into those hooks. No templates ship to the browser.
- The site opens on `Home.html` (`docs/index.html` forwards there). `site-src/index.html` becomes `docs/screens.html`, the list of all screens; add new screens to it.
- `SignIn` is a **demo** sign-in: it must never check, store or send what is typed, and keeps its "Demo, don't enter your real password" notice, because the site is public and mimics the real login.
- If a screen starts using another canvas feature, extend both `lite.js` (export) and `bind.js`.

### About the `.dc.html` files
- They are **not** standalone web pages. They run inside the design-canvas runtime: `<x-dc>`,
  `{{holes}}` filled by `renderVals()`, `sc-for` / `sc-if` loops, `dc-import` for shared parts, and a
  `class Component extends DCLogic` script for state.
- Each file links the stylesheet as `/_blob/a250055025faf41bcf34d6000b15c1bb`. That URL only works inside
  the artifact; locally the same CSS is `design/fs.css`.
- Treat them as the visual and behavioral spec when building the real app.

### Screens

| Canvas page | Screens (file) |
|---|---|
| Your money | Overview (`Main`), Pay dues (`Pay`), Record a payment (`Submit`), Dues, Payment history (`History`), Profit, Withdraw, Qard-e-Hasana (`Qard`), Request investment (`Invest`), Notifications, Member card (`Card`), phone overview (`Phone`, 390px) |
| Community fund | Fund & ledger (`Fund`), NAV history & ledger (`NavHistory`), Association profit (`AssocProfit`), Investment board (`Board`) |
| Shop | Shop, Shop referrals (`Referrals`), Become a merchant (`Merchant`), Track order (`Track`) |
| Public site | Home, Become a member (`Apply`), Get investment (`ApplyInvest`), Guide |
| Shared parts | `Topbar`, `Nav` (side menu, prop `active` picks the highlighted item) |

## Page layouts (keep every page in one of these)

- **Public, before sign-in:** Home, SignIn, Apply, ApplyInvest. Their own header; the logo always goes to Home,
  and each has a way back (Home, or Sign in).
- **Member app, after sign-in:** every other page, including Record a payment, Shop and Track order. All use
  `Topbar` + `<div class="side"><dc-import name="Nav" active="...">` + `<main class="main">`, so the menu never
  disappears. The top bar is sticky and `.side` is sticky with its own scroll (see fs.css); the build adds a tiny
  script that scrolls the menu to the current item. Pages without their own menu entry (Track) mark their parent
  (`shop`) as active and add a "Back to ..." link above the title.
- **Phone** is a mock-up for the screen list only, not a real page.

## Design system

- **Colours (first-draft deep green):** ground `#F4F6F2`, ink `#10231C`, primary green `#0B6E4F`
  (hover `#08513A`), dark green panels `#0E3B2E` (`.dark`), muted text `#5B6B63`, light text on dark `#9CC9B4`,
  mint bar `#6FD3A6`, amber accent `#E0A458` (cash). Status "approved" (`.chip.ok`) is `#1B6E3E`;
  plain green labels use `.chip.tag`. (Two other palettes were tried in Dec 2026 and dropped: earthy cocoa/olive,
  and Onyx/Olive Leaf/Matcha.)
- **Day / night mode:** colours are never written as raw hex in styles. `node site-src/theme.mjs` turns
  each one into a variable named after its role and day colour (`--b-` background, `--t-` text, `--l-` line,
  e.g. `var(--t-0C1707)`) and regenerates the THEME block at the end of `design/fs.css` with day and night
  values. **After adding or changing a colour, run `node site-src/theme.mjs`, then the build.** Night
  colours are worked out automatically; fix any that look off in `OVERRIDE` in theme.mjs. Inside `.dark`
  panels the day colours are kept, because those panels are dark in both modes. The choice is saved in
  `localStorage` as `fundsment-theme`; with no choice the site follows the device setting. The switch is a
  `[data-theme-toggle]` button (top bar and public headers); the build adds the scripts that run it.
- **Motion:** Home has an animated money cycle (coins orbit Members save → 6 businesses → Profit → Units grow
  around the fund value) and a flowing line between the How it works steps. Pure CSS, in Home's own <style>;
  it stops under `prefers-reduced-motion`. Keep motion to things that explain how the fund works.
- **Type:** Fraunces (serif) for headings and big numbers, Inter for body text.
- **Status chips:** `.chip.ok` (Approved/Verified), `.wait` (Waiting for review), `.bad` (needs action),
  `.info`, `.mute`. Filter pills are plain buttons, not `.chip` (chips draw a status dot).
- **Plain-language rule:** say "Your savings", "You put in", "Profit so far", "Your share of the fund",
  "Fund value" instead of MY SHARE / OWNERSHIP / NAV. Always show the unit price next to a unit count.
- Menu is grouped: Your money, Borrow & grow, Community fund, Shop, You.

## Product rules the design assumes

- Record a payment is a 4-step flow: amount → how you paid (channel, **transaction ID**, date) → receipt
  upload → review with "I really paid this" checkbox → confirmation with a reference number.
- Amount: at least ৳1, at most ৳1,000,000, at most 2 decimal places. The field starts empty, never 0.
- Investment requests unlock after 3 approved payments.
- Qard-e-Hasana (interest-free loan): ৳10,000–70,000, 1–3 months. The equal monthly split is an assumption.
- Investment proposals need 60% officer approval (5 officers).

## Placeholders and assumptions (confirm before building)

- `[date]`, `[amount]`, `FS-[reference]`, `bKash · [your number]` are placeholders.
- 12 Guide answers read `[Answer from the current guide]`.
- Merchant sign-up "Store" step fields are guessed.
- Membership application "Work" and "Payment" step fields are guessed (the live site names the steps but they were not visible).
- Pay dues: `[month]`, `[amount]`, `[date]` placeholders; channel list combines bKash/Nagad with the live site's bank, cash and overseas options.
- Track order result is an example timeline.
- The design files in `design/screens/` were edited locally after the Dec 23 crawl and are ahead of the Claude artifact.
- Association-profit event labels are interpretations of shortened names on the live site.
- Product photos and the guide video are empty picture slots.

## Known issues on the live site (from the Dec 2026 audit)

Security (fix in code/config, not the browser):
1. Access and refresh tokens (`daf_access`, `daf_refresh`) are kept in `localStorage`. Move to
   httpOnly, Secure, SameSite cookies set by the backend API.
2. No CSP, HSTS, X-Frame-Options, X-Content-Type-Options or Referrer-Policy headers.
3. `/dashboard` is served with `Cache-Control: s-maxage=31536000`. Logged-in pages need `private, no-store`.
4. `X-Powered-By: Next.js` is exposed (`poweredByHeader: false`).

Other:
- Amount input accepts values like `1e12`; "Boosted amount" fills in 0.
- Most form inputs have no linked `<label>`; the notice marquee is duplicated 4× in the DOM.
- "Download statement (PDF)" is `type=submit`.
- `/fund` and `/card` are prefetched ~4× per page load.
- Investment board says ৳4,600,000 invested; fund page says ৳4,700,000.
- The ledger shows every member's name and amount to all members (confirm this is intended).
- localStorage theme key is misspelled `fundment-theme`.

## Live stack (for when app code lands here)

- Frontend: Next.js (App Router, turbopack), hosted on Railway.
- Backend: an API called "daf" issuing JWTs (`aud daf-web`, ~15 min access tokens); likely .NET.

## Working rules

- Never commit secrets, tokens or real member personal data beyond what is already in the design.
- Money values: never use floats for storage or maths; use integer paisa or a decimal type.
- Commit messages: short imperative subject line.
