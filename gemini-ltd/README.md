# Gemini LTD - reference-derived 3D portfolio reconstruction

A complete, responsive reconstruction of the Gemini LTD digital-studio homepage,
inspired by <https://www.geminiltd.digital>. It is **not** the official Gemini LTD
site: branding, copy, contact details and imagery are replaceable, and every media
slot is a clearly marked placeholder.

## Run / preview

No build step. Open `index.html` directly, or serve the folder:

```powershell
.\.venv\Scripts\python.exe -m http.server 8080 --directory gemini-ltd
# http://127.0.0.1:8080
```

(In this workspace the page is also opened in the in-app browser as a file tab.)

## Structure

```
gemini-ltd/
├── index.html        semantic shell, metadata, script order
├── config.js         ALL editable content (brand, nav, services, work, process,
│                     articles, FAQ, partners, contact, legal)
├── main.js           renders sections from config + interactions
├── hero3d.js         procedural WebGL hero (sphere, lights, emissive disc)
├── styles.css        design tokens, layout, responsive, reduced motion
├── assets/           34 placeholder SVGs + bundled font (stable slot names)
└── tools/gen_assets.py  regenerates the placeholder SVGs
```

## Design notes

- Near-black canvas (`#050507`) with violet wisps on the left, warm orange on the
  right, a charcoal patterned sphere behind the hero type, elliptical orbit lines
  and an offset orange disc.
- Typography: Plus Jakarta Sans (bundled locally as `assets/fonts/plus-jakarta-sans-latin.woff2`;
  no CDN). Oversized hero with a light first line and heavy second line.
- Sections, in reference order: header, hero, capabilities marquee, "WHAT GEMINI IS",
  six services, Why Gemini, selected work mosaic, five-step process, insights,
  FAQ, partner strip (immediately before contact, as in the reference), contact
  invitation, footer with legal links.
- Scroll reveals are driven by IntersectionObserver and toggle **both ways**, so
  reverse scrolling restores the matching state. The 3D hero pauses offscreen,
  caps DPR at 1.5, follows the pointer, and renders a single static frame under
  `prefers-reduced-motion`.

## Verified

- Loads with zero console errors; WebGL context created; shader compiles.
- 10 sections, 6 services, 5 projects, 13 partner cells, 4 FAQ disclosures, footer.
- All 32 images load at full scroll (0 broken); partner strip precedes the contact
  section; menu toggles `aria-expanded`; reveals restore on scroll back.
- `prefers-reduced-motion` disables marquee/orbit/reveal animation and the 3D loop.

## Limitations / replace before real use

- The supplied reference video could not be watched in this session and the
  screenshots could not be reliably interpreted, so states were reconstructed from
  the live reference DOM and the written brief; timestamped states were not verified
  frame-by-frame.
- All imagery, partner logos and the founder portrait are placeholders
  (`PLACEHOLDER - REPLACE WITH LICENSED IMAGERY`). Replace SVGs 1:1 by slot name.
- Service/project/article detail pages are not part of this reconstruction; their
  links show an honest toast instead of a fabricated page.
- Contact details and client names are taken from the reference for fidelity and
  must be replaced before any deployment.
- No form submission or appointment flow is implemented (none was verified).
