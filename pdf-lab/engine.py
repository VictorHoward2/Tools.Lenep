"""Local, single-region PDF lab. Coordinates exposed to the UI are displayed page points."""
import base64
import json
import math
import os
from pathlib import Path
import sys
import unicodedata

import pymupdf as pdf


def fallback_font():
    for path in (os.getenv("LENEP_PDF_FONT"), "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
                 "/System/Library/Fonts/Supplemental/Arial.ttf", "C:/Windows/Fonts/arial.ttf"):
        if path and Path(path).is_file():
            return pdf.Font(fontfile=path)
    raise ValueError("Hãy đặt LENEP_PDF_FONT tới font TTF hỗ trợ tiếng Việt.")


def sample(kind):
    font = fallback_font()
    doc = pdf.open()
    for i in range(2):
        page = doc.new_page(width=595, height=842)
        page.insert_font(fontname="Fixture", fontbuffer=font.buffer)
        def line(x, y, value, size):
            page.insert_text((x, y), value, fontsize=size, fontname="Fixture", color=(.13,.15,.22))
        line(50, 75, "PHIẾU TIẾP NHẬN" if i == 0 else "PHỤ LỤC", 22)
        line(50, 110, "LENEP  /  Tài liệu giả dùng để thử", 12)
        if i == 0:
            page.draw_rect((50, 145, 540, 188), width=1)
            page.draw_line((200, 145), (200, 188))
            line(60, 171, "Mã hồ sơ", 13)
            line(215, 171, "HS-0125", 13)
        else:
            line(50, 160, "Trang đối chiếu • Nội dung trang hai.", 14)
    if kind == "text":
        return doc
    if kind not in ("scan", "ocr"):
        raise ValueError("Loại phiếu mẫu không hợp lệ.")
    scanned = pdf.open()
    for source in doc:
        target = scanned.new_page(width=595, height=842)
        target.insert_image(target.rect, pixmap=source.get_pixmap(matrix=pdf.Matrix(1.5,1.5)))
        if kind == "ocr" and source.number == 0:
            target.insert_font(fontname="Fixture", fontbuffer=font.buffer)
            target.insert_text((215,171), "HS-0125", fontname="Fixture", fontsize=13, render_mode=3)
    return scanned


def validate(doc):
    if not doc.is_pdf or not doc.page_count:
        raise ValueError("Tệp cần là PDF có ít nhất một trang.")
    if doc.needs_pass:
        raise ValueError("PDF có mật khẩu. Hãy chọn bản đã mở khóa.")
    if doc.get_sigflags() > 0 or any(w.field_type == pdf.PDF_WIDGET_TYPE_SIGNATURE
                                     for page in doc for w in page.widgets()):
        raise ValueError("PDF có trường chữ ký số. Hãy chọn bản nguồn trước khi ký.")


def words(page):
    result = []
    # Character positions also join tokens split across adjacent spans.
    for block in page.get_text("rawdict", flags=pdf.TEXTFLAGS_RAWDICT & ~pdf.TEXT_PRESERVE_IMAGES)["blocks"]:
        for line in block.get("lines", []):
            if tuple(line["dir"]) != (1, 0):
                continue
            token = None
            for span in line["spans"]:
                for ch in span["chars"]:
                    rect = pdf.Rect(ch["bbox"])
                    if ch["c"].isspace():
                        token = None
                        continue
                    if token is None or rect.x0 - token["rect"].x1 > span["size"] * .24:
                        token = dict(text="", rect=rect, size=span["size"], color=span["color"],
                                     font=span["font"], baseline=ch["origin"][1])
                        result.append(token)
                    token["text"] += ch["c"]
                    token["rect"] |= rect
    for token in result:
        token["rect"] = list(token["rect"] * page.rotation_matrix)
    return result


def render(page):
    scale = min(2, 1800 / max(page.rect.width, page.rect.height))
    image = page.get_pixmap(matrix=pdf.Matrix(scale, scale))
    return dict(width=page.rect.width, height=page.rect.height,
                image=base64.b64encode(image.tobytes("png")).decode(), words=words(page))


