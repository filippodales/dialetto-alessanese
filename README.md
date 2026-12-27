# Archivio del Dialetto Alessanese

Sito statico leggero e a costo zero per preservare il dialetto autentico di **Alessano (LE) · Capo di Leuca**.

## Cosa contiene
- **Dizionario ricercabile Alessanese ↔ Italiano** con ricerca istantanea, filtri per categoria, indice A–Z, stato di verifica e link diretto per ogni parola (`#voce-chiru`).
- **Schede di grammatica alessanese** (chiusura `-au → -o`, `stare` vs `ete`, caduta del `cu`, possessivi di famiglia, dimostrativi arcaici `istu` / `chiru`, linea del tempo `l'otru giurnu → perscriddi`).
- **Modalità «Chiedi alla Nonna»** (`#chiedi-alla-nonna`): interfaccia a caratteri grandi per smartphone con risposta diretta su WhatsApp (testo o vocale) e modalità intervista dal vivo.
- **Editor senza server (`+ Aggiungi voce`)**: aggiungi nuove parole dal browser e scarica il file `data/dizionario.json` aggiornato con un clic.

## Come provarlo in locale
Apri un terminale in questa cartella ed esegui:
```powershell
python -m http.server 8080
```
Poi apri `http://localhost:8080` nel browser.

## Come pubblicarlo gratis online

### Opzione 1 — GitHub Pages (consigliata, 100% gratis)
1. Crea un repository pubblico su GitHub (es. `dialetto-alessanese`).
2. Carica i file di questa cartella (`git init`, `git add .`, `git commit -m "Primo archivio"`, `git push`).
3. Su GitHub vai in **Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` / `/ (root)`**.
4. Dopo 1 minuto il sito è online su `https://<tuo-utente>.github.io/dialetto-alessanese/`!

### Opzione 2 — Cloudflare Pages o Vercel
- Collega lo stesso repository GitHub (o trascina direttamente la cartella su Cloudflare Pages / Netlify Drop): nessun comando di build richiesto, pubblicazione immediata.

## Come aggiornare il dizionario
Modifica direttamente `data/dizionario.json` (oppure usa la scheda **+ Aggiungi voce** sul sito, scarica il nuovo `dizionario.json` e sostituisci quello in `data/`).
