(() => {
  "use strict";

  const STORAGE_DICT_KEY = "dialetto_alessanese_local_v1";
  const STORAGE_AI_KEY = "dialetto_alessanese_gemini_key_v1";
  const STORAGE_DYN_Q_KEY = "dialetto_alessanese_dynamic_q_v1";
  const STORAGE_DONE_Q_KEY = "dialetto_alessanese_done_q_v1";
  const GEMINI_MODEL = "gemini-helium";
  const GEMINI_THINKING_LEVEL = "high";

  const OPEN_QUESTIONS = [
    {
      id: "open-numeri",
      modo: "aperta",
      domanda: "Puoi confermare i numeri da 1 a 10 (e 20, 100) ad Alessano? Si dice davvero «una, doi, tre, quattru, cinque, sei, sette, ottu, nove, dieci, vinti, centu»?",
      suggerimento: "Puoi anche contarli in un vocale su WhatsApp così sentiamo la pronuncia autentica.",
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

  const state = {
    meta: null,
    baseEntries: [],
    localEntries: [],
    grammar: null,
    corpus: [],
    checklist: null,
    sources: [],
    baseIpotesi: [],
    dynamicQuestions: [],
    doneQuestions: [],
    recentConfirmed: [],
    qIndex: 0,
    query: "",
    view: "parole",
    busy: false
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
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
      // Ignora errori storage in ambienti restrittivi
    }
  }

  function upsertLocalEntry(entry) {
    const clean = {
      id: entry.id || slug(entry.alessanese),
      alessanese: String(entry.alessanese || "").trim(),
      varianti: Array.isArray(entry.varianti) ? entry.varianti : [],
      ipa: entry.ipa || "",
      categoria: entry.categoria || "Frasi e Modi di dire",
      tipo: entry.tipo || "voce",
      italiano: String(entry.italiano || "").trim(),
      esempi: Array.isArray(entry.esempi) ? entry.esempi : entry.esempio ? [{ dialetto: entry.esempio, italiano: "" }] : [],
      note: entry.note || "",
      correlate: Array.isArray(entry.correlate) ? entry.correlate : [],
      fonte: entry.fonte || "Parlante di Alessano",
      audio: entry.audio || "",
      stato: "verificato"
    };
    if (!clean.alessanese) return null;
    const idx = state.localEntries.findIndex((x) => x.id === clean.id || norm(x.alessanese) === norm(clean.alessanese));
    if (idx >= 0) state.localEntries[idx] = { ...state.localEntries[idx], ...clean };
    else state.localEntries.push(clean);
    return clean;
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function waUrl(text) {
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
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
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    toast(msg);
  }

  // ==================== DIZIONARIO & PROVERBI ====================

  function renderCounts() {
    const entries = allEntries();
    const dubbi = entries.filter((e) => e.stato !== "verificato").length;
    document.getElementById("site-meta").textContent = `Alessano (LE) · ${entries.length} parole · ${state.corpus.length} proverbi e frasi`;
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
        .map(
          (c) => `
          <details class="word-row">
            <summary>
              <div class="word-main">
                <span class="word-term">«${esc(c.alessanese)}»</span>
              </div>
              <p class="word-ex" style="font-style:normal; color:var(--ink);">${esc(c.italiano)}</p>
            </summary>
            <div class="word-details">
              ${c.audio ? `<audio class="audio-player" controls preload="none" src="${esc(c.audio)}"></audio>` : ""}
              ${c.glossa ? `<p><strong>Parola per parola:</strong> <code>${esc(c.glossa)}</code></p>` : ""}
              ${c.note ? `<p>${esc(c.note)}</p>` : ""}
            </div>
          </details>`
        )
        .join("");
      return;
    }

    const entries = allEntries().filter((e) => {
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
        const ex = e.esempi && e.esempi[0];
        const pending = e.stato !== "verificato" ? `<span class="badge-pending">da confermare</span>` : "";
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
              ${e.varianti && e.varianti.length ? `<p><strong>Forme / varianti:</strong> ${e.varianti.map(esc).join(", ")}</p>` : ""}
              ${e.ipa ? `<p><strong>Pronuncia IPA:</strong> <code>${esc(e.ipa)}</code></p>` : ""}
              ${e.note ? `<p>${esc(e.note)}</p>` : ""}
              ${e.audio ? `<audio class="audio-player" controls preload="none" src="${esc(e.audio)}"></audio>` : ""}
              <div class="word-actions">
                <button type="button" class="btn-link" data-copy-id="${esc(e.id)}">Copia link</button>
                <button type="button" class="btn-link" data-wa-id="${esc(e.id)}">Condividi su WhatsApp</button>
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
      .map((r) => `<li><strong>${esc(r.titolo)}:</strong> ${esc(r.spiegazione)}</li>`)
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
              obj.stato === "verificato"
                ? `<span class="p-ok">${esc(obj.forma)}</span>`
                : `<button type="button" class="p-ask" data-ask-p="${esc(`${p.verbo} (${pron})`)}">? chiedi</button>`
            }</div>`
          )
          .join("");
        return `<div class="paradigm-card"><h4>${esc(p.verbo)}</h4><span class="paradigm-tense">${esc(p.tempo)}</span>${rows}</div>`;
      })
      .join("");

    const verified = allEntries().filter((e) => e.stato === "verificato");
    document.getElementById("ipa-tbody").innerHTML = (state.grammar.fonetica || [])
      .map((f) => {
        const g = f.grafia.toLowerCase();
        let n = 0;
        if (g === "dd") n = verified.filter((e) => /dd/.test(norm(e.alessanese))).length;
        else if (g.startsWith("-o")) n = 4;
        else if (g.startsWith("chi-")) n = verified.filter((e) => /(^|\s)c?chi/.test(norm(e.alessanese))).length;
        else if (g.startsWith("-nn-")) n = verified.filter((e) => /nn/.test(norm(e.alessanese))).length;
        const badge = n ? ` <em>(${n} voci)</em>` : "";
        return `<tr><td><strong>${esc(f.grafia)}</strong>${badge}</td><td><code>${esc(f.ipa)}</code></td><td>${esc(f.descrizione)}<br/>${(f.esempi || []).slice(0, 6).map((x) => `<code>${esc(x)}</code>`).join(" ")}</td></tr>`;
      })
      .join("");

    document.getElementById("sources-count").textContent = String(state.sources.length);
    document.getElementById("sources-list").innerHTML = state.sources
      .map(
        (s) => `<div class="source-row">
          <strong>${esc(s.titolo)}</strong> · <span class="muted">${esc(s.autore)}</span><br/>
          ${esc(s.cosaConferma)} ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">Apri →</a>` : ""}
        </div>`
      )
      .join("");
  }

  function predictVerb(raw) {
    const out = document.getElementById("pred-verb-output");
    const v = norm(raw).replace(/[^a-z']/g, "");
    if (!v || !v.endsWith("are") || v.length < 5) {
      out.innerHTML = `<p class="muted" style="margin-top:8px;">Scrivi un verbo in <code>-are</code> (es. scasciare, spriculare, buccare).</p>`;
      return;
    }
    const stem = v.slice(0, -3);
    const endsC = stem.endsWith("c") || stem.endsWith("g");
    const endsCi = stem.endsWith("ci") || stem.endsWith("sci");
    const s2 = endsC ? `${stem}h` : endsCi ? stem.slice(0, -1) : stem;
    const s3p = endsC ? `${stem}h` : stem;
    out.innerHTML = `
      <div class="pred-cols">
        <div><strong>Presente (ipotesi)</strong><ul>
          <li>ieu <b>${esc(stem)}u</b></li><li>tie <b>${esc(s2)}i</b></li><li>iddu <b>${esc(stem)}a</b></li>
          <li>nui <b>${esc(stem)}amu</b></li><li>vui <b>${esc(stem)}ati</b></li><li>iddi <b>${esc(s3p)}ene</b></li>
        </ul></div>
        <div><strong>Passato (ipotesi)</strong><ul>
          <li>ieu <b>${esc(stem)}ai</b></li><li>tie <b>${esc(stem)}asti</b></li><li>iddu <b>${esc(stem)}ò</b></li>
          <li>nui <b>${esc(stem)}ammu</b></li><li>part. <b>${esc(stem)}atu</b></li>
        </ul></div>
      </div>`;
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
    const entryById = new Map(entries.map((e) => [e.id, e]));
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

    // 1. Nuove domande generate dinamicamente dall'ultima interazione (sempre in cima!)
    const fresh = [];
    for (const q of state.dynamicQuestions) {
      const normalized = q.modo === "conferma" ? toConfirmationQuestion(q, true) : { ...q, modo: "aperta", fresh: true };
      if (accept(normalized)) fresh.push(normalized);
    }

    // 2. Conferme/smentite dal moltiplicatore + voci da_verificare
    const confirmations = [];
    for (const it of state.baseIpotesi) {
      const q = toConfirmationQuestion(it, false);
      if (accept(q)) confirmations.push(q);
    }
    for (const e of entries) {
      if (e.stato === "verificato") continue;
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

    // 3. Domande aperte + eventuali concetti mancanti della checklist
    const open = [];
    for (const q of OPEN_QUESTIONS) {
      if (accept(q)) open.push(q);
    }
    for (const grp of state.checklist?.gruppi || []) {
      for (const it of grp.items || []) {
        const covered = it.idCollegato && entryById.has(it.idCollegato) && entryById.get(it.idCollegato).stato === "verificato";
        if (covered) continue;
        const q = {
          id: `check-${slug(it.concetto)}`,
          modo: "aperta",
          domanda: `Come si dice «${it.concetto}» ad Alessano?`,
          suggerimento: `Gruppo: ${grp.titolo}. Puoi scrivere anche più parole o un esempio.`,
          categoria: "Frasi e Modi di dire",
          concetto: it.concetto
        };
        if (accept(q)) open.push(q);
      }
    }

    // Interleave 2 conferme : 1 domanda aperta dopo le domande fresche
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
    const existingIds = new Set(state.dynamicQuestions.map((x) => x.id));
    const existingWords = new Set(allEntries().filter((e) => e.stato === "verificato").map((e) => norm(e.alessanese)));
    const added = [];
    for (const raw of newList) {
      if (!raw || !raw.domanda && !raw.alessanese) continue;
      const modo = raw.modo === "aperta" ? "aperta" : "conferma";
      const id = raw.id || `dyn-${slug(raw.alessanese || raw.domanda)}`;
      if (existingIds.has(id)) continue;
      if (modo === "conferma" && raw.alessanese && existingWords.has(norm(raw.alessanese))) continue;
      const item = modo === "conferma"
        ? {
            id,
            sourceEntryId: raw.sourceEntryId || "",
            modo: "conferma",
            alessanese: raw.alessanese,
            italiano: raw.italiano || "",
            domanda: raw.domanda || `Ad Alessano si dice «${raw.alessanese}» per dire «${raw.italiano}»?`,
            suggerimento: raw.suggerimento || raw.spiegazione || "",
            esempio: raw.esempio || "",
            puntiniCollegati: raw.puntiniCollegati || [],
            categoria: raw.categoria || "Frasi e Modi di dire",
            tipo: raw.tipo || "voce"
          }
        : {
            id,
            sourceEntryId: raw.sourceEntryId || "",
            modo: "aperta",
            domanda: raw.domanda,
            suggerimento: raw.suggerimento || "",
            categoria: raw.categoria || "Frasi e Modi di dire",
            concetto: raw.concetto || raw.italiano || ""
          };
      existingIds.add(id);
      added.push(item);
    }
    if (added.length) {
      state.dynamicQuestions = [...added, ...state.dynamicQuestions].slice(0, 60);
    }
    return added.length;
  }

  // Moltiplicatore locale istantaneo (zero chiave API): collega i puntini subito dopo ogni input
  function localMultiply(savedEntries) {
    if (!savedEntries.length) return 0;
    const generated = [];
    const verifiedNorms = new Set(allEntries().filter((e) => e.stato === "verificato").map((e) => norm(e.alessanese)));

    for (const entry of savedEntries) {
      const w = norm(entry.alessanese);
      const it = norm(entry.italiano);

      // 1. Verbo in -are -> deduci presente/passato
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

      // 2. Parentela -ma -> deduci possessivo tuo/tua -ta
      if (/^[a-z]{3,}ma$/.test(w) && !w.endsWith("ama") || /(nonna|zi|marita|muiera|fi)ma$/.test(w)) {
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

      // 3. Promuovi subito ipotesi correlate dall'archivio (fonetica o campo semantico)
      const traits = [];
      if (/dd/.test(w)) traits.push("dd");
      if (/^chi|cchi/.test(w)) traits.push("chi");
      if (/nn/.test(w)) traits.push("nn");
      if (/(sopra|sotto|su|giu|fuori|dentro|davanti|dietro|qui|la)/.test(it)) traits.push("spazio");
      if (/(pieno|vuoto|grande|piccolo|caldo|freddo|alto|basso)/.test(it)) traits.push("opposti");

      for (const ipo of state.baseIpotesi) {
        const txt = norm(`${ipo.alessanese} ${ipo.italiano} ${ipo.spiegazione || ""} ${(ipo.puntiniCollegati || []).join(" ")}`);
        const match =
          (traits.includes("spazio") && /(spazi|dietro|davanti|qui|la|susu|sutta)/.test(txt)) ||
          (traits.includes("opposti") && /(oppost|vacante|chinu)/.test(txt)) ||
          (traits.includes("dd") && /dd/.test(norm(ipo.alessanese))) ||
          (traits.includes("chi") && /chi/.test(norm(ipo.alessanese))) ||
          (traits.includes("nn") && /nn/.test(norm(ipo.alessanese)));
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
    const entries = allEntries();
    const map = new Map(entries.map((e) => [e.id, e]));
    let missing = 0;
    for (const grp of state.checklist?.gruppi || []) {
      for (const it of grp.items || []) {
        const covered = it.idCollegato && map.has(it.idCollegato) && map.get(it.idCollegato).stato === "verificato";
        if (!covered) missing += 1;
      }
    }
    document.getElementById("missing-count").textContent = String(missing);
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

  function showFeedback(text, extraButtonsHtml = "") {
    const out = document.getElementById("input-feedback");
    out.hidden = false;
    out.innerHTML = `<div>${esc(text)}</div>${extraButtonsHtml ? `<div class="feedback-actions">${extraButtonsHtml}</div>` : ""}`;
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

  function refreshKeyUi() {
    const saved = localStorage.getItem(STORAGE_AI_KEY) || "";
    const sum = document.getElementById("ai-key-summary");
    const clr = document.getElementById("btn-clear-key");
    if (saved) {
      sum.textContent = `Chiave API Gemini attiva (…${saved.slice(-4)}) · elaborazione automatica con ${GEMINI_MODEL} (${GEMINI_THINKING_LEVEL})`;
      clr.hidden = false;
    } else {
      sum.textContent = "Chiave API Gemini (facoltativa · attiva elaborazione e nuove domande automatiche con gemini-helium high)";
      clr.hidden = true;
    }
  }

  // ==================== PARSER LOCALE & INTERAZIONE UNICO INPUT ====================

  function isQuestionText(raw) {
    const t = norm(raw);
    if (raw.trim().endsWith("?")) return true;
    return /^(come si dice|come si chiama|traduci|spiega|cosa significa|cosa vuol dire|che significa|che vuol dire|qual e|quali sono)/.test(t);
  }

  function parseFreeEntries(raw) {
    const clean = raw.trim();
    if (/^(no\b|sbagliato\b|da noi\b|ad alessano\b|si dice\b)/i.test(clean) && !/[=:\n;]/.test(clean) && !/\be\b.*\b(si dice|e)\b/i.test(clean)) {
      return [];
    }
    const found = [];
    const chunks = clean.split(/[\n;]+|,(?=\s*[^,]+(?:=|:\s|si dice|significa|vuol dire))|\be\s+(?=[a-zàèéìòù']+\s+(?:si dice|=|:|[a-zàèéìòù']+$))/i);

    for (const rawChunk of chunks) {
      const c = rawChunk.trim();
      if (!c) continue;
      let m;
      // "sopra si dice susu" / "sopra di sice susu"
      if ((m = c.match(/^(.+?)\s+(?:si dice|di sice|si chiama)\s+(.+)$/i))) {
        found.push({ italiano: m[1].trim(), alessanese: m[2].trim() });
      } else if ((m = c.match(/^(.+?)\s+(?:significa|vuol dire)\s+(.+)$/i))) {
        found.push({ alessanese: m[1].trim(), italiano: m[2].trim() });
      } else if ((m = c.match(/^([^=:–—]+?)\s*(?:=|:|–|—)\s*(.+)$/))) {
        found.push({ alessanese: m[1].trim(), italiano: m[2].trim() });
      } else if (found.length > 0 && (m = c.match(/^([a-zàèéìòù']+)\s+([a-zàèéìòù']+)$/i))) {
        // Es. "... e sotto sutta" subito dopo "sopra si dice susu"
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
      : ["Non trovo corrispondenze dirette nel dizionario per questa richiesta."];
    lines.push("Inserisci una chiave Gemini nelle impostazioni qui sotto per risposte complete e traduzioni automatiche, oppure copia il prompt pronto.");
    showFeedback(
      lines.join("\n"),
      `<button type="button" class="btn-link" data-copy-ai-prompt="${esc(raw)}">Copia prompt pronto per IA</button>
       <button type="button" class="btn-link" data-open-settings="1">Imposta chiave Gemini</button>`
    );
  }

  async function callGeminiUnderlying(userText, activeCard) {
    const key = localStorage.getItem(STORAGE_AI_KEY) || "";
    if (!key) return null;

    const existingList = allEntries().map((e) => e.alessanese).join(", ");
    const cardCtx = activeCard
      ? `DOMANDA ATTUALMENTE VISIBILE ALL'UTENTE:\n- modo: ${activeCard.modo}\n- testo: ${activeCard.domanda}\n- alessanese ipotizzato: ${activeCard.alessanese || ""}\n- italiano: ${activeCard.italiano || activeCard.concetto || ""}\n`
      : "Nessuna domanda attiva.\n";

    const prompt =
      `${cardCtx}\n` +
      `INPUT DELL'UTENTE:\n«${userText}»\n\n` +
      `COMPITO (motore sottostante del dizionario di Alessano):\n` +
      `1. Capisci l'intento dell'utente: può aver confermato o corretto la domanda visibile, risposto a una domanda aperta, fornito 1 o più parole/correzioni libere, oppure chiesto una traduzione/spiegazione.\n` +
      `2. Estrai in "vociDaSalvare" TUTTE le parole o espressioni nuove/corrette fornite dall'utente (solo forme autentiche che l'utente ha confermato/fornito).\n` +
      `3. Imposta "chiudiCardCorrente": true se l'utente ha risposto/confermato/corretto la domanda visibile, false se ha scritto qualcosa di scollegato o ha fatto una domanda.\n` +
      `4. MOLTIPLICA LA CONOSCENZA: collega i puntini tra ciò che l'utente ha appena scritto e l'intero archivio (leggi fonetiche, serie chiuse, verbi, famiglia, opposti, collocazioni) e genera 3 o 4 "nuoveDomande" (mix di modo "conferma" e modo "aperta") NON presenti tra le parole già esistenti (${existingList}).\n` +
      `5. Scrivi in "risposta" un messaggio breve, chiaro e utile in italiano (se ha fatto una domanda rispondi bene usando solo forme alessanesi; se ha dato nuove parole riassumi cosa hai salvato e collegato).\n\n` +
      `Rispondi SOLO in JSON valido:\n` +
      `{"risposta":"...","chiudiCardCorrente":true,"vociDaSalvare":[{"alessanese":"...","italiano":"...","categoria":"...","tipo":"...","esempio":"...","note":"..."}],"nuoveDomande":[{"modo":"conferma","alessanese":"...","italiano":"...","domanda":"Ad Alessano si dice «...» per dire «...»?","suggerimento":"...","esempio":"...","puntiniCollegati":["...","..."],"categoria":"...","tipo":"..."}]}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildAiMarkdown() }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: GEMINI_THINKING_LEVEL }
          }
        })
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
    const txt = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "{}";
    return JSON.parse(txt);
  }

  async function maybeBackgroundMultiply() {
    const key = localStorage.getItem(STORAGE_AI_KEY) || "";
    if (!key || state.recentConfirmed.length < 3 || state.busy) return;
    const batch = state.recentConfirmed.splice(0, 3);
    try {
      const summary = batch.map((e) => `${e.alessanese} = ${e.italiano}`).join("; ");
      const parsed = await callGeminiUnderlying(`Ho appena confermato queste parole: ${summary}. Genera nuove domande collegate.`, null);
      if (parsed?.nuoveDomande?.length) {
        const added = pushDynamicQuestions(parsed.nuoveDomande);
        if (added) {
          persistLocal();
          renderContribute();
          toast(`Elaborate ${added} nuove domande collegate!`);
        }
      }
    } catch {
      // Silenzioso: non interrompe mai il flusso
    }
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

    state.doneQuestions.push(q.id);
    const addedQ = entry ? localMultiply([entry]) : 0;
    if (entry) state.recentConfirmed.push(entry);
    persistLocal();

    state.qIndex = 0;
    renderAll();
    const suffix = addedQ ? ` · +${addedQ} nuove domande` : "";
    toast(wasFixed ? `Salvata forma vera «${finalWord}»${suffix}` : `Confermata «${finalWord}»${suffix}`);
    maybeBackgroundMultiply();
  }

  async function handleSingleInput() {
    const input = document.getElementById("main-input");
    const raw = input.value.trim();
    if (!raw || state.busy) return;

    const queue = buildQuestionQueue();
    const activeCard = queue.length ? queue[state.qIndex] : null;
    const key = localStorage.getItem(STORAGE_AI_KEY) || "";

    // Se la chiave Gemini è presente, lascia elaborare l'intero input al motore sottostante Gemini Helium
    if (key) {
      state.busy = true;
      const btn = document.getElementById("btn-submit");
      btn.disabled = true;
      btn.textContent = "Elaboro…";
      try {
        const parsed = await callGeminiUnderlying(raw, activeCard);
        const saved = [];
        for (const v of parsed?.vociDaSalvare || []) {
          const s = upsertLocalEntry(v);
          if (s) saved.push(s);
        }
        if (parsed?.chiudiCardCorrente && activeCard) {
          state.doneQuestions.push(activeCard.id);
        }
        const addedFromAi = pushDynamicQuestions(parsed?.nuoveDomande || []);
        const addedLocal = addedFromAi ? 0 : localMultiply(saved);
        persistLocal();
        input.value = "";
        state.qIndex = 0;
        renderAll();
        const extraNote = addedFromAi + addedLocal > 0 ? `\n(+${addedFromAi + addedLocal} nuove domande generate dai collegamenti)` : "";
        showFeedback(`${parsed?.risposta || "Salvato e collegato nell'archivio."}${extraNote}`);
        return;
      } catch (err) {
        showFeedback(`Errore Gemini (${err.message}) — salvo comunque in locale.`);
      } finally {
        state.busy = false;
        btn.disabled = false;
        btn.textContent = "Invia";
      }
    }

    // Modalità locale (senza chiave API): smart intent + parser + moltiplicatore locale
    if (isQuestionText(raw)) {
      localAnswerQuestion(raw);
      return;
    }

    const pairs = parseFreeEntries(raw);
    if (pairs.length) {
      const saved = pairs.map((p) => upsertLocalEntry(p)).filter(Boolean);
      const addedQ = localMultiply(saved);
      persistLocal();
      input.value = "";
      if (addedQ) state.qIndex = 0;
      renderAll();
      const names = saved.map((s) => `«${s.alessanese}»`).join(", ");
      const savedTxt = saved.length === 1 ? `Salvata 1 voce (${names}).` : `Salvate ${saved.length} voci (${names}).`;
      const addedTxt = addedQ === 1 ? " Creata 1 nuova domanda collegata." : addedQ > 1 ? ` Create ${addedQ} nuove domande collegate.` : "";
      showFeedback(
        `${savedTxt}${addedTxt}`,
        `<button type="button" class="btn-link" data-copy-mult-prompt="${esc(raw)}">Copia prompt per moltiplicare con IA</button>`
      );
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
      state.doneQuestions.push(activeCard.id);
      const addedQ = saved ? localMultiply([saved]) : 0;
      persistLocal();
      input.value = "";
      state.qIndex = 0;
      renderAll();
      const addedTxt = addedQ === 1 ? " Creata 1 nuova domanda collegata." : addedQ > 1 ? ` Create ${addedQ} nuove domande collegate.` : "";
      showFeedback(
        `Risposta salvata nel dizionario!${addedTxt}`,
        `<button type="button" class="btn-link" data-copy-mult-prompt="${esc(`${activeCard.domanda} -> ${raw}`)}">Copia prompt per approfondire con IA</button>`
      );
      return;
    }

    const saved = upsertLocalEntry({ alessanese: raw, italiano: "(contributo da completare)", note: "Nota inserita dall'utente" });
    if (saved) localMultiply([saved]);
    persistLocal();
    input.value = "";
    renderAll();
    toast("Contributo salvato!");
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

  function handleHash() {
    const h = window.location.hash;
    if (h === "#domande" || h === "#chiedi-alla-nonna") {
      switchTab("contribuisci", false, true);
    } else if (h === "#contribuisci" || h === "#ia") {
      switchTab("contribuisci", false, false);
    } else if (h === "#grammatica") {
      switchTab("grammatica", false, false);
    } else if (h.startsWith("#voce-")) {
      switchTab("dizionario", false, false);
      setTimeout(() => {
        const el = document.getElementById(h.slice(1));
        if (el) {
          el.open = true;
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 80);
    }
  }

  // ==================== EVENTS ====================

  function bindEvents() {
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
      const cp = e.target.closest("[data-copy-id]");
      if (cp) return copy(`${publicBaseUrl()}#voce-${cp.dataset.copyId}`, "Link copiato!");
      const wa = e.target.closest("[data-wa-id]");
      if (wa) {
        const item = allEntries().find((x) => x.id === wa.dataset.waId);
        if (item) window.open(waUrl(`Dialetto di Alessano — *${item.alessanese}*: ${item.italiano}`), "_blank", "noopener");
      }
    });

    document.getElementById("btn-empty-add").addEventListener("click", () => {
      switchTab("contribuisci", true, false);
      const main = document.getElementById("main-input");
      main.value = `${state.query.trim()} = `;
      main.focus();
    });

    document.getElementById("btn-empty-wa").addEventListener("click", () => {
      window.open(waUrl(`Come si dice «${state.query.trim()}» ad Alessano? Puoi rispondere anche con un vocale!`), "_blank", "noopener");
    });

    document.getElementById("paradigms-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ask-p]");
      if (btn) window.open(waUrl(`Dialetto di Alessano — come si dice: ${btn.dataset.askP}?`), "_blank", "noopener");
    });

    document.getElementById("btn-predict-verb").addEventListener("click", () => {
      predictVerb(document.getElementById("pred-verb-input").value);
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

    document.getElementById("btn-wa-reply").addEventListener("click", () => {
      const queue = buildQuestionQueue();
      const q = queue[state.qIndex];
      const typed = document.getElementById("main-input").value.trim();
      const promptLine = q ? `«${q.domanda}»` : "Dialetto di Alessano";
      const tail = typed ? `\n\nRisposta: ${typed}` : "\n\n(Rispondi pure con un vocale!)";
      window.open(waUrl(`Dialetto di Alessano:\n${promptLine}${tail}`), "_blank", "noopener");
    });

    const shareLink = () => `${publicBaseUrl()}#domande`;
    document.getElementById("btn-copy-share-link").addEventListener("click", () => copy(shareLink(), "Link copiato!"));
    document.getElementById("btn-wa-invite").addEventListener("click", () => {
      window.open(
        waUrl(`Ciao! Apri questo link per aiutarci a salvare il dialetto di Alessano: sono domande veloci e puoi rispondere anche con un vocale!\n${shareLink()}`),
        "_blank",
        "noopener"
      );
    });
    document.getElementById("btn-wa-batch").addEventListener("click", () => {
      const batch = buildQuestionQueue().slice(state.qIndex, state.qIndex + 5);
      if (!batch.length) return toast("Nessuna domanda in coda.");
      const lines = batch.map((q, i) => `${i + 1}) ${q.domanda}`).join("\n");
      window.open(waUrl(`Ciao! Ci aiuti con queste 5 domande sul dialetto di Alessano? Rispondi pure con un vocale:\n${lines}`), "_blank", "noopener");
    });

    document.getElementById("input-feedback").addEventListener("click", (e) => {
      const cpAi = e.target.closest("[data-copy-ai-prompt]");
      if (cpAi) {
        return copy(`${buildAiMarkdown()}\n\n---\nRICHIESTA:\n${cpAi.dataset.copyAiPrompt}`, "Prompt copiato!");
      }
      const cpMult = e.target.closest("[data-copy-mult-prompt]");
      if (cpMult) {
        return copy(
          `${buildAiMarkdown()}\n\n---\nNuove informazioni: «${cpMult.dataset.copyMultPrompt}».\nCollega i puntini e genera 20 nuove domande (conferme o domande aperte) per il dialetto di Alessano.`,
          "Prompt copiato!"
        );
      }
      if (e.target.closest("[data-open-settings]")) {
        const det = document.getElementById("block-settings");
        det.open = true;
        document.getElementById("ai-key-input").focus();
      }
    });

    // Impostazioni & Backup
    document.getElementById("btn-save-key").addEventListener("click", () => {
      const v = document.getElementById("ai-key-input").value.trim();
      if (!v) return toast("Inserisci una chiave valida.");
      localStorage.setItem(STORAGE_AI_KEY, v);
      document.getElementById("ai-key-input").value = "";
      refreshKeyUi();
      toast("Chiave Gemini attiva!");
    });
    document.getElementById("btn-clear-key").addEventListener("click", () => {
      localStorage.removeItem(STORAGE_AI_KEY);
      refreshKeyUi();
      toast("Chiave rimossa.");
    });

    document.getElementById("local-list").addEventListener("click", (e) => {
      const del = e.target.closest("[data-del-local]");
      if (!del) return;
      const id = del.dataset.delLocal;
      state.localEntries = state.localEntries.filter((x) => x.id !== id);
      state.dynamicQuestions = state.dynamicQuestions.filter((q) => q.sourceEntryId !== id);
      persistLocal();
      renderAll();
    });

    document.getElementById("btn-dl-dict").addEventListener("click", () => {
      const payload = { meta: state.meta, voci: allEntries().map(({ _local, ...r }) => r) };
      download("dizionario.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
    });
    document.getElementById("btn-dl-md").addEventListener("click", () => {
      download("alessanese-guida-ai.md", buildAiMarkdown(), "text/markdown;charset=utf-8");
    });
    document.getElementById("btn-dl-json").addEventListener("click", () => {
      const capsule = {
        schema: "alessanese-capsule/v2",
        dizionario: allEntries().map(({ _local, ...r }) => r),
        grammatica: state.grammar,
        corpus: state.corpus,
        fonti: state.sources
      };
      download("alessanese-completo.json", JSON.stringify(capsule, null, 2), "application/json;charset=utf-8");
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
      const [dictRes, gramRes, corpRes, checkRes, srcRes, ipoRes] = await Promise.all([
        fetch("data/dizionario.json"),
        fetch("data/grammatica.json"),
        fetch("data/corpus.json"),
        fetch("data/checklist-raccolta.json"),
        fetch("data/fonti.json"),
        fetch("data/ipotesi.json").catch(() => null)
      ]);
      if (!dictRes.ok) throw new Error(`HTTP ${dictRes.status}`);
      return {
        dizionario: await dictRes.json(),
        grammatica: await gramRes.json(),
        corpus: await corpRes.json(),
        checklist: await checkRes.json(),
        fonti: await srcRes.json(),
        ipotesi: ipoRes && ipoRes.ok ? await ipoRes.json() : { ipotesi: [] }
      };
    } catch {
      return loadLocalBundle();
    }
  }

  async function init() {
    try {
      state.localEntries = JSON.parse(localStorage.getItem(STORAGE_DICT_KEY) || "[]");
      if (!Array.isArray(state.localEntries)) state.localEntries = [];
    } catch {
      state.localEntries = [];
    }
    try {
      state.dynamicQuestions = JSON.parse(localStorage.getItem(STORAGE_DYN_Q_KEY) || "[]");
      if (!Array.isArray(state.dynamicQuestions)) state.dynamicQuestions = [];
    } catch {
      state.dynamicQuestions = [];
    }
    try {
      state.doneQuestions = JSON.parse(localStorage.getItem(STORAGE_DONE_Q_KEY) || "[]");
      if (!Array.isArray(state.doneQuestions)) state.doneQuestions = [];
    } catch {
      state.doneQuestions = [];
    }

    const loaded = await loadAllData();
    const dictData = loaded.dizionario || {};
    state.meta = dictData.meta;
    state.baseEntries = dictData.voci || [];
    state.grammar = loaded.grammatica || null;
    state.corpus = (loaded.corpus || {}).testi || [];
    state.checklist = loaded.checklist || null;
    state.sources = (loaded.fonti || {}).fonti || [];
    state.baseIpotesi = (loaded.ipotesi || {}).ipotesi || [];

    bindEvents();
    refreshKeyUi();
    renderAll();
    predictVerb("scasciare");
    handleHash();
  }

  init().catch((err) => {
    console.error(err);
    document.getElementById("entries-list").innerHTML = `<p class="muted">Errore caricamento dati: ${esc(err.message)}</p>`;
  });
})();
