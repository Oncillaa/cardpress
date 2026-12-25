![CardPress — Oncilla Digital Archive, illustrative cover](docs/brand/cover.jpg)

<p align="center"><img src="docs/banner.svg" alt="CardPress: a local duplex print studio for study cards" width="100%"></p>

**[Open the app online →](https://oncillaa.github.io/apps/cardpress/)** · [Downloads](https://github.com/Oncillaa/cardpress/releases) · [All 15 portable tools](https://github.com/Oncillaa/oncilla-offline-studio/releases/tag/v1.1.0)

# CardPress

**Build a study deck, proof both sides of the actual sheet, and print it at a readable size.** A question on the left of the front must line up with the right answer on the back. CardPress handles that placement, including the last, partly filled sheet.

[Русский](README.ru.md) · [Sample TSV](examples/optics.en.tsv) · [Editable example](examples/optics.project.json) · [Duplex diagram](docs/duplex.svg)

![The real desktop editor showing the photographic optics study deck, page proof, and print settings](docs/desktop.png)

## Start here

**No account, dependencies or API key.** If you have the single-file distribution, open `CardPress.html` in a browser. This is the **full editor**, not just a printed deck. To build it from source with **Node 20+**:

```sh
npm run portable
```

Open `dist/CardPress.html` in Chrome, Edge or another current browser. No server or network is needed for this file. Some phone file managers only preview HTML; use an actual browser. Alternatively, serve the repository:

```sh
npm start
```

Open **http://127.0.0.1:4173/**. The local server binds to loopback; it does not expose a server on your LAN. For a hosted copy, any static HTTPS server can serve the seven runtime files; relative links work under a subpath.

## Make your first sheet

1. Edit the included optics deck, or choose **Import** and paste a tab-separated table. **Import replaces the current open deck.**
2. Select a card on the sheet or in the index. Edit its question, answer and optional topic. Add, duplicate, delete or move it with the editor controls.
3. Pick **A4** or **US Letter**, a card size, minimum margin, gutter and binding edge. Switch to **Back proof** to check the imposition on the same sheet. On a phone, use **Proof / Cards / Layout**.
4. Check **Ready to print**, then **Print / PDF**. In the print dialog choose the matching paper, **portrait**, **100% / Actual size**, **no browser headers or footers**, and the same long- or short-edge duplex mode as the editor. Save as PDF or print **one test sheet** before the full run.

### Why there are two versions of the back

![A numbered grid shows the front, columns reversed for long-edge printing, and rows reversed for short-edge printing](docs/duplex.svg)

For portrait paper, a long-edge turn mirrors the column, while a short-edge turn mirrors the row. CardPress does **not** mirror the letters. Each front page is immediately followed by its matching back. Blank locations remain paired, even on an incomplete final sheet.

With the defaults (A4, 85 × 55 mm stock, 10 mm minimum margins and a 3 mm gutter) there are **8 cards per sheet**. A nine-card deck needs two sheets and four PDF pages. Layout is centred, so actual margins may be larger than the requested minimum.

**Before committing paper:** a browser cannot switch your printer’s duplex setting or correct its mechanical registration. A printer or phone print service may also impose margins or scaling. Measure a physical test card. If the device flips along the wrong edge or shifts the back, change the driver settings; do not assume the on-screen proof is calibration for your hardware.

## Input and output

| Option | What it produces |
| --- | --- |
| **Print / PDF** | The full imposed deck in the system print dialog. “Save as PDF” is provided by the browser or OS. |
| **Print-ready HTML** | A document with actual physical page sizes and both sides of each sheet. Opens offline, contains no scripts or submission controls; use the browser's Print command. This is not the editor. |
| **Project JSON** | An editable, validated backup with stable card IDs, order, options and deck title. |
| **Cards TSV** | UTF-8 data with the columns `front`, `back`, `tag`. Preserves literal content, including quotes, tabs and embedded newlines. |
| **Spreadsheet-safe TSV** | Adds an apostrophe to cells starting with `=`, `+`, `-` or `@`, intending them as text rather than formulas. Use the plain TSV for a CardPress round trip, and import plain TSV as text in third-party sheets. |

For a simple TSV without a header, supply question and answer, optionally followed by a topic. For quoting, surround a cell with double quotes and double any embedded quote. Blank rows are ignored. Project JSON preserves settings that TSV does not.

## Limits, legibility and local data

- **1–180 cards**; 150 characters for a front, 500 for a back, 32 for a topic and 72 for the deck title (UTF-16 code units). Import size: **512 KiB**.
- Stock sizes: 85 × 55, 89 × 64, 127 × 76.2 and 78 × 78 mm. Portrait A4/Letter only; minimum margins 5–22 mm and gutters 0–8 mm.
- A per-side fit check measures the text in the browser's print layout, with body sizes down to **12.5 pt on fronts and 10.5 pt on backs**. Blank or overflowing sides block print-ready HTML and replace a direct print job with a warning. Shorten text, split a card or select larger stock. Long topic labels can be visually shortened; the full topic stays in the project.
- Changes stay in memory until you explicitly **Save on device** or export. One saved project is kept in the current browser's local storage. **Forget saved copy** removes it but leaves the open deck. Saving under `file://` depends on the browser; exported JSON is the portable backup.
- No uploads, telemetry, external fonts, CDN, analytics or cloud sync. Examples are original synthetic material. Real printers, iOS Safari and physical Android devices were **not** tested.

## Development & verification

```sh
npm run check
npm test
npm run portable
```

**62 Node checks** cover the format, bounds, TSV quoting, safe spreadsheet variant, all preset/margin/gutter combinations, mirror equations, inactive HTML export and the public asset allowlist. The optional browser acceptance suite requires Python 3, Playwright, Chromium and PyMuPDF:

```sh
python -m pip install playwright pymupdf
python -m playwright install chromium
python tests/browser_smoke.py
```

Use `--chromium /path/to/chrome` for an existing browser. `--screenshots` refreshes the documentation images. The suite exercises both the real nested web entry point and the offline editor. It generates **eight PDFs** across A4/Letter and both flip directions, extracts the physical page boxes and numbered tag positions from each, and compares them with an independent millimetre calculation. This checks digital placement, not hardware alignment.

<details><summary>Mobile screenshot · Russian interface</summary><br><img src="docs/mobile.png" width="340" alt="Real mobile CardPress editor, Russian controls, front and back toggles and a full page proof"></details>

**Runtime allowlist:** `index.html`, `styles.css`, `src/app.mjs`, `src/core.mjs`, `src/locale.mjs`, `src/print.mjs`, `assets/mark.svg`. Node is for the local server, tests and standalone build only. [MIT license](LICENSE).
