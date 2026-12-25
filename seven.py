"""Conservative OCR for a tightly cropped, upright seven-segment display row.

Only the visible characters are returned. The caller must ask the wearer to
check them against the display and explicitly confirm the unit separately.
"""
from __future__ import annotations

import cv2
import numpy as np
from PIL import Image, ImageOps


# Clockwise from the top, followed by the centre bar.
_DIGITS = {tuple(map(int, code)): str(n) for n, code in enumerate((
    "1111110", "0110000", "1101101", "1111001", "0110011",
    "1011011", "1011111", "1110000", "1111111", "1111011",
))}


def _runs(occupied: np.ndarray) -> list[tuple[int, int]]:
    edges = np.flatnonzero(np.diff(np.pad(occupied.astype(np.int8), 1)))
    return list(zip(edges[::2].tolist(), edges[1::2].tolist()))


def _digit(mask: np.ndarray) -> str | None:
    h, w = mask.shape
    aspect = w / h
    if not 0.035 <= aspect <= 0.93:
        return None
    if aspect < 0.245:
        # A one has two aligned vertical bars. Reject broken or slanted lines.
        if len(_runs(mask.any(axis=1))) > 2 or mask.mean() < 0.52:
            return None
        if np.max(mask.mean(axis=0)) < 0.73:
            return None
        return "1"
    if aspect < 0.315 or not 0.12 < mask.mean() < 0.81:
        return None

    # Only sample inside the bars, away from their bevelled ends. A partial
    # bar is ambiguous, so never map to a nearest digit by Hamming distance.
    a = cv2.resize(mask, (60, 100), interpolation=cv2.INTER_NEAREST)
    if max(a[19:38, 21:39].mean(), a[62:81, 21:39].mean()) > 0.03:
        return None
    probes = (
        a[:19, 21:39], a[19:38, 41:].T, a[62:81, 41:].T,
        a[81:, 21:39], a[62:81, :19].T, a[19:38, :19].T,
        a[39:61, 21:39],
    )
    bits = []
    for region in probes:
        if region.mean() <= 0.035:
            bits.append(0)
        elif region.mean() >= 0.15 and (region.mean(axis=1) > 0.78).sum() >= 2:
            bits.append(1)
        else:
            return None
    return _DIGITS.get(tuple(bits))


def read_line(image: Image.Image) -> str | None:
    """Decode a single row of dark LCD digits, optionally with one decimal."""
    if min(image.size) < 5 or image.width * image.height > 16_000_000:
        return None
    gray = np.asarray(ImageOps.exif_transpose(image).convert("L"))
    if max(gray.shape) > 1600:
        ratio = 1600 / max(gray.shape)
        if min(gray.shape) * ratio < 5:
            return None
        gray = cv2.resize(gray, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_AREA)
    _, binary = cv2.threshold(gray, 0, 1, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)
    if not 0.012 < binary.mean() < 0.68:
        return None
    ink = float(np.median(gray[binary == 1]))
    paper = float(np.median(gray[binary == 0]))
    span = paper - ink
    if span < 40:
        return None
    transition = (gray > ink + 0.2 * span) & (gray < paper - 0.2 * span)
    if transition.sum() > 0.54 * binary.sum():
        return None

    count, labels, stats, _ = cv2.connectedComponentsWithStats(binary, connectivity=8)
    if count > 160:
        return None
    # Do not silently discard speckles. A tiny one could be a decimal point.
    ys = _runs(binary.any(axis=1))
    if not ys:
        return None
    top, bottom = ys[0][0], ys[-1][1]
    h = bottom - top
    if h < 24 or h < 0.48 * gray.shape[0]:
        return None
    if any(b[0] - a[1] > 0.145 * h for a, b in zip(ys, ys[1:])):
        return None
    dot = None
    for i, (x, y, w, height, area) in enumerate(stats[1:], 1):
        if max(w, height) > 0.195 * h:
            continue
        if not (dot is None and y >= top + 0.76 * h
                and y + height >= bottom - 0.105 * h
                and min(w, height) >= max(2, 0.025 * h) and 0.55 <= w / height <= 1.8
                and area >= 0.44 * w * height):
            return None
        dot = x + w / 2
        binary[labels == i] = 0

    groups: list[tuple[int, int]] = []
    for x, end in _runs(binary.any(axis=0)):
        if groups and x - groups[-1][1] <= 0.035 * h:
            groups[-1] = (groups[-1][0], end)
        else:
            groups.append((x, end))
    if not 1 <= len(groups) <= 6:
        return None
    chars = []
    for i, (x, end) in enumerate(groups):
        if i and dot is not None and groups[i-1][1] <= dot < x:
            chars.append(".")
            dot = None
        piece = binary[top:bottom, x:end]
        rows = np.flatnonzero(piece.any(axis=1))
        if rows[0] > 0.14 * h or rows[-1] + 1 < 0.86 * h:
            return None
        char = _digit(piece[rows[0]:rows[-1]+1])
        if char is None:
            return None
        chars.append(char)
    return "".join(chars) if dot is None else None
