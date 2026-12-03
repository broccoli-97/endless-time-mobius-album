#!/usr/bin/env python3
"""
Endless Time — One-Click Installer, Photo Folder Importer & Local Server Launcher.

Zero third-party Python dependencies (Python 3 standard library only).
Supports cloning/downloading the repository if not yet installed locally,
importing any folder of user photos (including macOS HEIC/TIFF conversion via sips),
extracting genuine EXIF capture timestamps and SHA-256 content fingerprints,
maintaining a portable sidecar notes file (assets/album-notes.json),
and launching a local HTTP preview server with real-time /api/notes persistence.
"""

from __future__ import annotations

import argparse
import base64
import datetime
import functools
import hashlib
import http.server
import io
import json
import mimetypes
import os
import re
import shutil
import signal
import socket
import socketserver
import struct
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

REPO_URL = "https://github.com/broccoli-97/endless-time-mobius-album.git"
TARBALL_URL = (
    "https://github.com/broccoli-97/endless-time-mobius-album/archive/refs/heads/main.tar.gz"
)
DEFAULT_MAX_PHOTOS = 78
INLINE_SIZE_LIMIT_BYTES = 20 * 1024 * 1024  # 20 MB
LARGE_IMAGE_THRESHOLD_BYTES = 4 * 1024 * 1024  # 4 MB
MAX_API_BODY_BYTES = 5 * 1024 * 1024  # 5 MB

NATIVE_WEB_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".bmp"}
CONVERTIBLE_EXTS = {".heic", ".heif", ".tif", ".tiff"}
ALL_SUPPORTED_EXTS = NATIVE_WEB_EXTS | CONVERTIBLE_EXTS

DATE_RE = re.compile(
    r"^(\d{4})[-:./](\d{2})[-:./](\d{2})(?:[T\s]+(\d{2}):(\d{2})(?::(\d{2}))?)?"
)


def is_project_dir(path: Path) -> bool:
    return (path / "index.html").is_file() and (path / "js" / "app.js").is_file()


def resolve_dest(dest_arg: Optional[str]) -> Path:
    if dest_arg:
        return Path(os.path.expanduser(dest_arg)).resolve()

    script_path = Path(__file__).resolve()
    if len(script_path.parents) >= 4:
        candidate_repo = script_path.parents[3]
        if is_project_dir(candidate_repo):
            return candidate_repo

    cwd = Path.cwd().resolve()
    if is_project_dir(cwd):
        return cwd

    return cwd / "endless-time-mobius-album"


def safe_extract_tar(tar: tarfile.TarFile, dest: Path) -> None:
    dest_resolved = dest.resolve()
    members = tar.getmembers()
    if not members:
        raise RuntimeError("Downloaded archive is empty.")

    top_prefix = members[0].name.split("/")[0]
    dest.mkdir(parents=True, exist_ok=True)

    for member in members:
        parts = Path(member.name).parts
        if not parts:
            continue
        rel_parts = parts[1:] if parts[0] == top_prefix else parts
        if not rel_parts:
            continue
        target = (dest_resolved / Path(*rel_parts)).resolve()
        if not str(target).startswith(str(dest_resolved) + os.sep) and target != dest_resolved:
            raise RuntimeError(f"Unsafe path in archive: {member.name}")

        if member.isdir():
            target.mkdir(parents=True, exist_ok=True)
        elif member.isfile():
            target.parent.mkdir(parents=True, exist_ok=True)
            src_f = tar.extractfile(member)
            if src_f is not None:
                with src_f, open(target, "wb") as out_f:
                    shutil.copyfileobj(src_f, out_f)


