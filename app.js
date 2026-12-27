(() => {
  "use strict";

  const STORAGE_DICT_KEY = "dialetto_alessanese_local_v1";
  const STORAGE_CORPUS_KEY = "dialetto_alessanese_corpus_v1";
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

  const NONNA_QUESTIONS = [
    {
      id: "q-scire-passato",
      categoria: "Verbi al passato",
      domanda: "Nonna, come si dice ad Alessano «Ieri sono andato in campagna» e «Ieri è andato»?",
      suggerimento: "Sappiamo già «ieu vo fore» (io vado), ci manca come si dice al passato!",
      prefillIt: "andai / andò (passato remoto di andare)",
      prefillCat: "Verbi",
      prefillTipo: "verbo (andare · pass. rem.)"
    },
    {
      id: "q-manciaru",
      categoria: "Verbi al passato",
      domanda: "Si dice davvero «manciaru» per dire «hanno mangiato» ad Alessano?",
      suggerimento: "Abbiamo già confermato: manciai, manciasti, manciò, manciammu. Ci manca «loro hanno mangiato»!",
      prefillIt: "mangiarono / hanno mangiato",
      prefillCat: "Verbi",
      prefillTipo: "verbo (manciare · 3ª pl.)"
    },
    {
      id: "q-pronomi",
      categoria: "Pronomi e Verbi base",
      domanda: "Come si dicono «tu, noi, voi, loro» e «io sono, tu sei, noi siamo» ad Alessano?",
      suggerimento: "Abbiamo già «ieu» (io), «iddu / idda» (lui / lei) e «ete» (è).",
      prefillIt: "pronomi / verbo essere",
      prefillCat: "Dimostrativi e Pronomi",
      prefillTipo: "pronome / verbo"
    },
    {
      id: "q-non-lo-so",
      categoria: "Frasi di ogni giorno",
      domanda: "Come dici in alessanese «Non lo so», «Non ho voglia» e «Non c'è nessuno»?",
      suggerimento: "Dille proprio come ti vengono naturali parlando in famiglia.",
      prefillIt: "non lo so / non ho voglia",
      prefillCat: "Frasi e Modi di dire",
      prefillTipo: "espressione"
    },
    {
      id: "q-cucina-domenica",
      categoria: "Cucina e Casa",
      domanda: "Come si chiamavano in dialetto il pane, l'olio, le olive, il vino e i piatti della domenica?",
      suggerimento: "Anche solo 3 o 4 parole della cucina di una volta ad Alessano!",
      prefillIt: "termini della cucina tradizionale di Alessano",
      prefillCat: "Cucina e Casa",
      prefillTipo: "sostantivo"
    },
    {
      id: "q-meteo-venti",
      categoria: "Meteo e Campagna",
      domanda: "Oltre a «covutu», «faugnu» e «sta la mina», che parole usi per il sole, la tramontana, i lampi o la rugiada?",
      suggerimento: "Le parole del tempo in campagna sono tra le più preziose.",
      prefillIt: "termini meteo e campagna",
      prefillCat: "Meteo",
      prefillTipo: "sostantivo"
    },
    {
      id: "q-proverbio",
      categoria: "Proverbi e Detti",
      domanda: "Qual è un proverbio o un modo di dire di Alessano che dicevano sempre i tuoi genitori?",
      suggerimento: "Puoi raccontarlo benissimo con un vocale su WhatsApp!",
      prefillIt: "proverbio tradizionale di Alessano",
      prefillCat: "Frasi e Modi di dire",
      prefillTipo: "proverbio"
    },
    {
      id: "q-parenti",
      categoria: "Famiglia",
      domanda: "Come si dicono «mio nonno / mia nonna», «mio zio / mia zia» e «mio marito / mia moglie» ad Alessano?",
      suggerimento: "Abbiamo già sirma/sirda, mama/mammata, fratama/fravata, sorma/sorda, cuscinu e cursupinu!",
      prefillIt: "termini di parentela",
      prefillCat: "Famiglia",
      prefillTipo: "sostantivo"
    },
    {
      id: "q-numeri-corpo",
      categoria: "Numeri e Corpo",
      domanda: "Come si contava da 1 a 10 in dialetto stretto? E come si dicono testa, occhi, mani e piedi?",
      suggerimento: "I numeri e le parti del corpo sono fondamentali per ricostruire una lingua.",
      prefillIt: "numeri / parti del corpo",
      prefillCat: "Corpo e Numeri",
      prefillTipo: "sostantivo"
    },
    {
      id: "q-luoghi",
      categoria: "Persone e Luoghi",
      domanda: "Come chiamavate in dialetto Alessano, Montesardo, Tricase, Corsano e il mare di Marina Serra o Novaglie?",
      suggerimento: "I nomi dialettali dei paesi e delle contrade si stanno perdendo: salviamoli!",
      prefillIt: "toponimo / luogo del Capo di Leuca",
      prefillCat: "Persone e Luoghi",
      prefillTipo: "toponimo"
    },
    {
      id: "q-storia",
      categoria: "Racconto libero (Audio)",
      domanda: "Raccontami in 30 secondi com'era una giornata d'estate o di festa ad Alessano quando eri giovane!",
      suggerimento: "Un vocale naturale vale più di cento domande: salva la pronuncia e il ritmo vero del paese.",
      prefillIt: "racconto in alessanese",
      prefillCat: "Frasi e Modi di dire",
      prefillTipo: "racconto"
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
    query: "",
    dir: "all",
    status: "all",
    category: "Tutte",
    letter: "ALL",
    mapFilter: "all",
    featuredId: null,
    nonnaIndex: 0,
    nonnaView: "single"
  };

  // ==================== UTILITIES ====================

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
    return (
      normalize(str)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || `voce-${Date.now()}`
    );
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

  function showToast(message) {
    const el = document.getElementById("toast");
    el.textContent = message;
    el.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      el.hidden = true;
    }, 2800);
  }

  function loadStorage(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      showToast("Impossibile salvare nel browser.");
    }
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

  // ==================== CHECKLIST COVERAGE ====================

  function isChecklistItemCovered(item, entryMap, entries) {
    if (item.idCollegato && entryMap.has(item.idCollegato)) {
      const e = entryMap.get(item.idCollegato);
      return e.stato === "verificato" ? e : null;
    }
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

  // ==================== DICTIONARY ====================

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
      if (state.status !== "all" && entry.stato !== state.status) return false;
      if (state.category !== "Tutte" && entry.categoria !== state.category) return false;
      if (state.letter !== "ALL" && firstLetter(entry.alessanese) !== state.letter) return false;
      return matchesQuery(entry, normQ);
    });
  }

  function hasActiveFilters() {
    return (
      state.query.trim() !== "" ||
      state.dir !== "all" ||
      state.status !== "all" ||
      state.category !== "Tutte" ||
      state.letter !== "ALL"
    );
  }

  function renderStats() {
    const entries = allEntries();
    const corpus = allCorpus();
    const cov = computeChecklistStats();

    document.getElementById("stat-voci").textContent = String(entries.length);
    document.getElementById("stat-corpus").textContent = String(corpus.length);
    document.getElementById("stat-copertura").textContent = `${cov.pct}%`;

    const totalLocal = state.localEntries.length + state.localCorpus.length;
    document.getElementById("local-count").textContent = String(totalLocal);
    document.getElementById("export-local-count").textContent = String(state.localEntries.length);
    document.getElementById("export-corpus-count").textContent = String(state.localCorpus.length);
    document.getElementById("local-banner").hidden = totalLocal === 0;
  }

  function renderCategories() {
    const entries = allEntries();
    const counts = new Map();
    for (const e of entries) counts.set(e.categoria, (counts.get(e.categoria) || 0) + 1);
    const cats = ["Tutte", ...Array.from(counts.keys()).sort((a, b) => a.localeCompare(b, "it"))];
    document.getElementById("category-bar").innerHTML = cats
      .map((cat) => {
        const count = cat === "Tutte" ? entries.length : counts.get(cat) || 0;
        const active = state.category === cat ? "is-active" : "";
        return `<button type="button" class="cat-pill ${active}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)} (${count})</button>`;
      })
      .join("");
  }

  function renderAlphaBar() {
    const lettersPresent = new Set(allEntries().map((e) => firstLetter(e.alessanese)));
    const allBtn = `<button type="button" class="alpha-btn ${state.letter === "ALL" ? "is-active" : ""}" data-letter="ALL">Tutte</button>`;
    const letterBtns = ALPHABET.map((ch) => {
      const present = lettersPresent.has(ch);
      const active = state.letter === ch ? "is-active" : "";
      return `<button type="button" class="alpha-btn ${active}" data-letter="${ch}" ${present ? "" : "disabled"}>${ch}</button>`;
    }).join("");
    document.getElementById("alpha-bar").innerHTML = allBtn + letterBtns;
  }

  function pickDailyWord() {
    const verified = allEntries().filter((e) => e.stato === "verificato");
    if (!verified.length) return null;
    if (state.featuredId) {
      const found = verified.find((e) => e.id === state.featuredId);
      if (found) return found;
    }
    const daySeed = Math.floor(Date.now() / 86400000);
    const chosen = verified[daySeed % verified.length];
    state.featuredId = chosen.id;
    return chosen;
  }

  function renderFeatured() {
    const card = document.getElementById("featured-card");
    if (hasActiveFilters()) {
      card.hidden = true;
      return;
    }
    const word = pickDailyWord();
    if (!word) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    const firstEx = word.esempi && word.esempi[0];
    document.getElementById("featured-body").innerHTML = `
      <div>
        <div class="entry-head-line">
          <p class="featured-word">${escapeHtml(word.alessanese)}</p>
          ${word.ipa ? `<span class="ipa-chip">${escapeHtml(word.ipa)}</span>` : ""}
        </div>
        <p class="featured-it">${escapeHtml(word.italiano)}</p>
        ${firstEx ? `<p class="featured-quote">«${escapeHtml(firstEx.dialetto)}» — ${escapeHtml(firstEx.italiano)}</p>` : ""}
      </div>
      <button type="button" class="btn-secondary btn-sm" data-jump-id="${escapeHtml(word.id)}">Vai alla scheda</button>
    `;
  }

  function buildEntryCardHtml(entry, isPreview = false) {
    const variantsHtml =
      entry.varianti && entry.varianti.length
        ? `<p class="entry-variants">Anche: <strong>${entry.varianti.map(escapeHtml).join(", ")}</strong></p>`
        : "";

    let badgeHtml = `<span class="status-badge status-badge--ok">Verificato · Alessano</span>`;
    if (entry._local) {
      badgeHtml = `<span class="status-badge status-badge--local">Bozza locale</span>`;
    } else if (entry.stato !== "verificato") {
      badgeHtml = `<span class="status-badge status-badge--pending">Da confermare</span>`;
    }

    const examplesHtml =
      entry.esempi && entry.esempi.length
        ? `<div class="entry-examples">
            ${entry.esempi
              .map(
                (ex) => `
                <p class="example-item">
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
    const sourceHtml = entry.fonte ? `<p class="entry-source">Fonte: ${escapeHtml(entry.fonte)}</p>` : "";

    const relatedHtml =
      !isPreview && entry.correlate && entry.correlate.length
        ? `<div class="related-chips">
            ${entry.correlate
              .map((rel) => `<button type="button" class="related-chip" data-related="${escapeHtml(rel)}">→ ${escapeHtml(rel)}</button>`)
              .join("")}
          </div>`
        : "<div></div>";

    const actionsHtml = !isPreview
      ? `<div class="entry-actions">
          <button type="button" class="icon-btn" data-copy-id="${escapeHtml(entry.id)}" title="Copia link diretto">Link</button>
          <button type="button" class="icon-btn" data-wa-id="${escapeHtml(entry.id)}" title="Condividi su WhatsApp">WhatsApp</button>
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
        <div class="entry-tags">
          <span class="tag-pill">${escapeHtml(entry.categoria || "Frasi e Modi di dire")}</span>
          ${entry.tipo ? `<span class="tag-pill tag-pill--type">${escapeHtml(entry.tipo)}</span>` : ""}
        </div>
        <p class="entry-translation">${escapeHtml(entry.italiano || "Traduzione in italiano…")}</p>
        ${audioHtml}
        ${examplesHtml}
        ${noteHtml}
        ${sourceHtml}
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
        ? `${total} voci nell'archivio di Alessano`
        : `${filtered.length} ${filtered.length === 1 ? "voce trovata" : "voci trovate"} su ${total}`;

    if (!filtered.length) {
      grid.innerHTML = "";
      empty.hidden = false;
      const qText = state.query.trim();
      document.getElementById("empty-state-text").textContent = qText
        ? `«${qText}» non è ancora nell'archivio. Puoi aggiungerla o chiederla a tua nonna!`
        : "Nessuna voce corrisponde ai filtri selezionati.";
      return;
    }

    empty.hidden = true;
    grid.innerHTML = filtered.map((entry) => buildEntryCardHtml(entry, false)).join("");
  }

  // ==================== FONETICA & GRAMMATICA ====================

  function renderGrammar() {
    if (!state.grammar) return;

    document.getElementById("ipa-tbody").innerHTML = (state.grammar.fonetica || [])
      .map(
        (row) => `
        <tr>
          <td><strong>${escapeHtml(row.grafia)}</strong></td>
          <td><span class="ipa-chip">${escapeHtml(row.ipa)}</span></td>
          <td>${escapeHtml(row.descrizione)}</td>
          <td>${(row.esempi || []).map((e) => `<code>${escapeHtml(e)}</code>`).join(" ")}</td>
        </tr>`
      )
      .join("");

    document.getElementById("syntax-grid").innerHTML = (state.grammar.regoleSintassi || [])
      .map(
        (r) => `
        <article class="grammar-card">
          <span class="grammar-num">${escapeHtml(r.numero)}</span>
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

    document.getElementById("paradigms-grid").innerHTML = (state.grammar.paradigmi || [])
      .map((p) => {
        const rows = Object.entries(p.forme || {})
          .map(([pron, obj]) => {
            const valHtml =
              obj.stato === "verificato"
                ? `<span class="paradigm-val--ok">${escapeHtml(obj.forma)}</span>`
                : `<button type="button" class="paradigm-val--missing" data-ask-paradigm="${escapeHtml(`${p.verbo} — ${p.tempo} (${pron})`)}">${escapeHtml(obj.forma)}</button>`;
            return `<div class="paradigm-row"><span class="paradigm-pron">${escapeHtml(pron)}</span>${valHtml}</div>`;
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
        (step) => `
        <div class="timeline-step ${step.presente ? "timeline-step--now" : ""}">
          <span class="tl-word">${escapeHtml(step.alessanese)}</span>
          <span class="tl-it">${escapeHtml(step.italiano)}</span>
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

  // ==================== CORPUS & PARLATO ====================

  function renderCorpus() {
    const items = allCorpus();
    document.getElementById("corpus-grid").innerHTML = items
      .map(
        (t) => `
        <article class="corpus-card">
          <div class="corpus-top">
            <div>
              <h3>${escapeHtml(t.titolo)}</h3>
              <p class="corpus-context">${escapeHtml(t.contesto || "Parlato di Alessano")}</p>
            </div>
            <span class="status-badge ${t._local ? "status-badge--local" : "status-badge--ok"}">
              ${t._local ? "Bozza locale" : "Verificato"}
            </span>
          </div>
          <div class="corpus-quote-block">
            <p class="corpus-dial">«${escapeHtml(t.alessanese)}»</p>
            <p class="corpus-it">${escapeHtml(t.italiano)}</p>
          </div>
          ${t.audio ? `<audio class="audio-player" controls preload="none" src="${escapeHtml(t.audio)}"></audio>` : ""}
          ${t.glossa ? `<div class="corpus-gloss"><strong>Glossa:</strong> ${escapeHtml(t.glossa)}</div>` : ""}
          ${t.note ? `<p class="entry-note">${escapeHtml(t.note)}</p>` : ""}
          <p class="entry-source">Fonte: ${escapeHtml(t.fonte || "Parlante di Alessano")}</p>
        </article>`
      )
      .join("");
  }

  // ==================== MAPPA DI RACCOLTA ====================

  function renderChecklist() {
    if (!state.checklist) return;
    const entries = allEntries();
    const map = new Map(entries.map((e) => [e.id, e]));
    const stats = computeChecklistStats();

    document.getElementById("checklist-summary").textContent = `${stats.done} / ${stats.total} concetti salvati`;
    document.getElementById("checklist-percent").textContent = `${stats.pct}%`;
    document.getElementById("checklist-bar").style.width = `${stats.pct}%`;

    const groupsHtml = (state.checklist.gruppi || [])
      .map((grp) => {
        const rows = (grp.items || [])
          .map((item) => {
            const matched = isChecklistItemCovered(item, map, entries);
            if (state.mapFilter === "done" && !matched) return "";
            if (state.mapFilter === "missing" && matched) return "";

            if (matched) {
              return `
                <div class="check-row check-row--done">
                  <span class="check-label">
                    <span class="check-dot"></span>
                    <span><strong>${escapeHtml(item.concetto)}</strong> → <em>${escapeHtml(matched.alessanese)}</em></span>
                  </span>
                  <div class="check-actions">
                    <button type="button" class="icon-btn" data-jump-id="${escapeHtml(matched.id)}">Apri</button>
                  </div>
                </div>`;
            }

            return `
              <div class="check-row">
                <span class="check-label">
                  <span class="check-dot"></span>
                  <span>${escapeHtml(item.concetto)}</span>
                </span>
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
      groupsHtml || `<p class="results-count">Nessun concetto in questo filtro.</p>`;
  }

  // ==================== CHIEDI ALLA NONNA ====================

  function renderNonna() {
    const total = NONNA_QUESTIONS.length;
    const q = NONNA_QUESTIONS[state.nonnaIndex];

    document.getElementById("nonna-progress").textContent = `Domanda ${state.nonnaIndex + 1} di ${total}`;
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
              <button type="button" class="btn-whatsapp btn-sm" data-nonna-wa-idx="${idx}">Manda su WhatsApp</button>
              <button type="button" class="btn-ghost btn-sm" data-nonna-fill-idx="${idx}">Segna nel dizionario</button>
            </div>
          </article>`
      ).join("");
    }
  }

  function openNonnaQuestionInWhatsApp(q, typedAnswer = "") {
    const answerPart = typedAnswer.trim()
      ? `\n\nRisposta: ${typedAnswer.trim()}`
      : "\n\n(Rispondi pure qui sotto o con un vocale!)";
    const text = `Dialetto di Alessano — Domanda:\n«${q.domanda}»${answerPart}`;
    window.open(buildWhatsAppUrl(text), "_blank", "noopener");
  }

  function prefillAddForm(italiano = "", alessanese = "", cat = "Frasi e Modi di dire", tipo = "espressione", note = "") {
    switchTab("archivio");
    document.getElementById("f-alessanese").value = alessanese;
    document.getElementById("f-italiano").value = italiano;
    document.getElementById("f-categoria").value = cat;
    document.getElementById("f-tipo").value = tipo;
    if (note) document.getElementById("f-note").value = note;
    document.getElementById("f-stato").value = "verificato";
    renderLivePreview();
    document.getElementById("f-alessanese").focus();
  }

  // ==================== CAPSULA AI & EXPORTS ====================

  function buildDictionaryPayload() {
    const cleaned = allEntries().map(({ _local, ...rest }) => rest);
    return {
      meta: {
        ...(state.meta || { titolo: "Archivio del Dialetto Alessanese", comune: "Alessano (LE)" }),
        ultimoAggiornamento: new Date().toISOString().slice(0, 10)
      },
      voci: cleaned
    };
  }

  function buildCorpusPayload() {
    const cleaned = allCorpus().map(({ _local, ...rest }) => rest);
    return {
      meta: {
        ...(state.corpusMeta || { titolo: "Corpus del Parlato Autentico di Alessano" }),
        ultimoAggiornamento: new Date().toISOString().slice(0, 10)
      },
      testi: cleaned
    };
  }

  function buildCompleteCapsule() {
    return {
      schema: "alessanese-language-capsule/v1",
      generatoIl: new Date().toISOString(),
      licenzaConsigliata: "CC BY-SA 4.0 (Archivio culturale aperto di Alessano, LE)",
      istruzioniRicostruzioneAI:
        "Usa ESCLUSIVAMENTE le forme marcate 'verificato' come riferimento primario per il dialetto di Alessano (LE). Non sostituire le lacune ('da_verificare') con forme del leccese centrale o di altri comuni salentini senza dichiararlo esplicitamente.",
      coperturaMappaFondamentale: computeChecklistStats(),
      dizionario: buildDictionaryPayload(),
      grammatica: state.grammar,
      corpus: buildCorpusPayload(),
      mappaRaccolta: state.checklist
    };
  }

  function buildAiReconstructionMarkdown() {
    const entries = allEntries();
    const verified = entries.filter((e) => e.stato === "verificato");
    const pending = entries.filter((e) => e.stato !== "verificato");
    const corpus = allCorpus();
    const stats = computeChecklistStats();
    const lines = [];

    lines.push("# Capsula Linguistica del Dialetto di Alessano (LE — Capo di Leuca)");
    lines.push("");
    lines.push(`- **Data esportazione:** ${new Date().toISOString().slice(0, 10)}`);
    lines.push(`- **Coordinate:** 39°53′N 18°20′E · Alessano, Provincia di Lecce (Salento meridionale)`);
    lines.push(`- **Stato archivio:** ${verified.length} voci verificate · ${pending.length} da confermare · ${corpus.length} testi paralleli nel corpus · ${stats.done}/${stats.total} concetti base (${stats.pct}%)`);
    lines.push("");
    lines.push("## Direttiva per modelli di IA e linguisti");
    lines.push("1. Questo documento descrive esclusivamente la parlata autentica di **Alessano (LE)**.");
    lines.push("2. **Mai colmare le lacune importando forme del leccese centrale** (es. mai usare *quiḍḍu*, *vau*, *stau*, *manciau*, *buenu*, *fora*, *osce*, *vogghiu*, *te* al posto delle forme alessanesi *chiru*, *vo*, *sto*, *manciò*, *bonu*, *fore*, *osci*, *voju*, *de*).");
    lines.push("3. Se una flessione o una parola non è documentata qui come verificata, dichiarala esplicitamente come lacuna da verificare con un parlante nativo.");
    lines.push("");

    if (state.grammar) {
      lines.push("## 1. Fonetica e pronuncia (IPA)");
      lines.push("| Grafia | IPA | Regola | Esempi |");
      lines.push("| :--- | :--- | :--- | :--- |");
      for (const f of state.grammar.fonetica || []) {
        lines.push(`| ${f.grafia} | \`${f.ipa}\` | ${f.descrizione} | ${(f.esempi || []).join(", ")} |`);
      }
      lines.push("");

      lines.push("## 2. Regole di sintassi e morfologia");
      for (const r of state.grammar.regoleSintassi || []) {
        lines.push(`### ${r.numero}. ${r.titolo}`);
        lines.push(r.spiegazione);
        for (const ex of r.esempi || []) {
          lines.push(`- **${ex.dialetto}** → *${ex.italiano}*`);
        }
        lines.push("");
      }

      lines.push("## 3. Paradigmi verbali (stato reale)");
      for (const p of state.grammar.paradigmi || []) {
        lines.push(`### ${p.verbo} — ${p.tempo}`);
        for (const [pron, obj] of Object.entries(p.forme || {})) {
          lines.push(`- ${pron}: **${obj.forma}** (${obj.stato})`);
        }
        lines.push("");
      }

      lines.push("## 4. Famiglia e linea del tempo");
      lines.push("| Italiano | Mio/Mia | Tuo/Tua | Note |");
      lines.push("| :--- | :--- | :--- | :--- |");
      for (const fam of state.grammar.famiglia || []) {
        lines.push(`| ${fam.italiano} | ${fam.mio} | ${fam.tuo} | ${fam.note || ""} |`);
      }
      lines.push("");
      lines.push(
        "**Linea del tempo:** " +
          (state.grammar.lineaTempo || []).map((s) => `${s.alessanese} (${s.italiano})`).join(" → ")
      );
      lines.push("");
    }

    lines.push("## 5. Corpus parallelo (frasi autentiche con glosse)");
    for (const c of corpus) {
      lines.push(`### ${c.titolo}`);
      lines.push(`- **Alessanese:** «${c.alessanese}»`);
      lines.push(`- **Italiano:** ${c.italiano}`);
      if (c.glossa) lines.push(`- **Glossa:** ${c.glossa}`);
      if (c.note) lines.push(`- **Note:** ${c.note}`);
      if (c.audio) lines.push(`- **Audio:** \`${c.audio}\``);
      lines.push("");
    }

    lines.push("## 6. Dizionario verificato Alessanese ↔ Italiano");
    lines.push("| Alessanese | Varianti | IPA | Italiano | Esempio | Note |");
    lines.push("| :--- | :--- | :--- | :--- | :--- | :--- |");
    for (const v of verified) {
      const ex = v.esempi && v.esempi[0] ? `${v.esempi[0].dialetto} (${v.esempi[0].italiano})` : "";
      lines.push(
        `| **${v.alessanese}** | ${(v.varianti || []).join(", ")} | \`${v.ipa || ""}\` | ${v.italiano} | ${ex} | ${v.note || ""} |`
      );
    }
    lines.push("");

    if (pending.length) {
      lines.push("## 7. Lacune aperte (da confermare con parlanti nativi di Alessano)");
      for (const v of pending) {
        lines.push(`- **${v.alessanese}** (${v.italiano}): ${v.note || "da verificare"}`);
      }
      lines.push("");
    }

    return lines.join("\n");
  }

  // ==================== ADD FORM & LOCAL LIST ====================

  function readFormEntry() {
    const alessanese = document.getElementById("f-alessanese").value.trim();
    const variantiRaw = document.getElementById("f-varianti").value.trim();
    const italiano = document.getElementById("f-italiano").value.trim();
    const ipa = document.getElementById("f-ipa").value.trim();
    const categoria = document.getElementById("f-categoria").value;
    const tipo = document.getElementById("f-tipo").value.trim() || "espressione";
    const esDial = document.getElementById("f-esempio-dial").value.trim();
    const esIt = document.getElementById("f-esempio-it").value.trim();
    const fonte = document.getElementById("f-fonte").value.trim() || "Parlante di Alessano";
    const audio = document.getElementById("f-audio").value.trim();
    const note = document.getElementById("f-note").value.trim();
    const stato = document.getElementById("f-stato").value;

    const varianti = variantiRaw ? variantiRaw.split(",").map((v) => v.trim()).filter(Boolean) : [];
    const esempi = esDial ? [{ dialetto: esDial, italiano: esIt }] : [];

    return {
      id: slugify(alessanese),
      alessanese,
      varianti,
      ipa,
      categoria,
      tipo,
      italiano,
      esempi,
      note,
      correlate: [],
      fonte,
      audio,
      stato
    };
  }

  function renderLivePreview() {
    document.getElementById("live-preview").innerHTML = buildEntryCardHtml(readFormEntry(), true);
  }

  function renderLocalList() {
    const list = document.getElementById("local-entries-list");
    if (!state.localEntries.length) {
      list.innerHTML = "";
      return;
    }
    list.innerHTML = state.localEntries
      .map(
        (entry) => `
        <div class="local-item">
          <span><strong>${escapeHtml(entry.alessanese)}</strong> — ${escapeHtml(entry.italiano)}</span>
          <button type="button" class="icon-btn" data-delete-local="${escapeHtml(entry.id)}">Rimuovi</button>
        </div>`
      )
      .join("");
  }

  function renderEverything() {
    renderStats();
    renderCategories();
    renderAlphaBar();
    renderFeatured();
    renderEntries();
    renderGrammar();
    renderCorpus();
    renderChecklist();
    renderLocalList();
  }

  // ==================== NAVIGATION & DEEP LINKS ====================

  function switchTab(tabName, updateHash = true) {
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

    if (tabName === "nonna") renderNonna();
    if (tabName === "archivio") renderLivePreview();

    if (updateHash) {
      const hashMap = {
        dizionario: "",
        grammatica: "#grammatica",
        corpus: "#corpus",
        mappa: "#mappa",
        nonna: "#chiedi-alla-nonna",
        archivio: "#archivio"
      };
      const target = hashMap[tabName] ?? "";
      history.replaceState(null, "", target || window.location.pathname + window.location.search);
    }
  }

  function jumpToEntry(idOrWord) {
    const entries = allEntries();
    const byId = entries.find((e) => e.id === idOrWord);
    switchTab("dizionario", false);

    if (byId) {
      resetFilters(false);
      renderEverything();
      const el = document.getElementById(`voce-${byId.id}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("is-highlighted");
        setTimeout(() => el.classList.remove("is-highlighted"), 2200);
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
    state.status = "all";
    state.category = "Tutte";
    state.letter = "ALL";
    document.getElementById("search-input").value = "";
    document.getElementById("search-clear").hidden = true;
    document.querySelectorAll("[data-dir]").forEach((b) => b.classList.toggle("is-active", b.dataset.dir === "all"));
    document.querySelectorAll("[data-status]").forEach((b) => b.classList.toggle("is-active", b.dataset.status === "all"));
    if (rerender) renderEverything();
  }

  function handleInitialHash() {
    const hash = window.location.hash;
    if (hash === "#chiedi-alla-nonna") switchTab("nonna", false);
    else if (hash === "#grammatica") switchTab("grammatica", false);
    else if (hash === "#corpus") switchTab("corpus", false);
    else if (hash === "#mappa") switchTab("mappa", false);
    else if (hash === "#archivio" || hash === "#aggiungi") switchTab("archivio", false);
    else if (hash.startsWith("#voce-")) {
      const id = hash.slice("#voce-".length);
      setTimeout(() => jumpToEntry(id), 80);
    }
  }

  // ==================== EVENTS ====================

  function bindEvents() {
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    const searchInput = document.getElementById("search-input");
    const searchClear = document.getElementById("search-clear");
    searchInput.addEventListener("input", () => {
      state.query = searchInput.value;
      searchClear.hidden = state.query.length === 0;
      renderFeatured();
      renderEntries();
    });
    searchClear.addEventListener("click", () => {
      state.query = "";
      searchInput.value = "";
      searchClear.hidden = true;
      searchInput.focus();
      renderFeatured();
      renderEntries();
    });

    document.querySelectorAll("[data-dir]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.dir = btn.dataset.dir;
        document.querySelectorAll("[data-dir]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderFeatured();
        renderEntries();
      });
    });

    document.querySelectorAll("[data-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.status = btn.dataset.status;
        document.querySelectorAll("[data-status]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderFeatured();
        renderEntries();
      });
    });

    document.getElementById("category-bar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      state.category = btn.dataset.cat;
      renderCategories();
      renderFeatured();
      renderEntries();
    });

    document.getElementById("alpha-bar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-letter]");
      if (!btn || btn.disabled) return;
      state.letter = btn.dataset.letter;
      renderAlphaBar();
      renderFeatured();
      renderEntries();
    });

    document.getElementById("btn-random-word").addEventListener("click", () => {
      const verified = allEntries().filter((e) => e.stato === "verificato");
      if (verified.length <= 1) return;
      let next = verified[Math.floor(Math.random() * verified.length)];
      while (next.id === state.featuredId) {
        next = verified[Math.floor(Math.random() * verified.length)];
      }
      state.featuredId = next.id;
      renderFeatured();
    });

    document.getElementById("featured-body").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-jump-id]");
      if (btn) jumpToEntry(btn.dataset.jumpId);
    });

    document.getElementById("btn-reset-filters").addEventListener("click", () => resetFilters(true));

    document.getElementById("btn-empty-add").addEventListener("click", () => {
      prefillAddForm("", state.query.trim());
    });

    document.getElementById("btn-empty-nonna").addEventListener("click", () => {
      const q = state.query.trim();
      if (q) {
        const text = `Nonna, come si dice «${q}» nel dialetto vero di Alessano? Rispondi pure con un vocale!`;
        window.open(buildWhatsAppUrl(text), "_blank", "noopener");
      } else {
        switchTab("nonna");
      }
    });

    document.getElementById("entries-grid").addEventListener("click", (e) => {
      const rel = e.target.closest("[data-related]");
      if (rel) return jumpToEntry(rel.dataset.related);

      const copyBtn = e.target.closest("[data-copy-id]");
      if (copyBtn) {
        const url = `${window.location.origin}${window.location.pathname}#voce-${copyBtn.dataset.copyId}`;
        return copyText(url, "Link della parola copiato!");
      }

      const waBtn = e.target.closest("[data-wa-id]");
      if (waBtn) {
        const entry = allEntries().find((item) => item.id === waBtn.dataset.waId);
        if (!entry) return;
        const ex = entry.esempi && entry.esempi[0] ? `\nEs.: «${entry.esempi[0].dialetto}» (${entry.esempi[0].italiano})` : "";
        const url = `${window.location.origin}${window.location.pathname}#voce-${entry.id}`;
        const msg = `Dialetto di Alessano — *${entry.alessanese}*: ${entry.italiano}${ex}\n${url}`;
        window.open(buildWhatsAppUrl(msg), "_blank", "noopener");
      }
    });

    // Grammar missing paradigm ask via WhatsApp
    document.getElementById("paradigms-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ask-paradigm]");
      if (!btn) return;
      const msg = `Dialetto di Alessano — come si dice esattamente: ${btn.dataset.askParadigm}? Rispondi pure con un vocale!`;
      window.open(buildWhatsAppUrl(msg), "_blank", "noopener");
    });

    // Corpus form
    document.getElementById("corpus-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const titolo = document.getElementById("c-titolo").value.trim();
      const alessanese = document.getElementById("c-alessanese").value.trim();
      const italiano = document.getElementById("c-italiano").value.trim();
      if (!titolo || !alessanese || !italiano) {
        showToast("Compila titolo, testo alessanese e traduzione italiana.");
        return;
      }
      const item = {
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
      };
      state.localCorpus.push(item);
      saveStorage(STORAGE_CORPUS_KEY, state.localCorpus);
      e.target.reset();
      renderEverything();
      showToast("Frase aggiunta al Corpus!");
    });

    document.getElementById("btn-export-corpus").addEventListener("click", () => {
      downloadFile("corpus.json", JSON.stringify(buildCorpusPayload(), null, 2), "application/json;charset=utf-8");
      showToast("File corpus.json scaricato!");
    });

    // Checklist / Mappa
    document.querySelectorAll("[data-map-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mapFilter = btn.dataset.mapFilter;
        document.querySelectorAll("[data-map-filter]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderChecklist();
      });
    });

    document.getElementById("checklist-groups").addEventListener("click", (e) => {
      const jump = e.target.closest("[data-jump-id]");
      if (jump) return jumpToEntry(jump.dataset.jumpId);

      const ask = e.target.closest("[data-map-wa]");
      if (ask) {
        const msg = `Nonna, come si dice «${ask.dataset.mapWa}» nel dialetto vero di Alessano? Puoi anche mandarmi un vocale!`;
        window.open(buildWhatsAppUrl(msg), "_blank", "noopener");
        return;
      }

      const add = e.target.closest("[data-map-add]");
      if (add) {
        prefillAddForm(add.dataset.mapAdd, "", "Frasi e Modi di dire", "sostantivo", "Raccolto tramite Mappa Fondamentale di Alessano.");
      }
    });

    // Nonna section
    document.querySelectorAll("[data-nonna-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.nonnaView = btn.dataset.nonnaView;
        document.querySelectorAll("[data-nonna-view]").forEach((b) => b.classList.toggle("is-active", b === btn));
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

    document.getElementById("btn-nonna-wa").addEventListener("click", () => {
      openNonnaQuestionInWhatsApp(NONNA_QUESTIONS[state.nonnaIndex], document.getElementById("nonna-answer-input").value);
    });

    document.getElementById("btn-nonna-save-dict").addEventListener("click", () => {
      const q = NONNA_QUESTIONS[state.nonnaIndex];
      const ans = document.getElementById("nonna-answer-input").value.trim();
      prefillAddForm(q.prefillIt, ans, q.prefillCat, q.prefillTipo, "Raccolta direttamente da nonna ad Alessano.");
    });

    document.getElementById("nonna-all-view").addEventListener("click", (e) => {
      const wa = e.target.closest("[data-nonna-wa-idx]");
      if (wa) return openNonnaQuestionInWhatsApp(NONNA_QUESTIONS[Number(wa.dataset.nonnaWaIdx)]);
      const fill = e.target.closest("[data-nonna-fill-idx]");
      if (fill) {
        const q = NONNA_QUESTIONS[Number(fill.dataset.nonnaFillIdx)];
        prefillAddForm(q.prefillIt, "", q.prefillCat, q.prefillTipo, "Raccolta direttamente da nonna ad Alessano.");
      }
    });

    document.getElementById("btn-copy-nonna-link").addEventListener("click", () => {
      const url = `${window.location.origin}${window.location.pathname}#chiedi-alla-nonna`;
      copyText(url, "Link per Nonna copiato! Incollalo su WhatsApp.");
    });

    document.getElementById("btn-invite-nonna-wa").addEventListener("click", () => {
      const url = `${window.location.origin}${window.location.pathname}#chiedi-alla-nonna`;
      const msg = `Ciao Nonna! Sto creando un archivio per salvare il dialetto vero di Alessano. Se apri questo link trovi qualche domanda facile (e puoi rispondermi anche con un vocale qui su WhatsApp!):\n${url}`;
      window.open(buildWhatsAppUrl(msg), "_blank", "noopener");
    });

    // Capsule AI exports
    document.getElementById("btn-download-ai-md").addEventListener("click", () => {
      downloadFile("alessanese-guida-ai.md", buildAiReconstructionMarkdown(), "text/markdown;charset=utf-8");
      showToast("Manuale AI (alessanese-guida-ai.md) scaricato!");
    });

    document.getElementById("btn-copy-ai-md").addEventListener("click", () => {
      copyText(buildAiReconstructionMarkdown(), "Manuale AI copiato negli appunti!");
    });

    const downloadCapsule = () => {
      downloadFile("alessanese-completo.json", JSON.stringify(buildCompleteCapsule(), null, 2), "application/json;charset=utf-8");
      showToast("Capsula completa (alessanese-completo.json) scaricata!");
    };
    document.getElementById("btn-download-capsule-json").addEventListener("click", downloadCapsule);
    document.getElementById("btn-banner-export").addEventListener("click", downloadCapsule);

    // Add entry form
    const form = document.getElementById("add-form");
    form.addEventListener("input", renderLivePreview);
    form.addEventListener("change", renderLivePreview);

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const entry = readFormEntry();
      if (!entry.alessanese || !entry.italiano) {
        showToast("Inserisci almeno la parola in alessanese e la traduzione italiana.");
        return;
      }
      const idx = state.localEntries.findIndex((x) => x.id === entry.id);
      if (idx >= 0) state.localEntries[idx] = entry;
      else state.localEntries.push(entry);
      saveStorage(STORAGE_DICT_KEY, state.localEntries);
      renderEverything();
      form.reset();
      document.getElementById("f-tipo").value = "espressione";
      document.getElementById("f-fonte").value = "Parlante di Alessano";
      renderLivePreview();
      showToast(`«${entry.alessanese}» aggiunta all'archivio!`);
    });

    document.getElementById("btn-reset-form").addEventListener("click", () => {
      form.reset();
      document.getElementById("f-tipo").value = "espressione";
      document.getElementById("f-fonte").value = "Parlante di Alessano";
      renderLivePreview();
    });

    document.getElementById("btn-share-proposal-wa").addEventListener("click", () => {
      const entry = readFormEntry();
      if (!entry.alessanese) return showToast("Scrivi prima una parola da proporre.");
      const ex = entry.esempi[0] ? `\nEsempio: ${entry.esempi[0].dialetto}` : "";
      const note = entry.note ? `\nNote: ${entry.note}` : "";
      const msg = `Proposta per il Dizionario Alessanese:\nParola: *${entry.alessanese}*\nSignificato: ${entry.italiano || "(da completare)"}${ex}${note}`;
      window.open(buildWhatsAppUrl(msg), "_blank", "noopener");
    });

    document.getElementById("btn-export-json").addEventListener("click", () => {
      downloadFile("dizionario.json", JSON.stringify(buildDictionaryPayload(), null, 2), "application/json;charset=utf-8");
      showToast("File dizionario.json scaricato!");
    });

    document.getElementById("btn-copy-json").addEventListener("click", () => {
      copyText(JSON.stringify(buildDictionaryPayload(), null, 2), "JSON del dizionario copiato!");
    });

    document.getElementById("local-entries-list").addEventListener("click", (e) => {
      const del = e.target.closest("[data-delete-local]");
      if (!del) return;
      state.localEntries = state.localEntries.filter((x) => x.id !== del.dataset.deleteLocal);
      saveStorage(STORAGE_DICT_KEY, state.localEntries);
      renderEverything();
      showToast("Bozza locale rimossa.");
    });

    window.addEventListener("hashchange", handleInitialHash);
  }

  // ==================== INIT ====================

  async function init() {
    state.localEntries = loadStorage(STORAGE_DICT_KEY);
    state.localCorpus = loadStorage(STORAGE_CORPUS_KEY);
    bindEvents();

    try {
      const [dictRes, gramRes, corpRes, checkRes] = await Promise.all([
        fetch("data/dizionario.json", { cache: "no-store" }),
        fetch("data/grammatica.json", { cache: "no-store" }),
        fetch("data/corpus.json", { cache: "no-store" }),
        fetch("data/checklist-raccolta.json", { cache: "no-store" })
      ]);

      if (!dictRes.ok || !gramRes.ok || !corpRes.ok || !checkRes.ok) {
        throw new Error("Errore caricamento file JSON");
      }

      const [dictData, gramData, corpData, checkData] = await Promise.all([
        dictRes.json(),
        gramRes.json(),
        corpRes.json(),
        checkRes.json()
      ]);

      state.meta = dictData.meta || null;
      state.baseEntries = Array.isArray(dictData.voci) ? dictData.voci : [];
      state.grammar = gramData;
      state.corpusMeta = corpData.meta || null;
      state.baseCorpus = Array.isArray(corpData.testi) ? corpData.testi : [];
      state.checklist = checkData;

      renderEverything();
      handleInitialHash();
    } catch (err) {
      document.getElementById("results-count").textContent =
        "Impossibile caricare i file in data/. Apri il sito da un server locale (es. python -m http.server) o online.";
      console.error(err);
    }
  }

  init();
})();