def edit(doc, page_no, options, output):
    page = doc[page_no]
    coords = options["rect"]
    if len(coords) != 4 or not all(math.isfinite(v) for v in coords):
        raise ValueError("Vùng chọn không hợp lệ.")
    display = pdf.Rect(coords)
    if display.is_empty or not page.rect.contains(display):
        raise ValueError("Vùng phải nằm trong trang.")
    rect = display * page.derotation_matrix
    text = unicodedata.normalize("NFC", options["text"])
    if not text.strip() or not text.isprintable():
        raise ValueError("Hãy nhập nội dung trên một dòng.")
    size = float(options["size"])
    if not math.isfinite(size) or not 3 <= size <= 144:
        raise ValueError("Cỡ chữ phải từ 3 đến 144 pt.")
    index = options.get("word")
    selected = words(page)[index] if index is not None else None
    font = fallback_font()
    if selected:
        for xref, _, _, name, _, *_ in page.get_fonts():
            if name.split("+")[-1] == selected["font"].split("+")[-1]:
                content = doc.extract_font(xref)[3]
                if content:
                    try:
                        candidate = pdf.Font(fontbuffer=content)
                    except RuntimeError:
                        continue
                    if all(candidate.has_glyph(ord(c)) for c in text):
                        font = candidate
                        break
    if not all(font.has_glyph(ord(c)) for c in text):
        raise ValueError("Font hiện tại thiếu ký tự trong nội dung mới.")
    length = font.text_length(text, fontsize=size)
    # Work in unrotated page space for selected horizontal source text.
    # For a hand-drawn box, align the replacement with the displayed page.
    box = rect if selected else display
    top, bottom = size * font.ascender, -size * font.descender
    if length > box.width + .15 or top + bottom > box.height + .2:
        raise ValueError("Chữ vượt khung. Hãy giảm cỡ chữ hoặc mở rộng vùng chọn.")
    baseline = box.y0 + top
    if selected:
        baseline = max(baseline, min(selected["baseline"], box.y1 - bottom))
    point = pdf.Point(box.x0, baseline)
    rotation = 0
    if not selected:
        point = point * page.derotation_matrix
        rotation = page.rotation
    color = pdf.sRGB_to_pdf(selected["color"]) if selected else (0,0,0)
    if any(rect.intersects(w.rect) for w in page.widgets()):
        raise ValueError("Vùng chọn trùng ô biểu mẫu tương tác.")
    if any(rect.intersects(a.rect) for a in page.annots()):
        raise ValueError("Vùng chọn trùng chú thích PDF.")
    page.add_redact_annot(rect, fill=(1,1,1))
    page.apply_redactions(images=pdf.PDF_REDACT_IMAGE_PIXELS, graphics=pdf.PDF_REDACT_LINE_ART_NONE)
    font_id = "LenepReplacement"
    existing = {entry[4] for entry in page.get_fonts()}
    while font_id in existing:
        font_id += "X"
    page.insert_font(fontname=font_id, fontbuffer=font.buffer)
    page.insert_text(point, text, fontname=font_id, fontsize=size, color=color, rotate=rotation)
    doc.save(output, garbage=4, deflate=True)


def main():
    action, path, *args = sys.argv[1:]
    if action == "sample":
        with sample(args[0]) as doc:
            doc.save(path, garbage=4, deflate=True)
        return
    with pdf.open(path) as doc:
        if action == "open":
            validate(doc)
            return {"pages": doc.page_count}
        page_no = int(args[0])
        if not 0 <= page_no < doc.page_count:
            raise ValueError("Trang không tồn tại.")
        if action == "page":
            return render(doc[page_no])
        if action == "edit":
            edit(doc, page_no, json.load(sys.stdin), args[1])
            return
        raise ValueError("Thao tác không hợp lệ.")


if __name__ == "__main__":
    try:
        print(json.dumps(main(), allow_nan=False))
    except Exception as error:
        sys.exit(str(error) if isinstance(error, ValueError) else "Không đọc hoặc xử lý được PDF.")
