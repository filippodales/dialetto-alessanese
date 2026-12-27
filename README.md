# Dialetto Alessanese — Alessano (LE)

Sito pubblico: https://filippodales.github.io/dialetto-alessanese/
Link diretto alle domande: https://filippodales.github.io/dialetto-alessanese/#domande

## Struttura (3 sezioni essenziali)
1. **Dizionario** — 1 barra di ricerca per parole, proverbi e voci da confermare; clicca una voce per IPA, varianti, note e WhatsApp.
2. **Grammatica** — 4 regole chiave + fisarmoniche ordinate per Famiglia/Tempo, 16 Verbi + predittore, Fonetica IPA e Fonti storiche.
3. **Contribuisci** — Un solo input e una sola coda adattiva di domande e conferme: rispondi, correggi, inserisci nuove parole o fai domande sul dialetto; il moltiplicatore di conoscenza lavora in sottofondo (`gemini-helium`, `thinkingLevel: high` o deduzione locale) creando nuove domande collegate man mano che aggiungi informazioni.

## Analisi locale di vocali WhatsApp / video YouTube / nuove ipotesi
```powershell
python scripts/analizza_fonte.py --audio audio/registrazione.ogg
python scripts/analizza_fonte.py --youtube "https://www.youtube.com/watch?v=..."
python scripts/moltiplica_conoscenza.py --nuove "susu=sopra, sutta=sotto" --merge
```
Usa `gemini-helium` (`thinking_level="high"`) con failover automatico Vertex AI → AI Studio Tier 1 → Free Tier.
