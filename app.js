(() => {
  "use strict";

  const STORAGE_KEY = "dialetto_alessanese_local_v1";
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
      id: "q-non-lo-so",
      categoria: "Frasi di ogni giorno",
      domanda: "Come dici in alessanese «Non lo so» e «Non ho voglia»?",
      suggerimento: "Dille proprio come ti vengono naturali parlando in famiglia.",
      prefillIt: "non lo so / non ho voglia",
      prefillCat: "Frasi e Modi di dire",
      prefillTipo: "espressione"
    },
    {
      id: "q-cucina-domenica",
      categoria: "Cucina e Casa",
      domanda: "Come si chiamavano in dialetto i piatti della domenica o il pane, l'olio, le olive e il vino?",
      suggerimento: "Anche solo 3 o 4 parole della cucina di una volta ad Alessano!",
      prefillIt: "termini della cucina tradizionale di Alessano",
      prefillCat: "Cucina e Casa",
      prefillTipo: "sostantivo"
    },
    {
      id: "q-meteo-venti",
      categoria: "Meteo e Campagna",
      domanda: "Oltre a «covutu», «faugnu» e «sta la mina», che parole usi per il vento, la tramontana, i lampi o la rugiada?",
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
      id: "q-arrabbiarsi",
      categoria: "Frasi di ogni giorno",
      domanda: "Che espressioni simpatiche si usano ad Alessano quando uno è testardo, distratto o ti fa perdere la pazienza?",
      suggerimento: "I modi di dire affettuosi o ironici del paese sono oro puro.",
      prefillIt: "modo di dire / esclamazione",
      prefillCat: "Frasi e Modi di dire",
      prefillTipo: "espressione"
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
      id: "q-parola-preferita",
      categoria: "Memoria viva",
      domanda: "C'è una parola vecchia di Alessano che oggi i giovani non usano più e che non vorresti far dimenticare?",
      suggerimento: "Qualunque parola ti venga in mente: attrezzi, vestiti, giochi, feste.",
      prefillIt: "parola antica di Alessano",
      prefillCat: "Frasi e Modi di dire",
      prefillTipo: "sostantivo"
    }
  ];

  const state = {
    meta: null,
    baseEntries: [],
    localEntries: [],
    query: "",
    dir: "all",
    status: "all",
    category: "Tutte",
    letter: "ALL",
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
    return normalize(str)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || `voce-${Date.now()}`;
  }

  function firstLetter(word) {
    const clean = normalize(word).replace(/^[^a-z]+/, "");
    return clean ? clean[0].toUpperCase() : "#";
  }

  function allEntries() {
    const map = new Map();
    for (const item of state.baseEntries) {
      map.set(item.id, { ...item, _local: false });
    }
    for (const item of state.localEntries) {
      map.set(item.id, { ...item, _local: true });
    }
    return Array.from(map.values()).sort((a, b) =>
      normalize(a.alessanese).localeCompare(normalize(b.alessanese), "it")
    );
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

  function loadLocalEntries() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLocalEntries() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.localEntries));
    } catch {
      showToast("Impossibile salvare nel browser.");
    }
  }

  // ==================== FILTERING ====================

  function matchesQuery(entry, normQ) {
    if (!normQ) return true;
    const dialFields = [
      entry.alessanese,
      ...(entry.varianti || []),
      ...(entry.esempi || []).map((e) => e.dialetto)
    ].map(normalize);

    const itFields = [
      entry.italiano,
      entry.note,
      entry.categoria,
      ...(entry.esempi || []).map((e) => e.italiano)
    ].map(normalize);

    if (state.dir === "alessanese") {
      return dialFields.some((f) => f.includes(normQ));
    }
    if (state.dir === "italiano") {
      return itFields.some((f) => f.includes(normQ));
    }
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

  // ==================== RENDERERS ====================

  function renderStats() {
    const entries = allEntries();
    const verified = entries.filter((e) => e.stato === "verificato").length;
    const pending = entries.filter((e) => e.stato !== "verificato").length;

    document.getElementById("stat-voci").textContent = String(entries.length);
    document.getElementById("stat-verificate").textContent = String(verified);
    document.getElementById("stat-da-confermare").textContent = String(pending);

    const localCount = state.localEntries.length;
    document.getElementById("local-count").textContent = String(localCount);
    document.getElementById("export-local-count").textContent = String(localCount);
    document.getElementById("local-banner").hidden = localCount === 0;
  }

  function renderCategories() {
    const entries = allEntries();
    const counts = new Map();
    for (const e of entries) {
      counts.set(e.categoria, (counts.get(e.categoria) || 0) + 1);
    }
    const cats = ["Tutte", ...Array.from(counts.keys()).sort((a, b) => a.localeCompare(b, "it"))];
    const bar = document.getElementById("category-bar");
    bar.innerHTML = cats
      .map((cat) => {
        const count = cat === "Tutte" ? entries.length : counts.get(cat) || 0;
        const active = state.category === cat ? "is-active" : "";
        return `<button type="button" class="cat-pill ${active}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)} (${count})</button>`;
      })
      .join("");
  }

  function renderAlphaBar() {
    const lettersPresent = new Set(allEntries().map((e) => firstLetter(e.alessanese)));
    const bar = document.getElementById("alpha-bar");
    const allBtn = `<button type="button" class="alpha-btn ${state.letter === "ALL" ? "is-active" : ""}" data-letter="ALL">Tutte</button>`;
    const letterBtns = ALPHABET.map((ch) => {
      const present = lettersPresent.has(ch);
      const active = state.letter === ch ? "is-active" : "";
      return `<button type="button" class="alpha-btn ${active}" data-letter="${ch}" ${present ? "" : "disabled"}>${ch}</button>`;
    }).join("");
    bar.innerHTML = allBtn + letterBtns;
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
        <p class="featured-word">${escapeHtml(word.alessanese)}</p>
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

    const noteHtml = entry.note ? `<p class="entry-note">${escapeHtml(entry.note)}</p>` : "";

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
            <h3 class="entry-word">${escapeHtml(entry.alessanese || "Nuova parola")}</h3>
            ${variantsHtml}
          </div>
          ${badgeHtml}
        </div>
        <div class="entry-tags">
          <span class="tag-pill">${escapeHtml(entry.categoria || "Frasi e Modi di dire")}</span>
          ${entry.tipo ? `<span class="tag-pill tag-pill--type">${escapeHtml(entry.tipo)}</span>` : ""}
        </div>
        <p class="entry-translation">${escapeHtml(entry.italiano || "Traduzione in italiano…")}</p>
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
    const resetBtn = document.getElementById("btn-reset-filters");

    resetBtn.hidden = !hasActiveFilters();
    document.getElementById("results-count").textContent =
      filtered.length === total
        ? `${total} voci nell'archivio di Alessano`
        : `${filtered.length} ${filtered.length === 1 ? "voce trovata" : "voci trovate"} su ${total}`;

    if (!filtered.length) {
      grid.innerHTML = "";
      empty.hidden = false;
      const qText = state.query.trim();
      document.getElementById("empty-state-text").textContent = qText
        ? `«${qText}» non è ancora nell'archivio. Puoi aggiungerla tu o chiederla a tua nonna!`
        : "Nessuna voce corrisponde ai filtri selezionati.";
      return;
    }

    empty.hidden = true;
    grid.innerHTML = filtered.map((entry) => buildEntryCardHtml(entry, false)).join("");
  }

  function renderAllDictionary() {
    renderStats();
    renderCategories();
    renderAlphaBar();
    renderFeatured();
    renderEntries();
    renderLocalList();
  }

  // ==================== CHIEDI ALLA NONNA ====================

  function buildWhatsAppUrl(text) {
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  function renderNonna() {
    const total = NONNA_QUESTIONS.length;
    const q = NONNA_QUESTIONS[state.nonnaIndex];

    document.getElementById("nonna-progress").textContent = `Domanda ${state.nonnaIndex + 1} di ${total}`;
    document.getElementById("nonna-q-cat").textContent = q.categoria;
    document.getElementById("nonna-q-num").textContent = `${state.nonnaIndex + 1} / ${total}`;
    document.getElementById("nonna-q-text").textContent = q.domanda;
    document.getElementById("nonna-q-hint").textContent = q.suggerimento;

    const singleView = document.getElementById("nonna-single-view");
    const allView = document.getElementById("nonna-all-view");
    singleView.hidden = state.nonnaView !== "single";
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
          </article>
        `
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

  function prefillAddFormFromQuestion(q, typedAnswer = "") {
    switchTab("aggiungi");
    document.getElementById("f-alessanese").value = typedAnswer.trim();
    document.getElementById("f-italiano").value = q.prefillIt || "";
    document.getElementById("f-categoria").value = q.prefillCat || "Frasi e Modi di dire";
    document.getElementById("f-tipo").value = q.prefillTipo || "espressione";
    document.getElementById("f-note").value = "Raccolta direttamente da nonna ad Alessano.";
    document.getElementById("f-stato").value = "verificato";
    renderLivePreview();
    document.getElementById("f-alessanese").focus();
  }

  // ==================== ADD ENTRY & EXPORT ====================

  function readFormEntry() {
    const alessanese = document.getElementById("f-alessanese").value.trim();
    const variantiRaw = document.getElementById("f-varianti").value.trim();
    const italiano = document.getElementById("f-italiano").value.trim();
    const categoria = document.getElementById("f-categoria").value;
    const tipo = document.getElementById("f-tipo").value.trim() || "espressione";
    const esDial = document.getElementById("f-esempio-dial").value.trim();
    const esIt = document.getElementById("f-esempio-it").value.trim();
    const note = document.getElementById("f-note").value.trim();
    const stato = document.getElementById("f-stato").value;

    const varianti = variantiRaw
      ? variantiRaw.split(",").map((v) => v.trim()).filter(Boolean)
      : [];

    const esempi = esDial ? [{ dialetto: esDial, italiano: esIt }] : [];

    return {
      id: slugify(alessanese),
      alessanese,
      varianti,
      categoria,
      tipo,
      italiano,
      esempi,
      note,
      correlate: [],
      stato
    };
  }

  function renderLivePreview() {
    const preview = readFormEntry();
    document.getElementById("live-preview").innerHTML = buildEntryCardHtml(preview, true);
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

  function buildExportPayload() {
    const cleanedEntries = allEntries().map(({ _local, ...rest }) => rest);
    return {
      meta: {
        ...(state.meta || {
          titolo: "Archivio del Dialetto Alessanese",
          comune: "Alessano (LE)",
          area: "Capo di Leuca · Salento meridionale"
        }),
        ultimoAggiornamento: new Date().toISOString().slice(0, 10)
      },
      voci: cleanedEntries
    };
  }

  function downloadUpdatedJson() {
    const json = JSON.stringify(buildExportPayload(), null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dizionario.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("File dizionario.json scaricato!");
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
    if (tabName === "aggiungi") renderLivePreview();

    if (updateHash) {
      const hashMap = {
        dizionario: "",
        grammatica: "#grammatica",
        nonna: "#chiedi-alla-nonna",
        aggiungi: "#aggiungi"
      };
      const target = hashMap[tabName] ?? "";
      if (target) {
        history.replaceState(null, "", target);
      } else {
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    }
  }

  function jumpToEntry(idOrWord) {
    const entries = allEntries();
    const byId = entries.find((e) => e.id === idOrWord);
    switchTab("dizionario", false);

    if (byId) {
      resetFilters(false);
      renderAllDictionary();
      const el = document.getElementById(`voce-${byId.id}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("is-highlighted");
        setTimeout(() => el.classList.remove("is-highlighted"), 2200);
        history.replaceState(null, "", `#voce-${byId.id}`);
      }
      return;
    }

    // Fallback: search for related term
    state.query = idOrWord;
    document.getElementById("search-input").value = idOrWord;
    document.getElementById("search-clear").hidden = false;
    renderAllDictionary();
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
    if (rerender) renderAllDictionary();
  }

  function handleInitialHash() {
    const hash = window.location.hash;
    if (hash === "#chiedi-alla-nonna") {
      switchTab("nonna", false);
    } else if (hash === "#grammatica") {
      switchTab("grammatica", false);
    } else if (hash === "#aggiungi") {
      switchTab("aggiungi", false);
    } else if (hash.startsWith("#voce-")) {
      const id = hash.slice("#voce-".length);
      setTimeout(() => jumpToEntry(id), 80);
    }
  }

  // ==================== EVENT LISTENERS ====================

  function bindEvents() {
    // Tabs
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Search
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

    // Direction & status segmented buttons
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

    // Categories
    document.getElementById("category-bar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      state.category = btn.dataset.cat;
      renderCategories();
      renderFeatured();
      renderEntries();
    });

    // Alphabet
    document.getElementById("alpha-bar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-letter]");
      if (!btn || btn.disabled) return;
      state.letter = btn.dataset.letter;
      renderAlphaBar();
      renderFeatured();
      renderEntries();
    });

    // Random word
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

    // Reset filters
    document.getElementById("btn-reset-filters").addEventListener("click", () => resetFilters(true));

    // Empty state buttons
    document.getElementById("btn-empty-add").addEventListener("click", () => {
      const q = state.query.trim();
      switchTab("aggiungi");
      if (q) document.getElementById("f-alessanese").value = q;
      renderLivePreview();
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

    // Entry card actions (delegation)
    document.getElementById("entries-grid").addEventListener("click", (e) => {
      const rel = e.target.closest("[data-related]");
      if (rel) {
        jumpToEntry(rel.dataset.related);
        return;
      }

      const copyBtn = e.target.closest("[data-copy-id]");
      if (copyBtn) {
        const id = copyBtn.dataset.copyId;
        const url = `${window.location.origin}${window.location.pathname}#voce-${id}`;
        copyText(url, "Link della parola copiato!");
        return;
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
      const q = NONNA_QUESTIONS[state.nonnaIndex];
      const ans = document.getElementById("nonna-answer-input").value;
      openNonnaQuestionInWhatsApp(q, ans);
    });

    document.getElementById("btn-nonna-save-dict").addEventListener("click", () => {
      const q = NONNA_QUESTIONS[state.nonnaIndex];
      const ans = document.getElementById("nonna-answer-input").value;
      prefillAddFormFromQuestion(q, ans);
    });

    document.getElementById("nonna-all-view").addEventListener("click", (e) => {
      const wa = e.target.closest("[data-nonna-wa-idx]");
      if (wa) {
        openNonnaQuestionInWhatsApp(NONNA_QUESTIONS[Number(wa.dataset.nonnaWaIdx)]);
        return;
      }
      const fill = e.target.closest("[data-nonna-fill-idx]");
      if (fill) {
        prefillAddFormFromQuestion(NONNA_QUESTIONS[Number(fill.dataset.nonnaFillIdx)]);
      }
    });

    document.getElementById("btn-copy-nonna-link").addEventListener("click", () => {
      const url = `${window.location.origin}${window.location.pathname}#chiedi-alla-nonna`;
      copyText(url, "Link per Nonna copiato! Incollalo su WhatsApp.");
    });

    document.getElementById("btn-invite-nonna-wa").addEventListener("click", () => {
      const url = `${window.location.origin}${window.location.pathname}#chiedi-alla-nonna`;
      const msg = `Ciao Nonna! Sto creando un sito per salvare il dialetto vero di Alessano. Se apri questo link trovi qualche domanda facile (e puoi rispondermi anche con un vocale qui su WhatsApp!):\n${url}`;
      window.open(buildWhatsAppUrl(msg), "_blank", "noopener");
    });

    // Add form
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
      if (idx >= 0) {
        state.localEntries[idx] = entry;
      } else {
        state.localEntries.push(entry);
      }
      saveLocalEntries();
      renderAllDictionary();
      form.reset();
      document.getElementById("f-tipo").value = "espressione";
      renderLivePreview();
      showToast(`«${entry.alessanese}» aggiunta al dizionario!`);
    });

    document.getElementById("btn-reset-form").addEventListener("click", () => {
      form.reset();
      document.getElementById("f-tipo").value = "espressione";
      renderLivePreview();
    });

    document.getElementById("btn-share-proposal-wa").addEventListener("click", () => {
      const entry = readFormEntry();
      if (!entry.alessanese) {
        showToast("Scrivi prima una parola da proporre.");
        return;
      }
      const ex = entry.esempi[0] ? `\nEsempio: ${entry.esempi[0].dialetto}` : "";
      const note = entry.note ? `\nNote: ${entry.note}` : "";
      const msg = `Proposta per il Dizionario Alessanese:\nParola: *${entry.alessanese}*\nSignificato: ${entry.italiano || "(da completare)"}${ex}${note}`;
      window.open(buildWhatsAppUrl(msg), "_blank", "noopener");
    });

    document.getElementById("btn-export-json").addEventListener("click", downloadUpdatedJson);
    document.getElementById("btn-banner-export").addEventListener("click", downloadUpdatedJson);
    document.getElementById("btn-copy-json").addEventListener("click", () => {
      copyText(JSON.stringify(buildExportPayload(), null, 2), "JSON completo copiato negli appunti!");
    });

    document.getElementById("local-entries-list").addEventListener("click", (e) => {
      const del = e.target.closest("[data-delete-local]");
      if (!del) return;
      state.localEntries = state.localEntries.filter((x) => x.id !== del.dataset.deleteLocal);
      saveLocalEntries();
      renderAllDictionary();
      showToast("Bozza locale rimossa.");
    });

    window.addEventListener("hashchange", handleInitialHash);
  }

  // ==================== INIT ====================

  async function init() {
    state.localEntries = loadLocalEntries();
    bindEvents();

    try {
      const res = await fetch("data/dizionario.json", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      state.meta = data.meta || null;
      state.baseEntries = Array.isArray(data.voci) ? data.voci : [];
      renderAllDictionary();
      handleInitialHash();
    } catch (err) {
      document.getElementById("results-count").textContent =
        "Impossibile caricare data/dizionario.json. Apri il sito da un server locale (es. python -m http.server) o online.";
      console.error(err);
    }
  }

  init();
})();
