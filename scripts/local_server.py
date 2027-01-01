#!/usr/bin/env python3
"""
Server locale per il Dialetto Alessanese (solo loopback 127.0.0.1:4173).
Serve SOLO gli asset statici del sito (allowlist rigida, niente listing/dotfiles/codice)
e salva automaticamente su disco ogni risposta/conferma in data/dizionario.json,
data/ipotesi.json e data/bundle.js con protezioni anti-DNS-rebinding e CSRF.
"""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import pathlib
import re
import sys
import threading
import unicodedata
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

DEFAULT_PORT = 4173
MAX_BODY_BYTES = 200_000
MAX_UPSERT_BATCH = 20
MAX_REMOVE_BATCH = 5
MAX_DONE_Q_BATCH = 200
MAX_HYPOTHESES_BATCH = 20
SOCKET_TIMEOUT_SEC = 15

_CONTROL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_SAFE_ID_RE = re.compile(r"^[a-z0-9-]+$", re.IGNORECASE)
_SAFE_DATA_JSON_RE = re.compile(r"^[A-Za-z0-9_-]+\.json$")
_SAFE_SEGMENT_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
_EXACT_STATIC_FILES = frozenset({"index.html", "app.js", "styles.css"})

_CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".ogg": "audio/ogg",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".wav": "audio/wav",
    ".opus": "audio/opus",
    ".flac": "audio/flac",
    ".webm": "audio/webm",
}


def _parse_port(raw: str) -> int:
    val = (raw or "").strip()
    if not val:
        return DEFAULT_PORT
    try:
        port = int(val)
        if 1024 <= port <= 65535:
            return port
    except ValueError:
        pass
    print(f"[local_server] LOCAL_PORT non valido ({val!r}); uso porta {DEFAULT_PORT}", file=sys.stderr, flush=True)
    return DEFAULT_PORT


PORT = _parse_port(os.environ.get("LOCAL_PORT", str(DEFAULT_PORT)))

_write_lock = threading.Lock()


class ValidationError(ValueError):
    """Errore di validazione payload (HTTP 400)."""


def _clean_text(value: object, max_len: int) -> str:
    text = _CONTROL_RE.sub(" ", str(value or ""))
    text = text.replace("\r", " ").replace("\n", " ").replace("\t", " ")
    return re.sub(r"\s{2,}", " ", text).strip()[:max_len]


def norm(s: str) -> str:
    return re.sub(r"[\u0300-\u036f]", "", unicodedata.normalize("NFD", str(s or "").lower())).strip()


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", norm(s)).strip("-") or "voce"


def resolve_static_asset(raw_path: str, root: pathlib.Path = ROOT) -> tuple[pathlib.Path | None, int]:
    """
    Risolve un percorso GET/HEAD contro l'allowlist esplicita degli asset statici.
    Ritorna (path, 200) se consentito ed esistente, (None, 404) se consentito ma assente,
    oppure (None, 403) per qualsiasi risorsa fuori allowlist (dotfiles, .py, proxy/, scripts/, dir).
    """
    if not isinstance(raw_path, str) or not raw_path.startswith("/"):
        return None, 403
    if "\x00" in raw_path or "\\" in raw_path:
        return None, 403

    path_only = urllib.parse.urlsplit(raw_path).path
    unquoted = urllib.parse.unquote(path_only)
    if "\x00" in unquoted or "\\" in unquoted or "//" in unquoted:
        return None, 403

    if unquoted == "/":
        rel_parts = ["index.html"]
    else:
        if unquoted.endswith("/"):
            return None, 403
        rel_parts = unquoted.lstrip("/").split("/")

    if not rel_parts or any(not p or p in (".", "..") or p.startswith(".") for p in rel_parts):
        return None, 403

    # Blocco esplicito per codice Python e directory riservate
    if rel_parts[0].lower() in ("proxy", "scripts"):
        return None, 403
    if rel_parts[-1].lower().endswith(".py"):
        return None, 403

    # Allowlist positiva: /, /index.html, /app.js, /styles.css, /data/*.json, /data/bundle.js, /audio/*
    allowed = False
    if len(rel_parts) == 1 and rel_parts[0] in _EXACT_STATIC_FILES:
        allowed = True
    elif len(rel_parts) == 2 and rel_parts[0] == "data":
        fname = rel_parts[1]
        if fname == "bundle.js" or _SAFE_DATA_JSON_RE.fullmatch(fname):
            allowed = True
    elif len(rel_parts) >= 2 and rel_parts[0] == "audio":
        if all(_SAFE_SEGMENT_RE.fullmatch(seg) for seg in rel_parts[1:]):
            allowed = True

    if not allowed:
        return None, 403

    root_resolved = root.resolve()
    candidate = (root_resolved / pathlib.Path(*rel_parts)).resolve()
    if not candidate.is_relative_to(root_resolved):
        return None, 403
    if rel_parts[0] == "data":
        data_resolved = (root_resolved / "data").resolve()
        if not candidate.is_relative_to(data_resolved):
            return None, 403
    elif rel_parts[0] == "audio":
        audio_dir = root_resolved / "audio"
        if not audio_dir.exists():
            return None, 404
        if not candidate.is_relative_to(audio_dir.resolve()):
            return None, 403

    if not candidate.exists():
        return None, 404
    if not candidate.is_file():
        return None, 403
    return candidate, 200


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


