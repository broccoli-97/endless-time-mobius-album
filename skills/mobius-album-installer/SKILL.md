---
name: mobius-album-installer
description: >-
  One-click installer and photo folder importer for Endless Time (3D Möbius Ring Cosmic Photo Gallery).
  Use this skill whenever the user wants to install, deploy, or launch the 3D Möbius photo album
  from a local folder of photos (e.g., "用这个文件夹的照片生成3D相册", "帮我安装莫比乌斯星环相册",
  "install mobius album with my photos", "turn this photo folder into a 3D gallery").
---

# Endless Time — One-Click 3D Möbius Album Installer

This skill lets any AI agent install **Endless Time (莫比乌斯星环影像志)** and turn a user's local photo folder into a live 3D WebGL Möbius Ring gallery in a single command. The user only needs to provide a local folder containing photos.

## Prerequisites

- **User input**: A local folder path containing images (`.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.avif`, `.bmp`; `.heic`/`.heif`/`.tiff` are auto-converted on macOS via `sips` or when Pillow is available).
- **Runtime**: Python 3 (standard library only — zero `npm install` or `pip install` needed).

## Workflow

1. **Confirm photo folder path**:
   If the user has not provided a photo folder path yet, ask them for the folder path (e.g. `~/Pictures/2026-trip`).

2. **Install, import photos, and launch in one command**:

   - **Case A — This skill directory (including `scripts/setup_album.py`) is installed locally**:
     Run [setup_album.py](./scripts/setup_album.py) directly:
     ```bash
     python3 "<SKILL_DIR>/scripts/setup_album.py" "<PHOTOS_DIR>" --background --open
     ```
     *(If you want to install into a specific folder, add `--dest "<TARGET_DIR>"`. Omit `--open` in headless environments.)*

   - **Case B — Only the text of `SKILL.md` was pasted into the prompt (no local `scripts/` folder)**:
     Clone the repository and invoke the bundled script:
     ```bash
     git clone --depth 1 https://github.com/broccoli-97/endless-time-mobius-album.git endless-time-mobius-album
     python3 endless-time-mobius-album/skills/mobius-album-installer/scripts/setup_album.py "<PHOTOS_DIR>" --dest endless-time-mobius-album --background --open
     ```

   What `setup_album.py` automatically handles:
   - Clones `broccoli-97/endless-time-mobius-album` (or downloads the GitHub tarball if `git` is unavailable) when `--dest` does not yet contain the project.
   - Recursively scans `<PHOTOS_DIR>` (skipping hidden files), extracts genuine EXIF capture timestamps (pure Python for JPEG/TIFF/PNG/WebP/HEIF + macOS `sips` for HEIC/TIFF) and SHA-256 content fingerprints from the untouched original files, converts `.heic`/`.heif`/`.tiff` and downscales oversized photos (`> 4 MB`) on macOS, and evenly samples up to 78 photos to fit the 78-slice 3D Möbius sculpture.
   - Generates `assets/photos-catalog.js` (with `id`, `sourceFile`, `capturedAt`, and clean empty captions ready for in-place writing) and `assets/photos-inline.js` (offline `file://` Base64 fallback when total photo size `<= 20 MB`), while preserving existing `assets/album-notes.json` and auto-merging `<PHOTOS_DIR>/album-notes.json` if present.
   - Starts a detached stdlib local HTTP server (`127.0.0.1:8080`, auto-probing free ports) with built-in real-time `GET/POST /api/notes` atomic persistence to `assets/album-notes.json` (and `assets/album-notes.js`), verifies `HTTP 200` on `/index.html`, opens the browser, and exits cleanly with the URL and PID.

3. **Verify & report to the user**:
   - Confirm command exit code `0` and that stdout contains `[ready] Endless Time is running at: http://127.0.0.1:<PORT>`.
   - Share the clickable local URL, imported photo count, and installed project path with the user.

## Optional Follow-Ups (Only if User Requests)

- **Write & edit notes in place**: Focus any custom photo and click the right-side area to write directly; for photos that already have text, hover the right-side text to reveal 「修改」 or double-click any title/line (or press `E`) to edit seamlessly in place. Edits auto-save in real time to `<DEST>/assets/album-notes.json` without modifying photo files.
- **Migrate or back up notes**: Copy `<DEST>/assets/album-notes.json` (or use in-page「手记 → 导出手记备份」) alongside your photo folder — re-importing via `setup_album.py` or「手记 → 导入手记恢复」automatically re-links notes by SHA-256 photo content hash (custom sidecar path also supported via `--notes-file`).
- **Customize background music**: Put `.mp3`/`.flac`/`.wav`/`.m4a` files in `<DEST>/music/` and add entries to `<DEST>/music/playlist.js` (or use the in-page「歌单 → 导入音乐」button).
- **Serve without re-importing**:
  ```bash
  python3 "<DEST>/skills/mobius-album-installer/scripts/setup_album.py" --serve-only --dest "<DEST>" --port 8080
  ```
- **Stop the background server**:
  ```bash
  python3 "<DEST>/skills/mobius-album-installer/scripts/setup_album.py" --stop --dest "<DEST>"
  ```
