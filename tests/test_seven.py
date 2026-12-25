"""Seven-segment images are drawn in memory without a filename or metadata."""
import unittest

from PIL import Image, ImageDraw, ImageFilter

from seven import read_line


def panel(value, *, size=100, joined=False):
    bars = {
        "a": (10, 0, 49, 8), "b": (51, 10, 59, 44),
        "c": (51, 55, 59, 89), "d": (10, 91, 49, 99),
        "e": (0, 55, 8, 89), "f": (0, 10, 8, 44),
        "g": (10, 46, 49, 53),
    }
    table = dict(zip("0123456789X", (
        "abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg",
        "acdefg", "abc", "abcdefg", "abcdfg", "afgd",
    )))
    image = Image.new("L", (len(value) * 75 + 20, 120), 232)
    draw = ImageDraw.Draw(image)
    x = 10
    for char in value:
        if char == ".":
            draw.ellipse((x - 7, 100, x + 2, 109), fill=35)
            x += 8
        else:
            for bar in table[char]:
                l, t, r, b = bars[bar]
                extra = 2 if joined else 0
                draw.rectangle((x+l-extra, 10+t-extra, x+r+extra, 10+b+extra), fill=35)
            x += 75
    image = image.crop((0, 0, x+5, 120))
    return image.resize((round(image.width * size / 100), round(1.2 * size)), Image.Resampling.LANCZOS)


class TestSeven(unittest.TestCase):
    def test_single_and_multiple(self):
        for digits in ("0", "1", "4", "7", "8", "01234", "56789", "111", "128", "81", "76", "001"):
            with self.subTest(value=digits):
                self.assertEqual(read_line(panel(digits).convert("RGB")), digits)

    def test_decimal(self):
        for value in ("5.6", "11.8", "9.0", "0.1", "18.1"):
            for size in (50, 100, 175):
                with self.subTest(value=value, size=size):
                    self.assertEqual(read_line(panel(value, size=size)), value)

    def test_joined(self):
        for value in ("138", "6.5", "900"):
            self.assertEqual(read_line(panel(value, joined=True)), value)

    def test_reject(self):
        for value in (".8", "8.", "1.2.3", "1234567", "X"):
            with self.subTest(value=value):
                self.assertIsNone(read_line(panel(value)))
        self.assertIsNone(read_line(Image.new("RGB", (120, 80), "white")))
        self.assertIsNone(read_line(panel("55", size=15)))
        self.assertIsNone(read_line(panel("5.8").filter(ImageFilter.GaussianBlur(radius=4))))
        self.assertIsNone(read_line(panel("128").point(lambda v: 180 + v // 10)))

    def test_multiple_rows(self):
        for text in ("120", "11", "88"):
            row = panel(text)
            image = Image.new("L", (row.width, row.height * 2), 232)
            image.paste(row, (0, 0))
            image.paste(row, (0, row.height))
            self.assertIsNone(read_line(image))

    def test_ambiguous_decimal(self):
        image = panel("56")
        image.putpixel((76, 105), 35)
        self.assertIsNone(read_line(image))


if __name__ == "__main__":
    unittest.main()
