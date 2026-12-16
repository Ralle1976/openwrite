# Storyboard: Serienbrief mit einer Empfängerliste / Mail merge with a recipient list

**Walkthrough ID:** mail-merge
**Features:** mail-merge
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
| DE | Serienbrief mit einer Empfängerliste | Platzhalter im Brief, eine Liste mit Empfängern, und ein Brief je Datensatz. |
| EN | Mail merge with a recipient list | Placeholders in the letter, a list of recipients, and one letter per record. |

**Visual:** OpenWrite app at startup, showing the template gallery or a blank document.
**Caption (DE):** Serienbrief mit einer Empfängerliste — Platzhalter im Brief, eine Liste mit Empfängern, und ein Brief je Datensatz.
**Caption (EN):** Mail merge with a recipient list — Placeholders in the letter, a list of recipients, and one letter per record.
**Duration:** 3 seconds

---

## Steps

### Step 1: mail-merge

| Language | Caption |
| :--- | :--- |
| DE | Die Vorlage Serienbrief + Muster-CSV öffnen: Die Felder stehen in doppelten geschweiften Klammern. |
| EN | Open the template Mail Merge Letter + CSV: its fields stand in double braces. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 3s

---

### Step 2: mail-merge

| Language | Caption |
| :--- | :--- |
| DE | Unter `Import` die Serienbrief-Quelle öffnen und die Beispiel-Liste laden. |
| EN | Under `Import`, open the mail merge source and load the sample list. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 7s

---

### Step 3: mail-merge

| Language | Caption |
| :--- | :--- |
| DE | Die Datensatz-Leiste zeigt, wie viele Datensätze geladen sind. |
| EN | The record bar shows how many records are loaded. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 11s

---

### Step 4: mail-merge

| Language | Caption |
| :--- | :--- |
| DE | Die Live-Vorschau setzt die Werte des Datensatzes in den Brief ein. |
| EN | The live preview puts the values of the record into the letter. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 15s

---

### Step 5: mail-merge

| Language | Caption |
| :--- | :--- |
| DE | Mit dem nächsten Datensatz wechselt der Brief zum nächsten Empfänger. |
| EN | With the next record, the letter moves on to the next recipient. |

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

- `public/help/videos/mail-merge.mp4` (H.264, silent)
- `public/help/videos/mail-merge.png` (poster, 1280x800)
- `public/help/videos/mail-merge.vtt` (WebVTT captions)
