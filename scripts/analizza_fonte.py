#!/usr/bin/env python3
"""
Analizzatore multimodale di fonti per l'Archivio del Dialetto Alessanese.
Analizza vocali WhatsApp (.ogg/.m4a/.mp3/.wav), video YouTube o testi/PDF
usando la priorità credenziali Gemini di Filippo:
  1) Vertex AI (GOOGLE_GENAI_USE_VERTEXAI=true + GOOGLE_APPLICATION_CREDENTIALS)
  2) Google AI Studio Tier 1 (GEMINI_API_KEY, vertexai=False)
  3) Google AI Studio Free Tier (GEMINI_API_KEY_BACKUP, vertexai=False)

Esempi d'uso:
  python scripts/analizza_fonte.py --audio audio/nonna-01.ogg
  python scripts/analizza_fonte.py --youtube "https://www.youtube.com/watch?v=..."
  python scripts/analizza_fonte.py --testo percorso/poesia.txt
"""

import argparse
import json
import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
FAILOVER_MARKERS = ("402", "429", "RESOURCE_EXHAUSTED", "PAYMENT_REQUIRED", "403", "PERMISSION_DENIED", "401")


def load_archive_context() -> str:
    diz = json.load(open(DATA_DIR / "dizionario.json", encoding="utf-8"))
    gram = json.load(open(DATA_DIR / "grammatica.json", encoding="utf-8"))
    verified = [v for v in diz["voci"] if v.get("stato") == "verificato"]
    words = ", ".join(f"{v['alessanese']} ({v['italiano']})" for v in verified)
    rules = "\n".join(f"- {r['grafia']} [{r['ipa']}]: {r['descrizione']}" for r in gram.get("fonetica", []))
    return (
        "Sei un dialettologo esperto del dialetto di Alessano (LE, Capo di Leuca).\n"
        "REGOLE FONETICHE VERIFICATE DI ALESSANO:\n"
        f"{rules}\n\n"
        f"VOCI GIA PRESENTI IN ARCHIVIO ({len(verified)}):\n{words}\n\n"
        "COMPITO:\n"
        "1. Trascrivi fedelmente il parlato/testo in alessanese (senza italianizzarlo né convertirlo in leccese).\n"
        "2. Traduci in italiano e fornisci una glossa parola per parola.\n"
        "3. Estrai SOLO le parole/espressioni NUOVE (non ancora presenti nell'elenco sopra) in un array JSON "
        "compatibile con data/dizionario.json, impostando 'stato': 'da_verificare' finché un parlante nativo "
        "di Alessano non le conferma.\n"
        "4. Segnala eventuali pattern fonetici di Alessano confermati o eccezioni trovate nel materiale.\n"
        "Rispondi in JSON valido con chiavi: trascrizione, traduzione, glossa, notePattern, nuoveVoci."
    )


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


def run_analysis(args):
    from google.genai import types

    system_prompt = load_archive_context()
    contents = []

    if args.audio:
        audio_path = pathlib.Path(args.audio)
        mime_map = {".ogg": "audio/ogg", ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav"}
        mime = mime_map.get(audio_path.suffix.lower(), "audio/ogg")
        contents.append(types.Part.from_bytes(data=audio_path.read_bytes(), mime_type=mime))
        contents.append("Analizza questo audio in dialetto di Alessano secondo le istruzioni.")
    elif args.youtube:
        contents.append(types.Part.from_uri(file_uri=args.youtube, mime_type="video/mp4"))
        contents.append("Analizza il parlato dialettale presente in questo video legato ad Alessano.")
    elif args.testo:
        txt = pathlib.Path(args.testo).read_text(encoding="utf-8")
        contents.append(f"Analizza questo testo dialettale:\n\n{txt}")
    else:
        raise SystemExit("Specifica almeno --audio, --youtube o --testo.")

    last_err = None
    for label, client in iter_clients():
        try:
            print(f"[INFO] Tentativo con {label} (modello {args.model})…", file=sys.stderr)
            resp = client.models.generate_content(
                model=args.model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    thinking_config=types.ThinkingConfig(thinking_level="high"),
                ),
            )
            output = resp.text
            if args.out:
                pathlib.Path(args.out).write_text(output, encoding="utf-8")
                print(f"[OK] Risultato salvato in {args.out}", file=sys.stderr)
            else:
                print(output)
            return
        except Exception as exc:
            msg = str(exc)
            last_err = exc
            if any(m in msg for m in FAILOVER_MARKERS):
                print(f"[WARN] Failover da {label}: {msg[:180]}", file=sys.stderr)
                continue
            raise

    raise SystemExit(f"Tutti i provider Gemini hanno fallito. Ultimo errore: {last_err}")


def main():
    parser = argparse.ArgumentParser(description="Analizza audio, video YouTube o testi per l'Archivio Alessanese.")
    parser.add_argument("--audio", help="Percorso file audio (.ogg, .m4a, .mp3, .wav)")
    parser.add_argument("--youtube", help="URL video YouTube")
    parser.add_argument("--testo", help="Percorso file di testo (.txt/.md)")
    parser.add_argument("--model", default="gemini-helium", help="Modello Gemini (default: gemini-helium)")
    parser.add_argument("--out", help="File JSON di output opzionale")
    args = parser.parse_args()
    run_analysis(args)


if __name__ == "__main__":
    main()
