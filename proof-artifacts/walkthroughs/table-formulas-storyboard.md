# Storyboard: Tabelle sortieren und eine Summe rechnen / Sort a table and calculate a sum

**Walkthrough ID:** table-formulas
**Features:** table-sort-formulas, tables
**Format:** 1280x800
**Title Card Duration:** 3s
**Step Duration:** 4s each
**Total Duration:** 23s
**Audio:** None (silent film with captions)
**Codec Target:** H.264, 1280x800

---

## Title Card

| Language | Title | Summary |
| :--- | :--- | :--- |
| DE | Tabelle sortieren und eine Summe rechnen | Die Tabellenleiste sortiert eine Spalte und rechnet die Summe einer Spalte aus. |
| EN | Sort a table and calculate a sum | The table bar sorts a column and calculates the sum of a column. |

**Visual:** OpenWrite app at startup, showing the template gallery or a blank document.
**Caption (DE):** Tabelle sortieren und eine Summe rechnen — Die Tabellenleiste sortiert eine Spalte und rechnet die Summe einer Spalte aus.
**Caption (EN):** Sort a table and calculate a sum — The table bar sorts a column and calculates the sum of a column.
**Duration:** 3 seconds

---

## Steps

### Step 1: tables

| Language | Caption |
| :--- | :--- |
| DE | Eine Tabelle einfügen und Zahlen in eine Spalte schreiben. |
| EN | Insert a table and type numbers into a column. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 3s

---

### Step 2: table-sort-formulas

| Language | Caption |
| :--- | :--- |
| DE | Steht der Cursor in der Tabelle, erscheint ihre Leiste mit Sortieren und Formel. |
| EN | With the cursor in the table, its bar appears with the sort and the formula. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 7s

---

### Step 3: table-sort-formulas

| Language | Caption |
| :--- | :--- |
| DE | Die Zelle unter den Zahlen markieren und im Menü `Formel` die Summe wählen. |
| EN | Select the cell under the numbers and choose the sum in the `Formula` menu. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 11s

---

### Step 4: table-sort-formulas

| Language | Caption |
| :--- | :--- |
| DE | Die Summe steht in der Zelle und rechnet über die Spalte darüber. |
| EN | The sum stands in the cell and is calculated over the column above. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 15s

---

### Step 5: table-sort-formulas

| Language | Caption |
| :--- | :--- |
| DE | Sortieren ordnet die Spalte aufsteigend oder absteigend; die Kopfzeile bleibt oben. |
| EN | Sort puts the column in ascending or descending order; the header row stays on top. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 19s

---

## Recording Notes

1. Start from a clean browser state (no tour, locale set to `de`).
2. Use `npm run dev` or `vite preview` against the production build.
3. Record at 1280x800 with `--mute-audio` flag.
4. Each step should be a clean, deliberate action — no rushed movements.
5. Poster frame = first frame of the title card.
6. Captions provided as WebVTT (bilingual: DE default, EN alternative).

## Files to Produce

- `public/help/videos/table-formulas.mp4` (H.264, silent)
- `public/help/videos/table-formulas.png` (poster, 1280x800)
- `public/help/videos/table-formulas.vtt` (WebVTT captions)
