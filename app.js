(() => {
  "use strict";

  const STORAGE_DICT_KEY = "dialetto_alessanese_local_v1";
  const STORAGE_DYN_Q_KEY = "dialetto_alessanese_dynamic_q_v1";
  const STORAGE_DONE_Q_KEY = "dialetto_alessanese_done_q_v1";
  const PROXY_ENDPOINT = "https://dialetto-alessanese-ai-28911462862.europe-west1.run.app/api/elab";

  const OPEN_QUESTIONS = [
    {
      id: "open-numeri",
      modo: "aperta",
      domanda: "Puoi confermare i numeri da 1 a 10 (e 20, 100) ad Alessano? Si dice davvero «una, doi, tre, quattru, cinque, sei, sette, ottu, nove, dieci, vinti, centu»?",
      suggerimento: "Scrivi qui sotto se qualche numero cambia oppure confermali.",
      categoria: "Corpo e Numeri",
      concetto: "numeri 1-10, 20, 100"
    },
    {
      id: "open-mesi-stagioni",
      modo: "aperta",
      domanda: "Come si dicono martedì (martedia?), i mesi dell'anno e le 4 stagioni ad Alessano?",
      suggerimento: "Abbiamo già confermato lunadia, merculedia, sciuvadia, vennardia, sabbutu e duminaca.",
      categoria: "Tempo",
      concetto: "martedì, mesi e stagioni"
    },
    {
      id: "open-vui-essere-stare",
      modo: "aperta",
      domanda: "Come si dice «voi siete» (vui siti?) e «voi state» ad Alessano?",
      suggerimento: "Abbiamo già: ieu su, tie sinti, iddu ete, nui simu, iddi suntu.",
      categoria: "Verbi",
      concetto: "voi siete / voi state"
    },
    {
      id: "open-natura-base",
      modo: "aperta",
      domanda: "Come si dicono «luna, stelle, cielo, acqua, mare» nel dialetto stretto di una volta?",
      suggerimento: "Vogliamo capire se suonano uguali all'italiano o se ci sono forme più antiche.",
      categoria: "Meteo",
      concetto: "luna, stelle, cielo, acqua, mare"
    },
    {
      id: "open-manciaru",
      modo: "aperta",
      domanda: "Per dire «ieri hanno mangiato», oltre a «annu manciatu» si diceva anche «manciaru»?",
      suggerimento: "Abbiamo già confermato manciai, manciasti, manciò, manciammu.",
      categoria: "Verbi",
      concetto: "passato remoto 3ª plurale"
    },
    {
      id: "open-parole-antiche",
      modo: "aperta",
      domanda: "Oltre a «tiraturu» (cassetto) e «banca» (tavola), quali parole antiche di casa o campagna ricordi?",
      suggerimento: "Attrezzi, pentole, vestiti, giochi o mestieri di una volta.",
      categoria: "Cucina e Casa",
      concetto: "parole antiche di casa e campagna"
    },
    {
      id: "open-proverbio-voce",
      modo: "aperta",
      domanda: "Quale altro proverbio o modo di dire di Alessano ti viene in mente?",
      suggerimento: "Abbiamo già salvato la volpe e l'uva («urpe, ua, resta») e «tutta simula e filu cania».",
      categoria: "Frasi e Modi di dire",
      concetto: "proverbio alessanese"
    }
  ];

  const OPEN_COVERED_IDS = new Set(["numeri-base", "martedia", "luna-stelle-cielu", "manciaru"]);

  const state = {
    meta: null,
    baseEntries: [],
    localEntries: [],
    grammar: null,
    corpus: [],
    sources: [],
    baseIpotesi: [],
    dynamicQuestions: [],
    doneQuestions: [],
    recentConfirmed: [],
    qIndex: 0,
    query: "",
    view: "parole",
    busy: false,
    localDiskSync: false
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function cleanStr(val, maxLen = 300) {
    return String(val ?? "")
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
      .trim()
      .slice(0, maxLen);
  }

  function safeHttpUrl(raw) {
    const val = cleanStr(raw, 500);
    if (!val) return "";
    if (/^\/(?!\/)[^\s"'<>]+$/.test(val) && !val.includes("..")) {
      return val;
    }
    try {
      const parsed = new URL(val);
      if (parsed.username || parsed.password) return "";
      if (parsed.protocol === "https:") {
        return parsed.href;
      }
      if (parsed.protocol === "http:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")) {
        return parsed.href;
      }
    } catch {
      // URL non valido
    }
    return "";
  }

  function safeMediaUrl(raw) {
    const val = cleanStr(raw, 500);
    if (!val) return "";
    if (/^audio\/[a-zA-Z0-9._/-]+$/.test(val) && !val.includes("..") && !val.includes("//")) {
      return val;
    }
    try {
      const parsed = new URL(val);
      if (
        parsed.protocol === "https:" &&
        parsed.hostname === "www.lfsag.unito.it" &&
        !parsed.username &&
        !parsed.password
      ) {
        return parsed.href;
      }
    } catch {
      // URL media non valido
    }
    return "";
  }

  function sanitizeLocalEntry(entry) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const alessanese = cleanStr(entry.alessanese, 120);
    if (!alessanese) return null;
    const rawId = cleanStr(entry.id, 80);
    const id = /^[a-z0-9-]+$/i.test(rawId) ? rawId : slug(alessanese);
    const varianti = Array.isArray(entry.varianti)
      ? entry.varianti.map((v) => cleanStr(v, 80)).filter(Boolean).slice(0, 10)
      : [];
    let esempi = [];
    if (Array.isArray(entry.esempi)) {
      esempi = entry.esempi
        .filter((x) => x && typeof x === "object")
        .map((x) => ({ dialetto: cleanStr(x.dialetto, 240), italiano: cleanStr(x.italiano, 240) }))
        .filter((x) => x.dialetto)
        .slice(0, 5);
    } else if (entry.esempio) {
      const ex = cleanStr(entry.esempio, 240);
      if (ex) esempi = [{ dialetto: ex, italiano: "" }];
    }
    const correlate = Array.isArray(entry.correlate)
      ? entry.correlate.map((c) => cleanStr(c, 80)).filter((c) => /^[a-z0-9-]+$/i.test(c)).slice(0, 10)
      : [];
    return {
      id,
      alessanese,
      varianti,
      ipa: cleanStr(entry.ipa, 80),
      categoria: cleanStr(entry.categoria, 60) || "Frasi e Modi di dire",
      tipo: cleanStr(entry.tipo, 40) || "voce",
      italiano: cleanStr(entry.italiano, 220),
      esempi,
      note: cleanStr(entry.note, 320),
      correlate,
      fonte: cleanStr(entry.fonte, 100) || "Parlante di Alessano",
      audio: safeMediaUrl(entry.audio),
      stato: "verificato"
    };
  }

  function sanitizeDynamicQuestion(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const modo = raw.modo === "aperta" ? "aperta" : "conferma";
    const alessanese = cleanStr(raw.alessanese, 120);
    const domanda = cleanStr(raw.domanda, 280);
    if (!domanda && !alessanese) return null;
    const rawId = cleanStr(raw.id, 90);
    const id = /^[a-z0-9-]+$/i.test(rawId) ? rawId : `dyn-${slug(alessanese || domanda)}`;
    const sourceEntryId = /^[a-z0-9-]+$/i.test(cleanStr(raw.sourceEntryId, 80)) ? cleanStr(raw.sourceEntryId, 80) : "";
    if (modo === "conferma") {
      const italiano = cleanStr(raw.italiano, 180);
      return {
        id,
        sourceEntryId,
        modo: "conferma",
        alessanese,
        italiano,
        domanda: domanda || `Ad Alessano si dice «${alessanese}» per dire «${italiano}»?`,
        suggerimento: cleanStr(raw.suggerimento || raw.spiegazione, 260),
        esempio: cleanStr(raw.esempio, 240),
        puntiniCollegati: Array.isArray(raw.puntiniCollegati)
          ? raw.puntiniCollegati.map((x) => cleanStr(x, 60)).filter(Boolean).slice(0, 4)
          : [],
        categoria: cleanStr(raw.categoria, 60) || "Frasi e Modi di dire",
        tipo: cleanStr(raw.tipo, 40) || "voce"
      };
    }
    return {
      id,
      sourceEntryId,
      modo: "aperta",
      domanda,
      suggerimento: cleanStr(raw.suggerimento, 260),
      categoria: cleanStr(raw.categoria, 60) || "Frasi e Modi di dire",
      concetto: cleanStr(raw.concetto || raw.italiano, 180)
    };
  }

  function norm(str) {
    return String(str ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  function slug(str) {
    return norm(str).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || `voce-${Date.now()}`;
  }

  function allEntries() {
    const map = new Map();
    for (const e of state.baseEntries) map.set(e.id, { ...e, _local: false });
    for (const e of state.localEntries) map.set(e.id, { ...e, _local: true });
    return Array.from(map.values()).sort((a, b) => norm(a.alessanese).localeCompare(norm(b.alessanese), "it"));
  }

  function persistLocal() {
    try {
      localStorage.setItem(STORAGE_DICT_KEY, JSON.stringify(state.localEntries));
      localStorage.setItem(STORAGE_DYN_Q_KEY, JSON.stringify(state.dynamicQuestions));
      localStorage.setItem(STORAGE_DONE_Q_KEY, JSON.stringify(state.doneQuestions));
    } catch {
      if (!state.localDiskSync) {
        toast("Il browser blocca il salvataggio su file:// — apri http://127.0.0.1:4173/");
      }
    }
  }

  async function detectLocalSaveServer() {
    if (window.location.protocol !== "http:" || !/^(127\.0\.0\.1|localhost)$/.test(window.location.hostname)) {
      return false;
    }
    try {
      const res = await fetch("/api/local-status", { cache: "no-store" });
      if (!res.ok) return false;
      const data = await res.json();
      return Boolean(data && data.localSave);
    } catch {
      return false;
    }
  }

  async function syncToLocalDisk({ upsertEntries = [], removeEntryIds = [], doneQuestionIds = [], newHypotheses = [] } = {}) {
    if (!state.localDiskSync) return false;
    if (!upsertEntries.length && !removeEntryIds.length && !doneQuestionIds.length && !newHypotheses.length) return false;
    try {
      const res = await fetch("/api/local-save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upsertEntries, removeEntryIds, doneQuestionIds, newHypotheses })
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  function markQuestionDone(id) {
    const cleanId = cleanStr(id, 100);
    if (!cleanId) return;
    if (!state.doneQuestions.includes(cleanId)) {
      state.doneQuestions.push(cleanId);
      if (state.doneQuestions.length > 2000) {
        state.doneQuestions = state.doneQuestions.slice(-2000);
      }
    }
  }

  function upsertLocalEntry(entry) {
    const clean = sanitizeLocalEntry(entry);
    if (!clean) return null;
    const idx = state.localEntries.findIndex((x) => x.id === clean.id || norm(x.alessanese) === norm(clean.alessanese));
    if (idx >= 0) state.localEntries[idx] = { ...state.localEntries[idx], ...clean };
    else {
      state.localEntries.push(clean);
      if (state.localEntries.length > 500) {
        state.localEntries = state.localEntries.slice(-500);
      }
    }
    return clean;
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function download(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copy(text, msg) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.className = "sr-only";
      ta.setAttribute("readonly", "");
      ta.setAttribute("aria-hidden", "true");
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    toast(msg);
  }

  function canUseProxy() {
    return (window.location.protocol === "https:" || window.location.protocol === "http:") && Boolean(PROXY_ENDPOINT);
  }

  // ==================== DIZIONARIO & PROVERBI ====================

  function renderCounts() {
    const entries = allEntries();
    const dubbi = entries.filter((e) => e.stato !== "verificato").length;
    document.getElementById("site-meta").textContent = `Alessano (LE) · ${entries.length} parole · ${state.corpus.length} proverbi`;
    document.getElementById("count-parole").textContent = String(entries.length);
    document.getElementById("count-proverbi").textContent = String(state.corpus.length);
    document.getElementById("count-dubbi").textContent = String(dubbi);
  }

  function renderDictionary() {
    const q = norm(state.query);
    const listEl = document.getElementById("entries-list");
    const emptyEl = document.getElementById("empty-state");
    const noteEl = document.getElementById("results-note");

    if (state.view === "proverbi") {
      const filtered = state.corpus.filter((c) =>
        !q || [c.titolo, c.alessanese, c.italiano, c.note].some((f) => norm(f).includes(q))
      );
      noteEl.textContent = q ? `${filtered.length} di ${state.corpus.length}` : "";
      if (!filtered.length) {
        listEl.innerHTML = "";
        emptyEl.hidden = false;
        document.getElementById("empty-text").textContent = `Nessun proverbio trovato per «${state.query}».`;
        return;
      }
      emptyEl.hidden = true;
      listEl.innerHTML = filtered
        .map((c) => {
          const audioSrc = safeMediaUrl(c.audio);
          return `
          <details class="word-row is-quote">
            <summary>
              <div class="word-main">
                <span class="word-term">«${esc(c.alessanese)}»</span>
              </div>
              <p class="word-quote-it">${esc(c.italiano)}</p>
            </summary>
            <div class="word-details">
              ${audioSrc ? `<audio class="audio-player" controls preload="none" src="${esc(audioSrc)}"></audio>` : ""}
              ${c.glossa ? `<p><strong>Parola per parola:</strong> <code>${esc(c.glossa)}</code></p>` : ""}
              ${c.note ? `<p>${esc(c.note)}</p>` : ""}
            </div>
          </details>`;
        })
        .join("");
      return;
    }

    const all = allEntries();
    const byId = new Map(all.map((e) => [e.id, e]));
    const entries = all.filter((e) => {
      if (state.view === "dubbi" && e.stato === "verificato") return false;
      if (!q) return true;
      const fields = [e.alessanese, ...(e.varianti || []), e.italiano, e.note, ...(e.esempi || []).map((x) => `${x.dialetto} ${x.italiano}`)];
      return fields.some((f) => norm(f).includes(q));
    });

    noteEl.textContent = q ? `${entries.length} risultati` : "";

    if (!entries.length) {
      listEl.innerHTML = "";
      emptyEl.hidden = false;
      document.getElementById("empty-text").textContent = `«${state.query}» non è ancora nel dizionario.`;
      return;
    }

    emptyEl.hidden = true;
    listEl.innerHTML = entries
      .map((e) => {
        const ex = Array.isArray(e.esempi) && e.esempi[0] && typeof e.esempi[0] === "object" ? e.esempi[0] : null;
        const audioSrc = safeMediaUrl(e.audio);
        const pending = e.stato !== "verificato" ? `<span class="badge-pending">da confermare</span>` : "";
        const chips = [];
        if (e.ipa) chips.push(`<span class="meta-chip">IPA <code>${esc(e.ipa)}</code></span>`);
        if (e.tipo) chips.push(`<span class="meta-chip">${esc(e.tipo)}</span>`);
        if (Array.isArray(e.varianti) && e.varianti.length) chips.push(`<span class="meta-chip">Forme: ${e.varianti.map((v) => esc(v)).join(", ")}</span>`);

        const rels = (Array.isArray(e.correlate) ? e.correlate : [])
          .map((rid) => byId.get(rid))
          .filter(Boolean)
          .slice(0, 5)
          .map((r) => `<button type="button" class="rel-chip" data-jump-id="${esc(r.id)}">${esc(r.alessanese)}</button>`)
          .join("");

        return `
          <details class="word-row" id="voce-${esc(e.id)}">
            <summary>
              <div class="word-main">
                <span class="word-term">${esc(e.alessanese)}</span>
                <span class="word-it">${esc(e.italiano)}</span>
                ${pending}
              </div>
              ${ex ? `<p class="word-ex">«${esc(ex.dialetto)}»${ex.italiano ? ` — ${esc(ex.italiano)}` : ""}</p>` : ""}
            </summary>
            <div class="word-details">
              ${chips.length ? `<div class="meta-chips">${chips.join("")}</div>` : ""}
              ${e.note ? `<p>${esc(e.note)}</p>` : ""}
              ${rels ? `<div class="rel-chips"><span class="meta-chip meta-chip-label">Collegate:</span>${rels}</div>` : ""}
              ${audioSrc ? `<audio class="audio-player" controls preload="none" src="${esc(audioSrc)}"></audio>` : ""}
              <div class="word-actions">
                <button type="button" class="btn-link" data-copy-id="${esc(e.id)}">Copia link</button>
              </div>
            </div>
          </details>`;
      })
      .join("");
  }

  // ==================== GRAMMATICA ====================

  function renderGrammar() {
    if (!state.grammar) return;

    document.getElementById("rules-list").innerHTML = (state.grammar.regoleSintassi || [])
      .map(
        (r, i) => `<div class="rule-card">
          <span class="rule-num">0${i + 1}</span>
          <strong>${esc(r.titolo)}</strong>
          <p>${esc(r.spiegazione)}</p>
        </div>`
      )
      .join("");

    document.getElementById("timeline-container").innerHTML = (state.grammar.lineaTempo || [])
      .map((t) => `<div class="tl-item ${t.presente ? "is-now" : ""}"><strong>${esc(t.alessanese)}</strong><span>${esc(t.italiano)}</span></div>`)
      .join("");

    document.getElementById("family-tbody").innerHTML = (state.grammar.famiglia || [])
      .map((f) => `<tr><td>${esc(f.italiano)}</td><td><strong>${esc(f.mio)}</strong></td><td><strong>${esc(f.tuo)}</strong></td></tr>`)
      .join("");

    const paradigms = state.grammar.paradigmi || [];
    document.getElementById("paradigms-count").textContent = String(paradigms.length);
    document.getElementById("paradigms-grid").innerHTML = paradigms
      .map((p) => {
        const rows = Object.entries(p.forme || {})
          .map(([pron, obj]) =>
            `<div class="p-row"><span class="p-pron">${esc(pron)}</span>${
              obj && obj.stato === "verificato"
                ? `<span class="p-ok">${esc(obj.forma)}</span>`
                : `<button type="button" class="p-ask" data-ask-p="${esc(`${p.verbo} (${pron})`)}">? chiedi</button>`
            }</div>`
          )
          .join("");
        return `<div class="paradigm-card"><h4>${esc(p.verbo)}</h4><span class="paradigm-tense">${esc(p.tempo)}</span>${rows}</div>`;
      })
      .join("");

    document.getElementById("ipa-tbody").innerHTML = (state.grammar.fonetica || [])
      .map(
        (f) =>
          `<tr><td><strong>${esc(f.grafia)}</strong></td><td><code>${esc(f.ipa)}</code></td><td>${esc(f.descrizione)}<br/>${(f.esempi || []).slice(0, 6).map((x) => `<code>${esc(x)}</code>`).join(" ")}</td></tr>`
      )
      .join("");

    document.getElementById("sources-count").textContent = String(state.sources.length);
    document.getElementById("sources-list").innerHTML = state.sources
      .map((s) => {
        const href = safeHttpUrl(s.url);
        return `<div class="source-row">
          <strong>${esc(s.titolo)}</strong> · <span class="muted">${esc(s.autore)}</span><br/>
          ${esc(s.cosaConferma)} ${href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">Apri →</a>` : ""}
        </div>`;
      })
      .join("");
  }

  // ==================== MOTORE SOTTOSTANTE (MOLTIPLICATORE + CODA UNICA) ====================

  function toConfirmationQuestion(it, fresh = false) {
    const id = it.id || `ipo-${slug(it.alessanese)}`;
    const dots = (it.puntiniCollegati || []).join(" + ");
    const hintParts = [];
    if (it.esempio) hintParts.push(`«${it.esempio}»`);
    if (it.suggerimento) hintParts.push(it.suggerimento);
    else if (it.spiegazione) hintParts.push(it.spiegazione);
    else if (dots) hintParts.push(`Collegato a: ${dots}`);
    return {
      id,
      modo: "conferma",
      fresh,
      alessanese: it.alessanese,
      italiano: it.italiano,
      domanda: it.domanda || `Ad Alessano si dice «${it.alessanese}» per dire «${it.italiano}»?`,
      suggerimento: hintParts.join(" — "),
      esempio: it.esempio || "",
      puntiniCollegati: it.puntiniCollegati || [],
      categoria: it.categoria || "Frasi e Modi di dire",
      tipo: it.tipo || "voce",
      entryId: it.entryId || ""
    };
  }

  function buildQuestionQueue() {
    const entries = allEntries();
    const verifiedSet = new Set(entries.filter((e) => e.stato === "verificato").map((e) => norm(e.alessanese)));
    const doneSet = new Set(state.doneQuestions);
    const seenIds = new Set();
    const seenWords = new Set();

    const accept = (q) => {
      if (!q || !q.id || doneSet.has(q.id) || seenIds.has(q.id)) return false;
      if (q.modo === "conferma" && q.alessanese) {
        const nw = norm(q.alessanese);
        if (verifiedSet.has(nw) || seenWords.has(nw)) return false;
        seenWords.add(nw);
      }
      seenIds.add(q.id);
      return true;
    };

    const fresh = [];
    for (const q of state.dynamicQuestions) {
      const normalized = q.modo === "conferma" ? toConfirmationQuestion(q, true) : { ...q, modo: "aperta", fresh: true };
      if (accept(normalized)) fresh.push(normalized);
    }

    const confirmations = [];
    for (const it of state.baseIpotesi) {
      const q = toConfirmationQuestion(it, false);
      if (accept(q)) confirmations.push(q);
    }
    for (const e of entries) {
      if (e.stato === "verificato" || OPEN_COVERED_IDS.has(e.id)) continue;
      const q = toConfirmationQuestion({
        id: `verify-${e.id}`,
        entryId: e.id,
        alessanese: e.alessanese,
        italiano: e.italiano,
        esempio: e.esempi?.[0]?.dialetto || "",
        spiegazione: e.note || "Voce da confermare con un parlante di Alessano.",
        categoria: e.categoria,
        tipo: e.tipo
      }, false);
      if (accept(q)) confirmations.push(q);
    }

    const open = [];
    for (const q of OPEN_QUESTIONS) {
      if (accept(q)) open.push(q);
    }

    const mixed = [...fresh];
    let ci = 0;
    let oi = 0;
    while (ci < confirmations.length || oi < open.length) {
      if (ci < confirmations.length) mixed.push(confirmations[ci++]);
      if (ci < confirmations.length) mixed.push(confirmations[ci++]);
      if (oi < open.length) mixed.push(open[oi++]);
    }
    return mixed;
  }

  function pushDynamicQuestions(newList) {
    if (!Array.isArray(newList)) return 0;
    const existingIds = new Set(state.dynamicQuestions.map((x) => x.id));
    const existingWords = new Set(allEntries().filter((e) => e.stato === "verificato").map((e) => norm(e.alessanese)));
    const added = [];
    for (const raw of newList) {
      const item = sanitizeDynamicQuestion(raw);
      if (!item) continue;
      if (existingIds.has(item.id)) continue;
      if (item.modo === "conferma" && item.alessanese && existingWords.has(norm(item.alessanese))) continue;
      existingIds.add(item.id);
      added.push(item);
    }
    if (added.length) {
      state.dynamicQuestions = [...added, ...state.dynamicQuestions].slice(0, 60);
    }
    return added.length;
  }

  // Moltiplicatore locale istantaneo: collega i puntini subito dopo ogni input (e fa da fallback offline)
  function localMultiply(savedEntries) {
    if (!savedEntries.length) return 0;
    const generated = [];
    const verifiedNorms = new Set(allEntries().filter((e) => e.stato === "verificato").map((e) => norm(e.alessanese)));

    for (const entry of savedEntries) {
      const w = norm(entry.alessanese);
      const it = norm(entry.italiano);

      if (/^[a-z']{5,}are$/.test(w)) {
        const stem = w.slice(0, -3);
        const s3p = stem.endsWith("c") || stem.endsWith("g") ? `${stem}h` : stem;
        generated.push({
          id: `dyn-conj-${slug(w)}`,
          sourceEntryId: entry.id,
          modo: "conferma",
          alessanese: `ieu ${stem}u · iddi ${s3p}ene · iddu ${stem}ò`,
          italiano: `coniugazione di ${entry.alessanese} (${entry.italiano})`,
          domanda: `Per «${entry.alessanese}» (${entry.italiano}), si dice «ieu ${stem}u», «iddi ${s3p}ene» e al passato «iddu ${stem}ò»?`,
          suggerimento: `Dedotto dal modello di manciare/faticare collegato a «${entry.alessanese}».`,
          puntiniCollegati: [entry.alessanese, "manciare / faticare"],
          categoria: "Verbi",
          tipo: "coniugazione"
        });
      }

      if ((/^[a-z]{3,}ma$/.test(w) && !w.endsWith("ama")) || /(nonna|zi|marita|muiera|fi)ma$/.test(w)) {
        const counterpart = `${w.slice(0, -2)}ta`;
        if (!verifiedNorms.has(counterpart)) {
          generated.push({
            id: `dyn-fam-${slug(counterpart)}`,
            sourceEntryId: entry.id,
            modo: "conferma",
            alessanese: counterpart,
            italiano: `tuo/tua ${entry.italiano.replace(/^(mio|mia)\s+/i, "")}`,
            domanda: `Se «${entry.alessanese}» è «${entry.italiano}», per dire tuo/tua si dice «${counterpart}»?`,
            suggerimento: `Collegato a «${entry.alessanese}» e alla coppia sirma/sirda, mama/mammata.`,
            puntiniCollegati: [entry.alessanese, "mama / mammata"],
            categoria: "Famiglia",
            tipo: "sostantivo"
          });
        }
      }

      const traits = [];
      if (/dd/.test(w)) traits.push("dd");
      if (/^chi|cchi/.test(w)) traits.push("chi");
      if (/nn/.test(w)) traits.push("nn");
      if (/^c[aou]/.test(w)) traits.push("c_da_g");
      if (/(sopra|sotto|su|giu|fuori|dentro|davanti|dietro|qui|la)/.test(it)) traits.push("spazio");
      if (/(pieno|vuoto|grande|piccolo|caldo|freddo|alto|basso)/.test(it)) traits.push("opposti");
      if (/(pane|olio|vino|uovo|aglio|coltello|tavola|cucina|mangiare|bere)/.test(it)) traits.push("cucina");
      if (/(inverno|estate|gennaio|mese|tempo|vento|pioggia|sole|freddo|caldo)/.test(it)) traits.push("tempo");
      if (/(padre|madre|nonno|nonna|zio|zia|marito|moglie|figlio|figlia|fratello|sorella)/.test(it)) traits.push("famiglia");

      for (const ipo of state.baseIpotesi) {
        const txt = norm(`${ipo.alessanese} ${ipo.italiano} ${ipo.categoria || ""} ${ipo.spiegazione || ""} ${(ipo.puntiniCollegati || []).join(" ")}`);
        const match =
          (traits.includes("spazio") && /(spazi|dietro|davanti|qui|la|susu|sutta)/.test(txt)) ||
          (traits.includes("opposti") && /(oppost|vacante|chinu)/.test(txt)) ||
          (traits.includes("cucina") && /(cucina|cibo|curteddu|aiu|ovu|fuculare)/.test(txt)) ||
          (traits.includes("tempo") && /(tempo|stagion|scennaru|mbernu)/.test(txt)) ||
          (traits.includes("famiglia") && /(famiglia|nonnata|muierata|maritata|vagnona|piccinneddu)/.test(txt)) ||
          (traits.includes("dd") && /dd/.test(norm(ipo.alessanese))) ||
          (traits.includes("chi") && /chi/.test(norm(ipo.alessanese))) ||
          (traits.includes("nn") && /nn/.test(norm(ipo.alessanese))) ||
          (traits.includes("c_da_g") && /(caddu|cattu|g-→c-)/.test(txt));
        if (match && !verifiedNorms.has(norm(ipo.alessanese)) && !state.doneQuestions.includes(ipo.id)) {
          generated.push({
            ...ipo,
            id: ipo.id,
            modo: "conferma",
            suggerimento: `Collegata alla tua voce «${entry.alessanese}». ${ipo.spiegazione || ""}`.trim()
          });
          if (generated.length >= 3) break;
        }
      }
    }

    return pushDynamicQuestions(generated);
  }

  function renderContribute() {
    const queue = buildQuestionQueue();
    const badge = document.getElementById("q-badge");
    const counter = document.getElementById("q-counter");
    const textEl = document.getElementById("q-text");
    const hintEl = document.getElementById("q-hint");
    const quickRow = document.getElementById("q-quick-row");

    if (!queue.length) {
      badge.textContent = "Tutto aggiornato";
      badge.className = "q-badge";
      counter.textContent = "0 in coda";
      textEl.textContent = "Hai completato tutte le domande in coda! Scrivi qui sotto nuove parole o una domanda per generarne altre.";
      hintEl.textContent = "";
      hintEl.hidden = true;
      quickRow.hidden = true;
      return;
    }

    if (state.qIndex >= queue.length) state.qIndex = 0;
    if (state.qIndex < 0) state.qIndex = queue.length - 1;
    const q = queue[state.qIndex];

    if (q.fresh) {
      badge.textContent = q.modo === "conferma" ? "Nuova verifica collegata" : "Nuova domanda collegata";
      badge.className = "q-badge is-fresh";
    } else if (q.modo === "conferma") {
      badge.textContent = "Conferma";
      badge.className = "q-badge";
    } else {
      badge.textContent = "Domanda";
      badge.className = "q-badge is-open";
    }

    counter.textContent = `${state.qIndex + 1} / ${queue.length}`;
    textEl.textContent = q.domanda;
    hintEl.textContent = q.suggerimento || "";
    hintEl.hidden = !q.suggerimento;
    quickRow.hidden = q.modo !== "conferma";
  }

  function renderSettings() {
    document.getElementById("local-count").textContent = String(state.localEntries.length);

    const localSec = document.getElementById("local-section");
    localSec.hidden = state.localEntries.length === 0;
    document.getElementById("local-list").innerHTML = state.localEntries
      .map(
        (e) => `<div class="missing-row">
          <span><strong>${esc(e.alessanese)}</strong> — ${esc(e.italiano)}</span>
          <button type="button" class="btn-link" data-del-local="${esc(e.id)}">Rimuovi</button>
        </div>`
      )
      .join("");
  }

  function showFeedback(text) {
    const out = document.getElementById("input-feedback");
    out.hidden = false;
    out.textContent = String(text ?? "");
  }

  function buildAiMarkdown() {
    const verified = allEntries().filter((e) => e.stato === "verificato");
    const lines = [
      "# Dialetto di Alessano (LE — Capo di Leuca)",
      "Usa SOLO le forme verificate di Alessano elencate qui. Mai usare forme del leccese centrale (quiḍḍu, vau, stau, buenu, fora, osce, vogghiu, te, supra). Segna come [IPOTESI] ogni forma ricostruita dai pattern.",
      ""
    ];
    if (state.grammar) {
      lines.push("## Fonetica");
      for (const f of state.grammar.fonetica || []) lines.push(`- ${f.grafia} (${f.ipa}): ${f.descrizione}`);
      lines.push("", "## Paradigmi");
      for (const p of state.grammar.paradigmi || []) {
        lines.push(`- ${p.verbo} (${p.tempo}): ${Object.entries(p.forme || {}).map(([k, v]) => `${k}=${v.forma}`).join(", ")}`);
      }
      lines.push("", "## Famiglia");
      for (const f of state.grammar.famiglia || []) lines.push(`- ${f.italiano}: mio=${f.mio}, tuo=${f.tuo}`);
      lines.push("");
    }
    lines.push("## Proverbi e frasi reali");
    for (const c of state.corpus) lines.push(`- «${c.alessanese}» = ${c.italiano}`);
    lines.push("", "## Dizionario verificato");
    for (const v of verified) lines.push(`- ${v.alessanese}: ${v.italiano}`);
    return lines.join("\n");
  }

  // ==================== PROXY SICURO + FALLBACK LOCALE ====================

  async function callSecureProxy(text, activeCard, mode = "input") {
    if (!canUseProxy()) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 50000);
    try {
      const res = await fetch(PROXY_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          mode,
          text: text.slice(0, 400),
          activeCard: activeCard
            ? {
                modo: activeCard.modo,
                domanda: activeCard.domanda,
                alessanese: activeCard.alessanese || "",
                italiano: activeCard.italiano || activeCard.concetto || ""
              }
            : null,
          localWords: state.localEntries.slice(-15).map((e) => e.alessanese)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  async function maybeBackgroundMultiply() {
    if (!canUseProxy() || state.recentConfirmed.length < 3 || state.busy) return;
    const batch = state.recentConfirmed.splice(0, 3);
    try {
      const summary = batch.map((e) => `${e.alessanese} = ${e.italiano}`).join("; ");
      const parsed = await callSecureProxy(summary, null, "multiply");
      if (parsed?.nuoveDomande?.length) {
        const added = pushDynamicQuestions(parsed.nuoveDomande);
        if (added) {
          persistLocal();
          syncToLocalDisk({ newHypotheses: parsed.nuoveDomande });
          renderContribute();
          toast(added === 1 ? "Elaborata 1 nuova domanda collegata!" : `Elaborate ${added} nuove domande collegate!`);
        }
      }
    } catch {
      // Silenzioso: non interrompe mai la navigazione
    }
  }

  function isQuestionText(raw) {
    const t = norm(raw);
    if (raw.trim().endsWith("?")) return true;
    return /^(come si dice|come si chiama|traduci|spiega|cosa significa|cosa vuol dire|che significa|che vuol dire|qual e|quali sono)/.test(t);
  }

  function parseFreeEntries(raw) {
    const clean = String(raw ?? "").slice(0, 1000).trim();
    if (/^(no\b|sbagliato\b|da noi\b|ad alessano\b|si dice\b)/i.test(clean) && !/[=:\n;]/.test(clean) && !/\be\b.*\b(si dice|e)\b/i.test(clean)) {
      return [];
    }
    const found = [];
    const chunks = clean.split(/[\n;]+|,(?=\s*[^,=:\n]{1,60}(?:=|:\s|si dice|significa|vuol dire))|\be\s+(?=[a-zàèéìòù']{1,30}\s+(?:si dice|=|:|[a-zàèéìòù']{1,30}$))/i);

    for (const rawChunk of chunks) {
      const c = rawChunk.trim();
      if (!c) continue;
      let m;
      if ((m = c.match(/^(.+?)\s+(?:si dice|di sice|si chiama)\s+(.+)$/i))) {
        found.push({ italiano: m[1].trim(), alessanese: m[2].trim() });
      } else if ((m = c.match(/^(.+?)\s+(?:significa|vuol dire)\s+(.+)$/i))) {
        found.push({ alessanese: m[1].trim(), italiano: m[2].trim() });
      } else if ((m = c.match(/^([^=:–—]+?)\s*(?:=|:|–|—)\s*(.+)$/))) {
        found.push({ alessanese: m[1].trim(), italiano: m[2].trim() });
      } else if (found.length > 0 && (m = c.match(/^([a-zàèéìòù']+)\s+([a-zàèéìòù']+)$/i))) {
        found.push({ italiano: m[1].trim(), alessanese: m[2].trim() });
      }
    }
    return found.filter((x) => x.alessanese && x.italiano);
  }

  function localAnswerQuestion(raw) {
    const tokens = norm(raw)
      .replace(/[^a-z0-9\s']/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !["come", "dice", "cosa", "vuol", "dire", "significa", "traduci", "spiega", "alessanese", "alessano", "dialetto", "che", "una", "nel", "del", "per", "con"].includes(w));

    const entries = allEntries();
    const hits = [];
    for (const e of entries) {
      const hay = norm(`${e.alessanese} ${(e.varianti || []).join(" ")} ${e.italiano}`);
      if (tokens.some((t) => hay.split(/\s+/).some((h) => h === t || (t.length >= 4 && h.includes(t))))) {
        hits.push(e);
      }
    }
    const top = hits.slice(0, 6);
    const lines = top.length
      ? ["Corrispondenze trovate nell'archivio di Alessano:", ...top.map((h) => `• ${h.alessanese} = ${h.italiano}`)]
      : ["Non trovo ancora questa parola nell'archivio di Alessano. Puoi aggiungerla direttamente qui!"];
    showFeedback(lines.join("\n"));
  }

  function confirmCurrentCard(correctedWord = "") {
    const queue = buildQuestionQueue();
    if (!queue.length) return;
    const q = queue[state.qIndex];
    if (q.modo !== "conferma") return;

    const finalWord = correctedWord.trim() || q.alessanese;
    const wasFixed = Boolean(correctedWord.trim() && norm(correctedWord) !== norm(q.alessanese));
    const entry = upsertLocalEntry({
      id: q.entryId && !wasFixed ? q.entryId : slug(finalWord),
      alessanese: finalWord,
      italiano: q.italiano,
      categoria: q.categoria,
      tipo: q.tipo,
      esempi: q.esempio && !wasFixed ? [{ dialetto: q.esempio, italiano: "" }] : [],
      note: wasFixed
        ? `Forma corretta dal parlante (ipotesi iniziale: ${q.alessanese}). ${q.suggerimento || ""}`.trim()
        : `Confermata dal parlante. ${q.suggerimento || ""}`.trim()
    });

    markQuestionDone(q.id);
    const addedQ = entry ? localMultiply([entry]) : 0;
    if (entry) state.recentConfirmed.push(entry);
    persistLocal();

    state.qIndex = 0;
    renderAll();
    const suffix = addedQ === 1 ? " · +1 nuova domanda" : addedQ > 1 ? ` · +${addedQ} nuove domande` : "";
    const baseMsg = wasFixed ? `Salvata forma vera «${finalWord}»${suffix}` : `Confermata «${finalWord}»${suffix}`;
    toast(state.localDiskSync ? `${baseMsg} (su disco)` : baseMsg);
    syncToLocalDisk({
      upsertEntries: entry ? [entry] : [],
      doneQuestionIds: [q.id],
      newHypotheses: addedQ ? state.dynamicQuestions.slice(0, addedQ) : []
    });
    maybeBackgroundMultiply();
  }

  function handleLocalFallback(raw, activeCard, input) {
    if (isQuestionText(raw)) {
      localAnswerQuestion(raw);
      return;
    }

    const pairs = parseFreeEntries(raw);
    if (pairs.length) {
      const saved = pairs.map((p) => upsertLocalEntry(p)).filter(Boolean);
      const addedQ = localMultiply(saved);
      persistLocal();
      syncToLocalDisk({
        upsertEntries: saved,
        newHypotheses: addedQ ? state.dynamicQuestions.slice(0, addedQ) : []
      });
      input.value = "";
      if (addedQ) state.qIndex = 0;
      renderAll();
      const names = saved.map((s) => `«${s.alessanese}»`).join(", ");
      const savedTxt = saved.length === 1 ? `Salvata 1 voce (${names}).` : `Salvate ${saved.length} voci (${names}).`;
      const addedTxt = addedQ === 1 ? " Creata 1 nuova domanda collegata." : addedQ > 1 ? ` Create ${addedQ} nuove domande collegate.` : "";
      const diskTxt = state.localDiskSync ? " Salvata in data/dizionario.json." : "";
      showFeedback(`${savedTxt}${addedTxt}${diskTxt}`);
      return;
    }

    if (activeCard && activeCard.modo === "conferma") {
      if (/^(si|sì|esatto|giusto|vero|confermo|ok|certo)[\s.!]*$/i.test(raw)) {
        input.value = "";
        confirmCurrentCard("");
        return;
      }
      const cleaned = raw.replace(/^(no\b[\s,.:;-]*|sbagliato\b[\s,.:;-]*|da noi\b[\s,.:;-]*|ad alessano\b[\s,.:;-]*|si dice\b[\s,.:;-]*|è\s+)+/i, "").trim();
      input.value = "";
      confirmCurrentCard(cleaned || raw);
      return;
    }

    if (activeCard && activeCard.modo === "aperta") {
      const saved = upsertLocalEntry({
        alessanese: raw,
        italiano: activeCard.concetto || activeCard.domanda,
        categoria: activeCard.categoria || "Frasi e Modi di dire",
        tipo: "risposta",
        note: `Risposta a: ${activeCard.domanda}`
      });
      markQuestionDone(activeCard.id);
      const addedQ = saved ? localMultiply([saved]) : 0;
      persistLocal();
      syncToLocalDisk({
        upsertEntries: saved ? [saved] : [],
        doneQuestionIds: [activeCard.id],
        newHypotheses: addedQ ? state.dynamicQuestions.slice(0, addedQ) : []
      });
      input.value = "";
      state.qIndex = 0;
      renderAll();
      const addedTxt = addedQ === 1 ? " Creata 1 nuova domanda collegata." : addedQ > 1 ? ` Create ${addedQ} nuove domande collegate.` : "";
      const diskTxt = state.localDiskSync ? " (salvata in data/dizionario.json)" : "";
      showFeedback(`Risposta salvata nel dizionario${diskTxt}!${addedTxt}`);
      return;
    }

    const saved = upsertLocalEntry({ alessanese: raw, italiano: "(contributo da completare)", note: "Nota inserita dall'utente" });
    if (saved) localMultiply([saved]);
    persistLocal();
    syncToLocalDisk({ upsertEntries: saved ? [saved] : [] });
    input.value = "";
    renderAll();
    toast(state.localDiskSync ? "Contributo salvato in data/dizionario.json!" : "Contributo salvato!");
  }

  async function handleSingleInput() {
    const input = document.getElementById("main-input");
    const raw = input.value.trim();
    if (!raw || state.busy) return;

    const queue = buildQuestionQueue();
    const activeCard = queue.length ? queue[state.qIndex] : null;

    if (canUseProxy()) {
      state.busy = true;
      const btn = document.getElementById("btn-submit");
      btn.disabled = true;
      btn.textContent = "Elaboro…";
      try {
        const parsed = await callSecureProxy(raw, activeCard, "input");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const saved = [];
          const voci = Array.isArray(parsed.vociDaSalvare) ? parsed.vociDaSalvare : [];
          for (const v of voci) {
            const s = upsertLocalEntry(v);
            if (s) saved.push(s);
          }
          // Rete di sicurezza: se la card attiva è stata chiusa ma il modello non ha emesso vociDaSalvare
          if (parsed.chiudiCardCorrente && activeCard && !saved.length) {
            if (activeCard.modo === "conferma") {
              const isYes = /^(si|sì|esatto|giusto|vero|confermo|ok|certo)\b/i.test(raw);
              const word = isYes
                ? activeCard.alessanese
                : raw.replace(/^(no\b[\s,.:;-]*|sbagliato\b[\s,.:;-]*|da noi\b[\s,.:;-]*|ad alessano\b[\s,.:;-]*|si dice\b[\s,.:;-]*|è\s+)+/i, "").trim() || activeCard.alessanese;
              const s = upsertLocalEntry({
                id: activeCard.entryId && isYes ? activeCard.entryId : slug(word),
                alessanese: word,
                italiano: activeCard.italiano,
                categoria: activeCard.categoria,
                tipo: activeCard.tipo
              });
              if (s) saved.push(s);
            } else if (activeCard.modo === "aperta") {
              const s = upsertLocalEntry({
                alessanese: raw,
                italiano: activeCard.concetto || activeCard.domanda,
                categoria: activeCard.categoria || "Frasi e Modi di dire",
                tipo: "risposta"
              });
              if (s) saved.push(s);
            }
          }
          const doneIds = [];
          if (parsed.chiudiCardCorrente && activeCard) {
            markQuestionDone(activeCard.id);
            doneIds.push(activeCard.id);
          }
          const newQs = Array.isArray(parsed.nuoveDomande) ? parsed.nuoveDomande : [];
          const addedFromAi = pushDynamicQuestions(newQs);
          const addedLocal = addedFromAi ? 0 : localMultiply(saved);
          const totalAdded = addedFromAi + addedLocal;
          persistLocal();
          const savedOnDisk = await syncToLocalDisk({
            upsertEntries: saved,
            doneQuestionIds: doneIds,
            newHypotheses: newQs.length ? newQs : addedLocal ? state.dynamicQuestions.slice(0, addedLocal) : []
          });
          input.value = "";
          if (totalAdded > 0 || parsed.chiudiCardCorrente) state.qIndex = 0;
          renderAll();
          const extraNote = totalAdded === 1
            ? "\n(+1 nuova domanda collegata aggiunta alla coda)"
            : totalAdded > 1
              ? `\n(+${totalAdded} nuove domande collegate aggiunte alla coda)`
              : "";
          const diskNote = savedOnDisk && saved.length ? "\n(Salvato su disco in data/dizionario.json)" : "";
          const replyText = typeof parsed.risposta === "string" ? cleanStr(parsed.risposta, 1500) : "";
          showFeedback(`${replyText || "Salvato e collegato nell'archivio."}${extraNote}${diskNote}`);
          return;
        }
      } catch (err) {
        // Fallback silenzioso al motore locale se offline o limite raggiunto
        if (err && err.status === 429) {
          toast("Limite giornaliero IA raggiunto: elaboro in locale.");
        }
      } finally {
        state.busy = false;
        btn.disabled = false;
        btn.textContent = "Invia";
      }
    }

    handleLocalFallback(raw, activeCard, input);
  }

  // ==================== NAVIGATION ====================

  function switchTab(name, updateHash = true, focusMode = false) {
    document.body.classList.toggle("focus-mode", focusMode);
    document.getElementById("focus-exit").hidden = !focusMode;
    document.querySelectorAll(".nav-tab").forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", String(on));
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.hidden = p.id !== `panel-${name}`;
    });
    if (updateHash) {
      const target = focusMode ? "#domande" : name === "dizionario" ? "" : `#${name}`;
      try {
        history.replaceState(null, "", target || window.location.pathname + window.location.search);
      } catch {
        window.location.hash = target;
      }
    }
  }

  function publicBaseUrl() {
    return window.location.protocol === "https:" || (window.location.protocol === "http:" && !/^(127\.0\.0\.1|localhost)$/.test(window.location.hostname))
      ? `${window.location.origin}${window.location.pathname}`
      : "https://filippodales.github.io/dialetto-alessanese/";
  }

  function jumpToEntry(id) {
    const safeId = cleanStr(id, 80);
    if (!/^[a-z0-9-]+$/i.test(safeId)) return;
    state.view = "parole";
    state.query = "";
    const si = document.getElementById("search-input");
    si.value = "";
    document.getElementById("search-clear").hidden = true;
    document.querySelectorAll("[data-view]").forEach((x) => x.classList.toggle("is-active", x.dataset.view === "parole"));
    renderDictionary();
    switchTab("dizionario", false, false);
    setTimeout(() => {
      const el = document.getElementById(`voce-${safeId}`);
      if (el && el.tagName === "DETAILS") {
        el.open = true;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);
  }

  function handleHash() {
    const h = window.location.hash;
    if (h === "#domande" || h === "#chiedi-alla-nonna") {
      switchTab("contribuisci", false, true);
    } else if (h === "#contribuisci" || h === "#ia") {
      switchTab("contribuisci", false, false);
    } else if (h === "#grammatica") {
      switchTab("grammatica", false, false);
    } else if (h.startsWith("#voce-")) {
      jumpToEntry(h.slice(6));
    }
  }

  // ==================== EVENTS ====================

  function bindEvents() {
    document.getElementById("brand-home").addEventListener("click", (e) => {
      e.preventDefault();
      switchTab("dizionario", true, false);
    });

    document.querySelectorAll(".nav-tab").forEach((b) => {
      b.addEventListener("click", () => switchTab(b.dataset.tab, true, false));
    });

    document.getElementById("btn-exit-focus").addEventListener("click", () => switchTab("dizionario", true, false));

    const searchInput = document.getElementById("search-input");
    const searchClear = document.getElementById("search-clear");
    searchInput.addEventListener("input", () => {
      state.query = searchInput.value;
      searchClear.hidden = !state.query;
      renderDictionary();
    });
    searchClear.addEventListener("click", () => {
      state.query = "";
      searchInput.value = "";
      searchClear.hidden = true;
      searchInput.focus();
      renderDictionary();
    });

    document.querySelectorAll("[data-view]").forEach((b) => {
      b.addEventListener("click", () => {
        state.view = b.dataset.view;
        document.querySelectorAll("[data-view]").forEach((x) => x.classList.toggle("is-active", x === b));
        renderDictionary();
      });
    });

    document.getElementById("entries-list").addEventListener("click", (e) => {
      const jump = e.target.closest("[data-jump-id]");
      if (jump) return jumpToEntry(jump.dataset.jumpId);
      const cp = e.target.closest("[data-copy-id]");
      if (cp) return copy(`${publicBaseUrl()}#voce-${encodeURIComponent(cp.dataset.copyId || "")}`, "Link copiato!");
    });

    document.getElementById("btn-empty-add").addEventListener("click", () => {
      switchTab("contribuisci", true, false);
      const main = document.getElementById("main-input");
      main.value = `${state.query.trim()} = `;
      main.focus();
    });

    document.getElementById("paradigms-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ask-p]");
      if (btn) {
        switchTab("contribuisci", true, false);
        const main = document.getElementById("main-input");
        main.value = `${btn.dataset.askP} = `;
        main.focus();
      }
    });

    // Unico input & coda domande unificata
    document.getElementById("btn-q-yes").addEventListener("click", () => confirmCurrentCard(""));
    document.getElementById("btn-submit").addEventListener("click", handleSingleInput);
    document.getElementById("main-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSingleInput();
      }
    });

    document.getElementById("btn-q-prev").addEventListener("click", () => {
      const len = buildQuestionQueue().length;
      if (!len) return;
      state.qIndex = (state.qIndex - 1 + len) % len;
      renderContribute();
    });
    document.getElementById("btn-q-next").addEventListener("click", () => {
      const len = buildQuestionQueue().length;
      if (!len) return;
      state.qIndex = (state.qIndex + 1) % len;
      renderContribute();
    });

    const shareLink = () => `${publicBaseUrl()}#domande`;
    document.getElementById("btn-copy-share-link").addEventListener("click", () => copy(shareLink(), "Link copiato!"));

    document.getElementById("local-list").addEventListener("click", (e) => {
      const del = e.target.closest("[data-del-local]");
      if (!del) return;
      const id = del.dataset.delLocal;
      state.localEntries = state.localEntries.filter((x) => x.id !== id);
      state.baseEntries = state.baseEntries.filter((x) => x.id !== id);
      state.dynamicQuestions = state.dynamicQuestions.filter((q) => q.sourceEntryId !== id);
      persistLocal();
      syncToLocalDisk({ removeEntryIds: [id] });
      renderAll();
    });

    document.getElementById("btn-dl-dict").addEventListener("click", () => {
      const payload = { meta: state.meta, voci: allEntries().map(({ _local, ...r }) => r) };
      download("dizionario.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
    });
    document.getElementById("btn-dl-md").addEventListener("click", () => {
      download("alessanese-guida-ai.md", buildAiMarkdown(), "text/markdown;charset=utf-8");
    });

    window.addEventListener("hashchange", handleHash);
  }

  function renderAll() {
    renderCounts();
    renderDictionary();
    renderGrammar();
    renderContribute();
    renderSettings();
  }

  function loadLocalBundle() {
    return new Promise((resolve, reject) => {
      if (window.__ALESSANESE_DATA__) return resolve(window.__ALESSANESE_DATA__);
      const s = document.createElement("script");
      s.src = "data/bundle.js";
      s.onload = () => (window.__ALESSANESE_DATA__ ? resolve(window.__ALESSANESE_DATA__) : reject(new Error("Bundle locale vuoto")));
      s.onerror = () => reject(new Error("Impossibile caricare data/bundle.js"));
      document.head.appendChild(s);
    });
  }

  async function loadAllData() {
    if (window.location.protocol === "file:") {
      return loadLocalBundle();
    }
    try {
      const [dictRes, gramRes, corpRes, srcRes, ipoRes] = await Promise.all([
        fetch("data/dizionario.json"),
        fetch("data/grammatica.json"),
        fetch("data/corpus.json"),
        fetch("data/fonti.json"),
        fetch("data/ipotesi.json").catch(() => null)
      ]);
      if (!dictRes.ok || !gramRes.ok || !corpRes.ok || !srcRes.ok) {
        throw new Error(`HTTP ${dictRes.status}`);
      }
      return {
        dizionario: await dictRes.json(),
        grammatica: await gramRes.json(),
        corpus: await corpRes.json(),
        fonti: await srcRes.json(),
        ipotesi: ipoRes && ipoRes.ok ? await ipoRes.json() : { ipotesi: [] }
      };
    } catch {
      return loadLocalBundle();
    }
  }

  async function init() {
    try {
      const parsedDict = JSON.parse(localStorage.getItem(STORAGE_DICT_KEY) || "[]");
      state.localEntries = Array.isArray(parsedDict)
        ? parsedDict.map(sanitizeLocalEntry).filter(Boolean).slice(0, 500)
        : [];
    } catch {
      state.localEntries = [];
    }
    try {
      const parsedDyn = JSON.parse(localStorage.getItem(STORAGE_DYN_Q_KEY) || "[]");
      state.dynamicQuestions = Array.isArray(parsedDyn)
        ? parsedDyn.map(sanitizeDynamicQuestion).filter(Boolean).slice(0, 60)
        : [];
    } catch {
      state.dynamicQuestions = [];
    }
    try {
      const parsedDone = JSON.parse(localStorage.getItem(STORAGE_DONE_Q_KEY) || "[]");
      state.doneQuestions = Array.isArray(parsedDone)
        ? parsedDone.filter((x) => typeof x === "string" && x.length <= 100).slice(0, 2000)
        : [];
    } catch {
      state.doneQuestions = [];
    }

    const [loaded, hasLocalServer] = await Promise.all([loadAllData(), detectLocalSaveServer()]);
    state.localDiskSync = hasLocalServer;
    const dictData = loaded.dizionario || {};
    state.meta = dictData.meta;
    state.baseEntries = dictData.voci || [];
    state.grammar = loaded.grammatica || null;
    state.corpus = (loaded.corpus || {}).testi || [];
    state.sources = (loaded.fonti || {}).fonti || [];
    state.baseIpotesi = (loaded.ipotesi || {}).ipotesi || [];

    if (state.localDiskSync && (state.localEntries.length || state.doneQuestions.length)) {
      syncToLocalDisk({
        upsertEntries: state.localEntries.slice(-20),
        doneQuestionIds: state.doneQuestions.slice(-200)
      });
    }

    bindEvents();
    renderAll();
    handleHash();
  }

  init().catch((err) => {
    console.error(err);
    const listEl = document.getElementById("entries-list");
    listEl.textContent = "";
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = `Errore caricamento dati: ${err && err.message ? err.message : "errore sconosciuto"}`;
    listEl.appendChild(p);
  });
})();
