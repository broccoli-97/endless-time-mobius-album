#!/usr/bin/env python3
"""
Endless Time — One-Click Installer, Photo Folder Importer & Local Server Launcher.

Zero third-party Python dependencies (Python 3 standard library only).
Supports cloning/downloading the repository if not yet installed locally,
importing any folder of user photos (including macOS HEIC/TIFF conversion via sips),
generating assets/photos-catalog.js & assets/photos-inline.js, and launching
a local HTTP preview server (foreground or detached background mode for AI agents).
"""

from __future__ import annotations

import argparse
import base64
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
import subprocess
import sys
import tarfile
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path
from typing import List, Optional, Tuple

REPO_URL = "https://github.com/broccoli-97/endless-time-mobius-album.git"
TARBALL_URL = (
    "https://github.com/broccoli-97/endless-time-mobius-album/archive/refs/heads/main.tar.gz"
)
DEFAULT_MAX_PHOTOS = 78
INLINE_SIZE_LIMIT_BYTES = 20 * 1024 * 1024  # 20 MB
LARGE_IMAGE_THRESHOLD_BYTES = 4 * 1024 * 1024  # 4 MB

NATIVE_WEB_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".bmp"}
CONVERTIBLE_EXTS = {".heic", ".heif", ".tif", ".tiff"}
ALL_SUPPORTED_EXTS = NATIVE_WEB_EXTS | CONVERTIBLE_EXTS

GENERIC_STEM_RE = re.compile(
    r"^(?:img|dsc|dcim|pxl|mvimg|screenshot|mmexport|photo|image|pic|wechatimg|微信图片)"
    r"[-_ ]*[\d_-]*$",
    re.IGNORECASE,
)
UUID_OR_HEX_RE = re.compile(r"^[0-9a-f_-]{8,}$", re.IGNORECASE)

POETIC_TITLES = [
    "吉光片羽",
    "星环微光",
    "旧日晴岚",
    "光影手记",
    "时光褶皱",
    "流年拾遗",
    "浮光掠影",
    "星夜来信",
    "山海旧梦",
    "琥珀瞬息",
    "清风留白",
    "无尽回响",
]

POETIC_STANZAS: List[List[str]] = [
    [
        "按下快门的那一刻，光影便在星环上留下了坐标，",
        "有些画面当时只觉得寻常，回看却盛满温度。",
        "任凭岁月沿着莫比乌斯环静静流转，",
        "这一帧属于你的故事，始终在星光深处闪耀。",
    ],
    [
        "风掠过镜头时带走了一点喧嚣，",
        "却把当天的光线与呼吸完整封存下来。",
        "多年以后再拨动这枚时间的刻度，",
        "依然能听见彼时温柔而清晰的回声。",
    ],
    [
        "光线在画面的边缘缓慢沉静下来，",
        "像一封写给未来自己的无声信笺。",
        "走过漫长的旅途才发觉，",
        "最珍贵的答案，早就藏在这些不经意的瞬间里。",
    ],
    [
        "那天的天色刚好，脚步也不算匆忙，",
        "世界在取景框里短暂停留了一拍。",
        "星尘绕着轨道一圈又一圈地行进，",
        "而这一刻的明澈，始终没有褪色。",
    ],
    [
        "记忆有时像潮汐，在某个安静的夜里悄然回涌，",
        "把散落各处的微光重新串成星轨。",
        "翻开这一页装裱好的旧日片段，",
        "仿佛又一次站在那阵温柔的风里。",
    ],
    [
        "没有刻意等待什么宏大的风景，",
        "只是抬头时恰好遇见了心动的色温。",
        "于是时间在这里轻轻打了个结，",
        "让平凡的一天，变成了反复回望的坐标。",
    ],
    [
        "远方的轮廓在微光里渐渐清晰，",
        "近处的细节仍带着彼时的温度与质感。",
        "当莫比乌斯环缓缓转过这一格，",
        "所有未曾说尽的念头都变得安稳而明亮。",
    ],
    [
        "光影穿过岁月的薄雾落在纸面上，",
        "勾勒出一段只有亲历者才懂的注脚。",
        "不必追问明天会去往哪一片星域，",
        "此刻的凝视本身，就是最好的重逢。",
    ],
    [
        "把喧闹留在画框之外，",
        "只保留这一方安静而诚实的明亮。",
        "每一次轻轻推开这段回忆，",
        "都像在夜空中点亮了一颗熟悉的星。",
    ],
    [
        "季节更替得悄无声息，",
        "好在镜头替我们留住了当时的颜色。",
        "沿着星环逆光回望，",
        "那些并肩或独行的片刻，都闪着细碎的金光。",
    ],
    [
        "一束恰好倾斜的光，落在最温柔的角落，",
        "把那一秒钟拉长成了可以反复抵达的港湾。",
        "时间或许从未真正流逝，",
        "它只是换了一种方式，安静地停留在星环之上。",
    ],
    [
        "顺着莫比乌斯环无尽延伸的弧线望去，",
        "过去与此刻并非单向远去的直线。",
        "走得再远，每一次回眸，",
        "都会与这一帧最真实的自己温柔重逢。",
    ],
]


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


