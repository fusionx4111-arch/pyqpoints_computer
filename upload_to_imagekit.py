"""Bulk upload question and solution images from website/images/ to ImageKit.

Preserves the exact folder hierarchy and filenames (useUniqueFileName=false)
so relative paths in the question bank data files map directly to ImageKit URLs.

Usage:
    # Preview what will be uploaded without making network requests:
    python upload_to_imagekit.py --dry-run

    # Put your ImageKit credentials in .env, then run:
    python upload_to_imagekit.py
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import mimetypes
import os
from pathlib import Path
import sys
import threading
import time
from typing import Any

import requests

IMAGEKIT_UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload"
SUPPORTED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}

_thread_local = threading.local()


def load_env_file(env_path: Path) -> None:
    """Populate os.environ from a .env file without overriding existing variables."""
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        if key.startswith("export "):
            key = key[7:].strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        if key and key not in os.environ:
            os.environ[key] = value


def get_session(private_key: str) -> requests.Session:
    """Return a thread-local requests.Session configured with ImageKit auth."""
    session = getattr(_thread_local, "session", None)
    if session is None:
        session = requests.Session()
        session.auth = (private_key, "")
        _thread_local.session = session
    return session


def collect_images(images_dir: Path) -> list[Path]:
    """Collect all supported image files under images_dir sorted deterministically."""
    return sorted(
        p for p in images_dir.rglob("*")
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS
    )


def build_remote_folder(rel_path: Path, remote_prefix: str) -> str:
    """Compute the normalized ImageKit folder path for a relative file path."""
    rel_parent = rel_path.parent.as_posix().strip("/")
    prefix = remote_prefix.strip("/")
    parts = [part for part in (prefix, rel_parent) if part and part != "."]
    return "/" + "/".join(parts) if parts else "/"


def upload_one(
    file_path: Path,
    images_dir: Path,
    remote_prefix: str,
    private_key: str,
    overwrite: bool,
    max_retries: int,
) -> tuple[str, dict[str, Any]]:
    """Upload a single image to ImageKit with exponential backoff on transient failures."""
    rel_path = file_path.relative_to(images_dir)
    rel_key = rel_path.as_posix()
    remote_folder = build_remote_folder(rel_path, remote_prefix)
    mime_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
    session = get_session(private_key)

    last_error = "Unknown error"
    for attempt in range(1, max_retries + 1):
        try:
            with file_path.open("rb") as fh:
                resp = session.post(
                    IMAGEKIT_UPLOAD_URL,
                    files={"file": (file_path.name, fh, mime_type)},
                    data={
                        "fileName": file_path.name,
                        "folder": remote_folder,
                        "useUniqueFileName": "false",
                        "overwriteFile": "true" if overwrite else "false",
                    },
                    timeout=60,
                )
            if resp.ok:
                payload = resp.json()
                return rel_key, {
                    "url": payload.get("url", ""),
                    "fileId": payload.get("fileId", ""),
                    "filePath": payload.get("filePath", ""),
                }

            last_error = f"HTTP {resp.status_code}: {resp.text[:300]}"
            if resp.status_code not in RETRYABLE_STATUS_CODES:
                break
        except requests.RequestException as exc:
            last_error = str(exc)

        if attempt < max_retries:
            time.sleep(min(2 ** attempt, 16))

    raise RuntimeError(f"Failed to upload {rel_key}: {last_error}")


def load_manifest(manifest_path: Path) -> dict[str, dict[str, Any]]:
    """Load previously uploaded file metadata if the manifest exists."""
    if not manifest_path.is_file():
        return {}
    try:
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def save_manifest(manifest_path: Path, manifest: dict[str, dict[str, Any]]) -> None:
    """Persist the upload manifest atomically enough for resume support."""
    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True), encoding="utf-8")


def save_image_map(map_path: Path, manifest: dict[str, dict[str, Any]]) -> None:
    """Write a browser-loadable relative-path to ImageKit URL map."""
    mapping = {
        rel_path: info.get("url", "")
        for rel_path, info in sorted(manifest.items())
        if info.get("url")
    }
    map_path.write_text(
        "window.QIMG=" + json.dumps(mapping, ensure_ascii=False, separators=(",", ":")) + ";",
        encoding="utf-8",
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Upload question/solution images to ImageKit.")
    parser.add_argument(
        "--env-file",
        type=Path,
        default=Path(__file__).resolve().with_name(".env"),
        help="Path to .env file with ImageKit keys (default: .env next to this script)",
    )
    parser.add_argument(
        "--images-dir",
        type=Path,
        default=Path("website/images"),
        help="Local root directory containing images (default: website/images)",
    )
    parser.add_argument(
        "--remote-prefix",
        default=None,
        help="Optional root folder in ImageKit, e.g. /computer-science (defaults to IMAGEKIT_REMOTE_PREFIX or empty)",
    )
    parser.add_argument(
        "--private-key",
        default=None,
        help="ImageKit private API key (defaults to IMAGEKIT_PRIVATE_KEY from .env/environment)",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=6,
        help="Number of concurrent uploads (default: 6)",
    )
    parser.add_argument(
        "--retries",
        type=int,
        default=4,
        help="Max upload attempts per file on transient errors (default: 4)",
    )
    parser.add_argument(
        "--no-overwrite",
        action="store_true",
        help="Do not overwrite existing files on ImageKit",
    )
    parser.add_argument(
        "--manifest",
        type=Path,
        default=Path(".imagekit_manifest.json"),
        help="JSON file recording uploaded URLs for resume (default: .imagekit_manifest.json)",
    )
    parser.add_argument(
        "--map-output",
        type=Path,
        default=None,
        help="Generate a browser image URL map at this path from the manifest",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-upload even if the file is already recorded in the manifest",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print summary and sample remote paths without uploading",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    load_env_file(args.env_file)
    remote_prefix = (
        args.remote_prefix
        if args.remote_prefix is not None
        else os.environ.get("IMAGEKIT_REMOTE_PREFIX", "")
    )
    private_key = (
        args.private_key
        if args.private_key is not None
        else os.environ.get("IMAGEKIT_PRIVATE_KEY", "")
    )
    images_dir: Path = args.images_dir

    if not images_dir.is_dir():
        print(f"Error: images directory not found: {images_dir}", file=sys.stderr)
        return 1

    files = collect_images(images_dir)
    if not files:
        print(f"No images found under {images_dir}")
        return 0

    manifest = {} if args.force else load_manifest(args.manifest)
    pending = [p for p in files if p.relative_to(images_dir).as_posix() not in manifest]

    print(f"Found {len(files)} images in {images_dir} ({len(pending)} pending upload).")
    if args.dry_run:
        for sample in pending[:5]:
            rel = sample.relative_to(images_dir)
            folder = build_remote_folder(rel, remote_prefix)
            print(f"  [dry-run] {rel.as_posix()} -> folder={folder}, fileName={sample.name}")
        if len(pending) > 5:
            print(f"  ... and {len(pending) - 5} more")
        return 0

    if not private_key or private_key == "private_your_key_here":
        print(
            "Error: Missing ImageKit private key. Set IMAGEKIT_PRIVATE_KEY in .env or pass --private-key.",
            file=sys.stderr,
        )
        return 1

    if not pending:
        if args.map_output:
            save_image_map(args.map_output, manifest)
            print(f"Saved browser image map to {args.map_output}")
        print("All images are already recorded in the manifest. Use --force to re-upload.")
        return 0

    lock = threading.Lock()
    completed = 0
    failures: list[str] = []
    overwrite = not args.no_overwrite

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {
            pool.submit(
                upload_one,
                path,
                images_dir,
                remote_prefix,
                private_key,
                overwrite,
                max(1, args.retries),
            ): path
            for path in pending
        }
        for future in as_completed(futures):
            try:
                rel_key, info = future.result()
                with lock:
                    manifest[rel_key] = info
                    completed += 1
                    if completed % 25 == 0 or completed == len(pending):
                        save_manifest(args.manifest, manifest)
                        print(f"Uploaded {completed}/{len(pending)} images...")
            except Exception as exc:
                failures.append(str(exc))
                print(f"ERROR: {exc}", file=sys.stderr)

    save_manifest(args.manifest, manifest)
    if args.map_output:
        save_image_map(args.map_output, manifest)
        print(f"Saved browser image map to {args.map_output}")

    if failures:
        print(f"Completed with {len(failures)} failure(s). Re-run to resume remaining files.", file=sys.stderr)
        return 1

    endpoint = os.environ.get("IMAGEKIT_URL_ENDPOINT", "https://ik.imagekit.io/<your_imagekit_id>").rstrip("/")
    prefix_part = remote_prefix.strip("/")
    suffix = f"{prefix_part}/" if prefix_part else ""
    print(
        f"Done! Uploaded {completed} image(s).\n"
        f"Next: set IMAGE_BASE_URL in website/config.js to:\n"
        f'  "{endpoint}/{suffix}"'
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
