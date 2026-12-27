#!/usr/bin/env python3
"""
Moltiplicatore di Conoscenza per il Dialetto Alessanese.
Collega i puntini tra le voci verificate, le 12 leggi fonetiche e i 16 paradigmi
per dedurre 25-35 nuove ipotesi mirate (lessico, derivati, possessivi, verbi, opposti)
pronte da confermare o correggere con un parlante nativo di Alessano.

Uso:
  # Genera ~30 ipotesi collegando i puntini dell'intero archivio attuale:
  python scripts/moltiplica_conoscenza.py

  # Oppure dagli 5-10 nuove informazioni e ottieni 20-30 deduzioni collegate:
  python scripts/moltiplica_conoscenza.py --nuove "caddina=gallina, sordi=soldi, chiazza=piazza, ..."
"""

import argparse
import json
import os
import pathlib
import re
import sys
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
FAILOVER_MARKERS = ("402", "429", "RESOURCE_EXHAUSTED", "PAYMENT_REQUIRED", "403", "PERMISSION_DENIED", "401")


def norm(s: str) -> str:
    return re.sub(r"[\u0300-\u036f]", "", unicodedata.normalize("NFD", str(s or "").lower())).strip()


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", norm(s)).strip("-") or "ipotesi"


def iter_clients():
    from google import genai

    if os.environ.get("GOOGLE_GENAI_USE_VERTEXAI", "").lower() == "true":
        project = os.environ.get("GOOGLE_CLOUD_PROJECT", "gen-lang-client-0683704090")
        location = os.environ.get("GOOGLE_CLOUD_LOCATION", "global")
        yield ("Priority 1 (Vertex AI)", genai.Client(vertexai=True, project=project, location=location))

    if os.environ.get("GEMINI_API_KEY"):
        yield ("Priority 2 (AI Studio Tier 1)", genai.Client(vertexai=False, api_key=os.environ["GEMINI_API_KEY"]))

    if os.environ.get("GEMINI_API_KEY_BACKUP"):
        yield ("Priority 3 (AI Studio Free)", genai.Client(vertexai=False, api_key=os.environ["GEMINI_API_KEY_BACKUP"]))


def build_prompt(nuove_info: str, count: int) -> tuple[str, str]:
    diz = json.load(open(DATA_DIR / "dizionario.json", encoding="utf-8"))
    gram = json.load(open(DATA_DIR / "grammatica.json", encoding="utf-8"))
    corp = json.load(open(DATA_DIR / "corpus.json", encoding="utf-8"))

    verified = [v for v in diz["voci"] if v.get("stato") == "verificato"]
    existing_all = [v["alessanese"] for v in diz["voci"]]

    rules_txt = "\n".join(
        f"- {r['grafia']} ({r['ipa']}): {r['descrizione']} | es: {', '.join(r.get('esempi', []))}"
        for r in gram.get("fonetica", [])
    )
    paradigms_txt = "\n".join(
        f"- {p['verbo']} ({p['tempo']}): " + ", ".join(f"{k}={v['forma']}" for k, v in p["forme"].items())
        for p in gram.get("paradigmi", [])
    )
    family_txt = "\n".join(
        f"- {f['italiano']}: mio={f['mio']}, tuo={f['tuo']} ({f.get('note', '')})"
        for f in gram.get("famiglia", [])
    )
    voci_txt = ", ".join(f"{v['alessanese']}={v['italiano']}" for v in verified)
    corp_txt = "\n".join(f"- «{c['alessanese']}» = {c['italiano']}" for c in corp.get("testi", []))

    system_prompt = (
        "Sei un motore di linguistica computazionale storica specializzato ESCLUSIVAMENTE nel dialetto di Alessano (LE, Capo di Leuca).\n"
        "Il tuo compito è MOLTIPLICARE la conoscenza collegando i puntini tra le leggi fonetiche, morfologiche e lessicali "
        "VERIFICATE di Alessano per generare ipotesi ad altissima precisione (MAI importare forme del leccese centrale come "
        "quiḍḍu, vau, stau, buenu, fuecu, cuere, fora, osce, vogghiu, te, supra).\n\n"
        "LEGGI FONETICHE DI ALESSANO:\n"
        f"{rules_txt}\n\n"
        "PARADIGMI VERBALI:\n"
        f"{paradigms_txt}\n\n"
        "FAMIGLIA:\n"
        f"{family_txt}\n\n"
        "CORPUS REALE:\n"
        f"{corp_txt}\n\n"
        f"LESSICO GIA PRESENTE (NON RIPETERE NESSUNA DI QUESTE VOCI: {len(existing_all)} lemmi):\n"
        f"{', '.join(existing_all)}\n\n"
        "VOCI VERIFICATE CON SIGNIFICATO:\n"
        f"{voci_txt}\n"
    )

    focus = (
        f"L'utente ha appena fornito queste nuove informazioni: «{nuove_info}».\n"
        f"Usale come innesco principale insieme all'intero archivio sopra e genera esattamente {count} nuove ipotesi "
        if nuove_info
        else f"Collega i puntini su tutto l'archivio verificato sopra e genera esattamente {count} nuove ipotesi ad altissimo valore "
    )

    user_prompt = (
        focus + "distribuite in modo equilibrato su 5 meccanismi di moltiplicazione:\n"
        "1. COMBINAZIONE DI LEGGI FONETICHE (es. g-→c- + -ll-→dd ⇒ caddu 'gallo'; l+cons→r + -ll-→dd ⇒ curteddu 'coltello'; pl-→chi- + ng→nc ⇒ chiancere 'piangere'; -nd-→-nn- ⇒ munnu 'mondo'; -LJ-→i ⇒ aiu 'aglio', meiu 'meglio'; j/ge→sc ⇒ scennaru 'gennaio', sciocu 'gioco'; Ŏ→o ⇒ ovu 'uovo', mortu 'morto', rota 'ruota').\n"
        "2. COMPLETAMENTO SERIE CHIUSE (possessivi tuo/tua mancanti: nonnata, zita, maritata, muierata, fita; mesi/stagioni mancanti: scennaru, febbraru, mbernu, state; opposti mancanti: autu/vassu, longu/curtu, chinu/vacante, durce/amaru).\n"
        "3. DERIVATI MORFOLOGICI & VERBI AD ALTA FREQUENZA (es. chiudere, aprire, scrivere, leggere, correre, cucinare, cadere, mettere, portare, trovare, lasciare — con 1ª sing. o forma chiave).\n"
        "4. COLLOCAZIONI / FRASI QUOTIDIANE ALESSANESI combinando sintassi autentica (ete a fine frase, sta + presente, aggiu + infinito, nu me codda, ci sta faci).\n"
        "5. VARIANTI DI GENERE/NUMERO o parole sorelle derivate direttamente da quelle in archivio.\n\n"
        "REGOLE RIGIDE:\n"
        "- NON includere nessuna parola già presente nell'elenco del lessico esistente.\n"
        "- Per ogni ipotesi spiega brevemente e in modo chiaro QUALI 2 o 3 voci già verificate dell'archivio hai collegato per dedurla!\n"
        "- Rispondi in JSON valido con struttura:\n"
        '{\n'
        '  "ipotesi": [\n'
        '    {\n'
        '      "alessanese": "curteddu",\n'
        '      "italiano": "coltello",\n'
        '      "categoria": "Cucina e Casa",\n'
        '      "tipo": "sostantivo",\n'
        '      "meccanismo": "Leggi fonetiche combinate",\n'
        '      "puntiniCollegati": ["sordi (l+cons→r)", "beddu (-ll-→dd)"],\n'
        '      "spiegazione": "Combina rotacismo l+t→rt e retroflessa dd tipici di Alessano.",\n'
        '      "esempio": "Pia u curteddu susu alla banca.",\n'
        '      "confidenza": "alta"\n'
        '    }\n'
        '  ]\n'
        '}'
    )
    return system_prompt, user_prompt


