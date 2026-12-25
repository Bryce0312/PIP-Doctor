"""Encode the glucose demo image as a three-second silent VP8 video."""
from pathlib import Path

import cv2


def main():
    root = Path(__file__).resolve().parents[1]
    source = root / "static" / "glucose.png"
    output = root / "static" / "glucose.webm"
    frame = cv2.imread(str(source))
    if frame is None:
        raise RuntimeError(f"Cannot read {source}")
    height, width = frame.shape[:2]
    fps = 4
    count = 3 * fps
    writer = cv2.VideoWriter(
        str(output), cv2.VideoWriter_fourcc(*"VP80"), fps, (width, height)
    )
    if not writer.isOpened():
        raise RuntimeError("OpenCV needs an FFmpeg build with VP8 encoding support")
    try:
        for _ in range(count):
            writer.write(frame)
    finally:
        writer.release()

    video = cv2.VideoCapture(str(output))
    try:
        rate = video.get(cv2.CAP_PROP_FPS)
        codec = int(video.get(cv2.CAP_PROP_FOURCC)).to_bytes(4, "little")
        if not video.isOpened() or rate != fps or codec.upper() != b"VP80":
            raise RuntimeError(f"Unexpected stream properties: {codec!r}, {rate} fps")
        for index in range(count):
            ok, image = video.read()
            if not ok or image.shape != frame.shape:
                raise RuntimeError(f"Invalid frame at index {index}")
        if video.read()[0]:
            raise RuntimeError("Unexpected extra frames")
    finally:
        video.release()
    print(f"Decoded {output.name}: VP8, {width}x{height}, {count} frames, {count / rate}s")


if __name__ == "__main__":
    main()
