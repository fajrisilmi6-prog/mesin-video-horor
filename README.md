# 🎬 Mesin Video Horor (Remotion + Three.js + GitHub Actions)

Mesin fleksibel untuk membuat **video motion horor** — bukan hanya Pocong.
Cerita didefinisikan di folder `stories/`, **GitHub Actions merotasi satu cerita tiap hari**:
synthesise audio (edge-tts) → hitung timeline → render 3D → simpan sebagai artifact.

Sudah ada 5 cerita: **Pocong · Kuntilanak · Genderuwo · Sundel Bolong · Leak**
(+ katalog hantu seluruh dunia & luar angkasa di [`docs/hantu-dunia.md`](docs/hantu-dunia.md)).

## Arsitektur

```
stories/<id>.json        #Definisi cerita: judul, tema, shot, narasi 6 segmen
scripts/synth.mjs        #Sintesis audio: edge-tts (id-ID-ArdiNeural) + efek serak ffmpeg
scripts/prepare.mjs      #Hitung timeline dari durasi audio → src/generated/story.ts
src/generated/story.ts   #AUTO-GENERATED (di-regenerate tiap build)
src/three/Scene.tsx      #Scene 3D: pemakaman, entitas (shroud/specter/brute), kamera per-shot
src/overlays.tsx         #Judul, caption, grain, vignette, flash, kartu ending
src/PocongVideo.tsx      #Perakitan: scene + teks + audio
.github/workflows/
  daily-render.yml       #⏰ Cron harian 00:00 WIB + rotasi cerita
  render.yml             #🎬 Render manual (pilih 1 cerita atau "all")
  ci.yml                 #✅ Validasi semua cerita + tsc di tiap push
docs/hantu-dunia.md      #Riset hantu seluruh dunia + luar angkasa
```

## Menjalankan lokal

```bash
npm ci
pip install edge-tts                      # sekali saja

STORY_ID=kuntilanak npm run synth          # buat audio (edge-tts + efek)
STORY_ID=kuntilanak npm run story          # generate timeline
npm run render                             # → out/video.mp4
npm start                                  # Remotion Studio
```

## Format cerita (`stories/<id>.json`)

```jsonc
{
  "id": "kuntilanak",
  "title": "KUNTILANAK",
  "subtitle": "TAWA YANG MENGIKUTI",
  "watermark": "FOLKOR HOROR INDONESIA",
  "endingText": "JANGAN PERNAH TERTAWA BALIK",
  "theme": {
    "entity": "specter",          // shroud | specter | brute | lanky
    "entityColor": "#e8e6e1",     // warna tubuh
    "faceColor": "#efece4", "eyeColor": "#0a0a0a", "hairColor": "#0b0b0d",
    "fog": "#05070a", "ambient": "#4a5570", "ground": "#0d1013",
    "moon": "#e8edf8",
    "redVariant": false           // pocong merah (khusus shot "reveal")
  },
  "shots": ["wide","approach","track","closeup","reveal","chase"],
  "voice": {"id": "id-ID-ArdiNeural", "pitch": "+0Hz", "rate": "-10%"},
  "segments": [ /* 6× { audio, caption, narration } */ ]
}
```

**Shot** menentukan kamera + posisi/perilaku entitas per segmen:
`wide` (siluet jauh) → `approach` (melayang dekat kubur) → `track` (melompat melintas) →
`closeup` (wajah) → `reveal` (varian kedua muncul) → `chase` (menuju kamera → jump-scare).

## GitHub Actions (3 YAML)

| Workflow | Trigger | Fungsi |
|---|---|---|
| `daily-render.yml` | ⏰ cron 17:00 UTC = **00:00 WIB** + manual | Rotasi cerita (`run_number % jumlah_cerita`) → synth audio → prepare → render → **artifact 30 hari** |
| `render.yml` | 🎬 manual | Pilih `story` atau `all` (matrix, paralel) |
| `ci.yml` | push/PR | Validasi semua JSON cerita + `tsc` |

Semua audio **dibuat oleh Actions** (edge-tts → efek pitch/echo serak via ffmpeg), bukan oleh mesin lokal.
`REMOTION_SEED` unik tiap run → layout makam selalu berbeda tiap hari.

### Pasang di repo kamu

1. Buat repo kosong di github.com → **New repository**.
2. Extract isi proyek ini, lalu:
   ```bash
   git init && git add . && git commit -m "Mesin video horor"
   git branch -M main
   git remote add origin https://github.com/<username>/<nama-repo>.git
   git push -u origin main
   ```
3. Tab **Actions** → aktifkan workflow → klik **Run workflow** untuk uji.
4. Hasil: **Actions → run → Artifacts** (`horor-<cerita>-<run>.mp4`).

> Kuota gratis 2.000 menit/bulan ≈ 200 render (±10 menit/run) — rotasi harian aman.

### (Opsional) Auto-upload ke Google Drive

Butuh *service account* Google Cloud kamu sendiri: simpan JSON-nya sebagai secret
`GDRIVE_SERVICE_ACCOUNT` di Settings → Secrets and variables → Actions, lalu tambahkan step
upload setelah render (bisa saya bantu susun).

## Menambah cerita baru

1. Salin templat `stories/pocong.json` → `stories/<id>.json`, tulis narasi 6 segmen.
2. `STORY_ID=<id> npm run synth && STORY_ID=<id> npm run story`
3. Cek visual: `npx remotion still src/index.ts Horror --frame=900 out/uji.png`
4. Push — otomatis masuk rotasi harian.

Ide cerita dari riset dunia & luar angkasa (Krasue, La Llorona, Salyut-7 "Tujuh Malaikat",
satelit zombie, kosmonot hantu, dll.) tercantum di `docs/hantu-dunia.md`.
