import tempfile
import unittest
from pathlib import Path

import pymupdf as pdf
from engine import edit, sample, validate, words


class EditTests(unittest.TestCase):
    def test_saved_files(self):
        for kind in ("text", "scan", "ocr"):
            for rotation in (0, 90):
                with self.subTest(kind=kind, rotation=rotation), tempfile.TemporaryDirectory() as tmp:
                    self.check_export(kind, rotation, Path(tmp) / "result.pdf")

    def check_export(self, kind, rotation, output):
        with sample(kind) as source:
            validate(source)
            page = source[0]
            page.set_rotation(rotation)
            selected = next(((i, w) for i, w in enumerate(words(page)) if w["text"] == "HS-0125"), None)
            rect = pdf.Rect(212, 154, 322, 182)
            target = rect * page.rotation_matrix
            options = dict(rect=list(target), text="HS-0189", size=13)
            if selected:
                options.update(rect=selected[1]["rect"], word=selected[0])
            elif rotation:
                # Handwritten selection is always horizontal in the displayed viewport.
                options.update(size=6)
            before = page.get_pixmap().samples
            appendix = source[1].get_pixmap().samples
            edit(source, 0, options, output)
        with pdf.open(output) as result:
            self.assertEqual(result.page_count, 2)
            self.assertEqual(result[1].get_pixmap().samples, appendix)
            self.assertIn("HS-0189", result[0].get_text())
            self.assertNotIn("HS-0125", result[0].get_text())
            pix = result[0].get_pixmap()
            self.assertNotEqual(before, pix.samples)
            # Compare every pixel outside the selected area, including the table lines.
            box = pdf.Rect(options["rect"]).irect
            after = pix.samples
            for y in range(pix.height):
                start = y * pix.stride
                if box.y0-1 <= y <= box.y1+1:
                    for a,b in ((0,box.x0-1),(box.x1+1,pix.width)):
                        chunk = slice(start+a*3, start+b*3)
                        self.assertEqual(before[chunk], after[chunk])
                else:
                    self.assertEqual(before[start:start+pix.stride], after[start:start+pix.stride])
            if kind != "text":
                image = pdf.Pixmap(result, result[0].get_images()[0][0])
                # The page-sized scan itself must be cleared, even without the overlay.
                center = pdf.Rect(217,162,267,171) * pdf.Matrix(image.width/595, image.height/842)
                self.assertGreater(image.color_topusage(clip=center)[0], .99)
                self.assertEqual(set(image.color_topusage(clip=center)[1]), {255})

    def test_overflow_and_bounds(self):
        with sample("text") as doc:
            for rect in ([2,2,8,8], [-1,10,400,50]):
                with self.assertRaises(ValueError):
                    edit(doc,0,dict(rect=rect,text="Nguyễn Thị Ánh",size=14), "unused.pdf")

    def test_unicode(self):
        with tempfile.TemporaryDirectory() as tmp, sample("text") as doc:
            path = Path(tmp) / "result.pdf"
            edit(doc, 0, dict(rect=[210,148,530,184],text="Nguyễn Thị Ánh",size=14), path)
            with pdf.open(path) as result:
                self.assertIn("Nguyễn Thị Ánh",result[0].get_text())
