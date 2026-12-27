# Dialetto Alessanese — Alessano (LE)

Sito pubblico: https://filippodales.github.io/dialetto-alessanese/
Link diretto per Nonna: https://filippodales.github.io/dialetto-alessanese/#chiedi-alla-nonna

## Struttura (3 sezioni essenziali)
1. **Dizionario** — 1 barra di ricerca per parole, proverbi e voci da confermare; clicca una voce per IPA, varianti, note e WhatsApp.
2. **Grammatica** — 4 regole chiave + fisarmoniche ordinate per Famiglia/Tempo, 16 Verbi + predittore, Fonetica IPA e Fonti storiche.
3. **IA & Nonna** — Assistente Gemini (`gemini-helium`, `thinkingLevel: high`), scheda facile per Nonna su WhatsApp, aggiunta parole ed export Capsula AI.

## Analisi locale di vocali WhatsApp / video YouTube
```powershell
python scripts/analizza_fonte.py --audio audio/nonna.ogg
python scripts/analizza_fonte.py --youtube "https://www.youtube.com/watch?v=..."
```
Usa `gemini-helium` (`thinking_level="high"`) con failover automatico Vertex AI → AI Studio Tier 1 → Free Tier.
