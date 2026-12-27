#!/usr/bin/env python3
"""
Proxy HTTPS sicuro per il Dialetto Alessanese (Cloud Run, zero dipendenze esterne).
- Le chiavi API Gemini restano solo nelle variabili d'ambiente del server (mai esposte).
- Accetta richieste solo dai domini autorizzati (Origin check + CORS).
- Prompt di sistema e schema JSON imposti lato server (nessun abuso come chat generica).
- Rate-limit per IP + tetto globale giornaliero + limite dimensione payload.
"""

from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import threading
import time
import urllib.error
import urllib.request

PORT = int(os.environ.get("PORT", "8080"))
MODEL = os.environ.get("GEMINI_MODEL", "gemini-helium")
THINKING_LEVEL = os.environ.get("GEMINI_THINKING_LEVEL", "high")
ARCHIVE_BASE = os.environ.get("ARCHIVE_BASE", "https://filippodales.github.io/dialetto-alessanese/data")

ALLOWED_ORIGINS = {
    "https://filippodales.github.io",
    "http://127.0.0.1:4173",
    "http://localhost:4173",
}

MAX_BODY_BYTES = 8192
MAX_USER_TEXT = 400
IP_WINDOW_SEC = 600          # 10 minuti
IP_MAX_WINDOW = 12           # max 12 richieste / 10 min per IP
IP_MAX_DAY = 30              # max 30 richieste / 24h per IP
GLOBAL_MAX_DAY = 120         # tetto globale anti-abuso: max 120 richieste / 24h totali
DAY_SEC = 86400
ARCHIVE_TTL_SEC = 600        # aggiorna cache archivio da GitHub Pages ogni 10 min

_rate_lock = threading.Lock()
_ip_hits: dict[str, deque[float]] = {}
_global_hits: deque[float] = deque()
_gemini_sem = threading.Semaphore(3)

_archive_lock = threading.Lock()
_archive_cache: dict = {"ts": 0.0, "system": "", "existing": ""}


def _prune(q: deque[float], cutoff: float) -> None:
    while q and q[0] < cutoff:
        q.popleft()


def check_rate_limit(ip: str) -> tuple[bool, str]:
    now = time.time()
    with _rate_lock:
        _prune(_global_hits, now - DAY_SEC)
        if len(_global_hits) >= GLOBAL_MAX_DAY:
            return False, "Limite giornaliero globale raggiunto. Riprova domani."

        q = _ip_hits.setdefault(ip, deque())
        _prune(q, now - DAY_SEC)
        if len(q) >= IP_MAX_DAY:
            return False, "Hai raggiunto il limite giornaliero di elaborazioni. Riprova domani."

        recent = sum(1 for ts in q if ts >= now - IP_WINDOW_SEC)
        if recent >= IP_MAX_WINDOW:
            return False, "Troppe richieste ravvicinate. Attendi qualche minuto."

        q.append(now)
        _global_hits.append(now)

        # Pulizia memoria se accumula troppi IP vecchi
        if len(_ip_hits) > 2000:
            stale = [k for k, v in _ip_hits.items() if not v or v[-1] < now - DAY_SEC]
            for k in stale:
                del _ip_hits[k]
    return True, ""


def _fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "dialetto-alessanese-proxy/1.0"})
    with urllib.request.urlopen(req, timeout=8) as r:
        return json.loads(r.read().decode("utf-8"))


