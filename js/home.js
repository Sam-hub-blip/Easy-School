/* ==========================================================================
   home.js — Page d'accueil (index.html)
   - Grille de matières 100% data-driven (depuis subjects.json).
   - Barre de recherche filtrant les matières en temps réel (nom + description).
   - Pluralisation correcte (0/1/plusieurs).
   ========================================================================== */
(function () {
  "use strict";

  const S = window.ReviseStorage;

  // Icônes mappées depuis subjects.json (champ icone)
  const ICONS = {
    Sigma: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 7V4H6l6 8-6 8h12v-3"/></svg>',
    Atom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><path d="M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5Z"/><path d="M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5Z"/></svg>',
    Code2: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/></svg>',
  };
  function iconFor(name) { return ICONS[name] || ICONS.Code2; }

  // État local
  let allSubjects = [];
  let currentQuery = "";

  async function init() {
    S.initHeader("home");
    S.initFooter();

    const grid = document.getElementById("subjects-grid");
    const countEl = document.getElementById("subjects-count");
    const searchInput = document.getElementById("subject-search");
    const clearBtn = document.getElementById("search-clear");

    try {
      allSubjects = await S.chargerSubjects();
      renderGrid();
      bindSearch(searchInput, clearBtn);
    } catch (e) {
      console.error(e);
      grid.innerHTML = '<div class="error-box" style="grid-column:1/-1"><strong>Erreur de chargement</strong><br>' + S.escapeHtml(e.message) + "</div>";
      window.toast && window.toast.error("Chargement impossible", e.message);
    }

    function bindSearch(input, clear) {
      if (!input) return;
      input.addEventListener("input", (e) => {
        currentQuery = e.target.value.trim().toLowerCase();
        if (clear) clear.style.display = currentQuery ? "grid" : "none";
        renderGrid();
      });
      if (clear) {
        clear.addEventListener("click", () => {
          input.value = "";
          currentQuery = "";
          clear.style.display = "none";
          input.focus();
          renderGrid();
        });
      }
    }

    function renderGrid() {
      const q = currentQuery;
      const filtered = q
        ? allSubjects.filter((s) =>
            (s.nom + " " + s.description + " " + (s.moduleIds || []).join(" "))
              .toLowerCase()
              .includes(q)
          )
        : allSubjects;

      // Compteur (reflète le filtre)
      countEl.textContent = S.plural(filtered.length, "matière", "matières") + (q ? " — filtré" : "");

      if (filtered.length === 0) {
        grid.innerHTML =
          '<div class="search-empty" style="grid-column:1/-1">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>' +
          '<div class="font-semibold">Aucune matière trouvée</div>' +
          '<div class="text-sm mt-2">Essayez un autre terme de recherche.</div>' +
          "</div>";
        return;
      }

      grid.innerHTML = filtered
        .map(function (sub) {
          const moduleCount = (sub.moduleIds || []).length;
          return (
            '<a class="card card--clickable accent-' + S.escapeHtml(sub.couleur) + '" href="chapitres.html?matiere=' + encodeURIComponent(sub.id) + '">' +
              '<div class="card__icon">' + iconFor(sub.icone) + "</div>" +
              "<h3>" + S.escapeHtml(sub.nom) + "</h3>" +
              "<p>" + S.escapeHtml(sub.description) + "</p>" +
              '<div class="card__meta">' +
                '<span class="badge badge--accent"><span class="dot"></span>' + S.plural(moduleCount, "module", "modules") + "</span>" +
              "</div>" +
            "</a>"
          );
        })
        .join("");
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
