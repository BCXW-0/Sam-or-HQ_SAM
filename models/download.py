"""Install or verify the pinned models-v1 checkpoints using only Python's stdlib."""

import argparse
import hashlib
import json
import os
import sys
import tempfile
import time
from http.client import HTTPException
from pathlib import Path
from urllib.request import Request, urlopen

CHUNK = 1024 * 1024
MANIFEST = Path(__file__).with_name("manifest.json")


def verify(path, model):
    if not path.is_file() or path.stat().st_size != model["bytes"]:
        raise ValueError(f"{model['path']} missing or wrong size")
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(CHUNK), b""):
            digest.update(block)
    if digest.hexdigest() != model["sha256"]:
        raise ValueError(f"{model['path']} SHA-256 mismatch")


def transfer(url, output, size):
    """Resume a dropped connection if the server honors byte ranges."""
    for attempt in range(3):
        offset = output.tell()
        headers = {"Range": f"bytes={offset}-"} if offset else {}
        try:
            with urlopen(Request(url, headers=headers), timeout=60) as response:
                if response.status == 200:
                    output.seek(0)
                    output.truncate()
                elif (response.status != 206 or
                      response.getheader("Content-Range") != f"bytes {offset}-{size - 1}/{size}"):
                    raise ValueError("unexpected HTTP range")
                for chunk in iter(lambda: response.read(CHUNK), b""):
                    if output.tell() + len(chunk) > size:
                        raise ValueError("file exceeds expected size")
                    output.write(chunk)
                if output.tell() != size:
                    raise OSError("incomplete response")
                return
        except (OSError, HTTPException):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def process(model, root, check, upstream):
    dest = (root / model["path"]).resolve()
    if root not in dest.parents:
        raise ValueError("path outside destination")
    if dest.exists() or check:
        verify(dest, model)
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    url = model["upstream_url" if upstream else "release_url"]
    print(f"Downloading {model['path']} ({model['bytes']:,} bytes)", flush=True)
    output = tempfile.NamedTemporaryFile(dir=dest.parent, suffix=".part", delete=False)
    temp = Path(output.name)
    try:
        with output:
            transfer(url, output, model["bytes"])
        verify(temp, model)
        # Publish only after verification. Never replace an existing destination.
        if os.name == "nt":
            temp.rename(dest)
        else:
            os.link(temp, dest)
    finally:
        temp.unlink(missing_ok=True)


def main():
    models = json.loads(MANIFEST.read_text(encoding="utf-8"))["models"]
    parser = argparse.ArgumentParser(description=__doc__)
    choice = parser.add_mutually_exclusive_group(required=True)
    choice.add_argument("--list", action="store_true", help="show IDs, sizes and paths")
    choice.add_argument("--all", action="store_true", help="select all five checkpoints")
    choice.add_argument("--model", nargs="+", choices=[m["id"] for m in models])
    parser.add_argument("--dest", type=Path, help="models directory, required except with --list")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="verify only, with no network requests")
    mode.add_argument("--upstream", action="store_true", help="use pinned upstream Hugging Face files")
    args = parser.parse_args()
    if args.list:
        for m in models:
            print(f"{m['id']:15} {m['bytes']:>13,} bytes  {m['path']}")
        return 0
    if args.dest is None:
        parser.error("provide --dest pointing to the models directory")
    root = args.dest.expanduser().resolve()
    failed = False
    for model in models:
        if not args.all and model["id"] not in args.model:
            continue
        try:
            process(model, root, args.check, args.upstream)
            print(f"OK  {model['path']}  {model['sha256']}", flush=True)
        except (OSError, ValueError, HTTPException) as error:
            failed = True
            print(f"ERROR  {model['id']}  {error}", file=sys.stderr)
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