def get_archive_context() -> tuple[str, str]:
    now = time.time()
    with _archive_lock:
        if _archive_cache["system"] and (now - _archive_cache["ts"]) < ARCHIVE_TTL_SEC:
            return _archive_cache["system"], _archive_cache["existing"]

    try:
        diz = _fetch_json(f"{ARCHIVE_BASE}/dizionario.json")
        gram = _fetch_json(f"{ARCHIVE_BASE}/grammatica.json")
        corp = _fetch_json(f"{ARCHIVE_BASE}/corpus.json")
    except Exception:
        with _archive_lock:
            if _archive_cache["system"]:
                return _archive_cache["system"], _archive_cache["existing"]
        return (
            "Sei un dialettologo esperto del dialetto di Alessano (LE, Capo di Leuca). "
            "Usa solo forme autentiche di Alessano (mai quiḍḍu, vau, stau, buenu, fora, osce, vogghiu, te, supra).",
            "",
        )

    voci = diz.get("voci", [])
    verified = [v for v in voci if v.get("stato") == "verificato"]
    existing_words = ", ".join(v.get("alessanese", "") for v in voci if v.get("alessanese"))

    lines = [
        "# Dialetto di Alessano (LE — Capo di Leuca)",
        "Sei il motore linguistico sottostante dell'archivio del dialetto di Alessano (LE).",
        "REGOLE FERREE:",
        "- Rispondi ESCLUSIVAMENTE su argomenti legati al dialetto di Alessano (rifiuta educatamente richieste fuori tema).",
        "- Usa SOLO le forme verificate di Alessano elencate qui e le sue leggi fonetiche.",
        "- MAI usare forme del leccese centrale (quiḍḍu, vau, stau, buenu, fuecu, cuere, fora, osce, vogghiu, te, supra).",
        "- Segna come [IPOTESI] ogni forma ricostruita non ancora verificata.",
        "",
        "## Fonetica verificata",
    ]
    for f in gram.get("fonetica", []):
        lines.append(f"- {f.get('grafia')} ({f.get('ipa')}): {f.get('descrizione')}")
    lines.append("\n## Paradigmi verificati")
    for p in gram.get("paradigmi", []):
        forme = ", ".join(f"{k}={v.get('forma')}" for k, v in (p.get("forme") or {}).items())
        lines.append(f"- {p.get('verbo')} ({p.get('tempo')}): {forme}")
    lines.append("\n## Famiglia")
    for f in gram.get("famiglia", []):
        lines.append(f"- {f.get('italiano')}: mio={f.get('mio')}, tuo={f.get('tuo')}")
    lines.append("\n## Proverbi e frasi reali")
    for c in corp.get("testi", []):
        lines.append(f"- «{c.get('alessanese')}» = {c.get('italiano')}")
    lines.append("\n## Dizionario verificato")
    for v in verified:
        lines.append(f"- {v.get('alessanese')}: {v.get('italiano')}")

    sys_text = "\n".join(lines)
    with _archive_lock:
        _archive_cache.update({"ts": now, "system": sys_text, "existing": existing_words})
    return sys_text, existing_words


