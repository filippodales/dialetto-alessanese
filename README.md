# Dialetto Alessanese — Archivio Aperto di Alessano (LE)

Archivio statico, leggero e autosufficiente per preservare e rendere ricostruibile il dialetto autentico di **Alessano (Lecce · Capo di Leuca)**.

## Sezioni del sito
1. **Dizionario** — ricerca istantanea `Alessanese ↔ Italiano`, categorie, indice A–Z, IPA, audio integrato e filtro *Da confermare*.
2. **Grammatica** — fonetica IPA con conteggio automatico delle prove in archivio, sintassi, 16 coniugazioni verbali, predittore per verbi in `-are`, linea del tempo e famiglia.
3. **Testi & Fonti** — proverbi e dialoghi reali con glosse espandibili + bibliografia storica (LFSAG UniTo, Rohlfs VDS sigla `al`, Mancarella, APA Alessano, Mario Fracasso, TV2000).
4. **Raccolta & IA** — modalità **Chiedi alla Nonna** (`#chiedi-alla-nonna`, pulita e a caratteri grandi per rispondere con vocali WhatsApp), Mappa di raccolta, Analizzatore testi offline, Assistente Gemini opzionale (BYOK locale) ed export della Capsula (`alessanese-guida-ai.md`, `alessanese-completo.json`).

## File dati aperti
- `data/dizionario.json` — lessico con IPA, esempi, audio e stato verifica
- `data/grammatica.json` — fonetica IPA, sintassi, paradigmi, famiglia e tempo
- `data/corpus.json` — testi paralleli e proverbi con glosse
- `data/checklist-raccolta.json` — mappa degli 81 concetti nucleari
- `data/fonti.json` — fonti bibliografiche, audio e video su Alessano
- `audio/` — registrazioni vocali reali (`.ogg`, `.m4a`, `.mp3`, `.wav`)

## Script locale multimodale (Audio WhatsApp, YouTube, Testi)
```powershell
python scripts/analizza_fonte.py --audio audio/nonna-01.ogg
python scripts/analizza_fonte.py --youtube "https://www.youtube.com/watch?v=..."
python scripts/analizza_fonte.py --testo poesia.txt
```
Usa automaticamente le variabili d'ambiente locali con priorità Vertex AI → AI Studio Tier 1 → Free Tier.

## Anteprima locale
```powershell
python -m http.server 4173 --bind 127.0.0.1
```
