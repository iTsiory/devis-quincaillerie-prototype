"""Exporte chaque onglet d'un .xlsx en JSON (lecture seule, stdlib uniquement).
Usage: python3 -I scripts/export_xlsx.py data/acme.xlsx data/
Le classeur est traité comme une donnée : on ne lit que le XML, rien n'est exécuté.
Les cellules date (style numérique de date) sont rendues en ISO AAAA-MM-JJ[ HH:MM].
"""
import json, re, sys, zipfile, datetime
import xml.etree.ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "pr": "http://schemas.openxmlformats.org/package/2006/relationships"}

def col_index(ref):
    letters = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for ch in letters:
        n = n * 26 + (ord(ch) - 64)
    return n - 1

def main(path, outdir):
    z = zipfile.ZipFile(path)
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in root.findall("m:si", NS):
            shared.append("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
    # styles : quels numFmt sont des dates
    date_xf = set()
    if "xl/styles.xml" in z.namelist():
        st = ET.fromstring(z.read("xl/styles.xml"))
        custom = {}
        nf = st.find("m:numFmts", NS)
        if nf is not None:
            for f in nf.findall("m:numFmt", NS):
                custom[int(f.get("numFmtId"))] = f.get("formatCode", "")
        builtin_dates = set(range(14, 23)) | {45, 46, 47}
        xfs = st.find("m:cellXfs", NS)
        for i, xf in enumerate(xfs.findall("m:xf", NS) if xfs is not None else []):
            fid = int(xf.get("numFmtId", "0"))
            code = custom.get(fid, "")
            if fid in builtin_dates or re.search(r"[dmyhs]", re.sub(r'"[^"]*"|\[[^\]]*\]|\\.', "", code).lower()) and fid >= 164:
                date_xf.add(i)
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    target = {r.get("Id"): r.get("Target") for r in rels.findall("pr:Relationship", NS)}
    names = []
    for s in wb.find("m:sheets", NS).findall("m:sheet", NS):
        rid = s.get("{%s}id" % NS["r"])
        t = target[rid].lstrip("/")
        names.append((s.get("name"), t if t.startswith("xl/") else "xl/" + t))
    index = {}
    for name, part in names:
        root = ET.fromstring(z.read(part))
        rows = []
        for row in root.iter("{%s}row" % NS["m"]):
            cells = {}
            for c in row.findall("m:c", NS):
                ref = c.get("r"); t = c.get("t"); s_ = int(c.get("s", "0"))
                v = c.find("m:v", NS)
                val = None
                if t == "s" and v is not None:
                    val = shared[int(v.text)]
                elif t == "inlineStr":
                    val = "".join(x.text or "" for x in c.iter("{%s}t" % NS["m"]))
                elif t == "b" and v is not None:
                    val = v.text == "1"
                elif t in ("str", "e") and v is not None:
                    val = v.text
                elif v is not None and v.text is not None:
                    num = float(v.text)
                    if s_ in date_xf:
                        d = datetime.datetime(1899, 12, 30) + datetime.timedelta(days=num)
                        val = d.strftime("%Y-%m-%d") if num == int(num) else d.strftime("%Y-%m-%d %H:%M")
                    else:
                        val = int(num) if num == int(num) else num
                if val is not None:
                    cells[col_index(ref)] = val
            rows.append((int(row.get("r")), cells))
        out = {"sheet": name, "rows": [{"row": r, "cells": [c.get(i) for i in range(max(c) + 1)] if c else []} for r, c in rows]}
        fname = re.sub(r"[^a-z0-9]+", "_", name.lower().replace("é", "e").replace("è", "e")).strip("_")
        index[name] = fname
        table = out["rows"]
        if name == "Lisez-moi":
            data = [r["cells"] for r in table]  # texte libre : lignes brutes
        else:
            head = table[0]["cells"]
            data = [{h: (r["cells"][i] if i < len(r["cells"]) else None) for i, h in enumerate(head)} for r in table[1:]]
        json.dump(data, open(f"{outdir}/{fname}.json", "w"), ensure_ascii=False, indent=1)
    print(json.dumps(index, ensure_ascii=False))

main(sys.argv[1], sys.argv[2])
