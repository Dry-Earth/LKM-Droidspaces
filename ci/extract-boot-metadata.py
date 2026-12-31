#!/usr/bin/env python3
"""Extract kernel release, clang revision and embedded IKCONFIG from boot.img.

Works with Android boot v3/v4 images whose kernel is gzip-compressed (MTK):
scans past the header page for the gzip magic, inflates the kernel, then reads
the linux_banner string and the IKCFG_ST/IKCFG_ED config block.
"""
import argparse
import re
import sys
import zlib
from pathlib import Path


def inflate_gzip_kernel(data: bytes) -> bytes:
    off = data.find(b"\x1f\x8b\x08", 4096)
    if off < 0:
        raise SystemExit("no gzip kernel found after boot header")
    d = zlib.decompressobj(16 + zlib.MAX_WBITS)
    out = d.decompress(data[off:])
    if not out:
        raise SystemExit("kernel gzip stream is empty")
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("boot_img")
    ap.add_argument("--kernel", required=True, help="where to write the raw Image")
    ap.add_argument("--config", required=True, help="where to write stock.config (if embedded)")
    ap.add_argument("--env", required=True, help="file to append KEY=VALUE lines")
    args = ap.parse_args()

    data = Path(args.boot_img).read_bytes()
    image = inflate_gzip_kernel(data)
    Path(args.kernel).write_bytes(image)

    m = re.search(rb"Linux version (5\.[0-9][^\x00]*)", image)
    if not m:
        raise SystemExit("no 'Linux version 5.x' banner in kernel image")
    banner = m.group(1).decode("latin1", "replace").strip()
    release = banner.split(" ", 1)[0]

    cm = re.search(rb"based on (r[0-9a-z]+)", image)
    clang = cm.group(1).decode() if cm else ""

    lines = [f"EXPECTED_RELEASE={release}", f"EXPECTED_CLANG={clang}"]

    start = image.find(b"IKCFG_ST")
    end = image.find(b"IKCFG_ED")
    if start >= 0 and end > start:
        blob = image[start + 8:end]
        try:
            cfg = zlib.decompress(blob, 16 + zlib.MAX_WBITS)
        except zlib.error as e:
            raise SystemExit(f"IKCONFIG block is not gzip: {e}")
        Path(args.config).write_bytes(cfg)
        lines.append("BOOT_HAS_IKCONFIG=1")
        print(f"ikconfig: {len(cfg)} bytes -> {args.config}")
    else:
        lines.append("BOOT_HAS_IKCONFIG=0")
        print("ikconfig: not embedded in boot kernel")

    Path(args.env).write_text("\n".join(lines) + "\n")
    print(f"release: {release}")
    print(f"clang:   {clang or 'not found'}")
    print(f"banner:  {banner}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
