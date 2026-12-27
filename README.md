# Dialetto Alessanese — Alessano (LE)

Sito pubblico: https://filippodales.github.io/dialetto-alessanese/
Link diretto alle domande: https://filippodales.github.io/dialetto-alessanese/#domande

## Struttura (3 sezioni essenziali)
1. **Dizionario** — 1 barra di ricerca per parole, proverbi e voci da confermare; clicca una voce per IPA, varianti, note e link.
2. **Grammatica** — 4 regole chiave + fisarmoniche ordinate per Famiglia/Tempo, 16 Verbi coniugati, Pronuncia IPA e Fonti storiche.
3. **Contribuisci** — Un solo input e una sola coda adattiva di domande e conferme: rispondi, correggi, inserisci nuove parole o cerca nel dizionario; il moltiplicatore di conoscenza lavora in sottofondo creando nuove domande collegate man mano che aggiungi informazioni (senza esporre chiavi API sul sito pubblico).

## Avvio in locale con salvataggio automatico su disco
```powershell
python scripts/local_server.py
```
Apri `http://127.0.0.1:4173/`: ogni conferma o risposta viene salvata direttamente in `data/dizionario.json`, `data/ipotesi.json` e `data/bundle.js`.

## Analisi locale di audio / video YouTube / nuove ipotesi
```powershell
python scripts/analizza_fonte.py --audio audio/registrazione.ogg
python scripts/analizza_fonte.py --youtube "https://www.youtube.com/watch?v=..."
python scripts/moltiplica_conoscenza.py --nuove "susu=sopra, sutta=sotto" --merge
```
Usa `gemini-helium` (`thinking_level="high"`) con failover automatico Vertex AI → AI Studio Tier 1 → Free Tier.
