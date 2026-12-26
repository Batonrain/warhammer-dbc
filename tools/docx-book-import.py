# tools/docx-book-import.py
# ════════════════════════════════════════════════════════════════════════
#  Конвертер .docx (Word/Google Docs) в packs-src/books/<slug>.json.
#
#  Сестра tools/html-book-import.py: тот же принцип (заголовки Word ->
#  структура книги, жирность/цвет из форматирования рана, а не из пикселей
#  картинки), но источник — сам .docx. Body документа обходится ПО ПОРЯДКУ
#  (параграфы и таблицы вперемешку), иначе порядок между текстом и таблицами
#  теряется.
#
#  Читает .docx сам (zipfile + ElementTree), без python-docx: 24.12.2026 на
#  ПК Сергея python-docx не стоял ни в одном Python, и перенос Книги Пустоты
#  v4 упёрся бы в установку пакета. Логика прежняя, один в один.
#
#  Заголовки: Heading 1 -> глава (entries[]), Heading 2..N -> раздел
#  (pages[], поле level = уровень-1, как у book-outline.py для PDF-закладок).
#  --page-levels=N: заголовки глубже N не открывают раздел, а идут внутрь
#  текущего тегом <hK> (по умолчанию 6 — каждый заголовок свой раздел).
#  Строки оглавления Word (стили «toc N») пропускаются: номера страниц Word в
#  журнале Foundry ничего не значат.
#
#  --art=<папка>: картинки документа сохраняются в assets/art/<папка>/ (.webp,
#  нужен Pillow) и встают в текст тегом <img>. Имя файла — по ближайшему
#  заголовку сверху, как у md-art.py; одна и та же картинка, вставленная
#  несколько раз, сохраняется один раз. --reuse-art — не перекодировать уже
#  лежащие файлы (повторный прогон того же документа).
#
#  Использование:
#    python tools/docx-book-import.py <файл.docx> <slug> --title="..." --file="..."
#    [--out=packs-src/books/<slug>.json] [--page-levels=3] [--art=void]
# ════════════════════════════════════════════════════════════════════════
import sys, os, json, re, zipfile, hashlib, io
import xml.etree.ElementTree as ET

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
HEADING_RE = re.compile(r"^heading (\d)$", re.IGNORECASE)
TOC_RE = re.compile(r"^toc \d$", re.IGNORECASE)

NS = {
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "wp": "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
    "v": "urn:schemas-microsoft-com:vml",
    "rel": "http://schemas.openxmlformats.org/package/2006/relationships",
}


def q(tag):
    pre, name = tag.split(":")
    return "{%s}%s" % (NS[pre], name)


W_VAL = q("w:val")
EMU_PER_PX = 9525

TRANSLIT = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
    ["a", "b", "v", "g", "d", "e", "e", "zh", "z", "i", "y", "k", "l", "m", "n", "o", "p", "r", "s", "t",
     "u", "f", "h", "c", "ch", "sh", "sch", "", "y", "", "e", "yu", "ya"]))


def translit(s):
    out = [TRANSLIT.get(ch, ch if ch.isascii() and ch.isalnum() else "-") for ch in s.lower()]
    return re.sub(r"-+", "-", "".join(out)).strip("-")[:60].strip("-") or "art"


def _on(el):
    """Флаг рана (w:b, w:i): есть элемент и он не выключен явно."""
    return el is not None and el.get(W_VAL, "true") not in ("0", "false", "off")


def _light(rgb):
    """Яркость цвета RRGGBB не меньше 0,85 — текст под тёмную заливку."""
    try:
        r, g, b = (int(rgb[i:i + 2], 16) for i in (0, 2, 4))
    except ValueError:
        return False
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 >= 0.85


def _escape(text):
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