def run_multiplier(nuove: str, count: int, model: str, merge: bool):
    from google.genai import types

    system_prompt, user_prompt = build_prompt(nuove, count)
    diz = json.load(open(DATA_DIR / "dizionario.json", encoding="utf-8"))
    existing_norms = set()
    for v in diz["voci"]:
        existing_norms.add(norm(v["alessanese"]))
        for var in v.get("varianti", []):
            existing_norms.add(norm(var))

    last_err = None
    raw_text = None
    for label, client in iter_clients():
        try:
            print(f"[INFO] Moltiplicatore con {label} ({model}, thinking=high)…", file=sys.stderr)
            resp = client.models.generate_content(
                model=model,
                contents=[user_prompt],
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    thinking_config=types.ThinkingConfig(thinking_level="high"),
                ),
            )
            raw_text = resp.text
            break
        except Exception as exc:
            msg = str(exc)
            last_err = exc
            if any(m in msg for m in FAILOVER_MARKERS):
                print(f"[WARN] Failover da {label}: {msg[:180]}", file=sys.stderr)
                continue
            raise

    if not raw_text:
        raise SystemExit(f"Errore: nessun provider Gemini disponibile. {last_err}")

    parsed = json.loads(raw_text)
    items = parsed.get("ipotesi", [])

    out_path = DATA_DIR / "ipotesi.json"
    prev_items = []
    if merge and out_path.exists():
        prev_items = json.load(open(out_path, encoding="utf-8")).get("ipotesi", [])

    seen = set(existing_norms)
    final_items = []
    for it in prev_items:
        n = norm(it.get("alessanese", ""))
        if n and n not in seen:
            seen.add(n)
            final_items.append(it)

    added = 0
    for it in items:
        word = str(it.get("alessanese", "")).strip()
        n = norm(word)
        if not word or n in seen:
            continue
        seen.add(n)
        it["id"] = f"ipo-{slug(word)}"
        final_items.append(it)
        added += 1

    payload = {
        "meta": {
            "titolo": "Coda Ipotesi del Moltiplicatore di Conoscenza (Alessano)",
            "modello": f"{model} (thinking=high)",
            "nota": "Ipotesi dedotte automaticamente collegando le leggi fonetiche e morfologiche dell'archivio verificato. Non entrano nel dizionario verificato finché un parlante nativo non le conferma o le corregge.",
            "totale": len(final_items)
        },
        "ipotesi": final_items
    }
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    print(f"[OK] Generate {added} nuove ipotesi uniche (totale in data/ipotesi.json: {len(final_items)})")


def main():
    parser = argparse.ArgumentParser(description="Moltiplicatore di conoscenza per il Dialetto Alessanese.")
    parser.add_argument("--nuove", default="", help="Nuove informazioni appena fornite dall'utente (innesco)")
    parser.add_argument("--count", type=int, default=30, help="Numero di ipotesi da generare (default: 30)")
    parser.add_argument("--model", default="gemini-helium", help="Modello Gemini (default: gemini-helium)")
    parser.add_argument("--merge", action="store_true", help="Aggiunge alle ipotesi esistenti invece di sostituire")
    args = parser.parse_args()
    run_multiplier(args.nuove, args.count, args.model, args.merge)


if __name__ == "__main__":
    main()
