(() => {
  "use strict";

  const STORAGE_DICT_KEY = "dialetto_alessanese_local_v1";
  const STORAGE_CORPUS_KEY = "dialetto_alessanese_corpus_v1";
  const STORAGE_AI_KEY = "dialetto_alessanese_gemini_key_v1";
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

  const NONNA_QUESTIONS = [
    {
      id: "q-numeri",
      categoria: "Numeri",
      domanda: "Nonna, come si conta da 1 a 10 (e 20, 100) nel dialetto stretto di Alessano?",
      suggerimento: "Puoi contarli direttamente in un messaggio vocale su WhatsApp!",
      prefillIt: "numeri da 1 a 10",
      prefillCat: "Corpo e Numeri",
      prefillTipo: "numerale"
    },
    {
      id: "q-giorni-mesi",
      categoria: "Giorni e Stagioni",
      domanda: "Abbiamo già «lunadia», «sabbutu» e «duminaca». Come si dicono martedì, mercoledì, giovedì, venerdì e le stagioni?",
      suggerimento: "Anche solo i 4 giorni che mancano o le 4 stagioni!",
      prefillIt: "giorni della settimana / stagioni",
      prefillCat: "Tempo",
      prefillTipo: "sostantivo"
    },
    {
      id: "q-toponimi",
      categoria: "Nomi dei paesi",
      domanda: "Come si pronunciano davvero ad Alessano: Montesardo, Tricase, Corsano, Marina Serra e Novaglie?",
      suggerimento: "Ipotesi da confermare: Muntasardu, Cicase, Cursanu, a Serra, Nuvaie.",
      prefillIt: "toponimi del Capo di Leuca",
      prefillCat: "Persone e Luoghi",
      prefillTipo: "toponimo"
    },
    {
      id: "q-conferme-verbi",
      categoria: "Conferme verbi",
      domanda: "Si dice «vui» o «ui» per «voi»? E come si dice «tu sei, noi siamo, loro sono» e «ieri hanno mangiato»?",
      suggerimento: "Sappiamo già «ieu su», «iddu ete» e «manciai, manciasti, manciò, manciammu».",
      prefillIt: "voi / verbo essere / passato remoto",
      prefillCat: "Verbi",
      prefillTipo: "verbo"
    },
    {
      id: "q-scire-passato",
      categoria: "Verbi al passato",
      domanda: "Sappiamo già «ieri su sciutu alla cisura». Come si dice «ieri è andato», «siamo andati» e «sono andati»?",
      suggerimento: "Dille come le diresti parlando in famiglia.",
      prefillIt: "è andato / siamo andati / sono andati",
      prefillCat: "Verbi",
      prefillTipo: "verbo"
    },
    {
      id: "q-aggettivi",
      categoria: "Aggettivi",
      domanda: "Abbiamo già «beddu, bonu, ranne, piccinnu, novu, vecchia». Come si dicono «brutto, cattivo, giovane»?",
      suggerimento: "Anche dentro una frasetta corta.",
      prefillIt: "brutto / cattivo / giovane",
      prefillCat: "Frasi e Modi di dire",
      prefillTipo: "aggettivo"
    },
    {
      id: "q-viso-cielo",
      categoria: "Corpo e Cielo",
      domanda: "Come si dicono «occhi, naso, orecchie» e «luna, stelle, cielo, acqua, mare» ad Alessano?",
      suggerimento: "Abbiamo già capu, mucca, mani, pedi, core, spadda e sule, terra, petra, focu.",
      prefillIt: "occhi / naso / luna / stelle / mare",
      prefillCat: "Corpo e Numeri",
      prefillTipo: "sostantivo"
    },
    {
      id: "q-oggetti-vecchi",
      categoria: "Memoria viva",
      domanda: "Oltre a «tiraturu» (cassetto) e «banca» (tavola), quali parole antiche di casa o campagna ricordi?",
      suggerimento: "Attrezzi, pentole, vestiti, giochi di una volta.",
      prefillIt: "parola tradizionale di Alessano",
      prefillCat: "Cucina e Casa",
      prefillTipo: "sostantivo"
    },
    {
      id: "q-racconto",
      categoria: "Racconto vocale",
      domanda: "Raccontami in 30 secondi con un vocale un altro proverbio o com'era una domenica ad Alessano da giovane!",
      suggerimento: "La tua voce conserva pronuncia e cadenza meglio di qualunque pagina scritta.",
      prefillIt: "proverbio o racconto",
      prefillCat: "Frasi e Modi di dire",
      prefillTipo: "proverbio"
    }
  ];

  const state = {
    meta: null,
    baseEntries: [],
    localEntries: [],
    grammar: null,
    corpusMeta: null,
    baseCorpus: [],
    localCorpus: [],
    checklist: null,
    sources: [],
    query: "",
    dir: "all",
    onlyPending: false,
    category: "Tutte",
    letter: "ALL",
    mapFilter: "missing",
    nonnaIndex: 0,
    nonnaView: "single",
    activeSub: "nonna",
    aiMode: "translate"
  };

  // ==================== UTILS ====================

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalize(str) {
    return String(str ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[’']/g, "'")
      .trim();
  }

  function slugify(str) {
    return normalize(str).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || `voce-${Date.now()}`;
  }

  function firstLetter(word) {
    const clean = normalize(word).replace(/^[^a-z]+/, "");
    return clean ? clean[0].toUpperCase() : "#";
  }

  function allEntries() {
    const map = new Map();
    for (const item of state.baseEntries) map.set(item.id, { ...item, _local: false });
    for (const item of state.localEntries) map.set(item.id, { ...item, _local: true });
    return Array.from(map.values()).sort((a, b) =>
      normalize(a.alessanese).localeCompare(normalize(b.alessanese), "it")
    );
  }

  function allCorpus() {
    const map = new Map();
    for (const item of state.baseCorpus) map.set(item.id, { ...item, _local: false });
    for (const item of state.localCorpus) map.set(item.id, { ...item, _local: true });
    return Array.from(map.values());
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function loadStorage(key, fallback = []) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveStorage(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  function buildWhatsAppUrl(text) {
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast(successMsg);
    }
  }

  // ==================== CHECKLIST ====================

  function isChecklistItemCovered(item, entryMap, entries) {
    if (item.idCollegato && entryMap.has(item.idCollegato)) {
      const e = entryMap.get(item.idCollegato);
      return e.stato === "verificato" ? e : null;
    }
    if (item.idCollegato) return null;
    const tokens = normalize(item.concetto)
      .split(/[\/,()]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    for (const e of entries) {
      if (e.stato !== "verificato") continue;
      const glosses = normalize(e.italiano)
        .split(/[,;\/()]+/)
        .map((g) => g.trim())
        .filter(Boolean);
      if (tokens.some((tok) => glosses.includes(tok))) return e;
    }
    return null;
  }

  function computeChecklistStats() {
    if (!state.checklist) return { done: 0, total: 0, pct: 0 };
    const entries = allEntries();
    const map = new Map(entries.map((e) => [e.id, e]));
    let total = 0;
    let done = 0;
    for (const grp of state.checklist.gruppi || []) {
      for (const item of grp.items || []) {
        total++;
        if (isChecklistItemCovered(item, map, entries)) done++;
      }
    }
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  // ==================== DIZIONARIO ====================

  function matchesQuery(entry, normQ) {
    if (!normQ) return true;
    const dialFields = [
      entry.alessanese,
      ...(entry.varianti || []),
      entry.ipa || "",
      ...(entry.esempi || []).map((e) => e.dialetto)
    ].map(normalize);

    const itFields = [
      entry.italiano,
      entry.note,
      entry.categoria,
      ...(entry.esempi || []).map((e) => e.italiano)
    ].map(normalize);

    if (state.dir === "alessanese") return dialFields.some((f) => f.includes(normQ));
    if (state.dir === "italiano") return itFields.some((f) => f.includes(normQ));
    return [...dialFields, ...itFields].some((f) => f.includes(normQ));
  }

  function getFilteredEntries() {
    const normQ = normalize(state.query);
    return allEntries().filter((entry) => {
      if (state.onlyPending && entry.stato === "verificato") return false;
      if (state.category !== "Tutte" && entry.categoria !== state.category) return false;
      if (state.letter !== "ALL" && firstLetter(entry.alessanese) !== state.letter) return false;
      return matchesQuery(entry, normQ);
    });
  }

  function hasActiveFilters() {
    return (
      state.query.trim() !== "" ||
      state.dir !== "all" ||
      state.onlyPending ||
      state.category !== "Tutte" ||
      state.letter !== "ALL"
    );
  }

  function renderHeaderMeta() {
    const entries = allEntries();
    const pending = entries.filter((e) => e.stato !== "verificato").length;
    const corpusCount = allCorpus().length;
    const cov = computeChecklistStats();

    document.getElementById("site-meta").textContent =
      `Alessano (LE) · ${entries.length} voci · ${corpusCount} testi · ${cov.pct}% mappa base`;
    document.getElementById("pending-count").textContent = String(pending);
    document.getElementById("subtab-map-pct").textContent = `${cov.pct}%`;

    const totalLocal = state.localEntries.length + state.localCorpus.length;
    document.getElementById("local-count").textContent = String(totalLocal);
    document.getElementById("local-banner").hidden = totalLocal === 0;
  }

  function renderCategorySelect() {
    const entries = allEntries();
    const counts = new Map();
    for (const e of entries) counts.set(e.categoria, (counts.get(e.categoria) || 0) + 1);
    const cats = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b, "it"));
    const select = document.getElementById("category-select");
    select.innerHTML =
      `<option value="Tutte">Tutte (${entries.length})</option>` +
      cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)} (${counts.get(c)})</option>`).join("");
    select.value = state.category;
  }

  function renderAlphaBar() {
    const lettersPresent = new Set(allEntries().map((e) => firstLetter(e.alessanese)));
    const allBtn = `<button type="button" class="alpha-btn ${state.letter === "ALL" ? "is-active" : ""}" data-letter="ALL">Tutte</button>`;
    const btns = ALPHABET.map((ch) => {
      const present = lettersPresent.has(ch);
      const active = state.letter === ch ? "is-active" : "";
      return `<button type="button" class="alpha-btn ${active}" data-letter="${ch}" ${present ? "" : "disabled"}>${ch}</button>`;
    }).join("");
    document.getElementById("alpha-bar").innerHTML = allBtn + btns;
  }

  function buildEntryCardHtml(entry, isPreview = false) {
    const variantsHtml =
      entry.varianti && entry.varianti.length
        ? `<p class="entry-variants">${entry.varianti.map(escapeHtml).join(" · ")}</p>`
        : "";

    let badgeHtml = "";
    if (entry._local) {
      badgeHtml = `<span class="status-badge status-badge--local">Locale</span>`;
    } else if (entry.stato !== "verificato") {
      badgeHtml = `<span class="status-badge status-badge--pending">Da confermare</span>`;
    }

    const examplesHtml =
      entry.esempi && entry.esempi.length
        ? `<div class="entry-examples">
            ${entry.esempi
              .map(
                (ex) => `<p class="example-item">
                  <span class="example-dial">«${escapeHtml(ex.dialetto)}»</span>
                  ${ex.italiano ? `<span class="example-it">${escapeHtml(ex.italiano)}</span>` : ""}
                </p>`
              )
              .join("")}
          </div>`
        : "";

    const audioHtml = entry.audio
      ? `<audio class="audio-player" controls preload="none" src="${escapeHtml(entry.audio)}"></audio>`
      : "";

    const noteHtml = entry.note ? `<p class="entry-note">${escapeHtml(entry.note)}</p>` : "";

    const relatedHtml =
      !isPreview && entry.correlate && entry.correlate.length
        ? `<div class="related-chips">
            ${entry.correlate
              .slice(0, 4)
              .map((rel) => `<button type="button" class="related-chip" data-related="${escapeHtml(rel)}">${escapeHtml(rel)}</button>`)
              .join("")}
          </div>`
        : "<div></div>";

    const actionsHtml = !isPreview
      ? `<div class="entry-actions">
          <button type="button" class="icon-btn" data-copy-id="${escapeHtml(entry.id)}">Link</button>
          <button type="button" class="icon-btn" data-wa-id="${escapeHtml(entry.id)}">WhatsApp</button>
        </div>`
      : "";

    return `
      <article class="entry-card" ${!isPreview ? `id="voce-${escapeHtml(entry.id)}"` : ""}>
        <div class="entry-top">
          <div>
            <div class="entry-head-line">
              <h3 class="entry-word">${escapeHtml(entry.alessanese || "Nuova parola")}</h3>
              ${entry.ipa ? `<span class="ipa-chip">${escapeHtml(entry.ipa)}</span>` : ""}
            </div>
            ${variantsHtml}
          </div>
          ${badgeHtml}
        </div>
        <div class="entry-meta-line">${escapeHtml(entry.categoria || "")}${entry.tipo ? ` · ${escapeHtml(entry.tipo)}` : ""}</div>
        <p class="entry-translation">${escapeHtml(entry.italiano || "Traduzione…")}</p>
        ${audioHtml}
        ${examplesHtml}
        ${noteHtml}
        ${!isPreview ? `<div class="entry-footer">${relatedHtml}${actionsHtml}</div>` : ""}
      </article>
    `;
  }

  function renderEntries() {
    const filtered = getFilteredEntries();
    const total = allEntries().length;
    const grid = document.getElementById("entries-grid");
    const empty = document.getElementById("empty-state");
    document.getElementById("btn-reset-filters").hidden = !hasActiveFilters();

    document.getElementById("results-count").textContent =
      filtered.length === total
        ? `${total} voci`
        : `${filtered.length} di ${total} voci`;

    if (!filtered.length) {
      grid.innerHTML = "";
      empty.hidden = false;
      const q = state.query.trim();
      document.getElementById("empty-state-text").textContent = q
        ? `«${q}» non è ancora nel dizionario.`
        : "Nessuna voce corrisponde ai filtri.";
      return;
    }

    empty.hidden = true;
    grid.innerHTML = filtered.map((e) => buildEntryCardHtml(e, false)).join("");
  }

  // ==================== GRAMMATICA & LIVE PATTERN COUNTS ====================

  function computeLivePatternEvidence(row, verifiedEntries) {
    const g = row.grafia.toLowerCase();
    let matches = [];
    if (g === "dd") {
      matches = verifiedEntries.filter((e) => /dd/.test(normalize(e.alessanese)));
    } else if (g.startsWith("-o")) {
      matches = verifiedEntries.filter((e) => ["vo", "sto", "dare", "manciare"].includes(e.id));
    } else if (g.startsWith("chi-")) {
      matches = verifiedEntries.filter((e) => /(^|\s)c?chi/.test(normalize(e.alessanese)));
    } else if (g.startsWith("-nn-")) {
      matches = verifiedEntries.filter((e) => /nn/.test(normalize(e.alessanese)));
    } else if (g.startsWith("j / i")) {
      matches = verifiedEntries.filter((e) => ["voju", "oiu", "foje-reste", "muierama", "fia", "fima", "piare"].includes(e.id));
    } else if (g.startsWith("ie ")) {
      matches = verifiedEntries.filter((e) => ["mieru", "ientu", "petra", "terra", "pedi", "focu", "core", "novu", "omu", "notte", "bonu", "fore", "scola", "tronu"].includes(e.id));
    } else if (g.startsWith("l + cons")) {
      matches = verifiedEntries.filter((e) => ["furmine", "sordi", "covutu", "l-otru-giurnu", "mutu"].includes(e.id));
    } else if (g.startsWith("r + t")) {
      matches = verifiedEntries.filter((e) => ["sirma", "sorma", "mucca"].includes(e.id));
    }
    return matches.length;
  }

  function renderGrammar() {
    if (!state.grammar) return;
    const verified = allEntries().filter((e) => e.stato === "verificato");

    document.getElementById("ipa-tbody").innerHTML = (state.grammar.fonetica || [])
      .map((row) => {
        const count = computeLivePatternEvidence(row, verified);
        const countPill = count > 0 ? `<span class="count-pill">${count} voci</span>` : "";
        return `
          <tr>
            <td><strong>${escapeHtml(row.grafia)}</strong></td>
            <td><span class="ipa-chip">${escapeHtml(row.ipa)}</span></td>
            <td>${escapeHtml(row.descrizione)}</td>
            <td>${countPill}${(row.esempi || []).slice(0, 6).map((e) => `<code>${escapeHtml(e)}</code>`).join(" ")}</td>
          </tr>`;
      })
      .join("");

    document.getElementById("syntax-grid").innerHTML = (state.grammar.regoleSintassi || [])
      .map(
        (r) => `
        <article class="syntax-card">
          <h3>${escapeHtml(r.titolo)}</h3>
          <p>${escapeHtml(r.spiegazione)}</p>
          <ul class="example-list">
            ${(r.esempi || [])
              .map((ex) => `<li><strong>${escapeHtml(ex.dialetto)}</strong> · <em>${escapeHtml(ex.italiano)}</em></li>`)
              .join("")}
          </ul>
        </article>`
      )
      .join("");

    const paradigms = state.grammar.paradigmi || [];
    document.getElementById("paradigms-count").textContent = String(paradigms.length);
    document.getElementById("paradigms-grid").innerHTML = paradigms
      .map((p) => {
        const rows = Object.entries(p.forme || {})
          .map(([pron, obj]) => {
            const val =
              obj.stato === "verificato"
                ? `<span class="paradigm-val--ok">${escapeHtml(obj.forma)}</span>`
                : `<button type="button" class="paradigm-val--missing" data-ask-paradigm="${escapeHtml(`${p.verbo} (${p.tempo} · ${pron})`)}">? chiedi</button>`;
            return `<div class="paradigm-row"><span class="paradigm-pron">${escapeHtml(pron)}</span>${val}</div>`;
          })
          .join("");
        return `
          <article class="paradigm-card">
            <h4>${escapeHtml(p.verbo)}</h4>
            <span class="paradigm-tense">${escapeHtml(p.tempo)}</span>
            <div class="paradigm-rows">${rows}</div>
          </article>`;
      })
      .join("");

    document.getElementById("timeline-container").innerHTML = (state.grammar.lineaTempo || [])
      .map(
        (s) => `
        <div class="timeline-step ${s.presente ? "timeline-step--now" : ""}">
          <span class="tl-word">${escapeHtml(s.alessanese)}</span>
          <span class="tl-it">${escapeHtml(s.italiano)}</span>
        </div>`
      )
      .join("");

    document.getElementById("family-tbody").innerHTML = (state.grammar.famiglia || [])
      .map(
        (f) => `
        <tr>
          <td>${escapeHtml(f.italiano)}</td>
          <td><strong>${escapeHtml(f.mio)}</strong></td>
          <td><strong>${escapeHtml(f.tuo)}</strong></td>
          <td>${escapeHtml(f.note || "")}</td>
        </tr>`
      )
      .join("");
  }

  function predictRegularVerb(raw) {
    const out = document.getElementById("pred-verb-output");
    const verb = normalize(raw).replace(/[^a-z']/g, "");
    if (!verb || !verb.endsWith("are") || verb.length < 5) {
      out.innerHTML = `<p class="tiny-note">Inserisci un verbo alessanese in <code>-are</code> (es. <em>scasciare, spriculare, buccare, ssettare</em>).</p>`;
      return;
    }

    const stem = verb.slice(0, -3);
    const endsC = stem.endsWith("c") || stem.endsWith("g");
    const endsCi = stem.endsWith("ci") || stem.endsWith("sci");
    const stem2 = endsC ? `${stem}h` : endsCi ? stem.slice(0, -1) : stem;
    const stem3pl = endsC ? `${stem}h` : stem;

    const pres = [
      `ieu <strong>${escapeHtml(stem)}u</strong>`,
      `tie <strong>${escapeHtml(stem2)}i</strong>`,
      `iddu/idda <strong>${escapeHtml(stem)}a</strong>`,
      `nui <strong>${escapeHtml(stem)}amu</strong>`,
      `vui(?) <strong>${escapeHtml(stem)}ati</strong>`,
      `iddi <strong>${escapeHtml(stem3pl)}ene</strong>`
    ];
    const past = [
      `ieu <strong>${escapeHtml(stem)}ai</strong>`,
      `tie <strong>${escapeHtml(stem)}asti</strong>`,
      `iddu/idda <strong>${escapeHtml(stem)}ò</strong>`,
      `nui <strong>${escapeHtml(stem)}ammu</strong>`,
      `participio <strong>${escapeHtml(stem)}atu</strong>`
    ];

    out.innerHTML = `
      <div class="pred-grid">
        <div class="pred-col">
          <h5>Presente (ipotesi da pattern)</h5>
          <ul>${pres.map((x) => `<li>${x}</li>`).join("")}</ul>
        </div>
        <div class="pred-col">
          <h5>Passato remoto (ipotesi da pattern)</h5>
          <ul>${past.map((x) => `<li>${x}</li>`).join("")}</ul>
        </div>
      </div>
      <p class="tiny-note" style="margin-top:8px;">
        Ipotesi generata dai pattern di <em>cuntare, faticare, manciare</em> — da confermare con un parlante nativo.
      </p>`;
  }

  // ==================== TESTI & FONTI ====================

  function renderCorpusAndSources() {
    document.getElementById("corpus-grid").innerHTML = allCorpus()
      .map(
        (t) => `
        <article class="corpus-card">
          <div>
            <h3>${escapeHtml(t.titolo)}</h3>
            <p class="corpus-context">${escapeHtml(t.contesto || "")}</p>
          </div>
          <div class="corpus-quote-block">
            <p class="corpus-dial">«${escapeHtml(t.alessanese)}»</p>
            <p class="corpus-it">${escapeHtml(t.italiano)}</p>
          </div>
          ${t.audio ? `<audio class="audio-player" controls preload="none" src="${escapeHtml(t.audio)}"></audio>` : ""}
          ${
            t.glossa || t.note
              ? `<details class="gloss-details">
                  <summary>Glossa e note linguistiche</summary>
                  <div class="gloss-body">
                    ${t.glossa ? `<div class="corpus-gloss">${escapeHtml(t.glossa)}</div>` : ""}
                    ${t.note ? `<p class="entry-note">${escapeHtml(t.note)}</p>` : ""}
                  </div>
                </details>`
              : ""
          }
        </article>`
      )
      .join("");

    document.getElementById("sources-grid").innerHTML = (state.sources || [])
      .map(
        (s) => `
        <article class="source-card">
          <span class="tag-pill" style="align-self:flex-start;">${escapeHtml(s.tipo)}</span>
          <h4>${escapeHtml(s.titolo)}</h4>
          <p class="source-author">${escapeHtml(s.autore)}</p>
          <p class="source-confirm">${escapeHtml(s.cosaConferma)}</p>
          ${s.url ? `<a class="source-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener">Apri fonte →</a>` : ""}
        </article>`
      )
      .join("");
  }

  // ==================== MAPPA, NONNA & ANALISI ====================

  function renderChecklist() {
    if (!state.checklist) return;
    const entries = allEntries();
    const map = new Map(entries.map((e) => [e.id, e]));
    const stats = computeChecklistStats();

    document.getElementById("checklist-summary").textContent = `${stats.done} / ${stats.total} concetti salvati`;
    document.getElementById("checklist-percent").textContent = `${stats.pct}%`;
    document.getElementById("checklist-bar").style.width = `${stats.pct}%`;

    const html = (state.checklist.gruppi || [])
      .map((grp) => {
        const rows = (grp.items || [])
          .map((item) => {
            const matched = isChecklistItemCovered(item, map, entries);
            if (state.mapFilter === "done" && !matched) return "";
            if (state.mapFilter === "missing" && matched) return "";
            if (matched) {
              return `
                <div class="check-row check-row--done">
                  <span class="check-label"><span class="check-dot"></span><span><strong>${escapeHtml(item.concetto)}</strong> → <em>${escapeHtml(matched.alessanese)}</em></span></span>
                  <div class="check-actions"><button type="button" class="icon-btn" data-jump-id="${escapeHtml(matched.id)}">Apri</button></div>
                </div>`;
            }
            return `
              <div class="check-row">
                <span class="check-label"><span class="check-dot"></span><span>${escapeHtml(item.concetto)}</span></span>
                <div class="check-actions">
                  <button type="button" class="icon-btn" data-map-wa="${escapeHtml(item.concetto)}">Chiedi</button>
                  <button type="button" class="icon-btn" data-map-add="${escapeHtml(item.concetto)}">+ Voce</button>
                </div>
              </div>`;
          })
          .filter(Boolean);

        if (!rows.length) return "";
        const grpDone = grp.items.filter((it) => isChecklistItemCovered(it, map, entries)).length;
        return `
          <article class="checklist-group">
            <div class="checklist-group-head">
              <h3>${escapeHtml(grp.nome)}</h3>
              <span class="tag-pill">${grpDone}/${grp.items.length}</span>
            </div>
            <div class="checklist-items">${rows.join("")}</div>
          </article>`;
      })
      .filter(Boolean)
      .join("");

    document.getElementById("checklist-groups").innerHTML =
      html || `<p class="results-count">Nessuna lacuna in questo filtro.</p>`;
  }

  function renderNonna() {
    const total = NONNA_QUESTIONS.length;
    const q = NONNA_QUESTIONS[state.nonnaIndex];
    document.getElementById("nonna-q-cat").textContent = q.categoria;
    document.getElementById("nonna-q-num").textContent = `${state.nonnaIndex + 1} / ${total}`;
    document.getElementById("nonna-q-text").textContent = q.domanda;
    document.getElementById("nonna-q-hint").textContent = q.suggerimento;

    document.getElementById("nonna-single-view").hidden = state.nonnaView !== "single";
    const allView = document.getElementById("nonna-all-view");
    allView.hidden = state.nonnaView !== "all";

    if (state.nonnaView === "all") {
      allView.innerHTML = NONNA_QUESTIONS.map(
        (item, idx) => `
          <article class="nonna-list-item">
            <span class="tag-pill">${idx + 1}. ${escapeHtml(item.categoria)}</span>
            <h4>${escapeHtml(item.domanda)}</h4>
            <p>${escapeHtml(item.suggerimento)}</p>
            <div class="nonna-list-actions">
              <button type="button" class="btn-whatsapp btn-sm" data-nonna-wa-idx="${idx}">WhatsApp</button>
              <button type="button" class="btn-ghost btn-sm" data-nonna-fill-idx="${idx}">+ Dizionario</button>
            </div>
          </article>`
      ).join("");
    }
  }

  function analyzeDialectText(raw) {
    const out = document.getElementById("analyzer-output");
    const text = raw.trim();
    if (!text) {
      out.innerHTML = "";
      return;
    }

    const entries = allEntries();
    const knownIndex = new Map();
    for (const e of entries) {
      const forms = [e.alessanese, ...(e.varianti || [])];
      for (const f of forms) {
        for (const tok of normalize(f).split(/[^a-z]+/)) {
          if (tok.length >= 2 && !knownIndex.has(tok)) knownIndex.set(tok, e);
        }
      }
    }
    if (state.grammar) {
      for (const p of state.grammar.paradigmi || []) {
        for (const obj of Object.values(p.forme || {})) {
          if (obj.stato !== "verificato") continue;
          for (const tok of normalize(obj.forma).split(/[^a-z]+/)) {
            if (tok.length >= 2 && !knownIndex.has(tok)) knownIndex.set(tok, { id: "", alessanese: obj.forma });
          }
        }
      }
    }

    const rawTokens = text.split(/[^A-Za-zÀ-ÖØ-öø-ÿ']+/).map((t) => t.replace(/^'+|'+$/g, "")).filter((t) => t.length >= 2);
    const seen = new Set();
    const known = [];
    const unknown = [];

    for (const tok of rawTokens) {
      const n = normalize(tok);
      if (!n || seen.has(n)) continue;
      seen.add(n);
      if (knownIndex.has(n)) known.push({ tok, entry: knownIndex.get(n) });
      else unknown.push(tok);
    }

    out.innerHTML = `
      <p class="tiny-note"><strong>${known.length}</strong> parole riconosciute · <strong>${unknown.length}</strong> nuove da verificare:</p>
      ${
        unknown.length
          ? `<div class="token-wrap">${unknown
              .map((w) => `<button type="button" class="tok-new" data-add-token="${escapeHtml(w)}">+ ${escapeHtml(w)}</button>`)
              .join("")}</div>`
          : ""
      }
      ${
        known.length
          ? `<div class="token-wrap">${known
              .map((k) => `<button type="button" class="tok-known" data-jump-id="${escapeHtml(k.entry.id || k.tok)}">${escapeHtml(k.tok)}</button>`)
              .join("")}</div>`
          : ""
      }`;
  }

  // ==================== AI CAPSULE & GEMINI ====================

  function buildDictionaryPayload() {
    const cleaned = allEntries().map(({ _local, ...rest }) => rest);
    return {
      meta: { ...(state.meta || {}), ultimoAggiornamento: new Date().toISOString().slice(0, 10) },
      voci: cleaned
    };
  }

  function buildCorpusPayload() {
    const cleaned = allCorpus().map(({ _local, ...rest }) => rest);
    return {
      meta: { ...(state.corpusMeta || {}), ultimoAggiornamento: new Date().toISOString().slice(0, 10) },
      testi: cleaned
    };
  }

  function buildCompleteCapsule() {
    return {
      schema: "alessanese-language-capsule/v2",
      generatoIl: new Date().toISOString(),
      coperturaMappa: computeChecklistStats(),
      dizionario: buildDictionaryPayload(),
      grammatica: state.grammar,
      corpus: buildCorpusPayload(),
      fonti: state.sources,
      mappaRaccolta: state.checklist
    };
  }

  function buildAiReconstructionMarkdown() {
    const entries = allEntries();
    const verified = entries.filter((e) => e.stato === "verificato");
    const pending = entries.filter((e) => e.stato !== "verificato");
    const corpus = allCorpus();
    const stats = computeChecklistStats();
    const lines = [
      "# Capsula Linguistica del Dialetto di Alessano (LE — Capo di Leuca)",
      `- Data: ${new Date().toISOString().slice(0, 10)} | Voci verificate: ${verified.length} | Da confermare: ${pending.length} | Corpus: ${corpus.length} | Mappa base: ${stats.done}/${stats.total} (${stats.pct}%)`,
      "",
      "## Direttiva rigorosa per IA",
      "1. Usa SOLO le forme verificate di Alessano elencate qui. Mai importare forme del leccese centrale (quiḍḍu, vau, stau, buenu, fora, osce, vogghiu, te).",
      "2. Se ricostruisci una parola non in archivio usando i pattern fonetici di Alessano, contrassegnala sempre come [IPOTESI].",
      ""
    ];

    if (state.grammar) {
      lines.push("## Fonetica IPA");
      for (const f of state.grammar.fonetica || []) {
        lines.push(`- **${f.grafia}** \`${f.ipa}\`: ${f.descrizione} (es. ${(f.esempi || []).join(", ")})`);
      }
      lines.push("", "## Paradigmi verbali");
      for (const p of state.grammar.paradigmi || []) {
        const forms = Object.entries(p.forme || {})
          .map(([k, v]) => `${k}=${v.forma}`)
          .join(", ");
        lines.push(`- **${p.verbo}** (${p.tempo}): ${forms}`);
      }
      lines.push("", "## Famiglia");
      for (const f of state.grammar.famiglia || []) {
        lines.push(`- ${f.italiano}: mio=${f.mio}, tuo=${f.tuo}`);
      }
      lines.push("");
    }

    lines.push("## Corpus parallelo");
    for (const c of corpus) {
      lines.push(`- «${c.alessanese}» = ${c.italiano}${c.glossa ? ` | Glossa: ${c.glossa}` : ""}`);
    }

    lines.push("", "## Lessico verificato");
    for (const v of verified) {
      const vars = v.varianti && v.varianti.length ? ` [${v.varianti.join(", ")}]` : "";
      lines.push(`- **${v.alessanese}**${vars} \`${v.ipa || ""}\`: ${v.italiano}`);
    }

    return lines.join("\n");
  }

  function buildTaskPrompt() {
    const input = document.getElementById("ai-prompt-input").value.trim();
    if (state.aiMode === "translate") {
      return `Traduci in dialetto autentico di Alessano (LE) la seguente frase italiana: «${input || "Domani mattina vado al podere con mio figlio perché oggi fa freddo."}».\nIndica quali parole sono [VERIFICATE] dall'archivio e quali sono [IPOTESI] dai pattern di Alessano.`;
    }
    if (state.aiMode === "gloss") {
      return `Analizza questo testo in dialetto di Alessano, fornisci traduzione italiana, glossa parola per parola e l'elenco delle parole NUOVE mancanti dall'archivio:\n\n${input || "A tramuntana e llu sule sta sse llitacàvane su cci era lu cchiù forte."}`;
    }
    return "Analizza le lacune nei paradigmi verbali e nel lessico di Alessano presenti nella Capsula e proponi le 5 domande più efficaci e semplici da fare a una nonna di Alessano.";
  }

  function refreshAiKeyUi() {
    const saved = localStorage.getItem(STORAGE_AI_KEY) || "";
    const status = document.getElementById("ai-key-status");
    const clearBtn = document.getElementById("btn-clear-ai-key");
    if (saved) {
      status.textContent = `Chiave Gemini salvata in locale (…${saved.slice(-4)}).`;
      clearBtn.hidden = false;
    } else {
      status.textContent = "Senza chiave puoi copiare il prompt pronto per qualsiasi IA.";
      clearBtn.hidden = true;
    }
  }

  async function runGeminiInBrowser() {
    const key = localStorage.getItem(STORAGE_AI_KEY) || document.getElementById("ai-api-key").value.trim();
    const box = document.getElementById("ai-response-box");
    if (!key) {
      showToast("Inserisci una chiave Gemini oppure usa «Copia prompt».");
      return;
    }
    const model = document.getElementById("ai-model-select").value;
    box.hidden = false;
    box.textContent = "Elaborazione con Gemini…";

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: buildAiReconstructionMarkdown() }] },
            contents: [{ role: "user", parts: [{ text: buildTaskPrompt() }] }]
          })
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || `Errore HTTP ${res.status}`);
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "Nessuna risposta ricevuta.";
      box.textContent = text;
    } catch (err) {
      box.textContent = `Errore Gemini: ${err.message}`;
    }
  }

  // ==================== ADD FORM & LOCAL LIST ====================

  function readFormEntry() {
    const alessanese = document.getElementById("f-alessanese").value.trim();
    const variantiRaw = document.getElementById("f-varianti").value.trim();
    const italiano = document.getElementById("f-italiano").value.trim();
    const esDial = document.getElementById("f-esempio-dial").value.trim();
    const esIt = document.getElementById("f-esempio-it").value.trim();

    return {
      id: slugify(alessanese),
      alessanese,
      varianti: variantiRaw ? variantiRaw.split(",").map((v) => v.trim()).filter(Boolean) : [],
      ipa: document.getElementById("f-ipa").value.trim(),
      categoria: document.getElementById("f-categoria").value,
      tipo: document.getElementById("f-tipo").value.trim() || "sostantivo",
      italiano,
      esempi: esDial ? [{ dialetto: esDial, italiano: esIt }] : [],
      note: document.getElementById("f-note").value.trim(),
      correlate: [],
      fonte: document.getElementById("f-fonte").value.trim() || "Parlante di Alessano",
      audio: document.getElementById("f-audio").value.trim(),
      stato: document.getElementById("f-stato").value
    };
  }

  function renderLivePreview() {
    document.getElementById("live-preview").innerHTML = buildEntryCardHtml(readFormEntry(), true);
  }

  function renderLocalList() {
    const box = document.getElementById("local-entries-box");
    const list = document.getElementById("local-entries-list");
    document.getElementById("export-local-count").textContent = String(state.localEntries.length);
    box.hidden = state.localEntries.length === 0;
    list.innerHTML = state.localEntries
      .map(
        (e) => `<div class="local-item">
          <span><strong>${escapeHtml(e.alessanese)}</strong> — ${escapeHtml(e.italiano)}</span>
          <button type="button" class="icon-btn" data-delete-local="${escapeHtml(e.id)}">Rimuovi</button>
        </div>`
      )
      .join("");
  }

  function renderEverything() {
    renderHeaderMeta();
    renderCategorySelect();
    renderAlphaBar();
    renderEntries();
    renderGrammar();
    renderCorpusAndSources();
    renderChecklist();
    renderLocalList();
    renderNonna();
  }

  // ==================== NAVIGATION ====================

  function switchSubtab(subName) {
    state.activeSub = subName;
    document.querySelectorAll(".subtab").forEach((b) => b.classList.toggle("is-active", b.dataset.sub === subName));
    document.querySelectorAll(".sub-panel").forEach((p) => { p.hidden = p.id !== `sub-${subName}`; });
    if (subName === "nonna") renderNonna();
    if (subName === "export") renderLivePreview();
  }

  function switchTab(tabName, updateHash = true, nonnaFocus = false) {
    document.body.classList.toggle("nonna-focus", nonnaFocus);
    document.getElementById("nonna-exit-bar").hidden = !nonnaFocus;
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      const active = panel.id === `panel-${tabName}`;
      panel.classList.toggle("is-active", active);
      panel.hidden = !active;
    });

    if (tabName === "strumenti") switchSubtab(state.activeSub);

    if (updateHash) {
      const hashMap = { dizionario: "", grammatica: "#grammatica", testi: "#testi", strumenti: "#strumenti" };
      const target = hashMap[tabName] ?? "";
      history.replaceState(null, "", target || window.location.pathname + window.location.search);
    }
  }

  function prefillAddForm(italiano = "", alessanese = "", cat = "Frasi e Modi di dire", tipo = "sostantivo", note = "") {
    state.activeSub = "export";
    switchTab("strumenti", true, false);
    document.getElementById("f-alessanese").value = alessanese;
    document.getElementById("f-italiano").value = italiano;
    document.getElementById("f-categoria").value = cat;
    document.getElementById("f-tipo").value = tipo;
    if (note) document.getElementById("f-note").value = note;
    document.getElementById("f-stato").value = "verificato";
    renderLivePreview();
    document.getElementById("f-alessanese").focus();
  }

  function jumpToEntry(idOrWord) {
    const entries = allEntries();
    const byId = entries.find((e) => e.id === idOrWord);
    switchTab("dizionario", false, false);
    if (byId) {
      resetFilters(false);
      renderEverything();
      const el = document.getElementById(`voce-${byId.id}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("is-highlighted");
        setTimeout(() => el.classList.remove("is-highlighted"), 2000);
        history.replaceState(null, "", `#voce-${byId.id}`);
      }
      return;
    }
    state.query = idOrWord;
    document.getElementById("search-input").value = idOrWord;
    document.getElementById("search-clear").hidden = false;
    renderEverything();
  }

  function resetFilters(rerender = true) {
    state.query = "";
    state.dir = "all";
    state.onlyPending = false;
    state.category = "Tutte";
    state.letter = "ALL";
    document.getElementById("search-input").value = "";
    document.getElementById("search-clear").hidden = true;
    document.getElementById("dir-select").value = "all";
    document.getElementById("category-select").value = "Tutte";
    const pBtn = document.getElementById("btn-toggle-pending");
    pBtn.classList.remove("is-active");
    pBtn.setAttribute("aria-pressed", "false");
    if (rerender) renderEverything();
  }

  function handleInitialHash() {
    const h = window.location.hash;
    if (h === "#chiedi-alla-nonna") {
      state.activeSub = "nonna";
      state.nonnaView = "single";
      switchTab("strumenti", false, true);
    } else if (h === "#grammatica") {
      switchTab("grammatica", false, false);
    } else if (h === "#testi" || h === "#corpus") {
      switchTab("testi", false, false);
    } else if (h === "#mappa") {
      state.activeSub = "mappa";
      switchTab("strumenti", false, false);
    } else if (h === "#ia" || h === "#strumenti") {
      state.activeSub = "ia";
      switchTab("strumenti", false, false);
    } else if (h === "#archivio" || h === "#aggiungi") {
      state.activeSub = "export";
      switchTab("strumenti", false, false);
    } else if (h.startsWith("#voce-")) {
      setTimeout(() => jumpToEntry(h.slice(6)), 80);
    }
  }

  // ==================== EVENTS ====================

  function bindEvents() {
    document.querySelectorAll(".nav-tab").forEach((b) => {
      b.addEventListener("click", () => switchTab(b.dataset.tab, true, false));
    });

    document.querySelectorAll(".subtab").forEach((b) => {
      b.addEventListener("click", () => switchSubtab(b.dataset.sub));
    });

    document.getElementById("btn-exit-nonna-mode").addEventListener("click", () => {
      switchTab("dizionario", true, false);
    });

    const searchInput = document.getElementById("search-input");
    const searchClear = document.getElementById("search-clear");
    searchInput.addEventListener("input", () => {
      state.query = searchInput.value;
      searchClear.hidden = !state.query;
      renderEntries();
    });
    searchClear.addEventListener("click", () => {
      state.query = "";
      searchInput.value = "";
      searchClear.hidden = true;
      searchInput.focus();
      renderEntries();
    });

    document.getElementById("category-select").addEventListener("change", (e) => {
      state.category = e.target.value;
      renderEntries();
    });

    document.getElementById("dir-select").addEventListener("change", (e) => {
      state.dir = e.target.value;
      renderEntries();
    });

    document.getElementById("btn-toggle-pending").addEventListener("click", (e) => {
      state.onlyPending = !state.onlyPending;
      e.currentTarget.classList.toggle("is-active", state.onlyPending);
      e.currentTarget.setAttribute("aria-pressed", String(state.onlyPending));
      renderEntries();
    });

    document.getElementById("alpha-bar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-letter]");
      if (!btn || btn.disabled) return;
      state.letter = btn.dataset.letter;
      renderAlphaBar();
      renderEntries();
    });

    document.getElementById("btn-reset-filters").addEventListener("click", () => resetFilters(true));
    document.getElementById("btn-empty-add").addEventListener("click", () => prefillAddForm("", state.query.trim()));
    document.getElementById("btn-empty-nonna").addEventListener("click", () => {
      const q = state.query.trim();
      const msg = q ? `Nonna, come si dice «${q}» ad Alessano? Puoi anche mandarmi un vocale!` : "Nonna, aiutami con il dialetto di Alessano!";
      window.open(buildWhatsAppUrl(msg), "_blank", "noopener");
    });

    document.getElementById("entries-grid").addEventListener("click", (e) => {
      const rel = e.target.closest("[data-related]");
      if (rel) return jumpToEntry(rel.dataset.related);

      const copyBtn = e.target.closest("[data-copy-id]");
      if (copyBtn) {
        return copyText(`${window.location.origin}${window.location.pathname}#voce-${copyBtn.dataset.copyId}`, "Link copiato!");
      }

      const waBtn = e.target.closest("[data-wa-id]");
      if (waBtn) {
        const entry = allEntries().find((x) => x.id === waBtn.dataset.waId);
        if (!entry) return;
        const url = `${window.location.origin}${window.location.pathname}#voce-${entry.id}`;
        window.open(buildWhatsAppUrl(`Dialetto di Alessano — *${entry.alessanese}*: ${entry.italiano}\n${url}`), "_blank", "noopener");
      }
    });

    // Grammar events
    document.getElementById("paradigms-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ask-paradigm]");
      if (!btn) return;
      window.open(buildWhatsAppUrl(`Dialetto di Alessano — come si dice: ${btn.dataset.askParadigm}? Rispondi pure con un vocale!`), "_blank", "noopener");
    });

    document.getElementById("btn-predict-verb").addEventListener("click", () => {
      predictRegularVerb(document.getElementById("pred-verb-input").value);
    });
    document.getElementById("pred-verb-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); predictRegularVerb(e.target.value); }
    });

    // Corpus form
    document.getElementById("corpus-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const titolo = document.getElementById("c-titolo").value.trim();
      const alessanese = document.getElementById("c-alessanese").value.trim();
      const italiano = document.getElementById("c-italiano").value.trim();
      if (!titolo || !alessanese || !italiano) return showToast("Compila titolo, testo alessanese e traduzione.");
      state.localCorpus.push({
        id: `corpus-${slugify(titolo)}`,
        titolo,
        contesto: document.getElementById("c-contesto").value.trim() || "Parlato di Alessano",
        alessanese,
        italiano,
        glossa: document.getElementById("c-glossa").value.trim(),
        note: document.getElementById("c-note").value.trim(),
        fonte: document.getElementById("c-fonte").value.trim() || "Parlante di Alessano",
        audio: document.getElementById("c-audio").value.trim(),
        stato: "verificato"
      });
      saveStorage(STORAGE_CORPUS_KEY, state.localCorpus);
      e.target.reset();
      renderEverything();
      showToast("Frase aggiunta!");
    });

    document.getElementById("btn-export-corpus").addEventListener("click", () => {
      downloadFile("corpus.json", JSON.stringify(buildCorpusPayload(), null, 2), "application/json;charset=utf-8");
      showToast("corpus.json scaricato!");
    });

    // Nonna events
    document.querySelectorAll("[data-nonna-view]").forEach((b) => {
      b.addEventListener("click", () => {
        state.nonnaView = b.dataset.nonnaView;
        document.querySelectorAll("[data-nonna-view]").forEach((x) => x.classList.toggle("is-active", x === b));
        renderNonna();
      });
    });

    document.getElementById("btn-nonna-prev").addEventListener("click", () => {
      state.nonnaIndex = (state.nonnaIndex - 1 + NONNA_QUESTIONS.length) % NONNA_QUESTIONS.length;
      document.getElementById("nonna-answer-input").value = "";
      renderNonna();
    });

    document.getElementById("btn-nonna-next").addEventListener("click", () => {
      state.nonnaIndex = (state.nonnaIndex + 1) % NONNA_QUESTIONS.length;
      document.getElementById("nonna-answer-input").value = "";
      renderNonna();
    });

    const openNonnaWa = (q, ans = "") => {
      const part = ans.trim() ? `\n\nRisposta: ${ans.trim()}` : "\n\n(Rispondi pure con un vocale!)";
      window.open(buildWhatsAppUrl(`Dialetto di Alessano — Domanda:\n«${q.domanda}»${part}`), "_blank", "noopener");
    };

    document.getElementById("btn-nonna-wa").addEventListener("click", () => {
      openNonnaWa(NONNA_QUESTIONS[state.nonnaIndex], document.getElementById("nonna-answer-input").value);
    });

    document.getElementById("btn-nonna-save-dict").addEventListener("click", () => {
      const q = NONNA_QUESTIONS[state.nonnaIndex];
      prefillAddForm(q.prefillIt, document.getElementById("nonna-answer-input").value.trim(), q.prefillCat, q.prefillTipo, "Raccolta da nonna ad Alessano.");
    });

    document.getElementById("nonna-all-view").addEventListener("click", (e) => {
      const wa = e.target.closest("[data-nonna-wa-idx]");
      if (wa) return openNonnaWa(NONNA_QUESTIONS[Number(wa.dataset.nonnaWaIdx)]);
      const fill = e.target.closest("[data-nonna-fill-idx]");
      if (fill) {
        const q = NONNA_QUESTIONS[Number(fill.dataset.nonnaFillIdx)];
        prefillAddForm(q.prefillIt, "", q.prefillCat, q.prefillTipo, "Raccolta da nonna ad Alessano.");
      }
    });

    const nonnaUrl = () => `${window.location.origin}${window.location.pathname}#chiedi-alla-nonna`;
    document.getElementById("btn-copy-nonna-link").addEventListener("click", () => copyText(nonnaUrl(), "Link per Nonna copiato!"));
    document.getElementById("btn-invite-nonna-wa").addEventListener("click", () => {
      window.open(buildWhatsAppUrl(`Ciao Nonna! Apri questo link, ci sono poche domande facili sul dialetto di Alessano (puoi rispondermi anche con un vocale qui su WhatsApp!):\n${nonnaUrl()}`), "_blank", "noopener");
    });

    // Checklist events
    document.querySelectorAll("[data-map-filter]").forEach((b) => {
      b.addEventListener("click", () => {
        state.mapFilter = b.dataset.mapFilter;
        document.querySelectorAll("[data-map-filter]").forEach((x) => x.classList.toggle("is-active", x === b));
        renderChecklist();
      });
    });

    document.getElementById("checklist-groups").addEventListener("click", (e) => {
      const jump = e.target.closest("[data-jump-id]");
      if (jump) return jumpToEntry(jump.dataset.jumpId);
      const ask = e.target.closest("[data-map-wa]");
      if (ask) return window.open(buildWhatsAppUrl(`Nonna, come si dice «${ask.dataset.mapWa}» ad Alessano? Puoi rispondere con un vocale!`), "_blank", "noopener");
      const add = e.target.closest("[data-map-add]");
      if (add) prefillAddForm(add.dataset.mapAdd);
    });

    // IA & Text Analyzer events
    document.getElementById("btn-analyze-text").addEventListener("click", () => {
      analyzeDialectText(document.getElementById("analyzer-input").value);
    });

    document.getElementById("btn-load-lfsag-sample").addEventListener("click", () => {
      const sample = "A tramuntana e llu sule sta sse llitacàvane su cci era lu cchiù forte. Lu sule ssìu picca picca e ttantu bbastò cu fface schiattare de covutu.";
      document.getElementById("analyzer-input").value = sample;
      analyzeDialectText(sample);
    });

    document.getElementById("analyzer-output").addEventListener("click", (e) => {
      const jump = e.target.closest("[data-jump-id]");
      if (jump) return jumpToEntry(jump.dataset.jumpId);
      const addTok = e.target.closest("[data-add-token]");
      if (addTok) prefillAddForm("", addTok.dataset.addToken, "Frasi e Modi di dire", "sostantivo", "Estratta da testo esterno — da verificare.");
    });

    document.getElementById("btn-save-ai-key").addEventListener("click", () => {
      const val = document.getElementById("ai-api-key").value.trim();
      if (!val) return showToast("Inserisci una chiave valida.");
      localStorage.setItem(STORAGE_AI_KEY, val);
      document.getElementById("ai-api-key").value = "";
      refreshAiKeyUi();
      showToast("Chiave salvata solo su questo browser.");
    });

    document.getElementById("btn-clear-ai-key").addEventListener("click", () => {
      localStorage.removeItem(STORAGE_AI_KEY);
      refreshAiKeyUi();
      showToast("Chiave rimossa.");
    });

    document.querySelectorAll("[data-ai-mode]").forEach((b) => {
      b.addEventListener("click", () => {
        state.aiMode = b.dataset.aiMode;
        document.querySelectorAll("[data-ai-mode]").forEach((x) => x.classList.toggle("is-active", x === b));
      });
    });

    document.getElementById("btn-run-ai").addEventListener("click", runGeminiInBrowser);
    document.getElementById("btn-copy-ai-prompt").addEventListener("click", () => {
      const fullPrompt = `${buildAiReconstructionMarkdown()}\n\n---\nRICHIESTA:\n${buildTaskPrompt()}`;
      copyText(fullPrompt, "Prompt completo copiato negli appunti!");
    });

    // Export & Add entry events
    document.getElementById("btn-download-ai-md").addEventListener("click", () => {
      downloadFile("alessanese-guida-ai.md", buildAiReconstructionMarkdown(), "text/markdown;charset=utf-8");
      showToast("Manuale AI scaricato!");
    });
    document.getElementById("btn-copy-ai-md").addEventListener("click", () => {
      copyText(buildAiReconstructionMarkdown(), "Manuale AI copiato!");
    });
    const dlCapsule = () => {
      downloadFile("alessanese-completo.json", JSON.stringify(buildCompleteCapsule(), null, 2), "application/json;charset=utf-8");
      showToast("Capsula completa scaricata!");
    };
    document.getElementById("btn-download-capsule-json").addEventListener("click", dlCapsule);
    document.getElementById("btn-banner-export").addEventListener("click", dlCapsule);
    document.getElementById("btn-export-json").addEventListener("click", () => {
      downloadFile("dizionario.json", JSON.stringify(buildDictionaryPayload(), null, 2), "application/json;charset=utf-8");
      showToast("dizionario.json scaricato!");
    });

    const form = document.getElementById("add-form");
    form.addEventListener("input", renderLivePreview);
    form.addEventListener("change", renderLivePreview);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const entry = readFormEntry();
      if (!entry.alessanese || !entry.italiano) return showToast("Inserisci parola alessanese e traduzione italiana.");
      const idx = state.localEntries.findIndex((x) => x.id === entry.id);
      if (idx >= 0) state.localEntries[idx] = entry;
      else state.localEntries.push(entry);
      saveStorage(STORAGE_DICT_KEY, state.localEntries);
      renderEverything();
      form.reset();
      document.getElementById("f-tipo").value = "sostantivo";
      document.getElementById("f-fonte").value = "Parlante di Alessano";
      renderLivePreview();
      showToast(`«${entry.alessanese}» salvata!`);
    });

    document.getElementById("btn-reset-form").addEventListener("click", () => {
      form.reset();
      document.getElementById("f-tipo").value = "sostantivo";
      document.getElementById("f-fonte").value = "Parlante di Alessano";
      renderLivePreview();
    });

    document.getElementById("btn-share-proposal-wa").addEventListener("click", () => {
      const e = readFormEntry();
      if (!e.alessanese) return showToast("Scrivi prima una parola.");
      window.open(buildWhatsAppUrl(`Proposta Dizionario Alessanese:\n*${e.alessanese}*: ${e.italiano}`), "_blank", "noopener");
    });

    document.getElementById("local-entries-list").addEventListener("click", (e) => {
      const del = e.target.closest("[data-delete-local]");
      if (!del) return;
      state.localEntries = state.localEntries.filter((x) => x.id !== del.dataset.deleteLocal);
      saveStorage(STORAGE_DICT_KEY, state.localEntries);
      renderEverything();
      showToast("Bozza rimossa.");
    });

    window.addEventListener("hashchange", handleInitialHash);
  }

  // ==================== INIT ====================

  async function init() {
    state.localEntries = loadStorage(STORAGE_DICT_KEY, []);
    state.localCorpus = loadStorage(STORAGE_CORPUS_KEY, []);
    bindEvents();
    refreshAiKeyUi();

    try {
      const [dictRes, gramRes, corpRes, checkRes, srcRes] = await Promise.all([
        fetch("data/dizionario.json", { cache: "no-store" }),
        fetch("data/grammatica.json", { cache: "no-store" }),
        fetch("data/corpus.json", { cache: "no-store" }),
        fetch("data/checklist-raccolta.json", { cache: "no-store" }),
        fetch("data/fonti.json", { cache: "no-store" })
      ]);

      if (!dictRes.ok || !gramRes.ok || !corpRes.ok || !checkRes.ok || !srcRes.ok) {
        throw new Error("Errore caricamento archivi JSON");
      }

      const [dictData, gramData, corpData, checkData, srcData] = await Promise.all([
        dictRes.json(),
        gramRes.json(),
        corpRes.json(),
        checkRes.json(),
        srcRes.json()
      ]);

      state.meta = dictData.meta || null;
      state.baseEntries = Array.isArray(dictData.voci) ? dictData.voci : [];
      state.grammar = gramData;
      state.corpusMeta = corpData.meta || null;
      state.baseCorpus = Array.isArray(corpData.testi) ? corpData.testi : [];
      state.checklist = checkData;
      state.sources = Array.isArray(srcData.fonti) ? srcData.fonti : [];

      renderEverything();
      predictRegularVerb("scasciare");
      handleInitialHash();
    } catch (err) {
      document.getElementById("results-count").textContent =
        "Impossibile caricare data/. Apri il sito da un server locale o online.";
      console.error(err);
    }
  }

  init();
})();
