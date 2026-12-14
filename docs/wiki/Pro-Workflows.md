# OpenWrite Pro Workflows

Everything described here runs **100% client-side** in your browser without server uploads or cloud dependencies.

---

## 1. Clean Start & Word-Ready Examples Gallery

OpenWrite launches on an empty A4 sheet so you can type immediately. Above an empty page sits a single-row **Examples & Templates** strip (or open **Home -> Examples & Templates** / **TopBar -> New**):

- **Blank Document** — empty A4 sheet.
- **Business Letter (DIN 5008)** — letterhead bar, address block, reference/date table, subject, and bank/register footer.
- **Invoice & Services** — corporate header, itemized billing table, net/VAT/gross summary, and payment terms.
- **Consulting Proposal (Review Mode)** — pre-populated with live Track Changes (`<ins>` / `<del>`) and margin notes, opening the Review Cards sidebar immediately.
- **Executive Resume (CV)** — structured profile, competence matrix, and career table.
- **Mail Merge + Sample CSV** — personalized letter with `{{Anrede}}`, `{{Vorname}}`, `{{Nachname}}`, `{{Firma}}`, `{{Betrag}}` and 4 pre-loaded sample recipients.
- **Technical Handbook + TOC** — cover block, H1–H3 chapters, clickable Table of Contents, and page headers/footers.
- **Quarterly Project Report**, **Technical Specification (RFC)**, and **Meeting Minutes**.

---

## 2. Track Changes, Review Cards & Clean Export

1. Toggle tracking from the **TopBar (`Track`)**, **Review** ribbon tab, or `Ctrl+Shift+E`.
2. Insertions render green underlined; deletions render red struck-through with hover tooltips showing author + timestamp.
3. Open **Review Cards** (`Review -> Review Cards`) to inspect each change card (text & header/footer bands), jump to it, or run **Accept**, **Reject**, **Accept all**, or **Reject all**.
4. In the **Export** menu, check **Clean export (no review markup)** to export `.docx`, `.odt`, `.html`, `.md`, `.pdf`, or Print cleanly with pending insertions accepted and deletions/notes stripped.
5. Export `.openwrite.json` / `.owrite` to preserve comments, page setup, tracking status, and author alongside the document.

---

## 3. Mail Merge (CSV / TSV / OpenGrid / JSON)

1. Open **Import -> Mail merge source…** or load the **Mail Merge + Sample CSV** example.
2. Upload `.csv`, `.tsv`, `.txt`, `.json`, click **Sample list (4 records)**, or paste tab-separated / CSV cells copied directly from OpenGrid or spreadsheet tools.
3. Click any field chip (`{{Vorname}}`, `{{Firma}}`, `{{Betrag}}`) to insert placeholders at the caret.
4. Use **Live Preview** and prev/next buttons (`Record 1 of N`) to preview each recipient in **Paged Preview**, then export single files, **Combined PDF (`Sammel-PDF`)**, or an archive of individual Word files (**DOCX ZIP**).

---

## 4. Automatic Table of Contents & Editable Headers/Footers

- Click **Insert -> Table of Contents** to generate a clickable overview of all `H1–H3` headings with 2-pass computed page numbers matching **Paged Preview** and clickable `/GoTo` PDF links.
- Click or double-click any **Header** or **Footer** band on the page to edit left/right fields and insert `{page}` / `{{page}}`, `{total}` / `{{pages}}`, `{date}` / `{{date}}`, `{title}`, `{author}`, or `{size}`.

---

## 5. Proportional Image Handles & Statistics Drawer

- Insert PNG/JPEG via **Insert -> Image**, clipboard paste, or drag-and-drop onto the sheet.
- Drag any of the **4 corner handles** to resize proportionally (`15%–100%`) or toggle **Left / Center / Right / Inline** alignment.
- Open **View -> Statistics** or click the status bar summary for word/selection counts, sentences, reading & speaking times, Amstad readability score, headings/tables/images/footnotes, and review totals.

---

## 6. Footnotes, Citations & Bibliography (Sources Manager)

1. Open **Insert -> Sources & Notes** (or **View -> Sources & Notes**) to launch the unified `References` rail.
2. In the **Footnotes** tab, insert footnotes or endnotes at the caret, edit note text inline, jump to references, or remove notes.
3. In the **Sources** tab, click **New Source** to register author, title, year, citation key, publisher, and URL, then click **Cite** to insert `[key]` chips inline and **Bibliography** to embed a live bibliography block (synced automatically in Paged Preview, `.docx`, `.odt`, PDF, HTML, Markdown, and `.openwrite.json`).

---

## 7. Table AutoFormat & Live Spellcheck Quickfix

- **Table AutoFormat**: Place the caret inside any table and choose **Table AutoFormat** in the floating **Table Context Bar** or **Table Layout** ribbon tab (`Classic Grid`, `Forest Accent`, `Zebra Slate`, `Minimalist`) to style headers, alternating rows, borders, and cell padding in one step.
- **Live Spellcheck Statusbar + Quickfix**: The status bar shows the active language and live issue count (`Proofing: N (EN/DE)`). Click the **Fix: …** pill for a 1-click correction, or click the proofing indicator to open the Quickfix popover above the status bar.