def call_gemini(user_text: str, active_card: dict | None, local_words: list[str], mode: str) -> dict:
    keys = [
        ("primary", os.environ.get("GEMINI_API_KEY", "").strip()),
        ("backup", os.environ.get("GEMINI_API_KEY_BACKUP", "").strip()),
    ]
    keys = [(lbl, k) for lbl, k in keys if k]
    if not keys:
        raise RuntimeError("Chiave server non configurata.")

    system_text, existing_words = get_archive_context()
    extra_existing = ", ".join(w for w in local_words if w)
    all_existing = f"{existing_words}, {extra_existing}" if extra_existing else existing_words

    card_ctx = "Nessuna domanda attiva.\n"
    if isinstance(active_card, dict) and active_card.get("domanda"):
        card_ctx = (
            "DOMANDA ATTUALMENTE VISIBILE ALL'UTENTE:\n"
            f"- modo: {str(active_card.get('modo', ''))[:20]}\n"
            f"- testo: {str(active_card.get('domanda', ''))[:240]}\n"
            f"- alessanese ipotizzato: {str(active_card.get('alessanese', ''))[:80]}\n"
            f"- italiano: {str(active_card.get('italiano', ''))[:120]}\n"
        )

    if mode == "multiply":
        user_prompt = (
            f"Nuove parole appena confermate dall'utente: «{user_text}».\n"
            f"{('Parole aggiunte localmente: ' + extra_existing + '. ') if extra_existing else ''}"
            "Collega i puntini con le leggi fonetiche, i paradigmi e le serie chiuse dell'archivio sopra "
            "e genera 3 o 4 NUOVE domande (mix di 'conferma' e 'aperta') su lemmi NON già presenti nel dizionario.\n"
            'Rispondi SOLO in JSON valido: {"risposta":"...","chiudiCardCorrente":false,"vociDaSalvare":[],"nuoveDomande":[{"modo":"conferma","alessanese":"...","italiano":"...","domanda":"Ad Alessano si dice «...» per dire «...»?","suggerimento":"...","esempio":"...","puntiniCollegati":["...","..."],"categoria":"...","tipo":"..."}]}'
        )
    else:
        user_prompt = (
            f"{card_ctx}\n"
            f"INPUT DELL'UTENTE:\n«{user_text}»\n"
            f"{('Parole già aggiunte localmente: ' + extra_existing + chr(10)) if extra_existing else ''}\n"
            "COMPITO:\n"
            "1. Capisci se l'utente ha confermato/corretto la domanda visibile, risposto a una domanda aperta, "
            "fornito 1 o più nuove parole/correzioni, oppure chiesto una traduzione/spiegazione sul dialetto di Alessano.\n"
            "   (Se la richiesta non riguarda il dialetto di Alessano, imposta vociDaSalvare=[], nuoveDomande=[], chiudiCardCorrente=false e spiega brevemente che questo strumento serve solo per il dialetto di Alessano.)\n"
            "2. Inserisci in 'vociDaSalvare' SOLO le parole/espressioni autentiche nuove o corrette fornite dall'utente.\n"
            "3. Imposta 'chiudiCardCorrente': true solo se l'utente ha risposto/confermato/corretto la domanda visibile.\n"
            "4. MOLTIPLICA LA CONOSCENZA: genera 3 nuove domande ('nuoveDomande', mix di 'conferma' e 'aperta') collegando i puntini tra il nuovo input e l'archivio sopra, senza duplicare lemmi già presenti.\n"
            "5. Scrivi in 'risposta' un testo breve, chiaro e naturale in italiano.\n\n"
            'Rispondi SOLO in JSON valido:\n'
            '{"risposta":"...","chiudiCardCorrente":true,"vociDaSalvare":[{"alessanese":"...","italiano":"...","categoria":"...","tipo":"...","esempio":"...","note":"..."}],"nuoveDomande":[{"modo":"conferma","alessanese":"...","italiano":"...","domanda":"Ad Alessano si dice «...» per dire «...»?","suggerimento":"...","esempio":"...","puntiniCollegati":["...","..."],"categoria":"...","tipo":"..."}]}'
        )

    payload = json.dumps(
        {
            "systemInstruction": {"parts": [{"text": system_text}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "maxOutputTokens": 16384,
                "thinkingConfig": {"thinkingLevel": THINKING_LEVEL},
            },
        }
    ).encode("utf-8")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
    last_err = None

    with _gemini_sem:
        for _, api_key in keys:
            req = urllib.request.Request(
                url,
                data=payload,
                headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=55) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
                raw_json = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
                if raw_json.startswith("```"):
                    raw_json = raw_json.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
                if not raw_json:
                    raise ValueError("Risposta JSON vuota dal modello")
                parsed = json.loads(raw_json)
                out = sanitize_output(parsed)
                if not out["risposta"] and not out["vociDaSalvare"] and not out["nuoveDomande"]:
                    raise ValueError("Payload vuoto")
                return out
            except urllib.error.HTTPError as e:
                last_err = f"HTTP {e.code}"
                if e.code in (401, 402, 403, 429):
                    continue
                break
            except Exception as e:
                last_err = type(e).__name__
                continue

    raise RuntimeError(f"Servizio temporaneamente non disponibile ({last_err}).")


def sanitize_output(parsed: dict) -> dict:
    if not isinstance(parsed, dict):
        parsed = {}
    voci_out = []
    for v in (parsed.get("vociDaSalvare") or [])[:15]:
        if isinstance(v, dict) and v.get("alessanese"):
            voci_out.append({
                "alessanese": str(v.get("alessanese", "")).strip()[:120],
                "italiano": str(v.get("italiano", "")).strip()[:200],
                "categoria": str(v.get("categoria", "Frasi e Modi di dire")).strip()[:60],
                "tipo": str(v.get("tipo", "voce")).strip()[:40],
                "esempio": str(v.get("esempio", "")).strip()[:220],
                "note": str(v.get("note", "")).strip()[:260],
            })
    domande_out = []
    for q in (parsed.get("nuoveDomande") or [])[:6]:
        if isinstance(q, dict) and (q.get("domanda") or q.get("alessanese")):
            domande_out.append({
                "modo": "aperta" if q.get("modo") == "aperta" else "conferma",
                "alessanese": str(q.get("alessanese", "")).strip()[:120],
                "italiano": str(q.get("italiano", "")).strip()[:160],
                "domanda": str(q.get("domanda", "")).strip()[:260],
                "suggerimento": str(q.get("suggerimento", "")).strip()[:240],
                "esempio": str(q.get("esempio", "")).strip()[:220],
                "puntiniCollegati": [str(x)[:60] for x in (q.get("puntiniCollegati") or [])[:4]],
                "categoria": str(q.get("categoria", "Frasi e Modi di dire")).strip()[:60],
                "tipo": str(q.get("tipo", "voce")).strip()[:40],
            })
    return {
        "risposta": str(parsed.get("risposta", "")).strip()[:1500],
        "chiudiCardCorrente": bool(parsed.get("chiudiCardCorrente", False)),
        "vociDaSalvare": voci_out,
        "nuoveDomande": domande_out,
    }


class ProxyHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        # Log compatto senza dati sensibili
        print(f"[proxy] {self.command} {self.path} -> {fmt % args}", flush=True)

    def _cors_origin(self) -> str:
        origin = (self.headers.get("Origin") or "").strip()
        return origin if origin in ALLOWED_ORIGINS else ""

    def _send_json(self, code: int, obj: dict, origin: str = ""):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        origin = self._cors_origin()
        if not origin:
            self.send_response(403)
            self.end_headers()
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Max-Age", "86400")
        self.send_header("Vary", "Origin")
        self.end_headers()

    def do_GET(self):
        if self.path == "/health":
            self._send_json(200, {"ok": True, "model": MODEL, "thinking": THINKING_LEVEL})
            return
        self._send_json(404, {"error": "Not found"})

    def do_POST(self):
        if self.path != "/api/elab":
            return self._send_json(404, {"error": "Not found"})

        origin = self._cors_origin()
        if not origin:
            return self._send_json(403, {"error": "Origine non autorizzata"})

        xff_parts = [p.strip() for p in (self.headers.get("X-Forwarded-For") or "").split(",") if p.strip()]
        client_ip = xff_parts[-1] if xff_parts else self.client_address[0]
        allowed, reason = check_rate_limit(client_ip)
        if not allowed:
            return self._send_json(429, {"error": reason}, origin)

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self._send_json(400, {"error": "Richiesta non valida"}, origin)

        if length <= 0 or length > MAX_BODY_BYTES:
            return self._send_json(413, {"error": "Testo troppo lungo"}, origin)

        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            return self._send_json(400, {"error": "JSON non valido"}, origin)

        text = str(data.get("text") or "").strip()
        if not text or len(text) > MAX_USER_TEXT:
            return self._send_json(400, {"error": f"Inserisci un testo tra 1 e {MAX_USER_TEXT} caratteri"}, origin)

        mode = "multiply" if data.get("mode") == "multiply" else "input"
        active_card = data.get("activeCard") if isinstance(data.get("activeCard"), dict) else None
        raw_local = data.get("localWords") if isinstance(data.get("localWords"), list) else []
        local_words = [str(w).strip()[:40] for w in raw_local[:30]]

        try:
            result = call_gemini(text, active_card, local_words, mode)
            self._send_json(200, result, origin)
        except Exception as exc:
            self._send_json(503, {"error": str(exc)}, origin)


if __name__ == "__main__":
    srv = ThreadingHTTPServer(("0.0.0.0", PORT), ProxyHandler)
    print(f"Dialetto Alessanese proxy attivo su porta {PORT} ({MODEL}, thinking={THINKING_LEVEL})", flush=True)
    srv.serve_forever()
