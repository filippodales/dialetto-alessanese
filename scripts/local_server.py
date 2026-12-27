#!/usr/bin/env python3
"""
Server locale per il Dialetto Alessanese (solo loopback 127.0.0.1:4173).
Serve il sito statico E salva automaticamente su disco ogni risposta/conferma
in data/dizionario.json, data/ipotesi.json e data/bundle.js.
"""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import pathlib
import re
import threading
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
PORT = int(os.environ.get("LOCAL_PORT", "4173"))

_write_lock = threading.Lock()


def norm(s: str) -> str:
    return re.sub(r"[\u0300-\u036f]", "", unicodedata.normalize("NFD", str(s or "").lower())).strip()


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", norm(s)).strip("-") or "voce"


def atomic_write_json(path: pathlib.Path, obj: dict) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def rebuild_bundle() -> None:
    files = {
        "dizionario": "dizionario.json",
        "grammatica": "grammatica.json",
        "corpus": "corpus.json",
        "fonti": "fonti.json",
        "ipotesi": "ipotesi.json",
    }
    bundle = {}
    for k, fname in files.items():
        p = DATA_DIR / fname
        if p.exists():
            bundle[k] = json.loads(p.read_text(encoding="utf-8"))
    out = DATA_DIR / "bundle.js"
    tmp = out.with_suffix(".js.tmp")
    tmp.write_text(
        "window.__ALESSANESE_DATA__ = " + json.dumps(bundle, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    os.replace(tmp, out)


def apply_local_save(payload: dict) -> dict:
    with _write_lock:
        diz_path = DATA_DIR / "dizionario.json"
        ipo_path = DATA_DIR / "ipotesi.json"

        diz = json.loads(diz_path.read_text(encoding="utf-8"))
        voci: list[dict] = diz.get("voci", [])

        ipo = json.loads(ipo_path.read_text(encoding="utf-8")) if ipo_path.exists() else {"meta": {}, "ipotesi": []}
        ipotesi: list[dict] = ipo.get("ipotesi", [])

        # 1. Rimozioni richieste
        remove_ids = {str(x).strip() for x in (payload.get("removeEntryIds") or []) if x}
        if remove_ids:
            voci = [v for v in voci if v.get("id") not in remove_ids]

        # 2. Upsert voci verificate in dizionario.json
        by_id = {v.get("id"): i for i, v in enumerate(voci)}
        by_word = {norm(v.get("alessanese", "")): i for i, v in enumerate(voci)}
        saved_count = 0

        for raw in (payload.get("upsertEntries") or []):
            if not isinstance(raw, dict):
                continue
            word = str(raw.get("alessanese") or "").strip()[:120]
            if not word:
                continue
            eid = str(raw.get("id") or "").strip()[:80]
            if not re.match(r"^[a-z0-9-]+$", eid, re.IGNORECASE):
                eid = slug(word)

            idx = by_id.get(eid)
            if idx is None:
                idx = by_word.get(norm(word))

            esempi = raw.get("esempi") if isinstance(raw.get("esempi"), list) else []
            if not esempi and raw.get("esempio"):
                esempi = [{"dialetto": str(raw["esempio"]).strip()[:240], "italiano": ""}]

            if idx is not None:
                existing = voci[idx]
                existing["alessanese"] = word
                if raw.get("italiano"):
                    existing["italiano"] = str(raw["italiano"]).strip()[:220]
                if raw.get("note"):
                    existing["note"] = str(raw["note"]).strip()[:320]
                if esempi and not existing.get("esempi"):
                    existing["esempi"] = esempi[:5]
                existing["stato"] = "verificato"
                if not existing.get("fonte") or "da confermare" in existing.get("fonte", "").lower():
                    existing["fonte"] = "Parlante di Alessano"
                saved_count += 1
            else:
                new_entry = {
                    "id": eid,
                    "alessanese": word,
                    "varianti": [str(x).strip()[:80] for x in (raw.get("varianti") or []) if str(x).strip()][:10],
                    "ipa": str(raw.get("ipa") or "").strip()[:80],
                    "categoria": str(raw.get("categoria") or "Frasi e Modi di dire").strip()[:60],
                    "tipo": str(raw.get("tipo") or "voce").strip()[:40],
                    "italiano": str(raw.get("italiano") or "").strip()[:220],
                    "esempi": esempi[:5],
                    "note": str(raw.get("note") or "").strip()[:320],
                    "correlate": [],
                    "fonte": str(raw.get("fonte") or "Parlante di Alessano").strip()[:100],
                    "audio": "",
                    "stato": "verificato",
                }
                voci.append(new_entry)
                by_id[eid] = len(voci) - 1
                by_word[norm(word)] = len(voci) - 1
                saved_count += 1

        diz["voci"] = voci
        atomic_write_json(diz_path, diz)

        # 3. Aggiorna data/ipotesi.json (rimuove confermate/chiuse, aggiunge nuove conferme)
        verified_words = {norm(v.get("alessanese", "")) for v in voci if v.get("stato") == "verificato"}
        done_ids = {str(x).strip() for x in (payload.get("doneQuestionIds") or []) if x}
        ipotesi = [
            it for it in ipotesi
            if it.get("id") not in done_ids and norm(it.get("alessanese", "")) not in verified_words
        ]

        seen_ipo = {norm(it.get("alessanese", "")) for it in ipotesi}
        for q in (payload.get("newHypotheses") or []):
            if not isinstance(q, dict) or q.get("modo") != "conferma":
                continue
            w = str(q.get("alessanese") or "").strip()[:120]
            nw = norm(w)
            if not nw or nw in verified_words or nw in seen_ipo:
                continue
            seen_ipo.add(nw)
            ipotesi.insert(0, {
                "id": str(q.get("id") or f"ipo-{slug(w)}")[:90],
                "alessanese": w,
                "italiano": str(q.get("italiano") or "").strip()[:180],
                "categoria": str(q.get("categoria") or "Frasi e Modi di dire").strip()[:60],
                "tipo": str(q.get("tipo") or "voce").strip()[:40],
                "meccanismo": "Deduzione collegata",
                "puntiniCollegati": [str(x)[:60] for x in (q.get("puntiniCollegati") or [])[:4]],
                "spiegazione": str(q.get("suggerimento") or q.get("spiegazione") or "").strip()[:260],
                "esempio": str(q.get("esempio") or "").strip()[:240],
                "confidenza": "media",
            })

        ipo.setdefault("meta", {})["totale"] = len(ipotesi)
        ipo["ipotesi"] = ipotesi[:120]
        atomic_write_json(ipo_path, ipo)

        # 4. Aggiorna data/bundle.js così anche l'apertura diretta file:// è sempre sincronizzata
        rebuild_bundle()

        return {
            "ok": True,
            "saved": saved_count,
            "totalVoci": len(voci),
            "totalIpotesi": len(ipo["ipotesi"]),
        }


class LocalArchiveHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, code: int, obj: dict):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/local-status":
            return self._send_json(200, {"ok": True, "localSave": True})
        return super().do_GET()

    def do_POST(self):
        if self.path != "/api/local-save":
            return self._send_json(404, {"error": "Not found"})

        origin = (self.headers.get("Origin") or "").strip()
        if origin and origin not in (f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}"):
            return self._send_json(403, {"error": "Origine non autorizzata"})

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 200_000:
                return self._send_json(400, {"error": "Payload non valido"})
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            result = apply_local_save(data)
            return self._send_json(200, result)
        except Exception as exc:
            return self._send_json(500, {"error": str(exc)})


if __name__ == "__main__":
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), LocalArchiveHandler)
    print(f"Dialetto Alessanese server locale con salvataggio su disco: http://127.0.0.1:{PORT}/", flush=True)
    srv.serve_forever()
