# AGENTS.md

## Overview
**Endless Time (莫比乌斯星环影像志)** is a zero-build 3D WebGL Möbius ring photo gallery using vanilla JS, Three.js r162, GSAP 3.12.5, and custom GLSL shaders.

## Commands
- Preview locally (with real-time `/api/notes` persistence): `npm start` (runs `python3 skills/mobius-album-installer/scripts/setup_album.py --serve-only --port 8080`)
- One-click photo folder import & launch:
  `python3 skills/mobius-album-installer/scripts/setup_album.py "<PHOTOS_DIR>" --background --open`
- Stop background server:
  `python3 skills/mobius-album-installer/scripts/setup_album.py --stop`

## Architecture & Script Load Order
No bundler or transpiler is used. `index.html` loads global IIFE scripts strictly in order:
1. `vendor/three.global.min.js`, `vendor/gsap.min.js`
2. `assets/photos-catalog.js` (`window.ALBUM_PHOTO_CATALOG`)
3. `assets/photos-inline.js` (`window.ALBUM_INLINE_PHOTOS`, `file://` Base64 fallback)
4. `assets/album-notes.js` (`window.ALBUM_NOTES_STORE`, `file://` mirror of `assets/album-notes.json`)
5. `music/playlist.js` (`window.ALBUM_MUSIC_PLAYLIST`)
6. `js/exif.js` (`window.AlbumExif`) — binary EXIF capture-time extractor & SHA-256 fingerprinter
7. `js/notes.js` (`window.AlbumNotes`) — non-destructive portable notes store (`/api/notes` + `localStorage` + JSON export/import)
8. `js/photos.js` (`window.AlbumPhotos`) — canvas alabaster framing & texture loading
9. `js/audio.js` (`window.AlbumAudio`) — ambient music playlist & GSAP fade controls
10. `js/starfield.js` (`window.CosmicEnvironment`) — sky dome, 4,400 stars, stardust ribbon
11. `js/postprocess.js` (`window.BokehComposer`) — multi-scale optical bokeh + Layer 1 sharp card
12. `js/app.js` — 78-slice Möbius geometry, spring toaster pop-up, orbit/scrubber/focus & in-place editing loop

## Key Rules
- Keep zero-build compatibility (no npm dependencies, no required ESM bundling).
- Preserve `SLICE_COUNT = 78`, `RING_RADIUS = 3.82`, and in-plane (`_vecNp`, `_vecB`) pop-up translation in `js/app.js` to maintain zero-collision card physics.
- When changing default photos, keep `assets/photos/`, `assets/photos-catalog.js`, and `assets/photos-inline.js` in sync.
- Do not strip or alter the license header in `vendor/gsap.min.js` (GSAP is proprietary under the Standard "No Charge" GreenSock License, not Apache-2.0).
- Do not modify `skills/mobius-album-installer/scripts/setup_album.py` to require third-party Python packages; keep it Python 3 stdlib-only.
