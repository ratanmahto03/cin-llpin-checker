# CIN & LLPIN Checker

A fast, zero-build web app for validating and decoding Indian **Corporate Identification Numbers (CIN)** and **Limited Liability Partnership Identification Numbers (LLPIN)**. Built as a modular placement project for **FileSure**—runs directly on GitHub Pages with no bundler or backend required.

## Features

- **Bulk Validation:** Paste 100+ mixed CINs and LLPINs separated by newlines, commas, or semicolons (ignores blank lines, trailing commas, and extra whitespace).
- **Drag & Drop Upload:** Drop a `.txt` or `.csv` file directly onto the input card to load and validate entries instantly.
- **2026 MCA RoC Support:** Includes standard Indian state/UT codes, legacy codes (`PN`, `TZ`, `UR`, `LH`), and 2026 MCA RoC codes (`DC`, `MR`, `ME`, `UW`, `WR`).
- **Interactive CIN Anatomy Bar:** Hover or tap any of the 6 CIN segments (Listing Status, 5-digit NIC Sector, State/RoC, Year, Company Type, Registration No.) to inspect its meaning.
- **Exact Error Highlighting:** Pinpoints invalid characters with 1-based positions when validation fails.
- **Smart OCR Auto-Fix:** Detects look-alike typos (`O ↔ 0`, `I/L ↔ 1`, `S ↔ 5`, `B ↔ 8`) and missing LLPIN hyphens (`AAA1234` → `AAA-1234`) with a one-click **Apply Fix** button.
- **Analytics & Filtering:** KPI counters, duplicate detection badges, clickable Top States/RoC pills, Incorporation Era bar chart, and quick filter pills (`All`, `Valid`, `Invalid`, `CIN`, `LLPIN`, `Duplicates`).
- **Export & Print:** One-click **CSV download**, **TSV clipboard copy** (Excel/Sheets ready), and print-optimized **PDF Audit Report** via `@media print`.

## Project Structure

```text
cin-llpin-checker/
├── index.html        # App shell, Tailwind CDN, Inter & JetBrains Mono fonts
├── styles.css        # Custom polish, drag-and-drop states, animations & @media print
├── js/
│   ├── app.js        # UI rendering, file upload, filters, modal, exports & toasts
│   ├── validator.js  # Pure validation, bulk parser & OCR auto-fix (no DOM)
│   └── data.js       # State/RoC codes, company types, NIC sectors & sample presets
├── .nojekyll         # Disables Jekyll processing on GitHub Pages
└── README.md         # Documentation
```

## Run Locally

Because the app uses native ES Modules (`<script type="module">`), serve it over a local HTTP server instead of opening `index.html` via `file://`:

```bash
# Using Python 3
python3 -m http.server 8000

# Or using Node.js (npx)
npx serve .
```

Then open `http://localhost:8000` in your browser.

## Deploy to GitHub Pages

1. Push this repository to GitHub (make sure the empty `.nojekyll` file is in the root folder).
2. Go to your repo's **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Select your `main` branch and `/ (root)` folder, then click **Save**.
5. After ~1 minute, your live app will be available at `https://<your-username>.github.io/<repo-name>/`.
