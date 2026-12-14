#!/usr/bin/env node
// Menyiapkan timeline video dari durasi audio narasi cerita pilihan.
// Pakai : STORY_ID=kuntilanak node scripts/prepare.mjs
// Output: src/generated/story.ts (dipakai Remotion saat render)

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';

const FPS = 30;
const LEAD = 66; // jeda (frame) sebelum narasi pertama
const GAP = 42; // jeda antar segmen
const TAIL = 196; // jump-scare + kartu ending setelah segmen terakhir

const storyId = process.env.STORY_ID || process.argv[2] || 'pocong';
const root = process.cwd();
const storyPath = path.join(root, 'stories', `${storyId}.json`);
if (!fs.existsSync(storyPath)) {
  console.error(`Cerita tidak ditemukan: ${storyPath}`);
  process.exit(1);
}
const story = JSON.parse(fs.readFileSync(storyPath, 'utf8'));

const home = os.homedir();
const localFfprobe = path.join(home, 'bin', 'ffprobe');
const ffprobe =
  process.env.FFPROBE || (fs.existsSync(localFfprobe) ? localFfprobe : 'ffprobe');

const durOf = (file) => {
  const p = path.join(root, 'public', 'audio', 'story', storyId, file);
  if (!fs.existsSync(p)) {
    console.error(`Audio belum ada: ${p}\nSintesis narasi dulu sebelum prepare.`);
    process.exit(1);
  }
  const out = execFileSync(
    ffprobe,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p],
    {encoding: 'utf8'}
  );
  return parseFloat(out.trim());
};

let cursor = LEAD;
const segments = story.segments.map((seg) => {
  const seconds = durOf(seg.audio);
  const dur = Math.round(seconds * FPS);
  const from = cursor;
  cursor = from + dur + GAP;
  return {...seg, from, dur, seconds: Math.round(seconds * 100) / 100};
});

const last = segments[segments.length - 1];
const scare = last.from + last.dur + 2;
const total = scare + TAIL;

const data = {
  id: story.id,
  title: story.title,
  subtitle: story.subtitle,
  watermark: story.watermark,
  endingText: story.endingText,
  theme: story.theme,
  shots: story.shots,
  segments,
  scare,
  total,
  fps: FPS,
};

const outDir = path.join(root, 'src', 'generated');
fs.mkdirSync(outDir, {recursive: true});
const banner = `// AUTO-GENERATED oleh scripts/prepare.mjs — JANGAN diedit manual\n// Cerita: ${storyId} · total ${total} frame (${(total / FPS).toFixed(1)} dtk)\n`;
fs.writeFileSync(
  path.join(outDir, 'story.ts'),
  `${banner}export const STORY = ${JSON.stringify(data, null, 2)};\n`
);

console.log(`✓ Cerita : ${storyId} (${story.title})`);
console.log(`✓ Segmen : ${segments.length}`);
segments.forEach((s, i) =>
  console.log(`   s${i + 1}  mulai=${String(s.from).padStart(4)}  dur=${String(s.dur).padStart(3)}f  (${s.seconds}s)`)
);
console.log(`✓ Scare  : frame ${scare}`);
console.log(`✓ Total  : ${total} frame = ${(total / FPS).toFixed(1)} detik`);
console.log(`→ src/generated/story.ts`);
