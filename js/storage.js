/* ==========================================================================
   storage.js — Couche partagée de l'application Revise
   ----------------------------------------------------------------------------
   FIX bug #1 : matiere.js importait { initHeader, initTheme, chargerSubjects,
     chargerDonneesMatiere, escapeHtml } depuis ce fichier — mais ces fonctions
     n'existaient pas. Elles sont toutes implémentées ici.
   FIX bug #8 : la clé thème est "theme" (déléguée à theme.js).

   Exporté sur window.ReviseStorage (modules ES non supportés partout en vanilla
   sans serveur ; on utilise une API globale cohérente).
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- Constantes de stockage ---------- */
  const KEYS = {
    history: "revise:history",
    flashcards: "revise:flashcards",
    theme: "theme", // règle 7 du cahier
  };

  /* ---------- Icônes SVG inline (Lucide-like) ---------- */
  const ICONS = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    cards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M7 18h10"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  };

  /* ---------- escapeHtml (utilisé partout pour éviter innerHTML non échappé, bug #12) ---------- */
  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ---------- Lecture/écriture localStorage sécurisées ---------- */
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      if (window.toast) window.toast.error("Stockage plein", "Impossible d'enregistrer (localStorage saturé).");
      return false;
    }
  }

  /* ---------- Historique des quiz (champ mode) ---------- */
  function getHistory() {
    const h = readJSON(KEYS.history, []);
    return Array.isArray(h) ? h : [];
  }
  function saveQuizResult(result) {
    const h = getHistory();
    // Validation minimale du résultat
    const entry = {
      id: result.id || ("qz_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7)),
      moduleId: String(result.moduleId || ""),
      subjectId: String(result.subjectId || ""),
      mode: result.mode === "examen" ? "examen" : "entrainement",
      score: Number(result.score) || 0,
      total: Number(result.total) || 0,
      dureeSec: Number(result.dureeSec) || 0,
      dateISO: result.dateISO || new Date().toISOString(),
      difficulteFiltre: result.difficulteFiltre || "tous",
    };
    h.push(entry);
    writeJSON(KEYS.history, h);
    return entry;
  }
  function clearHistory() {
    try { localStorage.removeItem(KEYS.history); } catch (_) {}
  }

  /* ---------- Progression Leitner (5 boîtes) ---------- */
  function getFlashcardProgress() {
    return readJSON(KEYS.flashcards, {});
  }
  function updateFlashcardProgress(cardId, known) {
    const prog = getFlashcardProgress();
    const cur = prog[cardId] || { box: 1, lastReviewISO: null, correctStreak: 0 };
    if (known) {
      cur.box = Math.min(5, cur.box + 1);
      cur.correctStreak = (cur.correctStreak || 0) + 1;
    } else {
      cur.box = 1; // retour case départ (Leitner classique)
      cur.correctStreak = 0;
    }
    cur.lastReviewISO = new Date().toISOString();
    prog[cardId] = cur;
    writeJSON(KEYS.flashcards, prog);
    return cur;
  }
  function resetFlashcards() {
    try { localStorage.removeItem(KEYS.flashcards); } catch (_) {}
  }

  /* ---------- Chargement des données (fetch local) ---------- */
  async function fetchJSON(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status + " sur " + path);
    return res.json();
  }

  /** Charge subjects.json (avec mini-validation). */
  async function chargerSubjects() {
    const data = await fetchJSON("data/subjects.json");
    if (!data || !Array.isArray(data.subjects)) {
      throw new Error("subjects.json : schéma invalide (attendu { subjects: [...] })");
    }
    return data.subjects;
  }

  /**
   * Charge et VALIDE le schéma d'un module data/<id>.json.
   * Lève une Error descriptive si le schéma est invalide.
   */
  async function chargerDonneesMatiere(moduleId) {
    if (!moduleId || !/^[a-z0-9_-]+$/i.test(moduleId)) {
      throw new Error("Identifiant de module invalide.");
    }
    const mod = await fetchJSON("data/" + moduleId + ".json");
    validerModule(mod);
    return mod;
  }

  /* ---------- Validation de schéma ---------- */
  const DIFFS = ["facile", "moyen", "difficile"];
  const TYPES = ["qcm", "vrai_faux"];

  function nonEmpty(s) { return typeof s === "string" && s.trim().length > 0; }

  function validerModule(m) {
    const errs = [];
    if (!m || typeof m !== "object") { throw new Error("Module : objet attendu."); }
    if (!nonEmpty(m.id)) errs.push("id manquant");
    if (!nonEmpty(m.nom)) errs.push("nom manquant");
    if (!nonEmpty(m.subjectId)) errs.push("subjectId manquant");
    if (!nonEmpty(m.description)) errs.push("description manquante");
    if (!DIFFS.includes(m.difficulte)) errs.push("difficulte invalide (attendu " + DIFFS.join("/") + ")");

    // Chapitres
    const chapitres = Array.isArray(m.chapitres) ? m.chapitres : [];
    if (chapitres.length < 1) errs.push("au moins 1 chapitre requis");
    const chapIds = new Set();
    chapitres.forEach((c, i) => {
      if (!c || !nonEmpty(c.id)) { errs.push("chapitre[" + i + "].id manquant"); return; }
      if (chapIds.has(c.id)) errs.push("chapitre[" + i + "].id dupliqué : " + c.id);
      chapIds.add(c.id);
      if (!nonEmpty(c.titre)) errs.push("chapitre[" + i + "].titre manquant");
      if (!nonEmpty(c.description)) errs.push("chapitre[" + i + "].description manquante");
    });

    // Questions
    const questions = Array.isArray(m.questions) ? m.questions : [];
    if (questions.length < 1) errs.push("au moins 1 question requise");
    const qIds = new Set();
    questions.forEach((q, i) => {
      const ctx = "question[" + i + "]";
      if (!q || !nonEmpty(q.id)) { errs.push(ctx + ".id manquant"); return; }
      if (qIds.has(q.id)) errs.push(ctx + ".id dupliqué : " + q.id);
      qIds.add(q.id);
      if (!TYPES.includes(q.type)) { errs.push(ctx + ".type invalide"); return; }
      if (!nonEmpty(q.question)) errs.push(ctx + ".question manquante");
      if (!Array.isArray(q.choix) || q.choix.length < 2) { errs.push(ctx + ".choix : au moins 2 requis"); return; }
      // vrai_faux impose ["Vrai","Faux"]
      if (q.type === "vrai_faux") {
        if (q.choix.length !== 2 || q.choix[0] !== "Vrai" || q.choix[1] !== "Faux") {
          errs.push(ctx + " : vrai_faux doit avoir choix=['Vrai','Faux']");
        }
      } else {
        // qcm : pas de doublon (bug #6), choix non vides
        const lower = q.choix.map((c) => String(c).trim());
        const set = new Set(lower);
        if (set.size !== lower.length) errs.push(ctx + " : choix dupliqués (bug #6)");
        if (lower.some((c) => c.length === 0)) errs.push(ctx + " : choix vide");
      }
      if (typeof q.reponse !== "number" || q.reponse < 0 || q.reponse >= q.choix.length) {
        errs.push(ctx + ".reponse : index invalide");
      }
      if (!nonEmpty(q.explication)) errs.push(ctx + ".explication manquante");
      if (!DIFFS.includes(q.difficulte)) errs.push(ctx + ".difficulte invalide");
      if (q.chapitreId && !chapIds.has(q.chapitreId)) errs.push(ctx + ".chapitreId inconnu : " + q.chapitreId);
    });

    // Flashcards
    const flashcards = Array.isArray(m.flashcards) ? m.flashcards : [];
    const fcIds = new Set();
    flashcards.forEach((f, i) => {
      const ctx = "flashcard[" + i + "]";
      if (!f || !nonEmpty(f.id)) { errs.push(ctx + ".id manquant"); return; }
      if (fcIds.has(f.id)) errs.push(ctx + ".id dupliqué : " + f.id);
      fcIds.add(f.id);
      if (!nonEmpty(f.recto)) errs.push(ctx + ".recto manquant");
      if (!nonEmpty(f.verso)) errs.push(ctx + ".verso manquant");
      if (f.chapitreId && !chapIds.has(f.chapitreId)) errs.push(ctx + ".chapitreId inconnu : " + f.chapitreId);
    });

    if (errs.length) {
      throw new Error("Schéma du module invalide (" + m.id || "?" + ") : " + errs.join(" ; "));
    }
  }

  /* ---------- initTheme : branche le bouton de thème ---------- */
  function initTheme() {
    document.addEventListener("theme:changed", updateToggleIcons);
    updateToggleIcons();
  }
  function updateToggleIcons() {
    const t = (window.ReviseTheme && window.ReviseTheme.current()) || "light";
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.innerHTML = t === "dark" ? ICONS.sun : ICONS.moon;
      btn.setAttribute("aria-label", t === "dark" ? "Activer le thème clair" : "Activer le thème sombre");
    });
  }

  /* ---------- initHeader : génère dynamiquement le header ---------- */
  function initHeader(activePage) {
    const slot = document.querySelector("[data-header-slot]");
    if (!slot) return;
    const t = (window.ReviseTheme && window.ReviseTheme.current()) || "light";

    const navItems = [
      { id: "home",  label: "Accueil",   icon: ICONS.home,  href: "index.html" },
      { id: "stats", label: "Statistiques", icon: ICONS.stats, href: "stats.html" },
      { id: "flashcards", label: "Cartes", icon: ICONS.cards, href: "flashcards.html" },
    ];

    const nav = navItems.map((it) =>
      '<a class="app-nav__link' + (it.id === activePage ? " is-active" : "") + '" href="' + it.href + '">' +
        it.icon + "<span>" + escapeHtml(it.label) + "</span></a>"
    ).join("");

    slot.outerHTML =
      '<header class="app-header">' +
        '<div class="app-header__inner">' +
          '<a class="app-logo" href="index.html">' +
            '<span class="app-logo__mark">R</span>' +
            "<span>Revise</span>" +
          "</a>" +
          '<nav class="app-nav" aria-label="Navigation principale">' + nav + "</nav>" +
          '<button class="theme-toggle" data-theme-toggle aria-label="Changer de thème">' +
            (t === "dark" ? ICONS.sun : ICONS.moon) +
          "</button>" +
        "</div>" +
      "</header>";

    // Branchement du toggle
    const toggleBtn = document.querySelector("[data-theme-toggle]");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => window.ReviseTheme && window.ReviseTheme.toggle());
    }
    initTheme();
  }

  /* ---------- initFooter : footer sticky standard ---------- */
  function initFooter() {
    const slot = document.querySelector("[data-footer-slot]");
    if (!slot) return;
    slot.outerHTML =
      '<footer class="app-footer">' +
        "<div>Revise — application de révision · <a href=\"index.html\">Accueil</a> · <a href=\"stats.html\">Statistiques</a></div>" +
        "<div class=\"text-xs mt-2\">Données locales (localStorage) · Clé thème : <code>theme</code></div>" +
      "</footer>";
  }

  /* ---------- Utilitaire de pluriel (fix bug #9 : moduleCount > 1 excluait 0) ---------- */
  function plural(n, sing, plur) {
    const word = (n <= 1 ? sing : plur);
    return n + " " + word;
  }

  /* ---------- Helpers de date ---------- */
  function formatDate(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) +
        " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    } catch (_) { return iso; }
  }
  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ":" + String(r).padStart(2, "0");
  }

  /* ---------- API publique ---------- */
  window.ReviseStorage = {
    KEYS,
    escapeHtml,
    getHistory,
    saveQuizResult,
    clearHistory,
    getFlashcardProgress,
    updateFlashcardProgress,
    resetFlashcards,
    chargerSubjects,
    chargerDonneesMatiere,
    validerModule,
    initHeader,
    initFooter,
    initTheme,
    plural,
    formatDate,
    formatDuration,
    ICONS,
  };
})();
