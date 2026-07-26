/* ==========================================================================
   toast.js — Système de notifications toast
   API : window.toast.show({ type, title, message, duration })
         window.toast.success(title, message?)
         window.toast.error(title, message?)
         window.toast.warning(title, message?)
         window.toast.info(title, message?)
   ========================================================================== */
(function () {
  "use strict";

  const ICONS = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
  };

  const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

  function ensureStack() {
    let stack = document.querySelector(".toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "toast-stack";
      stack.setAttribute("role", "status");
      stack.setAttribute("aria-live", "polite");
      document.body.appendChild(stack);
    }
    return stack;
  }

  function show(opts) {
    const { type = "info", title = "", message = "", duration = 3500 } = opts || {};
    const stack = ensureStack();
    const el = document.createElement("div");
    el.className = "toast toast--" + type;
    el.setAttribute("role", "alert");
    el.innerHTML =
      '<span class="toast__icon">' + (ICONS[type] || ICONS.info) + "</span>" +
      '<div class="toast__body">' +
        (title ? '<div class="toast__title"></div>' : "") +
        (message ? '<div class="toast__msg"></div>' : "") +
      "</div>" +
      '<button class="toast__close" aria-label="Fermer">' + CLOSE_ICON + "</button>";

    // Échappement pour éviter injection même si données locales
    if (title) el.querySelector(".toast__title").textContent = title;
    if (message) el.querySelector(".toast__msg").textContent = message;

    const close = () => {
      el.classList.add("is-leaving");
      setTimeout(() => el.remove(), 200);
    };
    el.querySelector(".toast__close").addEventListener("click", close);
    stack.appendChild(el);
    if (duration > 0) setTimeout(close, duration);
    return el;
  }

  const api = {
    show,
    success: (t, m) => show({ type: "success", title: t, message: m }),
    error:   (t, m) => show({ type: "error",   title: t, message: m, duration: 5000 }),
    warning: (t, m) => show({ type: "warning", title: t, message: m, duration: 4500 }),
    info:    (t, m) => show({ type: "info",    title: t, message: m }),
  };

  window.toast = api;
})();
