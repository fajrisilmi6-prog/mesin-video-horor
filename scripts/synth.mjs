#!/usr/bin/env node
// Sintesis narasi cerita memakai edge-tts (GitHub Actions / lokal) + efek serak ffmpeg.
// Pakai : STORY_ID=genderuwo [FORCE_SYNTH=1] node scripts/synth.mjs
// FORCE_SYNTH=1 → regenerate semua audio dari teks narasi di stories/<id>.json

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';

const storyId = process.env.STORY_ID || process.argv[2] || 'pocong';
const FORCE = process.env.FORCE_SYNTH === '1';
const root = process.cwd();

const storyPath = path.join(root, 'stories', `${storyId}.json`);
if (!fs.existsSync(storyPath)) {
  console.error(`Cerita tidak ditemukan: ${storyPath}`);
  process.exit(1);
}
const story = JSON.parse(fs.readFileSync(storyPath, 'utf8'));
const voice = story.voice ?? {id: 'id-ID-ArdiNeural', pitch: '+0Hz', rate: '+0%'};

const home = os.homedir();
const resolveBin = (name) => {
  for (const p of [
    process.env[name.toUpperCase().replace(/-/g, '_')],
    path.join(home, 'bin', name),
    path.join(home, '.local', 'bin', name),
  ]) {
    if (p && fs.existsSync(p)) return p;
  }
  return name; // andalkan PATH (di GitHub Actions sudah terpasang)
};
const edgeTts = resolveBin('edge-tts');
const ffmpeg = resolveBin('ffmpeg');

// Efek suara serak-parau yang sama dengan pipeline asli
const EFFECTS =
  'asetrate=44100*0.87,aresample=44100,atempo=1.1494,' +
  'equalizer=f=170:t=q:w=1.2:g=6,equalizer=f=2600:t=q:w=1.4:g=-5,' +
  'aecho=0.7:0.85:55|170:0.28|0.18,highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11';

const outDir = path.join(root, 'public', 'audio', 'story', storyId);
fs.mkdirSync(outDir, {recursive: true});

let done = 0;
let skipped = 0;
let failed = 0;

for (const [i, seg] of story.segments.entries()) {
  const finalPath = path.join(outDir, seg.audio);
  if (fs.existsSync(finalPath) && !FORCE) {
    skipped++;
    continue;
  }
  const rawPath = path.join(outDir, `.raw_${seg.audio}`);
  try {
    console.log(`→ s${i + 1}: edge-tts (${voice.id}) ...`);
    execFileSync(
      edgeTts,
      [
        `--voice=${voice.id}`,
        `--rate=${voice.rate ?? '+0%'}`,
        `--pitch=${voice.pitch ?? '+0Hz'}`,
        `--text=${seg.narration}`,
        `--write-media=${rawPath}`,
      ],
      {stdio: 'pipe', timeout: 120000}
    );
    execFileSync(
      ffmpeg,
      ['-y', '-v', 'error', '-i', rawPath, '-af', EFFECTS, '-c:a', 'libmp3lame', '-b:a', '192k', finalPath],
      {stdio: 'pipe', timeout: 60000}
    );
    fs.rmSync(rawPath, {force: true});
    done++;
  } catch (err) {
    failed++;
    console.error(`✗ s${i + 1} gagal: ${err.message}`);
    if (fs.existsSync(finalPath)) {
      console.error('  → memakai audio lama yang sudah ada di repo');
      failed--;
    } else {
      process.exitCode = 1;
    }
  }
}

console.log(`✓ ${storyId}: ${done} disintesis, ${skipped} dilewati, ${failed} gagal`);
