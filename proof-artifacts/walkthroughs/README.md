# Walkthrough Storyboard & Keyframe Proofs

This directory contains honest storyboard documents and keyframe CSV exports
for each walkthrough defined in `src/core/helpWalkthroughs.mjs`.

These are **not** rendered videos — they are reference documents for:
- Manual video recording (human operator follows the storyboard)
- CI verification (keyframe timing + caption content)
- Documentation review (step-by-step accuracy check)

## Walkthroughs

| ID | Title (DE) | Title (EN) | Steps | Duration |
| :--- | :--- | :--- | :---: | :---: |
| track-changes | Änderungen aufzeichnen und annehmen | Record and accept changes | 5 | 23s |
| mail-merge | Serienbrief mit einer Empfängerliste | Mail merge with a recipient list | 5 | 23s |
| page-setup-pro | Spalten, Wasserzeichen und Seitenrand | Columns, watermark and page border | 4 | 19s |
| table-formulas | Tabelle sortieren und eine Summe rechnen | Sort a table and calculate a sum | 5 | 23s |

## Files per Walkthrough

| File | Purpose |
| :--- | :--- |
| `<id>-storyboard.md` | Human-readable storyboard with captions, timing, visual notes |
| `<id>-keyframes.csv` | Machine-readable keyframe timeline for CI verification |

## Video Production Checklist

When producing actual videos:

1. `npm run build && npx vite preview --port 4179`
2. Open `http://127.0.0.1:4179` in Chrome 1280x800
3. Set `localStorage.openwrite:locale = "de"` and `openwrite:tourSeen = "1"`
4. Follow storyboard steps precisely
5. Record with `ffmpeg -f x11grab -video_size 1280x800 -i :0 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p output.mp4`
6. Extract poster: `ffmpeg -i output.mp4 -vframes 1 poster.png`
7. Generate VTT from keyframes CSV (bilingual DE/EN)
8. Place all three files in `public/help/videos/`
9. Run `npm run proof:wiki` to verify
