/* ==========================================================================
   flashcards.js — Révision par flashcards (méthode Leitner, 5 boîtes)
   ----------------------------------------------------------------------------
            utilisable SANS venir de chapitres.html.
   FIX bug #12 : contenu échappé (escapeHtml / textContent).
   ========================================================================== */
(function () {
  "use strict";

  const S = window.ReviseStorage;

  let state = {
    subjects: [],
    modules: [],          // modules du sujet sélectionné
    subjectId: null,
    moduleId: null,
    mod: null,            // module chargé (données)
    deck: [],             // cartes à réviser cette session
    idx: 0,
    flipped: false,
    startedAt: 0,
    reviewed: 0,
  };

  function getParam(name, def) {
    const u = new URL(window.location.href);
    const v = u.searchParams.get(name);
    return v === null ? def : v;
  }

  async function init() {
    S.initHeader("flashcards");
    S.initFooter();

    try {
      state.subjects = await S.chargerSubjects();
    } catch (e) {
      renderError("Erreur de chargement des matières : " + e.message);
      return;
    }

    // détermination initiale depuis l'URL, sinon premier sujet/premier module
    const qs = getParam("module", "");
    if (qs) {
      // retrouve le sujet propriétaire
      const owner = state.subjects.find((s) => (s.moduleIds || []).includes(qs));
      if (owner) {
        state.subjectId = owner.id;
        state.moduleId = qs;
      }
    }
    if (!state.subjectId) {
      state.subjectId = state.subjects[0].id;
      state.moduleId = state.subjects[0].moduleIds[0];
    }

    await loadModulesForSubject();
    await loadModuleData();
    renderSetup();
  }

  async function loadModulesForSubject() {
    const sub = state.subjects.find((s) => s.id === state.subjectId);
    if (!sub) { state.modules = []; return; }
    try {
      state.modules = await Promise.all(sub.moduleIds.map((mid) => S.chargerDonneesMatiere(mid)));
    } catch (e) {
      state.modules = [];
      window.toast && window.toast.error("Chargement modules", e.message);
    }
    if (!state.moduleId || !state.modules.find((m) => m.id === state.moduleId)) {
      state.moduleId = state.modules[0] && state.modules[0].id;
    }
  }

  async function loadModuleData() {
    if (!state.moduleId) { state.mod = null; return; }
    try {
      state.mod = await S.chargerDonneesMatiere(state.moduleId);
    } catch (e) {
      state.mod = null;
      window.toast && window.toast.error("Chargement module", e.message);
    }
  }

  function renderError(msg) {
    document.getElementById("page-root").innerHTML =
      '<button class="page-head__back" onclick="location.href=\'index.html\'">← Accueil</button>' +
      '<div class="error-box">' + S.escapeHtml(msg) + "</div>";
  }

  /* ---------- Vue de configuration ---------- */
  function renderSetup() {
    const accent = guessSubjectColor(state.subjectId);
    const root = document.getElementById("page-root");
    root.className = "accent-" + accent;
    root.innerHTML =
      '<div class="page-head">' +
        '<button class="page-head__back" id="back-home">← Accueil</button>' +
        "<h1>Flashcards — méthode Leitner</h1>" +
        "<p>Choisissez une matière et un module, puis démarrez la révision. Les cartes mal connues retournent en boîte 1, les bonnes montent d'une boîte (jusqu'à 5).</p>" +
      "</div>" +

      '<section class="panel mb-6">' +
        '<div class="panel__title">Sélection autonome</div>' +
        '<div class="row">' +
          '<div class="field">' +
            "<label>Matière</label>" +
            '<select class="select" id="fc-subject">' +
              state.subjects.map((s) => '<option value="' + S.escapeHtml(s.id) + '"' + (s.id === state.subjectId ? " selected" : "") + ">" + S.escapeHtml(s.nom) + "</option>").join("") +
            "</select>" +
          "</div>" +
          '<div class="field">' +
            "<label>Module</label>" +
            '<select class="select" id="fc-module">' +
              state.modules.map((m) => '<option value="' + S.escapeHtml(m.id) + '"' + (m.id === state.moduleId ? " selected" : "") + ">" + S.escapeHtml(m.nom) + "</option>").join("") +
            "</select>" +
          "</div>" +
        "</div>" +

        // compteurs des 5 boîtes Leitner
        '<div class="fc-boxes mt-4" id="leitner-counters" aria-label="Compteurs Leitner"></div>' +

        '<div class="flex gap-3 mt-6 flex-wrap">' +
          '<button class="btn btn--accent btn--lg" id="start">Démarrer la révision</button>' +
          '<button class="btn" id="reset-leitner">Réinitialiser Leitner (ce module)</button>' +
        "</div>" +
      "</section>";

    renderLeitnerCounters();

    document.getElementById("back-home").addEventListener("click", () => location.href = "index.html");
    document.getElementById("fc-subject").addEventListener("change", async (e) => {
      state.subjectId = e.target.value;
      state.moduleId = null;
      await loadModulesForSubject();
      await loadModuleData();
      renderSetup();
    });
    document.getElementById("fc-module").addEventListener("change", async (e) => {
      state.moduleId = e.target.value;
      await loadModuleData();
      renderSetup();
    });
    document.getElementById("start").addEventListener("click", startSession);
    document.getElementById("reset-leitner").addEventListener("click", () => {
      if (!state.mod) return;
      const prog = S.getFlashcardProgress();
      let removed = 0;
      state.mod.flashcards.forEach((c) => {
        if (prog[c.id]) { delete prog[c.id]; removed++; }
      });
      try { localStorage.setItem(S.KEYS.flashcards, JSON.stringify(prog)); } catch (_) {}
      window.toast && window.toast.success("Leitner réinitialisé", removed + " carte(s) remise(s) à zéro");
      renderLeitnerCounters();
    });
  }

  function guessSubjectColor(subjectId) {
    const map = { maths: "emerald", physique: "amber", informatique: "rose" };
    const sub = state.subjects.find((s) => s.id === subjectId);
    return (sub && sub.couleur) || map[subjectId] || "violet";
  }

  function renderLeitnerCounters() {
    const host = document.getElementById("leitner-counters");
    if (!host || !state.mod) return;
    const prog = S.getFlashcardProgress();
    const counts = [0, 0, 0, 0, 0];
    state.mod.flashcards.forEach((c) => {
      const b = (prog[c.id] && prog[c.id].box) || 1;
      counts[b - 1]++;
    });
    host.innerHTML = counts.map((n, i) =>
      '<div class="fc-box fc-box--' + (i + 1) + '" title="Boîte ' + (i + 1) + '">' +
        '<span class="n">' + n + "</span><span>B" + (i + 1) + "</span>" +
      "</div>"
    ).join("");
  }

  /* ---------- Démarrage d'une session ---------- */
  function startSession() {
    if (!state.mod || state.mod.flashcards.length === 0) {
      window.toast && window.toast.warning("Aucune carte", "Ce module n'a pas de flashcards.");
      return;
    }
    // Stratégie Leitner simple : on révise TOUTES les cartes, en priorisant
    // les boîtes basses (boîte 1 d'abord). Mélange au sein de chaque groupe.
    const prog = S.getFlashcardProgress();
    const byBox = { 1: [], 2: [], 3: [], 4: [], 5: [] };
    state.mod.flashcards.forEach((c) => {
      const b = (prog[c.id] && prog[c.id].box) || 1;
      byBox[b].push(c);
    });
    const deck = [];
    [1, 2, 3, 4, 5].forEach((b) => { shuffle(byBox[b]); deck.push(...byBox[b]); });
    state.deck = deck;
    state.idx = 0;
    state.flipped = false;
    state.startedAt = Date.now();
    state.reviewed = 0;
    renderCard();
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  /* ---------- Vue carte ---------- */
  function renderCard() {
    if (state.idx >= state.deck.length) return renderEnd();

    const card = state.deck[state.idx];
    const root = document.getElementById("page-root");
    const accent = guessSubjectColor(state.subjectId);
    root.className = "accent-" + accent;

    root.innerHTML =
      '<div class="page-head">' +
        '<button class="page-head__back" id="back-setup">← Configuration</button>' +
        '<h1>' + S.escapeHtml(state.mod.nom) + "</h1>" +
        '<div class="flex gap-2 mt-2 flex-wrap">' +
          '<span class="badge badge--accent">Carte ' + (state.idx + 1) + " / " + state.deck.length + "</span>" +
          '<span class="badge">Révisées : ' + state.reviewed + "</span>" +
        "</div>" +
      "</div>" +

      // compteurs visibles pendant la session
      '<div class="fc-topbar">' +
        '<span class="text-sm text-muted font-semibold">Boîtes Leitner :</span>' +
        '<div class="fc-boxes" id="leitner-counters"></div>' +
        // bouton Stop
        '<button class="btn btn--danger btn--sm" id="stop">⏹ Stop</button>' +
      "</div>" +

      '<div class="fc-stage">' +
        '<div class="fc-card" id="fc-card" role="button" tabindex="0" aria-label="Retourner la carte">' +
          '<div class="fc-face fc-face--front">' +
            '<div class="fc-face__label">Question</div>' +
            '<div class="fc-face__text" id="fc-recto"></div>' +
            '<div class="fc-hint">Cliquez pour retourner</div>' +
          "</div>" +
          '<div class="fc-face fc-face--back">' +
            '<div class="fc-face__label">Réponse</div>' +
            '<div class="fc-face__text" id="fc-verso"></div>' +
          "</div>" +
        "</div>" +
      "</div>" +

      '<div class="fc-controls" id="fc-controls" style="visibility:hidden">' +
        '<button class="btn" id="wrong">✘ Je ne savais pas (→ boîte 1)</button>' +
        '<button class="btn btn--accent" id="right">✔ Je savais (↑ boîte)</button>' +
      "</div>";

    // FIX bug #12 : textContent
    document.getElementById("fc-recto").textContent = card.recto;
    document.getElementById("fc-verso").textContent = card.verso;

    renderLeitnerCounters();

    // Bind
    const fcCard = document.getElementById("fc-card");
    fcCard.addEventListener("click", flip);
    fcCard.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });
    document.getElementById("back-setup").addEventListener("click", () => { renderSetup(); });
    document.getElementById("stop").addEventListener("click", stopSession);
    document.getElementById("wrong").addEventListener("click", () => grade(false));
    document.getElementById("right").addEventListener("click", () => grade(true));

    // Raccourcis clavier
    document.addEventListener("keydown", onKey);
  }

  function onKey(e) {
    if (e.key === " " && !state.flipped) { e.preventDefault(); flip(); return; }
    if (state.flipped) {
      if (e.key === "1" || e.key.toLowerCase() === "f") { grade(false); }
      else if (e.key === "2" || e.key.toLowerCase() === "j") { grade(true); }
    }
  }

  function flip() {
    if (state.flipped) return;
    state.flipped = true;
    const card = document.getElementById("fc-card");
    if (card) card.classList.add("is-flipped");
    const controls = document.getElementById("fc-controls");
    if (controls) controls.style.visibility = "visible";
  }

  function grade(known) {
    if (!state.flipped) return;
    const card = state.deck[state.idx];
    S.updateFlashcardProgress(card.id, known);
    state.reviewed++;
    state.flipped = false;
    state.idx++;
    document.removeEventListener("keydown", onKey);
    renderCard();
  }

  function stopSession() {
    document.removeEventListener("keydown", onKey);
    window.toast && window.toast.info("Session arrêtée", state.reviewed + " carte(s) révisée(s).");
    renderEnd(true);
  }

  function renderEnd(stopped) {
    document.removeEventListener("keydown", onKey);
    const root = document.getElementById("page-root");
    const accent = guessSubjectColor(state.subjectId);
    root.className = "accent-" + accent;
    const dureeSec = Math.floor((Date.now() - state.startedAt) / 1000);
    root.innerHTML =
      '<div class="page-head">' +
        '<button class="page-head__back" id="back-setup">← Configuration</button>' +
        "<h1>" + (stopped ? "Session interrompue" : "Session terminée") + "</h1>" +
      "</div>" +
      '<div class="result-hero">' +
        '<div class="text-xs font-semibold text-muted">Cartes révisées</div>' +
        '<div class="result-score mt-2">' + state.reviewed + "</div>" +
        '<div class="result-stats">' +
          '<div class="result-stat"><div class="v">' + state.reviewed + "</div><div class=\"l\">Révisées</div></div>" +
          '<div class="result-stat"><div class="v">' + S.formatDuration(dureeSec) + "</div><div class=\"l\">Durée</div></div>" +
        "</div>" +
        '<div class="flex gap-3 justify-center flex-wrap mt-6">' +
          '<button class="btn btn--accent btn--lg" id="again">Recommencer</button>' +
          '<a class="btn btn--lg" href="stats.html">Voir les statistiques</a>' +
          '<button class="btn btn--lg" id="to-setup">Retour à la configuration</button>' +
        "</div>" +
      "</div>" +
      '<div class="fc-boxes mt-6" id="leitner-counters" style="justify-content:center"></div>';

    renderLeitnerCounters();
    document.getElementById("back-setup").addEventListener("click", renderSetup);
    document.getElementById("to-setup").addEventListener("click", renderSetup);
    document.getElementById("again").addEventListener("click", startSession);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
