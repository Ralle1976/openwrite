# Storyboard: Änderungen aufzeichnen und annehmen / Record and accept changes

**Walkthrough ID:** track-changes
**Features:** track-changes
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
| DE | Änderungen aufzeichnen und annehmen | Ein Vertrag mit aufgezeichneten Änderungen wird geprüft: Einfügungen annehmen, Löschungen ablehnen. |
| EN | Record and accept changes | A contract with recorded changes is reviewed: insertions accepted, deletions rejected. |

**Visual:** OpenWrite app at startup, showing the template gallery or a blank document.
**Caption (DE):** Änderungen aufzeichnen und annehmen — Ein Vertrag mit aufgezeichneten Änderungen wird geprüft: Einfügungen annehmen, Löschungen ablehnen.
**Caption (EN):** Record and accept changes — A contract with recorded changes is reviewed: insertions accepted, deletions rejected.
**Duration:** 3 seconds

---

## Steps

### Step 1: track-changes

| Language | Caption |
| :--- | :--- |
| DE | Über `Neu` die Vorlage Beratungsvertrag öffnen: Sie kommt mit aufgezeichneten Änderungen. |
| EN | Open the template Consulting Offer through `New`: it comes with recorded changes. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 3s

---

### Step 2: track-changes

| Language | Caption |
| :--- | :--- |
| DE | Im Dokument steht Eingefügtes unterstrichen und Gelöschtes durchgestrichen. |
| EN | In the document, an insertion is underlined and a deletion is struck through. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 7s

---

### Step 3: track-changes

| Language | Caption |
| :--- | :--- |
| DE | Solange die Aufzeichnung läuft, wird auch neuer Text als Änderung markiert. |
| EN | While the recording runs, new text is marked as a change too. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 11s

---

### Step 4: track-changes

| Language | Caption |
| :--- | :--- |
| DE | Die Liste der Änderungen zeigt jede Änderung mit ihrem Autor. |
| EN | The list of changes shows every change with its author. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 15s

---

### Step 5: track-changes

| Language | Caption |
| :--- | :--- |
| DE | Annehmen übernimmt eine Änderung in den Text; ablehnen wirft sie weg. |
| EN | Accept folds a change into the text; reject drops it. |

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

- `public/help/videos/track-changes.mp4` (H.264, silent)
- `public/help/videos/track-changes.png` (poster, 1280x800)
- `public/help/videos/track-changes.vtt` (WebVTT captions)
