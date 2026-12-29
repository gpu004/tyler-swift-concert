import re
import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

SITE = Path(__file__).parent.parent
SOURCE = (SITE / "../typescript/src/font.ts").read_text()
ROWS = re.findall(r"""\[(?:"(.)"|'(.)'), \[([\d, ]+)\]\]""", SOURCE)
GLYPHS = {a or b: [int(bits) for bits in rows.split(",")] for a, b, rows in ROWS}
CELL = 100
COLUMNS = 5


def build(name, cell_height, weight):
    def draw(rows):
        pen = TTGlyphPen(None)
        for row, bits in enumerate(rows):
            top = (7 - row) * cell_height
            for run in re.finditer("1+", f"{bits:05b}"):
                left, right = run.start() * CELL, run.end() * CELL + weight
                corners = [(left, top - cell_height), (left, top), (right, top), (right, top - cell_height)]
                pen.moveTo(corners[0])
                for corner in corners[1:]:
                    pen.lineTo(corner)
                pen.closePath()
        return pen.glyph()

    glyphs = {".notdef": draw([31, 17, 17, 17, 17, 17, 31]), "space": TTGlyphPen(None).glyph()}
    characters = {32: "space", 160: "space"}
    for letter, rows in GLYPHS.items():
        glyph_name = f"u{ord(letter):04X}"
        glyphs[glyph_name] = draw(rows)
        characters[ord(letter)] = glyph_name
        characters[ord(letter.lower())] = glyph_name
    characters[0x2019] = characters[ord("'")]

    height = 7 * cell_height
    font = FontBuilder(CELL * 8, isTTF=True)
    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap(characters)
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics(
        {
            glyph: ((4 if glyph == "space" else COLUMNS + 1) * CELL, getattr(outline, "xMin", 0))
            for glyph, outline in font.font["glyf"].glyphs.items()
        }
    )
    font.setupHorizontalHeader(ascent=height, descent=-CELL)
    font.setupOS2(sTypoAscender=height, sTypoDescender=-CELL, usWinAscent=height, usWinDescent=CELL)
    font.setupNameTable({"familyName": name, "styleName": "Regular"})
    font.setupPost()
    font.font.flavor = "woff2"
    font.save(SITE / f"public/fonts/{name.lower()}.woff2")


assert len(GLYPHS) > 50, sys.exit("Could not read the glyphs in font.ts")
build("Memo", CELL, 0)
build("Poster", CELL * 2, 75)
