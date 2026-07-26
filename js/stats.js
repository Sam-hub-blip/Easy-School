/* ==========================================================================
   stats.js — Tableau de bord statistique
   ----------------------------------------------------------------------------
            (évite les fuites / chevauchements au re-render).
   FIX bug #11 : l'import mort de getFlashcardProgress est SUPPRIMÉ — on
            utilise réellement getFlashcardProgress pour le donut Leitner.
   NOTE : vanilla, pas d'import ES — on lit window.Chart et window.ReviseStorage.
   ========================================================================== */
(function () {
  "use strict";

  const S = window.ReviseStorage;

  let state = {
    subjects: [],
    filterSubject: "all",
    charts: {},           // références à détruire
  };

  async function init() {
    S.initHeader("stats");
    S.initFooter();

    try {
      state.subjects = await S.chargerSubjects();
    } catch (e) {
      document.getElementById("page-root").innerHTML =
        '<div class="error-box">Impossible de charger subjects.json : ' + S.escapeHtml(e.message) + "</div>";
      return;
    }
    render();
  }

  function render() {
    const root = document.getElementById("page-root");
    root.innerHTML =
      '<div class="page-head">' +
        '<button class="page-head__back" onclick="location.href=\'index.html\'">← Accueil</button>' +
        "<h1>Statistiques</h1>" +
        "<p>Suivi de vos quiz et de votre progression Leitner.</p>" +
      "</div>" +

      // Barre de contrôle : filtre matière + reset
      '<div class="row-between mb-6">' +
        '<div class="flex gap-2 items-center">' +
          "<label class=\"text-sm font-semibold text-muted\" for=\"filter-subj\">Filtrer par matière</label>" +
          '<select class="select" id="filter-subj" style="width:auto;min-width:180px">' +
            '<option value="all">Toutes les matières</option>' +
            state.subjects.map((s) => '<option value="' + S.escapeHtml(s.id) + '"' + (s.id === state.filterSubject ? " selected" : "") + ">" + S.escapeHtml(s.nom) + "</option>").join("") +
          "</select>" +
        "</div>" +
        '<button class="btn btn--danger btn--sm" id="reset-btn">🗑 Réinitialiser les données</button>' +
      "</div>" +

      // KPI
      '<div class="kpi-row" id="kpi-row"></div>' +

      // Graphiques
      '<div class="stats-grid mb-6">' +
        '<div class="chart-card"><h3>' + iconBar + "Score moyen par matière</h3><div class=\"chart-wrap\"><canvas id=\"chart-bar\"></canvas></div></div>" +
        '<div class="chart-card"><h3>' + iconLine + "Score cumulé dans le temps</h3><div class=\"chart-wrap\"><canvas id=\"chart-line\"></canvas></div></div>" +
        '<div class="chart-card"><h3>' + iconDonut + "Répartition Leitner</h3><div class=\"chart-wrap\"><canvas id=\"chart-donut\"></canvas></div></div>" +
      "</div>" +

      // Historique
      '<section class="panel">' +
        '<div class="panel__title">' + iconTable + "Historique des quiz" +
          '<span class="text-muted text-xs" style="margin-left:auto">Colonne Mode</span>' +
        "</div>" +
        '<div class="table-wrap" id="history-wrap"></div>' +
      "</section>";

    document.getElementById("filter-subj").addEventListener("change", (e) => {
      state.filterSubject = e.target.value;
      render();
    });
    document.getElementById("reset-btn").addEventListener("click", resetData);

    updateAll();
  }

  const iconBar = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/></svg>';
  const iconLine = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 17 9 11 13 15 21 7"/><polyline points="14 7 21 7 21 14"/></svg>';
  const iconDonut = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/></svg>';
  const iconTable = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/></svg>';

  function filteredHistory() {
    const h = S.getHistory();
    if (state.filterSubject === "all") return h;
    return h.filter((r) => r.subjectId === state.filterSubject);
  }

  function updateAll() {
    updateKPI();
    renderBar();
    renderLine();
    renderDonut();
    renderHistory();
  }

  function updateKPI() {
    const h = filteredHistory();
    const total = h.length;
    const score = h.reduce((a, r) => a + (r.score || 0), 0);
    const max = h.reduce((a, r) => a + (r.total || 0), 0);
    const pct = max > 0 ? Math.round((score / max) * 100) : 0;
    const examen = h.filter((r) => r.mode === "examen").length;

    // Maîtrise Leitner (boîte 5) sur la matière filtrée
    const prog = S.getFlashcardProgress();
    let mastered = 0, totalCards = 0;
    Object.values(prog).forEach((s) => {
      totalCards++;
      if (s.box >= 5) mastered++;
    });

    const host = document.getElementById("kpi-row");
    host.innerHTML =
      kpi(total, "Quiz (filtrés)") +
      kpi(pct + "%", "Réussite moyenne", true) +
      kpi(examen, "Dont mode Examen") +
      kpi(mastered + "/" + totalCards, "Cartes boîte 5 (Leitner)");
  }
  function kpi(v, l, accent) {
    return '<div class="kpi"><div class="v' + (accent ? " is-accent" : "") + '">' + S.escapeHtml(v) + '</div><div class="l">' + S.escapeHtml(l) + "</div></div>";
  }

  /* ---------- destroy() propre avant recréation ---------- */
  function destroyCharts() {
    Object.keys(state.charts).forEach((k) => {
      if (state.charts[k]) { try { state.charts[k].destroy(); } catch (_) {} state.charts[k] = null; }
    });
  }

  function themeColors() {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    return {
      grid: dark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.06)",
      text: dark ? "#a1a1aa" : "#6b6b66",
      accent: "#059669",
    };
  }

  /* ---------- barres score moyen par matière ---------- */
  function renderBar() {
    destroyCharts();
    const c = themeColors();
    const hist = S.getHistory(); // toutes matières pour le bar (le filtre agit ailleurs)
    const labels = state.subjects.map((s) => s.nom);
    const data = state.subjects.map((s) => {
      const arr = hist.filter((r) => r.subjectId === s.id);
      if (arr.length === 0) return 0;
      const sc = arr.reduce((a, r) => a + r.score, 0);
      const mx = arr.reduce((a, r) => a + r.total, 0);
      return mx > 0 ? Math.round((sc / mx) * 100) : 0;
    });
    const ctx = document.getElementById("chart-bar");
    state.charts.bar = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [{
          label: "Score moyen (%)",
          data,
          backgroundColor: ["#059669", "#d97706", "#e11d48"].slice(0, labels.length),
          borderRadius: 6,
          maxBarThickness: 56,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, max: 100, ticks: { color: c.text, callback: (v) => v + "%" }, grid: { color: c.grid } },
          x: { ticks: { color: c.text }, grid: { display: false } },
        },
      },
    });
  }

  /* ---------- score cumulé (courbe) ---------- */
  function renderLine() {
    const c = themeColors();
    const h = filteredHistory().slice().sort((a, b) => new Date(a.dateISO) - new Date(b.dateISO));
    const labels = h.map((r) => {
      const d = new Date(r.dateISO);
      return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    });
    let cum = 0;
    const data = h.map((r) => { cum += r.score; return cum; });
    const ctx = document.getElementById("chart-line");
    state.charts.line = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Score cumulé",
          data,
          borderColor: c.accent,
          backgroundColor: "rgba(5,150,105,.15)",
          fill: true,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, ticks: { color: c.text, precision: 0 }, grid: { color: c.grid } },
          x: { ticks: { color: c.text, maxRotation: 45, autoSkip: true, maxTicksLimit: 6 }, grid: { display: false } },
        },
      },
    });
  }

  /* ---------- donut Leitner ---------- */
  function renderDonut() {
    const c = themeColors();
    const prog = S.getFlashcardProgress();
    const counts = [0, 0, 0, 0, 0];
    Object.values(prog).forEach((s) => {
      const b = Math.max(1, Math.min(5, s.box || 1));
      counts[b - 1]++;
    });
    const ctx = document.getElementById("chart-donut");
    state.charts.donut = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: ["Boîte 1", "Boîte 2", "Boîte 3", "Boîte 4", "Boîte 5 (maîtrisée)"],
        datasets: [{
          data: counts,
          backgroundColor: ["#cbd5e1", "#94a3b8", "#f59e0b", "#f97316", "#16a34a"],
          borderColor: "transparent",
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        cutout: "62%",
        plugins: {
          legend: { position: "bottom", labels: { color: c.text, boxWidth: 12, font: { size: 11 } } },
        },
      },
    });
  }

  /* ---------- historique avec colonne Mode ---------- */
  function renderHistory() {
    const wrap = document.getElementById("history-wrap");
    const h = filteredHistory().slice().sort((a, b) => new Date(b.dateISO) - new Date(a.dateISO));

    if (h.length === 0) {
      wrap.innerHTML =
        '<div class="empty-state">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>' +
        "<div class=\"font-semibold\">Aucun quiz pour cette matière</div>" +
        '<div class="text-sm mt-2">Lancez un quiz depuis une matière pour voir vos statistiques ici.</div>' +
        '<a class="btn btn--accent btn--sm mt-4" href="index.html">Choisir une matière</a>' +
      "</div>";
      return;
    }

    const subjName = (id) => {
      const s = state.subjects.find((x) => x.id === id);
      return s ? s.nom : id;
    };

    wrap.innerHTML =
      "<table class=\"data\">" +
        "<thead><tr>" +
          "<th>Date</th><th>Matière</th><th>Module</th><th>Mode</th><th>Difficulté</th><th>Score</th><th>%</th><th>Durée</th>" +
        "</tr></thead><tbody>" +
        h.map((r) => {
          const pct = r.total > 0 ? Math.round((r.score / r.total) * 100) : 0;
          const pctClass = pct >= 75 ? "success" : pct >= 50 ? "warning" : "danger";
          return (
            "<tr>" +
              "<td>" + S.escapeHtml(S.formatDate(r.dateISO)) + "</td>" +
              "<td>" + S.escapeHtml(subjName(r.subjectId)) + "</td>" +
              "<td>" + S.escapeHtml(r.moduleId) + "</td>" +
              '<td><span class="badge badge--' + (r.mode === "examen" ? "accent" : "info") + '">' + S.escapeHtml(r.mode) + "</span></td>" +
              "<td>" + S.escapeHtml(r.difficulteFiltre || "tous") + "</td>" +
              "<td>" + r.score + "/" + r.total + "</td>" +
              '<td><span class="badge badge--' + pctClass + '">' + pct + "%</span></td>" +
              "<td>" + S.escapeHtml(S.formatDuration(r.dureeSec)) + "</td>" +
            "</tr>"
          );
        }).join("") +
        "</tbody></table>";
  }

  /* ---------- reset ---------- */
  function resetData() {
    if (!confirm("Réinitialiser TOUTES les données ? (historique des quiz + progression Leitner)\nCette action est irréversible.")) return;
    S.clearHistory();
    S.resetFlashcards();
    window.toast && window.toast.success("Données réinitialisées", "L'historique et la progression Leitner ont été effacés.");
    render();
  }

  // Re-render des graphs quand le thème change (couleurs adaptées)
  document.addEventListener("theme:changed", () => {
    if (state.charts.bar) render();
  });

  document.addEventListener("DOMContentLoaded", init);
})();