def ensure_project_installed(dest: Path) -> None:
    if is_project_dir(dest):
        print(f"[install] Using existing project at: {dest}")
        return

    print(f"[install] Installing Endless Time into: {dest}")
    git_bin = shutil.which("git")
    if git_bin:
        dest.parent.mkdir(parents=True, exist_ok=True)
        res = subprocess.run(
            [git_bin, "clone", "--depth", "1", REPO_URL, str(dest)],
            capture_output=True,
            text=True,
        )
        if res.returncode == 0 and is_project_dir(dest):
            print("[install] Cloned repository via git.")
            return
        print(
            f"[install] git clone failed ({res.stderr.strip() or res.returncode}); "
            "falling back to tarball download..."
        )
        if dest.exists() and not is_project_dir(dest):
            shutil.rmtree(dest, ignore_errors=True)

    print(f"[install] Downloading tarball: {TARBALL_URL}")
    req = urllib.request.Request(TARBALL_URL, headers={"User-Agent": "mobius-album-installer/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        raw = resp.read()
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as tar:
        safe_extract_tar(tar, dest)

    if not is_project_dir(dest):
        raise RuntimeError(f"Project installation failed; index.html missing in {dest}")
    print("[install] Extracted repository archive successfully.")


def natural_key(text: str) -> List[object]:
    return [int(tok) if tok.isdigit() else tok.lower() for tok in re.split(r"(\d+)", text)]


# ----------------------------------------------------------------------------
# Pure-Python EXIF Capture-Time Extraction & SHA-256 Fingerprinting
# ----------------------------------------------------------------------------
def normalize_date_string(raw: Optional[str]) -> Optional[str]:
    if not raw or not isinstance(raw, str):
        return None
    cleaned = raw.replace("\x00", "").strip()
    if not cleaned:
        return None
    m = DATE_RE.match(cleaned)
    if not m:
        return None

    year, month, day = int(m.group(1)), int(m.group(2)), int(m.group(3))
    has_time = m.group(4) is not None and m.group(5) is not None
    hour = int(m.group(4)) if has_time else 0
    minute = int(m.group(5)) if has_time else 0
    second = int(m.group(6)) if m.group(6) is not None else 0

    if not (1970 <= year <= 2100 and 1 <= month <= 12 and 1 <= day <= 31):
        return None
    if not (0 <= hour <= 23 and 0 <= minute <= 59 and 0 <= second <= 59):
        return None

    try:
        datetime.date(year, month, day)
    except ValueError:
        return None

    date_part = f"{year:04d}-{month:02d}-{day:02d}"
    if not has_time:
        return date_part
    return f"{date_part} {hour:02d}:{minute:02d}:{second:02d}"


def _read_ifd_ascii(
    data: bytes, tiff_start: int, entry_offset: int, count: int, endian: str
) -> Optional[str]:
    if count <= 0 or count > 256:
        return None
    val_field = entry_offset + 8
    if count <= 4:
        str_offset = val_field
    else:
        if val_field + 4 > len(data):
            return None
        rel = struct.unpack_from(endian + "I", data, val_field)[0]
        str_offset = tiff_start + rel
    if str_offset < tiff_start or str_offset + count > len(data):
        return None
    raw = data[str_offset : str_offset + count]
    return raw.split(b"\x00", 1)[0].decode("ascii", errors="ignore")


def _parse_ifd(
    data: bytes, tiff_start: int, ifd_rel_offset: int, endian: str
) -> Optional[Dict[str, Any]]:
    ifd_offset = tiff_start + ifd_rel_offset
    if ifd_offset < tiff_start or ifd_offset + 2 > len(data):
        return None
    entry_count = struct.unpack_from(endian + "H", data, ifd_offset)[0]
    info: Dict[str, Any] = {
        "exif_ifd": None,
        "dt_orig": None,
        "dt_dig": None,
        "dt": None,
    }
    for i in range(entry_count):
        off = ifd_offset + 2 + i * 12
        if off + 12 > len(data):
            break
        tag, typ, cnt = struct.unpack_from(endian + "HHI", data, off)
        if tag == 0x8769:
            info["exif_ifd"] = struct.unpack_from(endian + "I", data, off + 8)[0]
        elif typ == 2:
            if tag == 0x9003:
                info["dt_orig"] = _read_ifd_ascii(data, tiff_start, off, cnt, endian)
            elif tag == 0x9004:
                info["dt_dig"] = _read_ifd_ascii(data, tiff_start, off, cnt, endian)
            elif tag == 0x0132:
                info["dt"] = _read_ifd_ascii(data, tiff_start, off, cnt, endian)
    return info


def _parse_tiff_capture_time(data: bytes, tiff_start: int) -> Optional[str]:
    if tiff_start < 0 or tiff_start + 8 > len(data):
        return None
    bom = data[tiff_start : tiff_start + 2]
    if bom == b"II":
        endian = "<"
    elif bom == b"MM":
        endian = ">"
    else:
        return None

    magic, ifd0_rel = struct.unpack_from(endian + "HI", data, tiff_start + 2)
    if magic != 42:
        return None

    ifd0 = _parse_ifd(data, tiff_start, ifd0_rel, endian)
    if not ifd0:
        return None

    if ifd0["exif_ifd"] is not None:
        exif_ifd = _parse_ifd(data, tiff_start, ifd0["exif_ifd"], endian)
        if exif_ifd:
            for key in ("dt_orig", "dt_dig"):
                dt = normalize_date_string(exif_ifd.get(key))
                if dt:
                    return dt

    for key in ("dt_orig", "dt_dig", "dt"):
        dt = normalize_date_string(ifd0.get(key))
        if dt:
            return dt
    return None


def _parse_jpeg_capture_time(data: bytes) -> Optional[str]:
    if len(data) < 4 or data[:2] != b"\xff\xd8":
        return None
    off = 2
    n = len(data)
    while off + 4 <= n:
        if data[off] != 0xFF:
            off += 1
            continue
        while off < n and data[off] == 0xFF:
            off += 1
        if off >= n:
            break
        marker = data[off]
        off += 1
        if marker in (0xDA, 0xD9):
            break
        if marker == 0x01 or 0xD0 <= marker <= 0xD8:
            continue
        if off + 2 > n:
            break
        seg_len = struct.unpack_from(">H", data, off)[0]
        if seg_len < 2:
            break
        if marker == 0xE1 and off + 8 <= n and data[off + 2 : off + 8] == b"Exif\x00\x00":
            dt = _parse_tiff_capture_time(data, off + 8)
            if dt:
                return dt
        off += seg_len
    return None


def _parse_png_capture_time(data: bytes) -> Optional[str]:
    if len(data) < 24 or data[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    off = 8
    n = len(data)
    text_fallback: Optional[str] = None
    while off + 12 <= n:
        length = struct.unpack_from(">I", data, off)[0]
        chunk_type = data[off + 4 : off + 8]
        start = off + 8
        if start + length > n:
            break
        if chunk_type == b"eXIf":
            dt = _parse_tiff_capture_time(data, start)
            if dt:
                return dt
        elif chunk_type == b"tEXt" and not text_fallback and 6 < length < 512:
            payload = data[start : start + length]
            if b"\x00" in payload:
                k_raw, v_raw = payload.split(b"\x00", 1)
                k = k_raw.decode("latin-1", errors="ignore").strip().lower()
                if k in ("creation time", "exif:datetimeoriginal", "date:create"):
                    parsed = normalize_date_string(v_raw.decode("latin-1", errors="ignore"))
                    if parsed:
                        text_fallback = parsed
        elif chunk_type == b"IEND":
            break
        off = start + length + 4
    return text_fallback


def _parse_webp_capture_time(data: bytes) -> Optional[str]:
    if len(data) < 20 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        return None
    off = 12
    n = len(data)
    while off + 8 <= n:
        fourcc = data[off : off + 4]
        size = struct.unpack_from("<I", data, off + 4)[0]
        start = off + 8
        if start + size > n:
            break
        if fourcc == b"EXIF":
            tiff_start = start + 6 if data[start : start + 6] == b"Exif\x00\x00" else start
            dt = _parse_tiff_capture_time(data, tiff_start)
            if dt:
                return dt
        off = start + size + (size % 2)
    return None


def _scan_embedded_exif(data: bytes) -> Optional[str]:
    pos = 0
    while True:
        idx = data.find(b"Exif\x00\x00", pos)
        if idx == -1:
            return None
        dt = _parse_tiff_capture_time(data, idx + 6)
        if dt:
            return dt
        pos = idx + 6


def extract_capture_time(src: Path, sips_bin: Optional[str]) -> Optional[str]:
    """
    Extracts genuine embedded capture time from the original image file.
    Never falls back to filesystem mtime/ctime; returns None if not recorded.
    """
    try:
        with open(src, "rb") as f:
            head = f.read(1024 * 1024)
    except OSError:
        return None

    dt: Optional[str] = None
    if head[:2] == b"\xff\xd8":
        dt = _parse_jpeg_capture_time(head)
    elif head[:8] == b"\x89PNG\r\n\x1a\n":
        dt = _parse_png_capture_time(head)
    elif head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        dt = _parse_webp_capture_time(head)
    elif head[:2] in (b"II", b"MM"):
        dt = _parse_tiff_capture_time(head, 0)
    else:
        dt = _scan_embedded_exif(head)

    if dt:
        return dt

    # macOS sips reads native EXIF creation metadata from HEIC/HEIF/TIFF/JPEG
    # and outputs nothing (or <nil>) when the photo has no embedded creation date.
    if sips_bin:
        try:
            res = subprocess.run(
                [sips_bin, "-g", "creation", str(src)],
                capture_output=True,
                text=True,
                timeout=5,
            )
            if res.returncode == 0:
                for line in res.stdout.splitlines():
                    if "creation:" in line:
                        val = line.split("creation:", 1)[1].strip()
                        if val and val.lower() != "<nil>":
                            parsed = normalize_date_string(val)
                            if parsed:
                                return parsed
        except Exception:
            pass

    return None


def compute_photo_id(src: Path) -> str:
    h = hashlib.sha256()
    with open(src, "rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return f"sha256:{h.hexdigest()[:24]}"


# ----------------------------------------------------------------------------
# Portable Sidecar Notes Store (assets/album-notes.json + assets/album-notes.js)
# ----------------------------------------------------------------------------
def _empty_notes_doc() -> Dict[str, Any]:
    return {
        "schemaVersion": 1,
        "album": "Endless Time",
        "updatedAt": None,
        "notes": {},
    }


def _iso_now() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")


def _parse_iso_ts(val: Any) -> float:
    if not isinstance(val, str) or not val.strip():
        return 0.0
    try:
        s = val.strip()
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        return datetime.datetime.fromisoformat(s).timestamp()
    except ValueError:
        return 0.0


def _sanitize_note_record(rec: Any) -> Optional[Dict[str, Any]]:
    if not isinstance(rec, dict):
        return None
    title = rec.get("title", "")
    title = title.strip() if isinstance(title, str) else ""
    raw_lines = rec.get("lines", [])
    lines: List[str] = []
    if isinstance(raw_lines, list):
        for ln in raw_lines:
            text = str("" if ln is None else ln).replace("\r", "").rstrip()
            if text.strip():
                lines.append(text)

    out: Dict[str, Any] = {
        "title": title,
        "lines": lines,
        "updatedAt": rec.get("updatedAt") if isinstance(rec.get("updatedAt"), str) else _iso_now(),
    }
    for opt_key in ("capturedAt", "sourceFile", "galleryFile"):
        val = rec.get(opt_key)
        if isinstance(val, str) and val.strip():
            out[opt_key] = val.strip()
    return out


def read_notes_file(notes_path: Path) -> Dict[str, Any]:
    if not notes_path.is_file():
        return _empty_notes_doc()
    try:
        parsed = json.loads(notes_path.read_text(encoding="utf-8"))
        if isinstance(parsed, dict) and isinstance(parsed.get("notes"), dict):
            clean_notes: Dict[str, Any] = {}
            for pid, rec in parsed["notes"].items():
                if not isinstance(pid, str) or not pid.strip():
                    continue
                if isinstance(rec, dict) and rec.get("deleted") is True:
                    continue
                sanitized = _sanitize_note_record(rec)
                if sanitized is not None:
                    clean_notes[pid] = sanitized
            return {
                "schemaVersion": 1,
                "album": "Endless Time",
                "updatedAt": parsed.get("updatedAt") if isinstance(parsed.get("updatedAt"), str) else None,
                "notes": clean_notes,
            }
    except Exception:
        pass
    return _empty_notes_doc()


def _atomic_write_text(target: Path, content: str) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=str(target.parent), prefix=f".{target.name}.", suffix=".tmp")
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, target)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise


def write_notes_files(dest: Path, notes_json_path: Path, doc: Dict[str, Any]) -> None:
    sorted_notes = {k: doc["notes"][k] for k in sorted(doc["notes"].keys())}
    normalized = {
        "schemaVersion": 1,
        "album": "Endless Time",
        "updatedAt": doc.get("updatedAt"),
        "notes": sorted_notes,
    }
    json_text = json.dumps(normalized, ensure_ascii=False, indent=2) + "\n"
    _atomic_write_text(notes_json_path, json_text)

    inline_notes_js = dest / "assets" / "album-notes.js"
    js_text = (
        "/* Auto-synced portable notes sidecar for offline file:// fallback */\n"
        f"window.ALBUM_NOTES_STORE = {json.dumps(normalized, ensure_ascii=False, indent=2)};\n"
    )
    _atomic_write_text(inline_notes_js, js_text)


def merge_notes_docs(base_doc: Dict[str, Any], incoming_doc: Dict[str, Any]) -> Tuple[Dict[str, Any], int]:
    merged_notes = dict(base_doc.get("notes", {}))
    added_or_updated = 0
    for pid, raw_rec in incoming_doc.get("notes", {}).items():
        rec = _sanitize_note_record(raw_rec)
        if rec is None:
            continue
        existing = merged_notes.get(pid)
        if existing is None or _parse_iso_ts(rec.get("updatedAt")) > _parse_iso_ts(existing.get("updatedAt")):
            merged_notes[pid] = rec
            added_or_updated += 1

    latest_ts = base_doc.get("updatedAt")
    if _parse_iso_ts(incoming_doc.get("updatedAt")) > _parse_iso_ts(latest_ts):
        latest_ts = incoming_doc.get("updatedAt")
    if added_or_updated > 0 and not latest_ts:
        latest_ts = _iso_now()

    return (
        {
            "schemaVersion": 1,
            "album": "Endless Time",
            "updatedAt": latest_ts,
            "notes": merged_notes,
        },
        added_or_updated,
    )


# ----------------------------------------------------------------------------
# Photo Folder Scanning & Import
# ----------------------------------------------------------------------------
def scan_photos(photos_dir: Path, dest: Path) -> List[Path]:
    photos_root = photos_dir.resolve()
    dest_root = dest.resolve()
    found: List[Path] = []

    for dirpath, dirnames, filenames in os.walk(photos_root):
        current = Path(dirpath).resolve()
        dirnames[:] = [
            d
            for d in dirnames
            if not d.startswith(".")
            and (current / d).resolve() != dest_root
        ]
        for fname in filenames:
            if fname.startswith(".") or fname.startswith("._"):
                continue
            fpath = current / fname
            if fpath.suffix.lower() in ALL_SUPPORTED_EXTS and fpath.is_file():
                found.append(fpath)

    found.sort(key=lambda p: natural_key(str(p.relative_to(photos_root))))
    return found


def sample_evenly(items: List[Path], limit: int) -> List[Path]:
    if len(items) <= limit:
        return items
    if limit <= 1:
        return items[:1]
    step = (len(items) - 1) / (limit - 1)
    indices = [round(i * step) for i in range(limit)]
    seen = set()
    selected: List[Path] = []
    for idx in indices:
        if idx not in seen:
            seen.add(idx)
            selected.append(items[idx])
    return selected


def convert_or_copy_photo(
    src: Path, out_dir: Path, base_name: str, sips_bin: Optional[str]
) -> Optional[Path]:
    ext = src.suffix.lower()
    size_bytes = src.stat().st_size

    if ext in CONVERTIBLE_EXTS:
        out_path = out_dir / f"{base_name}.jpg"
        if sips_bin:
            res = subprocess.run(
                [
                    sips_bin,
                    "-s",
                    "format",
                    "jpeg",
                    "-s",
                    "formatOptions",
                    "88",
                    "-Z",
                    "2048",
                    str(src),
                    "--out",
                    str(out_path),
                ],
                capture_output=True,
                text=True,
            )
            if res.returncode == 0 and out_path.is_file():
                return out_path
        try:
            from PIL import Image  # type: ignore

            with Image.open(src) as im:
                im = im.convert("RGB")
                im.thumbnail((2048, 2048))
                im.save(out_path, format="JPEG", quality=88)
            return out_path
        except Exception:
            print(f"[warn] Skipping unsupported format (no sips/Pillow converter): {src.name}")
            return None

    # Standard web image
    if (
        sips_bin
        and ext in {".jpg", ".jpeg", ".png", ".bmp"}
        and size_bytes > LARGE_IMAGE_THRESHOLD_BYTES
    ):
        out_path = out_dir / f"{base_name}.jpg"
        res = subprocess.run(
            [
                sips_bin,
                "-s",
                "format",
                "jpeg",
                "-s",
                "formatOptions",
                "88",
                "-Z",
                "2048",
                str(src),
                "--out",
                str(out_path),
            ],
            capture_output=True,
            text=True,
        )
        if res.returncode == 0 and out_path.is_file():
            return out_path

    norm_ext = ".jpg" if ext == ".jpeg" else ext
    out_path = out_dir / f"{base_name}{norm_ext}"
    shutil.copy2(src, out_path)
    return out_path


def import_photos(
    photos_dir: Path,
    dest: Path,
    max_photos: int,
    no_inline: bool,
    notes_json_path: Path,
) -> Tuple[int, bool]:
    if not photos_dir.is_dir():
        raise FileNotFoundError(f"Photo directory not found: {photos_dir}")

    photos_root = photos_dir.resolve()
    all_photos = scan_photos(photos_root, dest)
    if not all_photos:
        raise RuntimeError(f"No supported image files found in: {photos_root}")

    if len(all_photos) > max_photos:
        print(
            f"[photos] Found {len(all_photos)} photos; evenly sampling {max_photos} "
            f"to fit the 78-slice Mobius sculpture."
        )
        selected = sample_evenly(all_photos, max_photos)
    else:
        selected = all_photos

    target_dir = dest / "assets" / "photos"
    target_dir.mkdir(parents=True, exist_ok=True)

    # Clear previous image files in assets/photos/ (original user folder is never modified)
    for existing in target_dir.iterdir():
        if existing.is_file() and existing.suffix.lower() in ALL_SUPPORTED_EXTS:
            existing.unlink()

    # Preserve existing notes sidecar AND auto-merge any migrated album-notes.json in photos_dir
    notes_doc = read_notes_file(notes_json_path)
    folder_sidecar = photos_root / "album-notes.json"
    if folder_sidecar.is_file() and folder_sidecar.resolve() != notes_json_path.resolve():
        incoming_doc = read_notes_file(folder_sidecar)
        notes_doc, merged_count = merge_notes_docs(notes_doc, incoming_doc)
        if merged_count > 0:
            print(f"[notes] Merged {merged_count} migrated note(s) from: {folder_sidecar}")
    write_notes_files(dest, notes_json_path, notes_doc)

    sips_bin = shutil.which("sips")
    catalog = []
    imported_paths: List[Path] = []
    dated_count = 0

    for src in selected:
        next_idx = len(catalog) + 1
        base_name = f"{next_idx:02d}"

        # Extract immutable content ID & true EXIF capture time from ORIGINAL untouched photo
        photo_id = compute_photo_id(src)
        captured_at = extract_capture_time(src, sips_bin)
        if captured_at:
            dated_count += 1

        out_path = convert_or_copy_photo(src, target_dir, base_name, sips_bin)
        if out_path is None:
            continue

        imported_paths.append(out_path)
        rel_source = src.relative_to(photos_root).as_posix()
        catalog.append(
            {
                "id": photo_id,
                "file": out_path.name,
                "sourceFile": rel_source,
                "isCustom": True,
                "capturedAt": captured_at,
                "enMeta": f"Personal Memory · No. {next_idx:02d}",
                "title": "",
                "lines": [],
            }
        )

    if not catalog:
        raise RuntimeError("Failed to import any readable photos from the provided folder.")

    catalog_js_path = dest / "assets" / "photos-catalog.js"
    catalog_content = (
        "/* Auto-generated by skills/mobius-album-installer/scripts/setup_album.py */\n"
        f"window.ALBUM_PHOTO_CATALOG = {json.dumps(catalog, ensure_ascii=False, indent=2)};\n"
    )
    catalog_js_path.write_text(catalog_content, encoding="utf-8")

    total_bytes = sum(p.stat().st_size for p in imported_paths)
    inline_js_path = dest / "assets" / "photos-inline.js"
    inlined = False
    if not no_inline and total_bytes <= INLINE_SIZE_LIMIT_BYTES:
        inline_map = {}
        for p in imported_paths:
            mime, _ = mimetypes.guess_type(p.name)
            if not mime:
                mime = "image/jpeg"
            b64 = base64.b64encode(p.read_bytes()).decode("ascii")
            inline_map[p.name] = f"data:{mime};base64,{b64}"
        inline_js_path.write_text(
            f"window.ALBUM_INLINE_PHOTOS = {json.dumps(inline_map, separators=(',', ':'))};\n",
            encoding="utf-8",
        )
        inlined = True
    else:
        inline_js_path.write_text("window.ALBUM_INLINE_PHOTOS = {};\n", encoding="utf-8")

    print(
        f"[photos] Imported {len(catalog)} photos into {target_dir} "
        f"({total_bytes / (1024 * 1024):.2f} MB; EXIF dates={dated_count}/{len(catalog)}; "
        f"inline={'on' if inlined else 'off'})."
    )
    return len(catalog), inlined


# ----------------------------------------------------------------------------
# Local HTTP Server with Real-Time /api/notes Persistence (Stdlib Only)
# ----------------------------------------------------------------------------
class NotesSidecarStore:
    def __init__(self, dest: Path, notes_json_path: Path) -> None:
        self.dest = dest
        self.notes_json_path = notes_json_path
        self.lock = threading.Lock()
        try:
            self.display_path = str(notes_json_path.relative_to(dest))
        except ValueError:
            self.display_path = str(notes_json_path)

        with self.lock:
            doc = read_notes_file(self.notes_json_path)
            if not self.notes_json_path.is_file():
                write_notes_files(self.dest, self.notes_json_path, doc)

    def get_all(self) -> Dict[str, Any]:
        with self.lock:
            return read_notes_file(self.notes_json_path)

    def apply_mutation(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        action = payload.get("action")
        with self.lock:
            doc = read_notes_file(self.notes_json_path)
            now_iso = _iso_now()

            if action == "upsert":
                photo_id = payload.get("photoId")
                rec = _sanitize_note_record(payload.get("note"))
                if not isinstance(photo_id, str) or not photo_id.strip() or rec is None:
                    raise ValueError("Invalid upsert payload")
                doc["notes"][photo_id.strip()] = rec
                doc["updatedAt"] = now_iso
            elif action == "delete":
                photo_id = payload.get("photoId")
                if not isinstance(photo_id, str) or not photo_id.strip():
                    raise ValueError("Invalid delete payload")
                doc["notes"].pop(photo_id.strip(), None)
                doc["updatedAt"] = now_iso
            elif action == "merge":
                incoming_notes = payload.get("notes")
                if not isinstance(incoming_notes, dict):
                    raise ValueError("Invalid merge payload")
                doc, _ = merge_notes_docs(
                    doc, {"updatedAt": now_iso, "notes": incoming_notes}
                )
                doc["updatedAt"] = now_iso
            else:
                raise ValueError(f"Unsupported action: {action}")

            write_notes_files(self.dest, self.notes_json_path, doc)
            return {
                "ok": True,
                "updatedAt": doc["updatedAt"],
                "count": len(doc["notes"]),
                "storagePath": self.display_path,
            }


class AlbumHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(
        self,
        *args: Any,
        directory: str,
        notes_store: NotesSidecarStore,
        **kwargs: Any,
    ) -> None:
        self.notes_store = notes_store
        super().__init__(*args, directory=directory, **kwargs)

    def _send_json(self, status: int, body: Dict[str, Any]) -> None:
        raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == "/api/notes":
            doc = self.notes_store.get_all()
            self._send_json(
                200,
                {
                    "ok": True,
                    "writable": True,
                    "storagePath": self.notes_store.display_path,
                    "data": doc,
                },
            )
            return
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path != "/api/notes":
            self._send_json(404, {"ok": False, "error": "Not found"})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"ok": False, "error": "Invalid Content-Length"})
            return

        if content_length <= 0 or content_length > MAX_API_BODY_BYTES:
            self._send_json(413, {"ok": False, "error": "Payload size out of bounds"})
            return

        raw = self.rfile.read(content_length)
        try:
            payload = json.loads(raw.decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("Payload must be a JSON object")
            result = self.notes_store.apply_mutation(payload)
            self._send_json(200, result)
        except ValueError as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": f"Failed to persist notes: {exc}"})


def find_free_port(preferred: int, span: int = 20) -> int:
    for port in range(preferred, preferred + span + 1):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise RuntimeError(f"No free TCP port found in range {preferred}..{preferred + span}")


def stop_background_server(dest: Path) -> bool:
    pid_file = dest / ".album-server.pid"
    if not pid_file.is_file():
        return False
    try:
        pid = int(pid_file.read_text(encoding="utf-8").strip())
    except ValueError:
        pid_file.unlink(missing_ok=True)
        return False

    stopped = False
    try:
        os.kill(pid, signal.SIGTERM)
        for _ in range(20):
            time.sleep(0.1)
            try:
                os.kill(pid, 0)
            except ProcessLookupError:
                stopped = True
                break
        if not stopped:
            os.kill(pid, signal.SIGKILL)
            stopped = True
    except ProcessLookupError:
        stopped = False
    except PermissionError:
        print(f"[warn] No permission to stop PID {pid}")
    finally:
        pid_file.unlink(missing_ok=True)
    return stopped


def wait_for_http_ok(url: str, timeout_sec: float = 5.0) -> bool:
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except (urllib.error.URLError, OSError):
            time.sleep(0.15)
    return False


def start_background_server(
    dest: Path,
    preferred_port: int,
    open_browser: bool,
    notes_json_path: Path,
) -> Tuple[str, int]:
    stop_background_server(dest)
    port = find_free_port(preferred_port)
    log_path = dest / ".album-server.log"
    pid_path = dest / ".album-server.pid"

    cmd = [
        sys.executable,
        str(Path(__file__).resolve()),
        "--serve-only",
        "--dest",
        str(dest),
        "--port",
        str(port),
        "--notes-file",
        str(notes_json_path),
    ]

    log_f = open(log_path, "wb")
    try:
        proc = subprocess.Popen(
            cmd,
            cwd=str(dest),
            stdin=subprocess.DEVNULL,
            stdout=log_f,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
    finally:
        log_f.close()

    pid_path.write_text(f"{proc.pid}\n", encoding="utf-8")
    url = f"http://127.0.0.1:{port}"
    if not wait_for_http_ok(f"{url}/index.html", timeout_sec=5.0):
        stop_background_server(dest)
        raise RuntimeError(f"Local server failed to respond with HTTP 200 on {url}")

    if open_browser:
        webbrowser.open(url)
    return url, proc.pid


def start_foreground_server(
    dest: Path,
    preferred_port: int,
    open_browser: bool,
    notes_json_path: Path,
) -> None:
    port = find_free_port(preferred_port)
    url = f"http://127.0.0.1:{port}"
    notes_store = NotesSidecarStore(dest, notes_json_path)
    handler = functools.partial(
        AlbumHTTPRequestHandler,
        directory=str(dest),
        notes_store=notes_store,
    )

    class ReusableThreadingTCPServer(socketserver.ThreadingTCPServer):
        allow_reuse_address = True
        daemon_threads = True

    with ReusableThreadingTCPServer(("127.0.0.1", port), handler) as httpd:
        print(
            f"[server] Serving Endless Time at {url} "
            f"(notes sidecar: {notes_store.display_path}; Ctrl+C to stop)",
            flush=True,
        )
        if open_browser:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n[server] Stopped.")


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Install Endless Time 3D Mobius Photo Album and import a local photo folder."
    )
    parser.add_argument(
        "photos_pos",
        nargs="?",
        help="Path to the user's local photo folder.",
    )
    parser.add_argument(
        "--photos",
        dest="photos_opt",
        help="Path to the user's local photo folder (alias for positional argument).",
    )
    parser.add_argument(
        "--dest",
        help="Destination directory for the album project (auto-detected or ./endless-time-mobius-album).",
    )
    parser.add_argument(
        "--notes-file",
        help="Path to portable album-notes.json sidecar file (default: <dest>/assets/album-notes.json).",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=8080,
        help="Preferred local HTTP port (default: 8080).",
    )
    parser.add_argument(
        "--serve",
        action="store_true",
        help="Start local HTTP server in the foreground.",
    )
    parser.add_argument(
        "--serve-only",
        action="store_true",
        help="Start local HTTP server (with /api/notes persistence) without importing photos.",
    )
    parser.add_argument(
        "--background",
        action="store_true",
        help="Start local HTTP server detached in background, verify HTTP 200, and exit.",
    )
    parser.add_argument(
        "--stop",
        action="store_true",
        help="Stop a previously started background server in --dest and exit.",
    )
    parser.add_argument(
        "--open",
        action="store_true",
        help="Open the album URL in the default web browser.",
    )
    parser.add_argument(
        "--max-photos",
        type=int,
        default=DEFAULT_MAX_PHOTOS,
        help=f"Maximum number of photos to import onto the 78-slice ring (default: {DEFAULT_MAX_PHOTOS}).",
    )
    parser.add_argument(
        "--no-inline",
        action="store_true",
        help="Do not embed Base64 data URIs in assets/photos-inline.js.",
    )
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    args = parse_args(argv)
    dest = resolve_dest(args.dest)
    notes_json_path = (
        Path(os.path.expanduser(args.notes_file)).resolve()
        if args.notes_file
        else (dest / "assets" / "album-notes.json").resolve()
    )

    if args.stop:
        was_running = stop_background_server(dest)
        if was_running:
            print(f"[server] Stopped background server for {dest}")
        else:
            print(f"[server] No running background server found for {dest}")
        return 0

    if args.serve_only:
        if not is_project_dir(dest):
            print(f"Error: Project directory not found at {dest}", file=sys.stderr)
            return 2
        if args.background:
            url, pid = start_background_server(dest, args.port, args.open, notes_json_path)
            print(f"[ready] Endless Time is running at: {url} (PID: {pid})")
            print(f"[ready] Notes sidecar: {notes_json_path}")
            return 0
        start_foreground_server(dest, args.port, args.open, notes_json_path)
        return 0

    photos_arg = args.photos_opt or args.photos_pos
    if not photos_arg:
        print(
            "Error: Please provide a photo folder path (e.g., setup_album.py /path/to/photos) "
            "or use --serve-only to start the local server.",
            file=sys.stderr,
        )
        return 2

    photos_dir = Path(os.path.expanduser(photos_arg)).resolve()
    ensure_project_installed(dest)
    count, _ = import_photos(
        photos_dir=photos_dir,
        dest=dest,
        max_photos=max(1, args.max_photos),
        no_inline=args.no_inline,
        notes_json_path=notes_json_path,
    )

    if args.background:
        url, pid = start_background_server(dest, args.port, args.open, notes_json_path)
        print(f"[ready] Endless Time is running at: {url} (PID: {pid}, photos: {count})")
        print(f"[ready] Project directory: {dest}")
        print(f"[ready] Notes sidecar: {notes_json_path}")
        print(
            f"[ready] To stop later: python3 \"{dest / 'skills' / 'mobius-album-installer' / 'scripts' / 'setup_album.py'}\" --stop --dest \"{dest}\""
        )
        return 0

    if args.serve:
        start_foreground_server(dest, args.port, args.open, notes_json_path)
        return 0

    print(f"[ready] Project installed and {count} photos imported at: {dest}")
    print(f"[ready] Notes sidecar: {notes_json_path}")
    print(
        f"[ready] Start preview server with: python3 \"{dest / 'skills' / 'mobius-album-installer' / 'scripts' / 'setup_album.py'}\" --serve-only --dest \"{dest}\" --port {args.port}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
