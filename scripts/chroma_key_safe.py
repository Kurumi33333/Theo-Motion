#!/usr/bin/env python3
"""
Theo-Motion safe chroma-key & anti-flicker preprocessing utility.
Uses border-connected flood-fill + dark outline barrier + strict background-hue
channel separation (e.g. hot magenta B > 76, B-G > 52 protecting crimson reds)
+ 1px edge despill + built-in per-frame opaque-pixel flicker guard (<= 15% drop).

Usage:
  python3 scripts/chroma_key_safe.py input.mp4 output_dir/ --start 36 --end 71 --frames 16
  python3 scripts/chroma_key_safe.py --check-json assets.json --max-drop 0.15
"""
import argparse
import base64
import io
import json
import os
import sys
import numpy as np
from PIL import Image

try:
    import cv2
except ImportError:
    cv2 = None


def key_magenta_safe(rgb: np.ndarray, dist_thresh: float = 52.0) -> np.ndarray:
    """
    Airtight border-connected magenta key that never leaks into crimson/red clothing.
    Requires OpenCV (cv2) for connectedComponents & 1px fringe dilation.
    """
    if cv2 is None:
        raise RuntimeError("opencv-python-headless (cv2) is required for key_magenta_safe")
    h, w = rgb.shape[:2]
    r = rgb[:, :, 0].astype(np.int16)
    g = rgb[:, :, 1].astype(np.int16)
    b = rgb[:, :, 2].astype(np.int16)

    corners = np.vstack([
        rgb[:12, :12].reshape(-1, 3),
        rgb[:12, -12:].reshape(-1, 3),
        rgb[-12:, :12].reshape(-1, 3),
        rgb[-12:, -12:].reshape(-1, 3),
    ])
    bg_r, bg_g, bg_b = np.median(corners, axis=0)

    dist_bg = np.sqrt((r - bg_r) ** 2 + (g - bg_g) ** 2 + (b - bg_b) ** 2)
    is_bg_cand = (
        (dist_bg < dist_thresh)
        & (r > 180)
        & (g < 72)
        & (b > 76)
        & ((b - g) > 52)
    ).astype(np.uint8)

    _, labels = cv2.connectedComponents(is_bg_cand, connectivity=4)
    border_labels = set()
    border_labels.update(labels[0, :].tolist())
    border_labels.update(labels[-1, :].tolist())
    border_labels.update(labels[:, 0].tolist())
    border_labels.update(labels[:, -1].tolist())
    border_labels.discard(0)
    bg_mask = np.isin(labels, list(border_labels))

    strict_pocket = (
        (dist_bg < 28.0)
        & (r > 205)
        & (g < 48)
        & (b > 84)
        & ((b - g) > 62)
    )
    bg_mask = bg_mask | strict_pocket

    kernel3 = np.ones((3, 3), np.uint8)
    bg_dil = cv2.dilate(bg_mask.astype(np.uint8), kernel3, iterations=1).astype(bool)
    fringe = bg_dil & (~bg_mask) & (dist_bg < 72.0) & (r > 165) & (g < 82) & (b > 72) & ((b - g) > 42)
    bg_mask = bg_mask | fringe

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = rgb
    rgba[:, :, 3] = np.where(bg_mask, 0, 255).astype(np.uint8)

    bg_dil2 = cv2.dilate(bg_mask.astype(np.uint8), kernel3, iterations=1).astype(bool)
    edge_fg = bg_dil2 & (~bg_mask) & ((b - g) > 35) & (r > 110) & (g < 70)
    if np.any(edge_fg):
        rgba[edge_fg, 2] = np.minimum(
            rgba[edge_fg, 2],
            (rgba[edge_fg, 1].astype(np.int16) + 18).clip(0, 255),
        ).astype(np.uint8)
    return rgba


def check_alpha_flicker(opaque_counts, max_drop: float = 0.15):
    """Return list of (frame_index, count, median, drop_ratio) exceeding max_drop."""
    if not opaque_counts:
        return []
    med = float(np.median(opaque_counts))
    if med <= 0:
        return []
    bad = []
    for idx, cnt in enumerate(opaque_counts):
        drop = (med - cnt) / med
        if drop > max_drop:
            bad.append({"frame": idx, "opaque": int(cnt), "median": int(round(med)), "dropRatio": round(drop, 4)})
    return bad


def check_assets_json(json_path: str, max_drop: float = 0.15):
    """Scan all base64 transparent frame arrays (*ALPHA*) in a JSON asset manifest."""
    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    issues = []
    for key, val in data.items():
        if not isinstance(val, list) or len(val) < 3:
            continue
        if "ALPHA" not in key.upper():
            continue
        if not all(isinstance(x, str) and x.startswith("data:image/") for x in val):
            continue
        counts = []
        for item in val:
            raw = base64.b64decode(item.split(",", 1)[1])
            im = Image.open(io.BytesIO(raw)).convert("RGBA")
            counts.append(int((np.array(im)[:, :, 3] > 128).sum()))
        bad = check_alpha_flicker(counts, max_drop=max_drop)
        for b in bad:
            issues.append({
                "code": "ALPHA_FRAME_FLICKER",
                "key": key,
                **b,
                "msg": f"{key}[{b['frame']}] opaque pixels dropped {b['dropRatio']*100:.1f}% below median ({b['opaque']} vs {b['median']})",
            })
    return issues


def main():
    ap = argparse.ArgumentParser(description="Safe chroma key & alpha-frame flicker checker")
    ap.add_argument("input", nargs="?", help="Input video path")
    ap.add_argument("output_dir", nargs="?", help="Output directory for keyed WebP frames")
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--end", type=int, default=30)
    ap.add_argument("--frames", type=int, default=16)
    ap.add_argument("--check-json", dest="check_json", help="Check an assets JSON for ALPHA_FRAME_FLICKER")
    ap.add_argument("--max-drop", type=float, default=0.15)
    args = ap.parse_args()

    if args.check_json:
        issues = check_assets_json(args.check_json, max_drop=args.max_drop)
        print(json.dumps({"status": "BLOCK" if issues else "PASS", "issues": issues}, ensure_ascii=False, indent=2))
        sys.exit(1 if issues else 0)

    if not args.input or not args.output_dir:
        ap.print_help()
        sys.exit(2)

    if cv2 is None:
        print("Error: cv2 is required to extract and key video frames", file=sys.stderr)
        sys.exit(1)

    os.makedirs(args.output_dir, exist_ok=True)
    cap = cv2.VideoCapture(args.input)
    idxs = [int(round(args.start + (args.end - args.start) * i / args.frames)) for i in range(args.frames)]
    counts = []
    for i, idx in enumerate(idxs):
        cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
        ok, bgr = cap.read()
        if not ok:
            continue
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        rgba = key_magenta_safe(rgb)
        counts.append(int((rgba[:, :, 3] > 128).sum()))
        Image.fromarray(rgba, "RGBA").save(os.path.join(args.output_dir, f"frame_{i:02d}.webp"), format="WEBP", quality=92, alpha_quality=100)
    cap.release()
    bad = check_alpha_flicker(counts, max_drop=args.max_drop)
    print(json.dumps({"frames": len(counts), "counts": counts, "flickerIssues": bad}, ensure_ascii=False))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
