"""Read-only adapter for the approved 01.12.2026 OOXML snapshots (stdlib)."""
from hashlib import sha256
from pathlib import Path
from xml.etree import ElementTree as XML
from zipfile import ZipFile
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[3]


def source(extension, digest):
    for path in ROOT.glob("*." + extension):
        if sha256(path.read_bytes()).hexdigest() == digest:
            return ZipFile(path)
    raise ValueError(f"Missing reviewed {extension} file or checksum changed")


def text(node):
    return " ".join("".join(t.text or "" for t in node.findall(".//{*}t")).split())


def sheets():
    with source("xlsx", "eb5f5d1d1cad0254aa013814b744465b6a8a25c28d10822c2662487b1cd636ba") as book:
        strings = [text(s) for s in XML.fromstring(book.read("xl/sharedStrings.xml"))]
        for number in (1, 2, 3):
            xml = XML.fromstring(book.read(f"xl/worksheets/sheet{number}.xml"))
            rows = {}
            for row in xml.findall(".//{*}row"):
                fields = {}
                for cell in row.findall("{*}c"):
                    value = cell.findtext("{*}v")
                    if value is not None:
                        fields[cell.get("r")[0]] = strings[int(value)] if cell.get("t") == "s" else value
                if fields:
                    rows[int(row.get("r"))] = fields
            yield rows


# Title paragraph, service, exact equipment scene where one exists.
# InMode/Lumecca is not Morpheus8. The slug candela belongs to BEM gloves.
PROCEDURES = [
    (1, "hardware", None), (3, "hardware", "inmode"), (10, "hardware", "spectrum"),
    (17, "hardware", "iplaser"), (24, "hardware", None), (31, "injections", None),
    (38, "injections", None), (45, "injections", "cortexil"),
    (52, "skin-diagnostics", "xingcet"), (59, "body-contouring", "rsl"),
    (66, "hardware", "revixan"), (73, "hair-removal", "candela-single"),
    (80, "hair-removal", "pacer"), (87, "hardware", None),
    (94, "body-contouring", None), (101, "skin-lesion-removal", None),
    (109, "skin-lesion-removal", None), (116, "acne", None), (123, "hardware", "clion"),
    (130, "body-contouring", "velashape"), (137, "aesthetics", "candela"),
    (144, "massage-ulyanovsk", None),
]


def procedures():
    with source("docx", "9bb9aa21c9497d1d8056784fd4bce19325d740836e51d1992ed254cc5a5a1d8e") as doc:
        xml = XML.fromstring(doc.read("word/document.xml"))
        lines = [text(p) for p in xml.findall(".//{*}p")]
    lines[2] = lines[2].split(". ", 1)[1].replace("пластическтх операция", "пластических операций").replace(", .", ".")
    lines[122] = lines[122].replace("хаотичного", "хаотичной")
    for index, (start, service, equipment) in enumerate(PROCEDURES):
        end = PROCEDURES[index+1][0] if index+1 < len(PROCEDURES) else len(lines)
        body = [line for line in lines[start+1:end] if line]
        if len(body) > 1:
            assert body[1].startswith("Выгоды")
            body[1:] = ["\n".join("• " + line for line in body[2:])]
        yield dict(service=service, equipment=equipment, title=lines[start], paragraphs=body)


if __name__ == "__main__":
    json.dump(dict(sheets=list(sheets()), procedures=list(procedures())), sys.stdout, ensure_ascii=False)
