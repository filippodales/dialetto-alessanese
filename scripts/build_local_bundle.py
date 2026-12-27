#!/usr/bin/env python3
"""Genera data/bundle.js così index.html funziona anche aperto direttamente con doppio clic (file://)."""

import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

FILES = {
    "dizionario": "dizionario.json",
    "grammatica": "grammatica.json",
    "corpus": "corpus.json",
    "checklist": "checklist-raccolta.json",
    "fonti": "fonti.json",
    "ipotesi": "ipotesi.json",
}

def main():
    bundle = {}
    for key, fname in FILES.items():
        p = DATA / fname
        if p.exists():
            bundle[key] = json.loads(p.read_text(encoding="utf-8"))
    out = DATA / "bundle.js"
    out.write_text(
        "window.__ALESSANESE_DATA__ = " + json.dumps(bundle, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print(f"Generato {out} ({out.stat().st_size:,} byte)")

if __name__ == "__main__":
    main()
