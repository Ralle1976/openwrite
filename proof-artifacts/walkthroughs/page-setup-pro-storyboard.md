# Storyboard: Spalten, Wasserzeichen und Seitenrand / Columns, watermark and page border

**Walkthrough ID:** page-setup-pro
**Features:** page-setup-pro
**Format:** 1280x800
**Title Card Duration:** 3s
**Step Duration:** 4s each
**Total Duration:** 19s
**Audio:** None (silent film with captions)
**Codec Target:** H.264, 1280x800

---

## Title Card

| Language | Title | Summary |
| :--- | :--- | :--- |
| DE | Spalten, Wasserzeichen und Seitenrand | Das Seitenlayout gibt einer Seite zwei Spalten, ein Wasserzeichen und einen Rand. |
| EN | Columns, watermark and page border | The page setup gives a page two columns, a watermark and a border. |

**Visual:** OpenWrite app at startup, showing the template gallery or a blank document.
**Caption (DE):** Spalten, Wasserzeichen und Seitenrand — Das Seitenlayout gibt einer Seite zwei Spalten, ein Wasserzeichen und einen Rand.
**Caption (EN):** Columns, watermark and page border — The page setup gives a page two columns, a watermark and a border.
**Duration:** 3 seconds

---

## Steps

### Step 1: page-setup-pro

| Language | Caption |
| :--- | :--- |
| DE | Auf der Registerkarte `Layout` das Seitenlayout öffnen. |
| EN | Open the page setup on the `Layout` tab. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 3s

---

### Step 2: page-setup-pro

| Language | Caption |
| :--- | :--- |
| DE | Unter Spalten zwei Spalten mit Trennlinie wählen. |
| EN | Under Columns, choose two columns with a divider line. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 7s

---

### Step 3: page-setup-pro

| Language | Caption |
| :--- | :--- |
| DE | Das Wasserzeichen einschalten und seinen Text eingeben. |
| EN | Switch the watermark on and enter its text. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 11s

---

### Step 4: page-setup-pro

| Language | Caption |
| :--- | :--- |
| DE | Den Seitenrand einschalten und Linienart und Linienfarbe wählen. |
| EN | Switch the page border on and choose its line style and colour. |

**Visual:** Screen recording of the app performing the action described.
**Duration:** 4 seconds
**Keyframe Time:** 15s

---

## Recording Notes

1. Start from a clean browser state (no tour, locale set to `de`).
2. Use `npm run dev` or `vite preview` against the production build.
3. Record at 1280x800 with `--mute-audio` flag.
4. Each step should be a clean, deliberate action — no rushed movements.
5. Poster frame = first frame of the title card.
6. Captions provided as WebVTT (bilingual: DE default, EN alternative).

## Files to Produce

- `public/help/videos/page-setup-pro.mp4` (H.264, silent)
- `public/help/videos/page-setup-pro.png` (poster, 1280x800)
- `public/help/videos/page-setup-pro.vtt` (WebVTT captions)
