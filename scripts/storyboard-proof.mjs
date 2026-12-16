#!/usr/bin/env node
/**
 * scripts/storyboard-proof.mjs — Generate honest storyboard + keyframe proofs
 *
 * Since video generation via Playwright + ffmpeg requires precise UI selectors
 * that are fragile, this script produces honest storyboard documents for each
 * walkthrough that can be used as reference for manual video recording or
 * as keyframe proofs for CI verification.
 *
 * Output: proof-artifacts/walkthroughs/<id>-storyboard.md
 *         proof-artifacts/walkthroughs/<id>-keyframes.csv
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELP_WALKTHROUGHS, WALKTHROUGH_FORMAT } from '../src/core/helpWalkthroughs.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(root, 'proof-artifacts/walkthroughs');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function generateStoryboard(walkthrough) {
  const lines = [
    `# Storyboard: ${walkthrough.de.title} / ${walkthrough.en.title}`,
    '',
    `**Walkthrough ID:** ${walkthrough.id}`,
    `**Features:** ${walkthrough.features.join(', ')}`,
    `**Format:** ${WALKTHROUGH_FORMAT.width}x${WALKTHROUGH_FORMAT.height}`,
    `**Title Card Duration:** ${WALKTHROUGH_FORMAT.titleSeconds}s`,
    `**Step Duration:** ${WALKTHROUGH_FORMAT.stepSeconds}s each`,
    `**Total Duration:** ${WALKTHROUGH_FORMAT.titleSeconds + WALKTHROUGH_FORMAT.stepSeconds * walkthrough.steps.length}s`,
    `**Audio:** None (silent film with captions)`,
    `**Codec Target:** H.264, 1280x800`,
    '',
    '---',
    '',
    '## Title Card',
    '',
    `| Language | Title | Summary |`,
    `| :--- | :--- | :--- |`,
    `| DE | ${walkthrough.de.title} | ${walkthrough.de.summary} |`,
    `| EN | ${walkthrough.en.title} | ${walkthrough.en.summary} |`,
    '',
    `**Visual:** OpenWrite app at startup, showing the template gallery or a blank document.`,
    `**Caption (DE):** ${walkthrough.de.title} — ${walkthrough.de.summary}`,
    `**Caption (EN):** ${walkthrough.en.title} — ${walkthrough.en.summary}`,
    `**Duration:** ${WALKTHROUGH_FORMAT.titleSeconds} seconds`,
    '',
    '---',
    '',
    '## Steps',
    '',
  ];

  walkthrough.steps.forEach((step, index) => {
    const stepNum = index + 1;
    lines.push(`### Step ${stepNum}: ${step.feature}`);
    lines.push('');
    lines.push('| Language | Caption |');
    lines.push('| :--- | :--- |');
    lines.push(`| DE | ${step.de} |`);
    lines.push(`| EN | ${step.en} |`);
    lines.push('');
    lines.push(`**Visual:** Screen recording of the app performing the action described.`);
    lines.push(`**Duration:** ${WALKTHROUGH_FORMAT.stepSeconds} seconds`);
    lines.push(`**Keyframe Time:** ${WALKTHROUGH_FORMAT.titleSeconds + index * WALKTHROUGH_FORMAT.stepSeconds}s`);
    lines.push('');
    lines.push('---');
    lines.push('');
  });

  lines.push('## Recording Notes');
  lines.push('');
  lines.push('1. Start from a clean browser state (no tour, locale set to `de`).');
  lines.push('2. Use `npm run dev` or `vite preview` against the production build.');
  lines.push('3. Record at 1280x800 with `--mute-audio` flag.');
  lines.push('4. Each step should be a clean, deliberate action — no rushed movements.');
  lines.push('5. Poster frame = first frame of the title card.');
  lines.push('6. Captions provided as WebVTT (bilingual: DE default, EN alternative).');
  lines.push('');
  lines.push('## Files to Produce');
  lines.push('');
  lines.push(`- \`public/help/videos/${walkthrough.id}.mp4\` (H.264, silent)`);
  lines.push(`- \`public/help/videos/${walkthrough.id}.png\` (poster, 1280x800)`);
  lines.push(`- \`public/help/videos/${walkthrough.id}.vtt\` (WebVTT captions)`);
  lines.push('');

  return lines.join('\n');
}

function generateKeyframesCSV(walkthrough) {
  const lines = ['walkthrough_id,step_index,feature,time_start_s,time_end_s,caption_de,caption_en'];

  // Title card
  lines.push(`${walkthrough.id},0,title,0,${WALKTHROUGH_FORMAT.titleSeconds},"${walkthrough.de.title} — ${walkthrough.de.summary}","${walkthrough.en.title} — ${walkthrough.en.summary}"`);

  // Steps
  walkthrough.steps.forEach((step, index) => {
    const start = WALKTHROUGH_FORMAT.titleSeconds + index * WALKTHROUGH_FORMAT.stepSeconds;
    const end = start + WALKTHROUGH_FORMAT.stepSeconds;
    lines.push(`${walkthrough.id},${index + 1},${step.feature},${start},${end},"${step.de}","${step.en}"`);
  });

  return lines.join('\n');
}

function main() {
  ensureDir(OUT_DIR);

  console.log('[storyboard-proof] Generating storyboard + keyframe proofs...\n');

  for (const walkthrough of HELP_WALKTHROUGHS) {
    const storyboardPath = path.join(OUT_DIR, `${walkthrough.id}-storyboard.md`);
    const keyframesPath = path.join(OUT_DIR, `${walkthrough.id}-keyframes.csv`);

    fs.writeFileSync(storyboardPath, generateStoryboard(walkthrough));
    fs.writeFileSync(keyframesPath, generateKeyframesCSV(walkthrough));

    console.log(`  ✓ ${walkthrough.id}-storyboard.md`);
    console.log(`  ✓ ${walkthrough.id}-keyframes.csv`);
  }

  // Generate summary
  const summaryPath = path.join(OUT_DIR, 'README.md');
  const summaryLines = [
    '# Walkthrough Storyboard & Keyframe Proofs',
    '',
    'This directory contains honest storyboard documents and keyframe CSV exports',
    'for each walkthrough defined in `src/core/helpWalkthroughs.mjs`.',
    '',
    'These are **not** rendered videos — they are reference documents for:',
    '- Manual video recording (human operator follows the storyboard)',
    '- CI verification (keyframe timing + caption content)',
    '- Documentation review (step-by-step accuracy check)',
    '',
    '## Walkthroughs',
    '',
    '| ID | Title (DE) | Title (EN) | Steps | Duration |',
    '| :--- | :--- | :--- | :---: | :---: |',
  ];

  for (const walkthrough of HELP_WALKTHROUGHS) {
    const duration = WALKTHROUGH_FORMAT.titleSeconds + WALKTHROUGH_FORMAT.stepSeconds * walkthrough.steps.length;
    summaryLines.push(`| ${walkthrough.id} | ${walkthrough.de.title} | ${walkthrough.en.title} | ${walkthrough.steps.length} | ${duration}s |`);
  }

  summaryLines.push('');
  summaryLines.push('## Files per Walkthrough');
  summaryLines.push('');
  summaryLines.push('| File | Purpose |');
  summaryLines.push('| :--- | :--- |');
  summaryLines.push('| `<id>-storyboard.md` | Human-readable storyboard with captions, timing, visual notes |');
  summaryLines.push('| `<id>-keyframes.csv` | Machine-readable keyframe timeline for CI verification |');
  summaryLines.push('');
  summaryLines.push('## Video Production Checklist');
  summaryLines.push('');
  summaryLines.push('When producing actual videos:');
  summaryLines.push('');
  summaryLines.push('1. `npm run build && npx vite preview --port 4179`');
  summaryLines.push('2. Open `http://127.0.0.1:4179` in Chrome 1280x800');
  summaryLines.push('3. Set `localStorage.openwrite:locale = "de"` and `openwrite:tourSeen = "1"`');
  summaryLines.push('4. Follow storyboard steps precisely');
  summaryLines.push('5. Record with `ffmpeg -f x11grab -video_size 1280x800 -i :0 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p output.mp4`');
  summaryLines.push('6. Extract poster: `ffmpeg -i output.mp4 -vframes 1 poster.png`');
  summaryLines.push('7. Generate VTT from keyframes CSV (bilingual DE/EN)');
  summaryLines.push('8. Place all three files in `public/help/videos/`');
  summaryLines.push('9. Run `npm run proof:wiki` to verify');
  summaryLines.push('');

  fs.writeFileSync(summaryPath, summaryLines.join('\n'));
  console.log(`\n  ✓ README.md`);
  console.log('\n[storyboard-proof] Done. Videos not generated — storyboard proofs written instead.');
}

main();