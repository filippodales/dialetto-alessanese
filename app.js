(() => {
  "use strict";

  const STORAGE_DICT_KEY = "dialetto_alessanese_local_v1";
  const STORAGE_AI_KEY = "dialetto_alessanese_gemini_key_v1";
  const STORAGE_IPO_KEY = "dialetto_alessanese_ipotesi_v1";
  const STORAGE_IPO_DONE_KEY = "dialetto_alessanese_ipotesi_done_v1";
  const GEMINI_MODEL = "gemini-helium";
  const GEMINI_THINKING_LEVEL = "high";

  const NONNA_QUESTIONS = [
    {
      domanda: "Nonna, puoi confermare i numeri da 1 a 10 (e 20, 100)? Si dice davvero «una, doi, tre, quattru, cinque, sei, sette, ottu, nove, dieci, vinti, centu»?",
      suggerimento: "Puoi contarli tranquillamente in un vocale su WhatsApp così sentiamo la pronuncia vera!"
    },
    {
      domanda: "Come si dicono martedì (martedia?), i mesi e le 4 stagioni ad Alessano?",
      suggerimento: "Abbiamo già lunadia, merculedia, sciuvadia, vennardia, sabbutu e duminaca!"
    },
    {
      domanda: "Come si dicono «luna, stelle, cielo, acqua, mare» nel dialetto più stretto di una volta?",
      suggerimento: "Vogliamo capire se ad Alessano sono uguali all'italiano o se ci sono sfumature antiche."
    },
    {
      domanda: "Come si dice «voi siete» (vui siti?) e «voi state» ad Alessano?",
      suggerimento: "Abbiamo già: ieu su, tie sinti, iddu ete, nui simu, iddi suntu!"
    },
    {
      domanda: "Per «ieri hanno mangiato» oltre a «annu manciatu», gli anziani dicevano anche «manciaru»?",
      suggerimento: "Abbiamo già manciai, manciasti, manciò, manciammu."
    },
    {
      domanda: "Oltre a «tiraturu» (cassetto) e «banca» (tavola), quali parole antiche di casa o campagna ricordi?",
      suggerimento: "Attrezzi, pentole, vestiti o giochi di quando eri bambina."
    },
    {
      domanda: "Raccontami in 30 secondi con un vocale un altro proverbio di Alessano o una domenica di quando eri giovane!",
      suggerimento: "Abbiamo già salvato la volpe e l'uva («urpe, ua, resta») e «simula e nenzi cania»!"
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
    localIpotesi: [],
    dismissedIpotesi: [],
    multIndex: 0,
    query: "",
    view: "parole",
    nonnaIndex: 0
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

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 2400);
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
              ${ex ? `<p class="word-ex">«${esc(ex.dialetto)}» — ${esc(ex.italiano)}</p>` : ""}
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

  // ==================== NONNA, MISSING & IA ====================

  function renderNonna() {
    const q = NONNA_QUESTIONS[state.nonnaIndex];
    document.getElementById("nonna-counter").textContent = `${state.nonnaIndex + 1} / ${NONNA_QUESTIONS.length}`;
    document.getElementById("nonna-q-text").textContent = q.domanda;
    document.getElementById("nonna-q-hint").textContent = q.suggerimento;
  }

  function activeIpotesi() {
    const existing = new Set(allEntries().map((e) => norm(e.alessanese)));
    const dismissed = new Set(state.dismissedIpotesi);
    const seen = new Set();
    const list = [];
    for (const item of [...state.localIpotesi, ...state.baseIpotesi]) {
      const id = item.id || `ipo-${slug(item.alessanese)}`;
      const n = norm(item.alessanese);
      if (!n || existing.has(n) || dismissed.has(id) || seen.has(n)) continue;
      seen.add(n);
      list.push({ ...item, id });
    }
    return list;
  }

  function renderMultiplier() {
    const list = activeIpotesi();
    const counter = document.getElementById("mult-counter");
    const card = document.getElementById("mult-card");
    counter.textContent = `${list.length} ipotesi pronte`;

    if (!list.length) {
      card.innerHTML = `<p class="muted" style="margin:0;">Hai già revisionato tutte le ipotesi! Clicca «Moltiplica da 5–10 nuove parole» per generarne altre.</p>`;
      return;
    }

    if (state.multIndex >= list.length) state.multIndex = 0;
    const item = list[state.multIndex];
    const dots = (item.puntiniCollegati || []).map((d) => `<code>${esc(d)}</code>`).join(" + ");

    document.getElementById("mult-word").textContent = item.alessanese;
    document.getElementById("mult-it").textContent = `= ${item.italiano}`;
    document.getElementById("mult-dots").innerHTML = `${dots ? `Puntini: ${dots} — ` : ""}${esc(item.spiegazione || item.meccanismo || "")}`;
    const exEl = document.getElementById("mult-ex");
    exEl.textContent = item.esempio ? `«${item.esempio}»` : "";
    exEl.hidden = !item.esempio;
    document.getElementById("mult-fix-row").hidden = true;
    document.getElementById("mult-fix-input").value = "";
  }

  function promoteHypothesis(item, correctedWord = "") {
    const finalWord = correctedWord.trim() || item.alessanese;
    const wasFixed = correctedWord.trim() && norm(correctedWord) !== norm(item.alessanese);
    const noteBase = item.spiegazione || "";
    const note = wasFixed
      ? `Forma corretta dal parlante (ipotesi iniziale: ${item.alessanese}). ${noteBase}`.trim()
      : `Confermata dal Moltiplicatore (${(item.puntiniCollegati || []).join(" + ")}). ${noteBase}`.trim();

    const entry = {
      id: slug(finalWord),
      alessanese: finalWord,
      varianti: [],
      ipa: "",
      categoria: item.categoria || "Frasi e Modi di dire",
      tipo: item.tipo || "voce",
      italiano: item.italiano,
      esempi: item.esempio && !wasFixed ? [{ dialetto: item.esempio, italiano: "" }] : [],
      note,
      correlate: [],
      fonte: "Parlante di Alessano (confermata)",
      audio: "",
      stato: "verificato"
    };
    const idx = state.localEntries.findIndex((x) => x.id === entry.id);
    if (idx >= 0) state.localEntries[idx] = entry;
    else state.localEntries.push(entry);
    localStorage.setItem(STORAGE_DICT_KEY, JSON.stringify(state.localEntries));

    state.dismissedIpotesi.push(item.id);
    localStorage.setItem(STORAGE_IPO_DONE_KEY, JSON.stringify(state.dismissedIpotesi));
    renderAll();
    toast(wasFixed ? `Salvata forma vera «${finalWord}»!` : `«${finalWord}» aggiunta al dizionario!`);
  }

  function buildMultiplierPrompt(seedText) {
    return (
      `Nuove informazioni da collegare all'archivio di Alessano: «${seedText || "tutto l'archivio attuale"}».\n` +
      `Collega i puntini con le leggi fonetiche di Alessano (-ll-→dd, pl-→chi-, -nd-→-nn-, g-→c-, l+cons→r, -LJ-→j/i/∅, j/ge→sc, Ŏ→o, -au→-o, r+t→rd, -ene alla 3ª pl., dileguo di v) e genera 25 NUOVE ipotesi NON presenti nel dizionario.\n` +
      `Rispondi SOLO in JSON valido: {"ipotesi":[{"alessanese":"...","italiano":"...","categoria":"...","tipo":"...","puntiniCollegati":["voce1","voce2"],"spiegazione":"...","esempio":"..."}]}`
    );
  }

  async function runMultiplierAi() {
    const key = localStorage.getItem(STORAGE_AI_KEY) || document.getElementById("ai-key-input").value.trim();
    const seed = document.getElementById("mult-seed-input").value.trim();
    if (!key) {
      document.getElementById("ai-key-details").open = true;
      return toast("Inserisci la chiave Gemini sotto o usa «Copia prompt moltiplicatore».");
    }
    const btn = document.getElementById("btn-mult-run-ai");
    btn.disabled = true;
    btn.textContent = "Collegamento puntini…";
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: buildAiMarkdown() }] },
            contents: [{ role: "user", parts: [{ text: buildMultiplierPrompt(seed) }] }],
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
      const parsed = JSON.parse(txt);
      const added = (parsed.ipotesi || []).map((it) => ({ ...it, id: `ipo-${slug(it.alessanese)}` }));
      if (!added.length) throw new Error("Nessuna nuova ipotesi restituita.");
      state.localIpotesi = [...added, ...state.localIpotesi];
      localStorage.setItem(STORAGE_IPO_KEY, JSON.stringify(state.localIpotesi));
      state.multIndex = 0;
      document.getElementById("mult-seed-input").value = "";
      renderMultiplier();
      toast(`Generate ${added.length} nuove ipotesi collegate!`);
    } catch (err) {
      toast(`Errore: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = "Genera 25 ipotesi con Gemini Helium";
    }
  }

  function renderMissingAndLocal() {
    const entries = allEntries();
    const map = new Map(entries.map((e) => [e.id, e]));
    const missing = [];
    for (const grp of state.checklist?.gruppi || []) {
      for (const it of grp.items || []) {
        const covered = it.idCollegato && map.has(it.idCollegato) && map.get(it.idCollegato).stato === "verificato";
        if (!covered) missing.push(it.concetto);
      }
    }
    document.getElementById("missing-count").textContent = String(missing.length);
    document.getElementById("missing-list").innerHTML = missing
      .map(
        (m) => `<div class="missing-row">
          <span>${esc(m)}</span>
          <button type="button" class="btn-link" data-ask-missing="${esc(m)}">Chiedi su WhatsApp</button>
        </div>`
      )
      .join("");

    document.getElementById("local-list").innerHTML = state.localEntries
      .map(
        (e) => `<div class="missing-row">
          <span><strong>${esc(e.alessanese)}</strong> — ${esc(e.italiano)}</span>
          <button type="button" class="btn-link" data-del-local="${esc(e.id)}">Rimuovi</button>
        </div>`
      )
      .join("");
  }

  function buildAiMarkdown() {
    const verified = allEntries().filter((e) => e.stato === "verificato");
    const lines = [
      "# Dialetto di Alessano (LE — Capo di Leuca)",
      "Usa SOLO le forme verificate di Alessano elencate qui. Mai usare forme del leccese centrale (quiḍḍu, vau, stau, buenu, fora, osce, vogghiu, te). Segna come [IPOTESI] ogni forma ricostruita dai pattern.",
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
      sum.textContent = `Chiave API Gemini attiva (…${saved.slice(-4)})`;
      clr.hidden = false;
    } else {
      sum.textContent = "Imposta chiave API Gemini (salvata solo sul tuo dispositivo)";
      clr.hidden = true;
    }
  }

  async function runGemini() {
    const key = localStorage.getItem(STORAGE_AI_KEY) || document.getElementById("ai-key-input").value.trim();
    const prompt = document.getElementById("ai-input").value.trim();
    const out = document.getElementById("ai-output");
    if (!prompt) return toast("Scrivi prima una frase o una domanda.");
    if (!key) {
      document.getElementById("ai-key-details").open = true;
      return toast("Inserisci la chiave Gemini oppure usa «Copia prompt».");
    }

    out.hidden = false;
    out.textContent = `Elaborazione con ${GEMINI_MODEL} (${GEMINI_THINKING_LEVEL})…`;

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: buildAiMarkdown() }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              thinkingConfig: { thinkingLevel: GEMINI_THINKING_LEVEL }
            }
          })
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
      out.textContent = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "Nessuna risposta.";
    } catch (err) {
      out.textContent = `Errore API: ${err.message}`;
    }
  }

  // ==================== NAVIGATION ====================

  function switchTab(name, updateHash = true, nonnaFocus = false) {
    document.body.classList.toggle("nonna-focus", nonnaFocus);
    document.getElementById("nonna-exit").hidden = !nonnaFocus;
    document.querySelectorAll(".nav-tab").forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", String(on));
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.hidden = p.id !== `panel-${name}`;
    });
    if (updateHash) {
      const target = name === "dizionario" ? "" : `#${name}`;
      history.replaceState(null, "", target || window.location.pathname + window.location.search);
    }
  }

  function handleHash() {
    const h = window.location.hash;
    if (h === "#chiedi-alla-nonna") {
      switchTab("ia", false, true);
    } else if (h === "#grammatica") {
      switchTab("grammatica", false, false);
    } else if (h === "#ia") {
      switchTab("ia", false, false);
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

    document.getElementById("btn-exit-nonna").addEventListener("click", () => switchTab("dizionario", true, false));

    const input = document.getElementById("search-input");
    const clear = document.getElementById("search-clear");
    input.addEventListener("input", () => {
      state.query = input.value;
      clear.hidden = !state.query;
      renderDictionary();
    });
    clear.addEventListener("click", () => {
      state.query = "";
      input.value = "";
      clear.hidden = true;
      input.focus();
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
      if (cp) return copy(`${window.location.origin}${window.location.pathname}#voce-${cp.dataset.copyId}`, "Link copiato!");
      const wa = e.target.closest("[data-wa-id]");
      if (wa) {
        const item = allEntries().find((x) => x.id === wa.dataset.waId);
        if (item) window.open(waUrl(`Dialetto di Alessano — *${item.alessanese}*: ${item.italiano}`), "_blank", "noopener");
      }
    });

    document.getElementById("btn-empty-add").addEventListener("click", () => {
      switchTab("ia", true, false);
      const acc = document.querySelector("#block-extras details");
      if (acc) acc.open = true;
      document.getElementById("f-alessanese").value = state.query.trim();
      document.getElementById("f-alessanese").focus();
    });

    document.getElementById("btn-empty-wa").addEventListener("click", () => {
      window.open(waUrl(`Nonna, come si dice «${state.query.trim()}» ad Alessano? Puoi mandare un vocale!`), "_blank", "noopener");
    });

    document.getElementById("paradigms-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ask-p]");
      if (btn) window.open(waUrl(`Dialetto di Alessano — come si dice: ${btn.dataset.askP}?`), "_blank", "noopener");
    });

    document.getElementById("btn-predict-verb").addEventListener("click", () => {
      predictVerb(document.getElementById("pred-verb-input").value);
    });

    // Multiplier events
    document.getElementById("btn-mult-yes").addEventListener("click", () => {
      const list = activeIpotesi();
      if (list.length) promoteHypothesis(list[state.multIndex]);
    });
    document.getElementById("btn-mult-fix").addEventListener("click", () => {
      const row = document.getElementById("mult-fix-row");
      row.hidden = !row.hidden;
      if (!row.hidden) document.getElementById("mult-fix-input").focus();
    });
    document.getElementById("btn-mult-fix-save").addEventListener("click", () => {
      const list = activeIpotesi();
      const val = document.getElementById("mult-fix-input").value.trim();
      if (!val) return toast("Scrivi la forma vera di Alessano.");
      if (list.length) promoteHypothesis(list[state.multIndex], val);
    });
    document.getElementById("btn-mult-skip").addEventListener("click", () => {
      const list = activeIpotesi();
      if (!list.length) return;
      state.multIndex = (state.multIndex + 1) % list.length;
      renderMultiplier();
    });
    document.getElementById("btn-mult-wa-batch").addEventListener("click", () => {
      const batch = activeIpotesi().slice(state.multIndex, state.multIndex + 5);
      if (!batch.length) return toast("Nessuna ipotesi da inviare.");
      const lines = batch.map((it, i) => `${i + 1}) ${it.alessanese} = ${it.italiano}`).join("\n");
      const msg = `Ciao! Si dice così ad Alessano? Rispondimi pure con un vocale (sì / no, si dice…):\n${lines}`;
      window.open(waUrl(msg), "_blank", "noopener");
    });
    document.getElementById("btn-mult-expand").addEventListener("click", () => {
      const box = document.getElementById("mult-gen-box");
      box.hidden = !box.hidden;
      if (!box.hidden) document.getElementById("mult-seed-input").focus();
    });
    document.getElementById("btn-mult-run-ai").addEventListener("click", runMultiplierAi);
    document.getElementById("btn-mult-copy-prompt").addEventListener("click", () => {
      const seed = document.getElementById("mult-seed-input").value.trim();
      copy(`${buildAiMarkdown()}\n\n---\n${buildMultiplierPrompt(seed)}`, "Prompt moltiplicatore copiato!");
    });

    // AI
    document.getElementById("btn-run-ai").addEventListener("click", runGemini);
    document.getElementById("btn-copy-prompt").addEventListener("click", () => {
      const q = document.getElementById("ai-input").value.trim() || "Traduci in alessanese: domani vado in campagna.";
      copy(`${buildAiMarkdown()}\n\n---\nRICHIESTA:\n${q}`, "Prompt copiato!");
    });
    document.getElementById("btn-save-key").addEventListener("click", () => {
      const v = document.getElementById("ai-key-input").value.trim();
      if (!v) return toast("Inserisci una chiave valida.");
      localStorage.setItem(STORAGE_AI_KEY, v);
      document.getElementById("ai-key-input").value = "";
      document.getElementById("ai-key-details").open = false;
      refreshKeyUi();
      toast("Chiave salvata!");
    });
    document.getElementById("btn-clear-key").addEventListener("click", () => {
      localStorage.removeItem(STORAGE_AI_KEY);
      refreshKeyUi();
      toast("Chiave rimossa.");
    });

    // Nonna
    document.getElementById("btn-nonna-prev").addEventListener("click", () => {
      state.nonnaIndex = (state.nonnaIndex - 1 + NONNA_QUESTIONS.length) % NONNA_QUESTIONS.length;
      document.getElementById("nonna-answer").value = "";
      renderNonna();
    });
    document.getElementById("btn-nonna-next").addEventListener("click", () => {
      state.nonnaIndex = (state.nonnaIndex + 1) % NONNA_QUESTIONS.length;
      document.getElementById("nonna-answer").value = "";
      renderNonna();
    });
    document.getElementById("btn-nonna-wa").addEventListener("click", () => {
      const q = NONNA_QUESTIONS[state.nonnaIndex];
      const ans = document.getElementById("nonna-answer").value.trim();
      const tail = ans ? `\n\nRisposta: ${ans}` : "\n\n(Rispondi pure con un vocale!)";
      window.open(waUrl(`Dialetto di Alessano:\n«${q.domanda}»${tail}`), "_blank", "noopener");
    });

    const nonnaLink = () => `${window.location.origin}${window.location.pathname}#chiedi-alla-nonna`;
    document.getElementById("btn-copy-nonna-link").addEventListener("click", () => copy(nonnaLink(), "Link per Nonna copiato!"));
    document.getElementById("btn-invite-nonna").addEventListener("click", () => {
      window.open(waUrl(`Ciao Nonna! Apri questo link, ci sono poche domande facili sul dialetto di Alessano (puoi rispondere anche con un vocale!):\n${nonnaLink()}`), "_blank", "noopener");
    });

    // Add & Export
    document.getElementById("add-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const alessanese = document.getElementById("f-alessanese").value.trim();
      const italiano = document.getElementById("f-italiano").value.trim();
      if (!alessanese || !italiano) return toast("Inserisci parola e traduzione.");
      const es = document.getElementById("f-esempio").value.trim();
      const entry = {
        id: slug(alessanese),
        alessanese,
        varianti: [],
        ipa: "",
        categoria: "Frasi e Modi di dire",
        tipo: "voce",
        italiano,
        esempi: es ? [{ dialetto: es, italiano: "" }] : [],
        note: document.getElementById("f-note").value.trim(),
        correlate: [],
        fonte: "Parlante di Alessano",
        audio: "",
        stato: "verificato"
      };
      const idx = state.localEntries.findIndex((x) => x.id === entry.id);
      if (idx >= 0) state.localEntries[idx] = entry;
      else state.localEntries.push(entry);
      localStorage.setItem(STORAGE_DICT_KEY, JSON.stringify(state.localEntries));
      e.target.reset();
      renderAll();
      toast(`«${alessanese}» salvata!`);
    });

    document.getElementById("local-list").addEventListener("click", (e) => {
      const del = e.target.closest("[data-del-local]");
      if (!del) return;
      state.localEntries = state.localEntries.filter((x) => x.id !== del.dataset.delLocal);
      localStorage.setItem(STORAGE_DICT_KEY, JSON.stringify(state.localEntries));
      renderAll();
    });

    document.getElementById("missing-list").addEventListener("click", (e) => {
      const ask = e.target.closest("[data-ask-missing]");
      if (ask) window.open(waUrl(`Nonna, come si dice «${ask.dataset.askMissing}» ad Alessano?`), "_blank", "noopener");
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
    renderNonna();
    renderMultiplier();
    renderMissingAndLocal();
  }

  async function init() {
    try { state.localEntries = JSON.parse(localStorage.getItem(STORAGE_DICT_KEY) || "[]"); } catch { state.localEntries = []; }
    try { state.localIpotesi = JSON.parse(localStorage.getItem(STORAGE_IPO_KEY) || "[]"); } catch { state.localIpotesi = []; }
    try { state.dismissedIpotesi = JSON.parse(localStorage.getItem(STORAGE_IPO_DONE_KEY) || "[]"); } catch { state.dismissedIpotesi = []; }
    bindEvents();
    refreshKeyUi();

    try {
      const [dR, gR, cR, mR, fR, iR] = await Promise.all([
        fetch("data/dizionario.json", { cache: "no-store" }),
        fetch("data/grammatica.json", { cache: "no-store" }),
        fetch("data/corpus.json", { cache: "no-store" }),
        fetch("data/checklist-raccolta.json", { cache: "no-store" }),
        fetch("data/fonti.json", { cache: "no-store" }),
        fetch("data/ipotesi.json", { cache: "no-store" })
      ]);
      const [d, g, c, m, f, ipo] = await Promise.all([
        dR.json(),
        gR.json(),
        cR.json(),
        mR.json(),
        fR.json(),
        iR.ok ? iR.json() : { ipotesi: [] }
      ]);
      state.meta = d.meta;
      state.baseEntries = d.voci || [];
      state.grammar = g;
      state.corpus = c.testi || [];
      state.checklist = m;
      state.sources = f.fonti || [];
      state.baseIpotesi = ipo.ipotesi || [];
      renderAll();
      predictVerb("scasciare");
      handleHash();
    } catch (err) {
      document.getElementById("results-note").textContent = "Errore caricamento dati.";
      console.error(err);
    }
  }

  init();
})();