def _sanitize_esempi(raw_esempi: object, fallback_esempio: object = None) -> list[dict[str, str]]:
    esempi: list[dict[str, str]] = []
    if isinstance(raw_esempi, list):
        for item in raw_esempi[:5]:
            if not isinstance(item, dict):
                continue
            dialetto = _clean_text(item.get("dialetto", ""), 240)
            italiano = _clean_text(item.get("italiano", ""), 240)
            if dialetto:
                esempi.append({"dialetto": dialetto, "italiano": italiano})
    if not esempi and fallback_esempio:
        dialetto = _clean_text(fallback_esempio, 240)
        if dialetto:
            esempi = [{"dialetto": dialetto, "italiano": ""}]
    return esempi


def apply_local_save(payload: dict) -> dict:
    if not isinstance(payload, dict):
        raise ValidationError("Payload JSON non valido")

    raw_remove = payload.get("removeEntryIds")
    raw_upserts = payload.get("upsertEntries")
    raw_done = payload.get("doneQuestionIds")
    raw_hyps = payload.get("newHypotheses")

    if raw_remove is not None and not isinstance(raw_remove, list):
        raise ValidationError("Formato removeEntryIds non valido")
    if raw_upserts is not None and not isinstance(raw_upserts, list):
        raise ValidationError("Formato upsertEntries non valido")
    if raw_done is not None and not isinstance(raw_done, list):
        raise ValidationError("Formato doneQuestionIds non valido")
    if raw_hyps is not None and not isinstance(raw_hyps, list):
        raise ValidationError("Formato newHypotheses non valido")

    remove_list = raw_remove or []
    upsert_list = raw_upserts or []
    done_list = raw_done or []
    hyp_list = raw_hyps or []

    if len(remove_list) > MAX_REMOVE_BATCH:
        raise ValidationError(f"Massimo {MAX_REMOVE_BATCH} rimozioni per richiesta")
    if len(upsert_list) > MAX_UPSERT_BATCH:
        raise ValidationError(f"Massimo {MAX_UPSERT_BATCH} voci per richiesta")
    if len(done_list) > MAX_DONE_Q_BATCH:
        raise ValidationError(f"Massimo {MAX_DONE_Q_BATCH} domande chiuse per richiesta")
    if len(hyp_list) > MAX_HYPOTHESES_BATCH:
        raise ValidationError(f"Massimo {MAX_HYPOTHESES_BATCH} ipotesi per richiesta")

    with _write_lock:
        diz_path = DATA_DIR / "dizionario.json"
        ipo_path = DATA_DIR / "ipotesi.json"

        diz = json.loads(diz_path.read_text(encoding="utf-8"))
        voci: list[dict] = diz.get("voci", [])

        ipo = json.loads(ipo_path.read_text(encoding="utf-8")) if ipo_path.exists() else {"meta": {}, "ipotesi": []}
        ipotesi: list[dict] = ipo.get("ipotesi", [])

        # 1. Rimozioni richieste
        remove_ids = {
            _clean_text(x, 80)
            for x in remove_list
            if isinstance(x, str) and _SAFE_ID_RE.fullmatch(x.strip())
        }
        if remove_ids:
            voci = [v for v in voci if v.get("id") not in remove_ids]

        # 2. Upsert voci verificate in dizionario.json
        by_id = {v.get("id"): i for i, v in enumerate(voci)}
        by_word = {norm(v.get("alessanese", "")): i for i, v in enumerate(voci)}
        saved_count = 0

        for raw in upsert_list:
            if not isinstance(raw, dict):
                continue
            word = _clean_text(raw.get("alessanese", ""), 120)
            if not word:
                continue
            eid = _clean_text(raw.get("id", ""), 80)
            if not _SAFE_ID_RE.fullmatch(eid):
                eid = slug(word)

            idx = by_id.get(eid)
            if idx is None:
                idx = by_word.get(norm(word))

            esempi = _sanitize_esempi(raw.get("esempi"), raw.get("esempio"))

            if idx is not None:
                existing = voci[idx]
                existing["alessanese"] = word
                italiano = _clean_text(raw.get("italiano", ""), 220)
                if italiano:
                    existing["italiano"] = italiano
                note = _clean_text(raw.get("note", ""), 320)
                if note:
                    existing["note"] = note
                if esempi and not existing.get("esempi"):
                    existing["esempi"] = esempi
                existing["stato"] = "verificato"
                if not existing.get("fonte") or "da confermare" in str(existing.get("fonte", "")).lower():
                    existing["fonte"] = "Parlante di Alessano"
                saved_count += 1
            else:
                raw_varianti = raw.get("varianti") if isinstance(raw.get("varianti"), list) else []
                new_entry = {
                    "id": eid,
                    "alessanese": word,
                    "varianti": [
                        _clean_text(x, 80)
                        for x in raw_varianti[:10]
                        if _clean_text(x, 80)
                    ],
                    "ipa": _clean_text(raw.get("ipa", ""), 80),
                    "categoria": _clean_text(raw.get("categoria", ""), 60) or "Frasi e Modi di dire",
                    "tipo": _clean_text(raw.get("tipo", ""), 40) or "voce",
                    "italiano": _clean_text(raw.get("italiano", ""), 220),
                    "esempi": esempi,
                    "note": _clean_text(raw.get("note", ""), 320),
                    "correlate": [],
                    "fonte": _clean_text(raw.get("fonte", ""), 100) or "Parlante di Alessano",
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
        done_ids = {_clean_text(x, 100) for x in done_list if isinstance(x, str) and x.strip()}
        ipotesi = [
            it for it in ipotesi
            if it.get("id") not in done_ids and norm(it.get("alessanese", "")) not in verified_words
        ]

        seen_ipo = {norm(it.get("alessanese", "")) for it in ipotesi}
        for q in hyp_list:
            if not isinstance(q, dict) or q.get("modo") != "conferma":
                continue
            w = _clean_text(q.get("alessanese", ""), 120)
            nw = norm(w)
            if not nw or nw in verified_words or nw in seen_ipo:
                continue
            seen_ipo.add(nw)
            raw_qid = _clean_text(q.get("id", ""), 90)
            qid = raw_qid if _SAFE_ID_RE.fullmatch(raw_qid) else f"ipo-{slug(w)}"[:90]
            raw_dots = q.get("puntiniCollegati") if isinstance(q.get("puntiniCollegati"), list) else []
            ipotesi.insert(0, {
                "id": qid,
                "alessanese": w,
                "italiano": _clean_text(q.get("italiano", ""), 180),
                "categoria": _clean_text(q.get("categoria", ""), 60) or "Frasi e Modi di dire",
                "tipo": _clean_text(q.get("tipo", ""), 40) or "voce",
                "meccanismo": "Deduzione collegata",
                "puntiniCollegati": [_clean_text(x, 60) for x in raw_dots[:4] if _clean_text(x, 60)],
                "spiegazione": _clean_text(q.get("suggerimento") or q.get("spiegazione") or "", 260),
                "esempio": _clean_text(q.get("esempio", ""), 240),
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


class HardenedLocalServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 32


class LocalArchiveHandler(SimpleHTTPRequestHandler):
    timeout = SOCKET_TIMEOUT_SEC

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def version_string(self) -> str:
        return "dialetto-local"

    def _server_port(self) -> int:
        return int(getattr(self.server, "server_port", PORT) or PORT)

    def _allowed_hosts(self) -> frozenset[str]:
        p = self._server_port()
        return frozenset({f"127.0.0.1:{p}", f"localhost:{p}"})

    def _allowed_origins(self) -> frozenset[str]:
        p = self._server_port()
        return frozenset({f"http://127.0.0.1:{p}", f"http://localhost:{p}"})

    def _check_host(self) -> bool:
        host = (self.headers.get("Host") or "").strip().lower()
        if host not in self._allowed_hosts():
            self._send_json(403, {"error": "Host non consentito"})
            return False
        return True

    def _send_security_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")

    def end_headers(self):
        self._send_security_headers()
        super().end_headers()

    def list_directory(self, path):
        self._send_json(403, {"error": "Directory listing disabilitato"})
        return None

    def send_error(self, code, message=None, explain=None):
        self.log_error("code %d", code)
        if getattr(self, "command", "") == "HEAD" or code < 200 or code in (204, 205, 304):
            self.send_response(code)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self._send_json(code, {"error": "Richiesta non valida" if code < 500 else "Errore interno"})

    def _send_json(self, code: int, obj: dict, extra_headers: dict[str, str] | None = None):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        if getattr(self, "command", "") != "HEAD":
            self.wfile.write(body)

    def _serve_static(self, head_only: bool = False):
        asset, status = resolve_static_asset(self.path, ROOT)
        if asset is None:
            msg = "Risorsa non consentita" if status == 403 else "Not found"
            return self._send_json(status, {"error": msg})
        try:
            data = asset.read_bytes()
        except OSError as exc:
            print(f"[local_server] Errore lettura asset: {exc}", file=sys.stderr, flush=True)
            return self._send_json(500, {"error": "Errore interno"})
        ctype = _CONTENT_TYPES.get(asset.suffix.lower(), "application/octet-stream")
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if not head_only:
            self.wfile.write(data)

    def _method_not_allowed(self):
        if not self._check_host():
            return
        self._send_json(405, {"error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD, POST"})

    def do_OPTIONS(self):
        self._method_not_allowed()

    def do_PUT(self):
        self._method_not_allowed()

    def do_DELETE(self):
        self._method_not_allowed()

    def do_PATCH(self):
        self._method_not_allowed()

    def do_HEAD(self):
        if not self._check_host():
            return
        path_only = urllib.parse.urlsplit(self.path).path
        if path_only == "/api/local-status":
            return self._send_json(200, {"ok": True, "localSave": True})
        return self._serve_static(head_only=True)

    def do_GET(self):
        if not self._check_host():
            return
        path_only = urllib.parse.urlsplit(self.path).path
        if path_only == "/api/local-status":
            return self._send_json(200, {"ok": True, "localSave": True})
        return self._serve_static(head_only=False)

    def do_POST(self):
        if not self._check_host():
            return
        path_only = urllib.parse.urlsplit(self.path).path
        if path_only != "/api/local-save":
            return self._send_json(404, {"error": "Not found"})

        origin = (self.headers.get("Origin") or "").strip()
        if not origin or origin not in self._allowed_origins():
            return self._send_json(403, {"error": "Origine non autorizzata"})

        ctype = (self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
        if ctype != "application/json":
            return self._send_json(415, {"error": "Content-Type non supportato"})

        if self.headers.get("Transfer-Encoding"):
            return self._send_json(411, {"error": "Content-Length obbligatorio"})

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self._send_json(400, {"error": "Payload non valido"})

        if length <= 0 or length > MAX_BODY_BYTES:
            return self._send_json(400 if length <= 0 else 413, {"error": "Payload non valido"})

        try:
            raw_body = self.rfile.read(length)
            if len(raw_body) != length:
                return self._send_json(400, {"error": "Richiesta incompleta"})
            data = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return self._send_json(400, {"error": "JSON non valido"})

        if not isinstance(data, dict):
            return self._send_json(400, {"error": "Payload JSON non valido"})

        try:
            result = apply_local_save(data)
            return self._send_json(200, result)
        except ValidationError as exc:
            return self._send_json(400, {"error": str(exc)})
        except Exception as exc:
            print(f"[local_server] Errore salvataggio: {exc!r}", file=sys.stderr, flush=True)
            return self._send_json(500, {"error": "Errore interno durante il salvataggio"})


if __name__ == "__main__":
    srv = HardenedLocalServer(("127.0.0.1", PORT), LocalArchiveHandler)
    print(f"Dialetto Alessanese server locale con salvataggio su disco: http://127.0.0.1:{PORT}/", flush=True)
    srv.serve_forever()
