/* ==========================================================================
   theme.js — Gestion du thème clair/sombre
   FIX bug #8 : la clé localStorage doit être "theme" (règle 7 du cahier),
                et NON "revise-theme".
   ========================================================================== */
(function () {
  "use strict";

  const THEME_KEY = "theme"; // conforme à la règle 7
  const VALID = ["light", "dark"];

  function readStored() {
    try {
      const v = localStorage.getItem(THEME_KEY);
      if (v && VALID.includes(v)) return v;
    } catch (_) {}
    // Préférence système par défaut
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
    return "light";
  }

  function apply(theme) {
    if (!VALID.includes(theme)) theme = "light";
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch (_) {}
    // Met à jour l'icône du bouton si le header est déjà rendu
    document.dispatchEvent(new CustomEvent("theme:changed", { detail: { theme } }));
  }

  function current() {
    return document.documentElement.getAttribute("data-theme") || readStored();
  }

  function toggle() {
    apply(current() === "dark" ? "light" : "dark");
  }

  // Applique le thème le plus tôt possible pour éviter le flash.
  apply(readStored());

  // API globale (utilisé par storage.js initTheme et les boutons)
  window.ReviseTheme = { current, toggle, apply, KEY: THEME_KEY };
})();