def scan_photos(photos_dir: Path, dest: Path) -> List[Path]:
    photos_root = photos_dir.resolve()
    dest_root = dest.resolve()
    found: List[Path] = []

    for dirpath, dirnames, filenames in os.walk(photos_root):
        current = Path(dirpath).resolve()
        # Prune hidden directories and the destination directory if nested inside photos_dir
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
    # Deduplicate while preserving order
    seen = set()
    selected: List[Path] = []
    for idx in indices:
        if idx not in seen:
            seen.add(idx)
            selected.append(items[idx])
    return selected


def derive_title(src_path: Path, index_1based: int) -> str:
    stem = src_path.stem.strip()
    if (
        not stem
        or stem.isdigit()
        or GENERIC_STEM_RE.match(stem)
        or UUID_OR_HEX_RE.match(stem)
    ):
        base = POETIC_TITLES[(index_1based - 1) % len(POETIC_TITLES)]
        return f"{base} · {index_1based:02d}"

    cleaned = re.sub(r"_+", " ", stem)
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip(" -_")
    return cleaned or f"光影瞬间 · {index_1based:02d}"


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
    photos_dir: Path, dest: Path, max_photos: int, no_inline: bool
) -> Tuple[int, bool]:
    if not photos_dir.is_dir():
        raise FileNotFoundError(f"Photo directory not found: {photos_dir}")

    all_photos = scan_photos(photos_dir, dest)
    if not all_photos:
        raise RuntimeError(f"No supported image files found in: {photos_dir}")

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

    # Clear previous image files in assets/photos/
    for existing in target_dir.iterdir():
        if existing.is_file() and existing.suffix.lower() in ALL_SUPPORTED_EXTS:
            existing.unlink()

    sips_bin = shutil.which("sips")
    catalog = []
    imported_paths: List[Path] = []

    for src in selected:
        next_idx = len(catalog) + 1
        base_name = f"{next_idx:02d}"
        out_path = convert_or_copy_photo(src, target_dir, base_name, sips_bin)
        if out_path is None:
            continue
        imported_paths.append(out_path)
        catalog.append(
            {
                "file": out_path.name,
                "enMeta": f"Personal Memory · No. {next_idx:02d}",
                "title": derive_title(src, next_idx),
                "lines": POETIC_STANZAS[(next_idx - 1) % len(POETIC_STANZAS)],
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
        f"({total_bytes / (1024 * 1024):.2f} MB; inline={'on' if inlined else 'off'})."
    )
    return len(catalog), inlined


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


def start_background_server(dest: Path, preferred_port: int, open_browser: bool) -> Tuple[str, int]:
    stop_background_server(dest)
    port = find_free_port(preferred_port)
    log_path = dest / ".album-server.log"
    pid_path = dest / ".album-server.pid"

    log_f = open(log_path, "wb")
    try:
        proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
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


def start_foreground_server(dest: Path, preferred_port: int, open_browser: bool) -> None:
    port = find_free_port(preferred_port)
    url = f"http://127.0.0.1:{port}"
    os.chdir(dest)
    handler = http.server.SimpleHTTPRequestHandler

    class ReusableThreadingTCPServer(socketserver.ThreadingTCPServer):
        allow_reuse_address = True

    with ReusableThreadingTCPServer(("127.0.0.1", port), handler) as httpd:
        print(f"[server] Serving Endless Time at {url} (Ctrl+C to stop)")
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

    if args.stop:
        was_running = stop_background_server(dest)
        if was_running:
            print(f"[server] Stopped background server for {dest}")
        else:
            print(f"[server] No running background server found for {dest}")
        return 0

    photos_arg = args.photos_opt or args.photos_pos
    if not photos_arg:
        print("Error: Please provide a photo folder path (e.g., setup_album.py /path/to/photos).", file=sys.stderr)
        return 2

    photos_dir = Path(os.path.expanduser(photos_arg)).resolve()
    ensure_project_installed(dest)
    count, _ = import_photos(
        photos_dir=photos_dir,
        dest=dest,
        max_photos=max(1, args.max_photos),
        no_inline=args.no_inline,
    )

    if args.background:
        url, pid = start_background_server(dest, args.port, args.open)
        print(f"[ready] Endless Time is running at: {url} (PID: {pid}, photos: {count})")
        print(f"[ready] Project directory: {dest}")
        print(
            f"[ready] To stop later: python3 \"{dest / 'skills' / 'mobius-album-installer' / 'scripts' / 'setup_album.py'}\" --stop --dest \"{dest}\""
        )
        return 0

    if args.serve:
        start_foreground_server(dest, args.port, args.open)
        return 0

    print(f"[ready] Project installed and {count} photos imported at: {dest}")
    print(f"[ready] Start preview server with: cd \"{dest}\" && python3 -m http.server {args.port}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
