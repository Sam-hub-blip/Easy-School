/* ==========================================================================
   matiere.js — Vue d'une matière (chapitres.html?matiere=<id>)
   ----------------------------------------------------------------------------
   FIX bug #1 : importe { initHeader, initTheme, chargerSubjects,
     chargerDonneesMatiere, escapeHtml } depuis storage.js — toutes désormais
     présentes (voir window.ReviseStorage).
   FIX bug #2 : ce script est désormais chargé par chapitres.html.
   FIX bug #3 : la page chapitres.html orpheline est supprimée. La sélection
     matières → modules → config se fait ICI, en un seul flux cohérent.
   Flux : matières (index) → modules + config (cette page) → quiz/flashcards.
   ========================================================================== */
(function () {
  "use strict";

  const S = window.ReviseStorage;

  // État de configuration local
  let state = {
    subject: null,
    modules: [],          // modules chargés (données complètes)
    selectedModuleId: null,
    mode: "entrainement",
    difficulte: "tous",
    nbQuestions: 5,
  };

  const MODES = [
    { id: "entrainement", label: "Entraînement", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3v18l7-5 7 5V3z"/></svg>', desc: "Correction immédiate, pas de chronomètre." },
    { id: "examen", label: "Examen", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>', desc: "Chronomètre, correction à la fin." },
  ];

  const DIFFS = [
    { id: "tous", label: "Toutes" },
    { id: "facile", label: "Facile" },
    { id: "moyen", label: "Moyen" },
    { id: "difficile", label: "Difficile" },
  ];

  function getParam(name) {
    const u = new URL(window.location.href);
    return u.searchParams.get(name);
  }

  async function init() {
    S.initHeader("home");
    S.initFooter();

    const subjectId = getParam("matiere");
    const root = document.getElementById("page-root");

    if (!subjectId) {
      renderError(root, "Aucune matière sélectionnée.", true);
      return;
    }

    try {
      const subjects = await S.chargerSubjects();
      const subject = subjects.find((s) => s.id === subjectId);
      if (!subject) {
        renderError(root, "Matière non configurée : « " + subjectId + " ». Veuillez choisir une matière depuis l'accueil.", true);
        return;
      }
      state.subject = subject;

      // Charge tous les modules de la matière en parallèle
      const modules = await Promise.all(
        (subject.moduleIds || []).map((mid) => S.chargerDonneesMatiere(mid))
      );
      state.modules = modules;

      if (modules.length === 0) {
        renderError(root, "Cette matière ne contient encore aucun module.", false);
        return;
      }
      state.selectedModuleId = modules[0].id;

      render();
      bind();
    } catch (e) {
      console.error(e);
      renderError(root, "Erreur de chargement des données : " + e.message, false);
      window.toast && window.toast.error("Chargement impossible", e.message);
    }
  }

  function renderError(root, msg, withBack) {
    root.innerHTML =
      (withBack ? '<button class="page-head__back" onclick="location.href=\'index.html\'">← Retour à l\'accueil</button>' : "") +
      '<div class="error-box">' + S.escapeHtml(msg) + "</div>";
  }

  function render() {
    const sub = state.subject;
    const accentClass = "accent-" + sub.couleur;
    document.title = "Revise — " + sub.nom;

    const root = document.getElementById("page-root");
    root.classList.add(accentClass);

    root.innerHTML =
      // En-tête
      '<div class="page-head">' +
        '<button class="page-head__back" id="back-home">← Accueil</button>' +
        '<h1>' + S.escapeHtml(sub.nom) + "</h1>" +
        "<p>" + S.escapeHtml(sub.description) + "</p>" +
        '<div class="flex gap-2 mt-2 flex-wrap">' +
          '<span class="badge badge--accent"><span class="dot"></span>' + S.plural(state.modules.length, "module", "modules") + "</span>" +
          state.modules.map(function (m) {
            return '<span class="badge">' + S.escapeHtml(m.nom) + "</span>";
          }).join("") +
        "</div>" +
      "</div>" +

      '<div class="grid" style="grid-template-columns:1fr;gap:1.25rem">' +
        // Liste des modules (intégration du flux chapitres, fix bug #3)
        '<section class="panel">' +
          '<div class="panel__title">' + S.ICONS.cards.replace("width=\"18\"","width=\"18\"") + " Modules & chapitres</div>" +
          '<div id="modules-list"></div>' +
        "</section>" +

        // Panneau de configuration du quiz
        '<section class="panel">' +
          '<div class="panel__title">' + '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>' + " Configuration du quiz</div>" +

          '<div class="field">' +
            "<label>Module</label>" +
            '<select class="select" id="cfg-module">' +
              state.modules.map(function (m) {
                return '<option value="' + S.escapeHtml(m.id) + '"' + (m.id === state.selectedModuleId ? " selected" : "") + ">" + S.escapeHtml(m.nom) + "</option>";
              }).join("") +
            "</select>" +
          "</div>" +

          // mode Entraînement / Examen
          '<div class="field">' +
            "<label>Mode</label>" +
            '<div class="seg" id="cfg-mode" role="tablist">' +
              MODES.map(function (m) {
                return '<button class="seg__opt' + (m.id === state.mode ? " is-active" : "") + '" data-mode="' + m.id + '" role="tab">' + m.icon + S.escapeHtml(m.label) + "</button>";
              }).join("") +
            "</div>" +
            '<p class="text-muted text-xs mt-2" id="cfg-mode-desc"></p>' +
          "</div>" +

          // filtre difficulté
          '<div class="field">' +
            "<label>Difficulté</label>" +
            '<div class="seg" id="cfg-diff">' +
              DIFFS.map(function (d) {
                return '<button class="seg__opt' + (d.id === state.difficulte ? " is-active" : "") + '" data-diff="' + d.id + '">' + S.escapeHtml(d.label) + "</button>";
              }).join("") +
            "</div>" +
          "</div>" +

          '<div class="row">' +
            '<div class="field" style="flex:1 1 120px">' +
              "<label>Nombre de questions</label>" +
              '<input type="number" class="input" id="cfg-nb" min="1" max="20" value="' + state.nbQuestions + '" />' +
            "</div>" +
          "</div>" +

          '<div class="flex gap-3 flex-wrap mt-2">' +
            '<button class="btn btn--accent btn--lg" id="start-quiz">Commencer le quiz</button>' +
            '<button class="btn btn--lg" id="start-cards">Réviser les cartes</button>' +
          "</div>" +
        "</section>" +
      "</div>";

    renderModulesList();
    updateModeDesc();
  }

  function renderModulesList() {
    const host = document.getElementById("modules-list");
    host.innerHTML = state.modules.map(function (m, idx) {
      const nbQ = m.questions.length;
      const nbC = m.flashcards.length;
      const selected = m.id === state.selectedModuleId;
      return (
        '<div class="accordion' + (idx === 0 ? "" : " mt-2") + '" data-modid="' + S.escapeHtml(m.id) + '">' +
          '<div class="acc-item' + (idx === 0 ? " is-open" : "") + '">' +
            '<button class="acc-head" type="button">' +
              '<span class="badge badge--accent' + (selected ? "" : " hidden") + '" data-selmark>✔ sélectionné</span>' +
              S.escapeHtml(m.nom) +
              '<span class="chev">›</span>' +
            "</button>" +
            '<div class="acc-body">' +
              "<p class=\"mb-2\">" + S.escapeHtml(m.description) + "</p>" +
              '<div class="flex gap-2 mb-4 flex-wrap">' +
                '<span class="badge badge--' + diffBadgeClass(m.difficulte) + '">' + S.escapeHtml(m.difficulte) + "</span>" +
                '<span class="badge">' + S.plural(nbQ, "question", "questions") + "</span>" +
                '<span class="badge">' + S.plural(nbC, "carte", "cartes") + "</span>" +
                '<span class="badge">' + S.plural(m.chapitres.length, "chapitre", "chapitres") + "</span>" +
              "</div>" +
              "<div class=\"text-xs font-semibold text-muted mb-2\">Chapitres</div>" +
              "<ul class=\"stack gap-2\">" +
                m.chapitres.map(function (c) {
                  return "<li><strong>" + S.escapeHtml(c.titre) + "</strong> — " + S.escapeHtml(c.description) + "</li>";
                }).join("") +
              "</ul>" +
              '<button class="btn btn--sm btn--accent mt-4" data-pick="' + S.escapeHtml(m.id) + '">Choisir ce module</button>' +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  function diffBadgeClass(d) {
    if (d === "facile") return "success";
    if (d === "moyen") return "warning";
    return "danger";
  }

  function updateModeDesc() {
    const el = document.getElementById("cfg-mode-desc");
    if (!el) return;
    const m = MODES.find((x) => x.id === state.mode);
    el.textContent = m ? m.desc : "";
  }

  function bind() {
    document.getElementById("back-home").addEventListener("click", () => location.href = "index.html");

    // Accordéon
    document.getElementById("page-root").addEventListener("click", (e) => {
      const head = e.target.closest(".acc-head");
      if (head) {
        const item = head.closest(".acc-item");
        // bascule
        item.classList.toggle("is-open");
        return;
      }
      const pick = e.target.closest("[data-pick]");
      if (pick) {
        const id = pick.getAttribute("data-pick");
        state.selectedModuleId = id;
        document.getElementById("cfg-module").value = id;
        updateSelectedMarks();
        window.toast && window.toast.info("Module sélectionné", state.modules.find((m) => m.id === id).nom);
      }
    });

    // Module select
    document.getElementById("cfg-module").addEventListener("change", (e) => {
      state.selectedModuleId = e.target.value;
      updateSelectedMarks();
    });

    // Mode
    document.getElementById("cfg-mode").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-mode]");
      if (!btn) return;
      state.mode = btn.getAttribute("data-mode");
      document.querySelectorAll("#cfg-mode .seg__opt").forEach((b) => b.classList.toggle("is-active", b === btn));
      updateModeDesc();
    });

    // Difficulté
    document.getElementById("cfg-diff").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-diff]");
      if (!btn) return;
      state.difficulte = btn.getAttribute("data-diff");
      document.querySelectorAll("#cfg-diff .seg__opt").forEach((b) => b.classList.toggle("is-active", b === btn));
    });

    // Nb questions
    document.getElementById("cfg-nb").addEventListener("input", (e) => {
      const v = parseInt(e.target.value, 10);
      if (!isNaN(v) && v >= 1) state.nbQuestions = Math.min(20, v);
    });

    // Start quiz
    document.getElementById("start-quiz").addEventListener("click", () => {
      const params = new URLSearchParams({
        module: state.selectedModuleId,
        mode: state.mode,
        diff: state.difficulte,
        nb: String(state.nbQuestions),
      });
      location.href = "quiz.html?" + params.toString();
    });

    // Start flashcards
    document.getElementById("start-cards").addEventListener("click", () => {
      location.href = "flashcards.html?module=" + encodeURIComponent(state.selectedModuleId);
    });
  }

  function updateSelectedMarks() {
    document.querySelectorAll(".accordion").forEach((acc) => {
      const id = acc.getAttribute("data-modid");
      const mark = acc.querySelector("[data-selmark]");
      if (mark) mark.classList.toggle("hidden", id !== state.selectedModuleId);
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
