# Archivio del Dialetto Alessanese — Capsula Linguistica

Sito statico aperto, autosufficiente e a costo zero progettato per **preservare e rendere ricostruibile il dialetto autentico di Alessano (LE · Capo di Leuca)** da parte di futuri lettori, studiosi e sistemi di IA.

## Principio editoriale
- **Zero contaminazioni:** ogni voce e ogni cella grammaticale documenta esclusivamente il parlato reale di Alessano. Le forme non ancora verificate restano esplicitamente marcate come *da verificare*, mai riempite con varianti leccesi o di altri comuni.
- **Formato aperto e longevo:** solo HTML, CSS, JavaScript puro e 4 file JSON UTF-8 in `data/`. Nessun database proprietario, nessun build step, leggibile anche tra 50 anni.

## Struttura dell'archivio
- `data/dizionario.json` — lessico Alessanese ↔ Italiano con trascrizione **IPA**, varianti, esempi reali, fonte, audio opzionale e stato di verifica.
- `data/grammatica.json` — fonetica IPA, regole di sintassi (`stare` vs `ete`, `-au → -o`, caduta di `cu`), tavole di coniugazione con lacune esplicite, parentela e linea del tempo.
- `data/corpus.json` — corpus parallelo di frasi e dialoghi autentici con glosse parola per parola e note pragmatiche.
- `data/checklist-raccolta.json` — mappa fondamentale di 80 concetti nucleari (Swadesh + vita quotidiana ad Alessano) per guidare la raccolta sul campo.
- `audio/` — cartella per salvare i vocali e le registrazioni reali dei parlanti nativi (es. vocali WhatsApp).

## Funzioni principali del sito
1. **Dizionario** — ricerca istantanea bidirezionale, filtri per categoria/stato, indice A–Z, IPA, audio integrato e link diretto per ogni parola (`#voce-chiru`).
2. **Fonetica & Grammatica** — tabella IPA, regole sintattiche e paradigmi verbali.
3. **Corpus & Parlato** — frasi parallele con glosse + modulo per trascrivere nuovi racconti e scaricare `corpus.json`.
4. **Mappa di Raccolta** — barra di copertura sugli 80 concetti base con invio diretto su WhatsApp per ogni lacuna.
5. **Chiedi alla Nonna** (`#chiedi-alla-nonna`) — vista a caratteri grandi per smartphone: una domanda alla volta e risposta su WhatsApp anche tramite **messaggio vocale**.
6. **Archivio & AI** (`#archivio`) — scaricamento con 1 clic di `alessanese-guida-ai.md` (manuale completo pronto per istruire una IA) e `alessanese-completo.json` (capsula unica autosufficiente).

## Anteprima locale
```powershell
python -m http.server 4173 --bind 127.0.0.1
```
Apri `http://127.0.0.1:4173`.

## Pubblicazione gratuita e conservazione a lungo termine
1. **GitHub Pages** (gratis): pubblica il repository `dialetto-alessanese` su GitHub e attiva Pages dal branch `main` (`/ (root)`).
2. **Archiviazione eterna (consigliata in futuro):** ogni volta che raggiungi una tappa importante (es. 200 voci + 30 audio), puoi depositare la Capsula (`alessanese-completo.json` + cartella `audio/`) anche su **Internet Archive** o **Zenodo** (che assegna un DOI permanente).