class Doc:
    def __init__(self, path, art=None):
        self.zip = zipfile.ZipFile(path)
        self.styles = {}
        styles = ET.fromstring(self.zip.read("word/styles.xml"))
        for s in styles.iter(q("w:style")):
            name = s.find(q("w:name"))
            self.styles[s.get(q("w:styleId"))] = name.get(W_VAL) if name is not None else s.get(q("w:styleId"))
        rels = ET.fromstring(self.zip.read("word/_rels/document.xml.rels"))
        self.rels = {r.get("Id"): r.get("Target") for r in rels.iter(q("rel:Relationship"))}
        self.body = ET.fromstring(self.zip.read("word/document.xml")).find(q("w:body"))
        self.art = art
        self.heading = "art"          # ближайший заголовок сверху — имя картинки
        self.saved = {}               # хэш картинки -> (src, ширина, высота)
        self.used_names = set()
        self.images = 0

    def style_name(self, p):
        ps = p.find(q("w:pPr") + "/" + q("w:pStyle"))
        return self.styles.get(ps.get(W_VAL), ps.get(W_VAL)) if ps is not None else "Normal"

    # ── картинки ────────────────────────────────────────────────────────
    def image_html(self, holder):
        if not self.art:
            return ""
        blip = holder.find(".//" + q("a:blip"))
        rid = blip.get(q("r:embed")) if blip is not None else None
        if rid is None:
            img = holder.find(".//" + q("v:imagedata"))
            rid = img.get(q("r:id")) if img is not None else None
        target = self.rels.get(rid)
        if not target:
            return ""
        data = self.zip.read("word/" + target.lstrip("/").removeprefix("word/"))
        key = hashlib.sha1(data).hexdigest()
        if key not in self.saved:
            self.saved[key] = self.save_image(data)
        src, w0, h0 = self.saved[key]
        ext = holder.find(".//" + q("wp:extent"))
        w, h = (round(int(ext.get("cx")) / EMU_PER_PX), round(int(ext.get("cy")) / EMU_PER_PX)) if ext is not None else (w0, h0)
        pr = holder.find(".//" + q("wp:docPr"))
        alt = (pr.get("descr") or "").strip() if pr is not None else ""
        alt = _escape(alt or self.heading).replace('"', "&quot;")
        return f'<img src="{src}" alt="{alt}" width="{w}" height="{h}">'

    def save_image(self, data):
        from PIL import Image
        im = Image.open(io.BytesIO(data))
        im.load()
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA")
        if im.width > 1400:
            im = im.resize((1400, round(im.height * 1400 / im.width)), Image.LANCZOS)
        base = translit(self.heading)
        name, n = base, 2
        while name in self.used_names:
            name, n = f"{base}-{n}", n + 1
        self.used_names.add(name)
        folder = os.path.join(ROOT, "assets", "art", self.art)
        os.makedirs(folder, exist_ok=True)
        path = os.path.join(folder, name + ".webp")
        # повторный прогон того же документа: имена те же, кодировать заново долго
        if "--reuse-art" not in sys.argv or not os.path.exists(path):
            im.save(path, "WEBP", quality=82, method=6)
        self.images += 1
        return f"systems/warhammer-dbc/assets/art/{self.art}/{name}.webp", im.width, im.height

    # ── текст ───────────────────────────────────────────────────────────
    def run_html(self, r):
        parts = []
        for ch in r:
            if ch.tag == q("w:t"):
                parts.append(_escape(ch.text or ""))
            elif ch.tag == q("w:tab"):
                parts.append("\t")
            elif ch.tag in (q("w:br"), q("w:cr")):
                parts.append("\n")
            elif ch.tag in (q("w:drawing"), q("w:pict")):
                parts.append(self.image_html(ch))
        text = "".join(parts)
        if not text:
            return ""
        rpr = r.find(q("w:rPr"))
        if rpr is not None:
            if _on(rpr.find(q("w:b"))):
                text = f"<strong>{text}</strong>"
            if _on(rpr.find(q("w:i"))):
                text = f"<em>{text}</em>"
            color = rpr.find(q("w:color"))
            rgb = color.get(W_VAL) if color is not None else None
            # светлый текст (белый, пергаментный) в Word стоит на тёмной заливке
            # шапки таблицы, на светлой странице журнала его не видно
            if rgb and rgb.lower() != "auto" and rgb.upper() != "000000" and not _light(rgb):
                text = f'<span style="color:#{rgb.lower()}">{text}</span>'
        return text

    def para_html(self, p):
        """Раны и гиперссылки параграфа — текст внутри <w:hyperlink> не теряется."""
        out = []
        for child in p:
            if child.tag == q("w:r"):
                out.append(self.run_html(child))
            elif child.tag == q("w:hyperlink"):
                target = self.rels.get(child.get(q("r:id")))
                text = "".join(self.run_html(r) for r in child if r.tag == q("w:r"))
                if text:
                    # href — атрибут: помимо &/<> экранируется и кавычка
                    href = _escape(target).replace('"', "&quot;") if target else None
                    out.append(f'<a href="{href}">{text}</a>' if href else text)
        return "".join(out)

    def table_html(self, tbl):
        """colspan — w:gridSpan, rowspan — w:vMerge restart/continue, <th> — w:tblHeader."""
        def span(tc):
            gs = tc.find(q("w:tcPr") + "/" + q("w:gridSpan"))
            return int(gs.get(W_VAL)) if gs is not None else 1

        def vmerge(tc):
            vm = tc.find(q("w:tcPr") + "/" + q("w:vMerge"))
            return None if vm is None else vm.get(W_VAL, "continue")

        trs = tbl.findall(q("w:tr"))
        rows_html = []
        for ri, tr in enumerate(trs):
            cells = []
            is_header = tr.find(q("w:trPr") + "/" + q("w:tblHeader")) is not None
            grid_col = 0
            for tc in tr.findall(q("w:tc")):
                sp, vm = span(tc), vmerge(tc)
                if vm is not None and vm != "restart":
                    grid_col += sp
                    continue
                rowspan = 1
                if vm == "restart":
                    for tr2 in trs[ri + 1:]:
                        gc2, cont = 0, False
                        for tc2 in tr2.findall(q("w:tc")):
                            if gc2 == grid_col:
                                v2 = vmerge(tc2)
                                cont = v2 is not None and v2 != "restart"
                                break
                            gc2 += span(tc2)
                        if not cont:
                            break
                        rowspan += 1
                tag = "th" if is_header else "td"
                attrs = (f' colspan="{sp}"' if sp > 1 else "") + (f' rowspan="{rowspan}"' if rowspan > 1 else "")
                paras = tc.findall(q("w:p"))
                parts = []
                for para in paras:
                    t = self.para_html(para).strip()
                    if t:
                        parts.append(f"<p>{t}</p>" if len(paras) > 1 else t)
                cells.append(f"<{tag}{attrs}>{''.join(parts)}</{tag}>")
                grid_col += sp
            if cells:
                rows_html.append(f"<tr>{''.join(cells)}</tr>")
        return f"<table>{''.join(rows_html)}</table>" if rows_html else ""


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    opts = dict((a[2:].split("=", 1) + [True])[:2] for a in sys.argv[1:] if a.startswith("--"))
    docx_path, slug = args[0], args[1]
    title = opts.get("title", slug)
    file_field = opts.get("file", os.path.basename(docx_path))
    out_path = opts.get("out", f"packs-src/books/{slug}.json")
    page_levels = int(opts.get("page-levels", 6))

    doc = Doc(docx_path, art=opts.get("art"))

    entries = []
    cur_chapter = None
    cur_page = None
    page_counter = 0

    def flush_page():
        nonlocal cur_page
        if cur_page and cur_page["html"].strip():
            page = {"name": cur_page["name"], "pdfPage": cur_page["idx"], "html": cur_page["html"]}
            if cur_page["level"] > 1:
                page["level"] = cur_page["level"]
            cur_chapter["pages"].append(page)
        cur_page = None

    def open_page(name, level, html):
        nonlocal cur_page, cur_chapter, page_counter
        if cur_chapter is None:
            cur_chapter = {"name": title, "pages": []}
            entries.append(cur_chapter)
        page_counter += 1
        cur_page = {"name": name, "idx": page_counter, "level": level, "html": html}

    for block in doc.body:
        if block.tag == q("w:p"):
            style_name = doc.style_name(block)
            if TOC_RE.match(style_name or ""):
                continue
            m = HEADING_RE.match(style_name or "")
            if m:
                level_num = int(m.group(1))
                name = "".join(t.text or "" for t in block.iter(q("w:t"))).strip()
                if not name:
                    continue
                doc.heading = name
                if level_num == 1:
                    flush_page()
                    cur_chapter = {"name": name, "pages": []}
                    entries.append(cur_chapter)
                    continue
                level = level_num - 1
                htag = f"h{min(level + 1, 6)}"
                inner = doc.para_html(block).strip() or _escape(name)
                if level_num <= page_levels or cur_page is None:
                    flush_page()
                    open_page(name, level, f"<{htag}>{inner}</{htag}>")
                else:
                    cur_page["html"] += f"<{htag}>{inner}</{htag}>"
                continue
            text = doc.para_html(block).strip()
            if not text:
                continue
            if style_name == "Subtitle":
                # жирность Subtitle задана стилем параграфа, а не раном
                text = f"<strong>{text}</strong>"
            frag = f"<p>{text}</p>"
        elif block.tag == q("w:tbl"):
            frag = doc.table_html(block)
            if not frag:
                continue
        else:
            continue
        if cur_page is None:
            open_page(cur_chapter["name"] if cur_chapter else title, 1, "")
        cur_page["html"] += frag
    flush_page()
    entries = [e for e in entries if e["pages"]]   # «Содержание» без строк toc пустое

    data ={"slug": slug, "title": title, "file": file_field, "pdfPages": page_counter, "entries": entries}
    out_full = os.path.join(ROOT, out_path)
    with open(out_full, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")

    total_pages = sum(len(e["pages"]) for e in entries)
    print(f"Готово: {slug} — {len(entries)} глав, {total_pages} разделов, картинок {doc.images} -> {out_path}")


if __name__ == "__main__":
    main()
