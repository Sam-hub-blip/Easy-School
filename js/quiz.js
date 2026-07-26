/* ==========================================================================
   quiz.js — Vue quiz (quiz.html?module=<id>&mode=<...>&diff=<...>&nb=<...>)
   ----------------------------------------------------------------------------
   FIX bug #10 : "TEMPS RESTANT" était trompeur car le timer comptait en montant.
                → En mode Examen : VRAI compte à rebours (chronomètre décroissant).
                → En mode Entraînement : chronomètre montant étiqueté "TEMPS".
   FIX bug #12 : tout contenu dynamique est échappé (escapeHtml) ou injecté via
                textContent — plus d'innerHTML brut sur q.question/q.explication.
   ========================================================================== */
(function () {
  "use strict";

  const S = window.ReviseStorage;

  let state = {
    mod: null,
    mode: "entrainement",
    diff: "tous",
    nb: 5,
    questions: [],     // questions sélectionnées (mélangées)
    idx: 0,
    answers: [],       // [{ qid, selected, correct }]
    startedAt: 0,
    timerHandle: null,
    remainingSec: 0,   // mode examen (compte à rebours)
    elapsedSec: 0,     // mode entraînement (compte montant)
    finished: false,
  };

  function getParam(name, def) {
    const u = new URL(window.location.href);
    const v = u.searchParams.get(name);
    return v === null ? def : v;
  }

  async function init() {
    S.initHeader("home");
    S.initFooter();

    const moduleId = getParam("module", "");
    state.mode = getParam("mode", "entrainement") === "examen" ? "examen" : "entrainement";
    state.diff = getParam("diff", "tous");
    state.nb = Math.max(1, Math.min(20, parseInt(getParam("nb", "5"), 10) || 5));

    const root = document.getElementById("page-root");
    if (!moduleId) {
      renderError(root, "Aucun module sélectionné.", true);
      return;
    }

    try {
      state.mod = await S.chargerDonneesMatiere(moduleId);
      const accentClass = "accent-" + guessSubjectColor(state.mod.subjectId);
      root.classList.add(accentClass);

      // Sélection + filtre difficulté
      let pool = state.mod.questions.slice();
      if (state.diff !== "tous") pool = pool.filter((q) => q.difficulte === state.diff);

      // Mélange (Fisher-Yates) puis limitation
      shuffle(pool);
      state.questions = pool.slice(0, state.nb);

      if (state.questions.length === 0) {
        renderError(root, "Aucune question ne correspond à ce filtre pour ce module.", true);
        return;
      }

      state.startedAt = Date.now();
      // FIX bug #10 : timer adapté au mode
      if (state.mode === "examen") {
        // ~45s par question pour un examen
        state.remainingSec = state.questions.length * 45;
      }

      render();
      startTimer();
    } catch (e) {
      console.error(e);
      renderError(root, "Erreur de chargement du module : " + e.message, true);
      window.toast && window.toast.error("Chargement impossible", e.message);
    }
  }

  function guessSubjectColor(subjectId) {
    // map subjectId → couleur (cohérent avec subjects.json)
    const map = { maths: "emerald", physique: "amber", informatique: "rose" };
    return map[subjectId] || "violet";
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  function renderError(root, msg, withBack) {
    root.innerHTML =
      (withBack ? '<button class="page-head__back" onclick="location.href=\'index.html\'">← Accueil</button>' : "") +
      '<div class="error-box">' + S.escapeHtml(msg) + "</div>";
  }

  function render() {
    const root = document.getElementById("page-root");
    if (state.finished) return renderResult(root);

    const q = state.questions[state.idx];
    const answered = state.answers[state.idx];
    const showFeedback = state.mode === "entrainement" && !!answered;

    root.innerHTML =
      '<div class="page-head">' +
        '<button class="page-head__back" id="quit">← Quitter</button>' +
        '<h1>' + S.escapeHtml(state.mod.nom) + "</h1>" +
        '<div class="flex gap-2 mt-2 flex-wrap">' +
          '<span class="badge badge--accent">' + S.escapeHtml(state.mode === "examen" ? "Examen" : "Entraînement") + "</span>" +
          (state.diff !== "tous" ? '<span class="badge">' + S.escapeHtml(state.diff) + "</span>" : "") +
          '<span class="badge">Question ' + (state.idx + 1) + " / " + state.questions.length + "</span>" +
        "</div>" +
      "</div>" +

      // Topbar : dots + timer (FIX bug #10)
      '<div class="quiz-topbar">' +
        '<div class="quiz-progress-dots" id="dots" role="list" aria-label="Progression"></div>' +
        '<div class="quiz-timer" id="timer" title="' + (state.mode === "examen" ? "Temps restant" : "Temps écoulé") + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' +
          '<span id="timer-val">00:00</span>' +
        "</div>" +
      "</div>" +

      '<div class="quiz-card">' +
        '<div class="quiz-card__qnum">Question ' + (state.idx + 1) + " sur " + state.questions.length + "</div>" +
        '<div class="quiz-card__question" id="q-text"></div>' +
        '<div class="quiz-card__diff"><span class="badge badge--' + diffBadgeClass(q.difficulte) + '">' + S.escapeHtml(q.difficulte) + "</span>" +
          (q.chapitreId ? '<span class="badge">' + S.escapeHtml(chapTitre(q.chapitreId)) + "</span>" : "") +
        "</div>" +

        '<div class="quiz-options" id="opts"></div>' +

        (showFeedback
          ? '<div class="quiz-explain"><strong>' + (answered.correct ? "Correct !" : "Incorrect.") +
            '</strong> <span id="explain-text"></span></div>'
          : "") +

        '<div class="quiz-actions">' +
          (state.mode === "entrainement"
            ? '<button class="btn btn--ghost" id="skip">Passer</button>'
            : "") +
          '<button class="btn" id="next" disabled>Suivant →</button>' +
        "</div>" +
      "</div>";

    // Injection sécurisée (FIX bug #12) : textContent pour le texte, escapeHtml pour attributs
    document.getElementById("q-text").textContent = q.question;
    if (showFeedback) document.getElementById("explain-text").textContent = q.explication;

    // Options
    const optsHost = document.getElementById("opts");
    const labels = q.type === "vrai_faux"
      ? ["A", "B"]
      : ["A", "B", "C", "D"].slice(0, q.choix.length);
    q.choix.forEach((choice, i) => {
      const btn = document.createElement("button");
      btn.className = "quiz-opt";
      btn.type = "button";
      btn.dataset.i = String(i);
      btn.innerHTML =
        '<span class="quiz-opt__key">' + S.escapeHtml(labels[i]) + "</span>" +
        '<span class="quiz-opt__text"></span>';
      btn.querySelector(".quiz-opt__text").textContent = choice;

      if (answered) {
        btn.disabled = true;
        if (i === q.reponse) btn.classList.add("is-correct");
        if (i === answered.selected && !answered.correct) btn.classList.add("is-wrong");
        if (i === answered.selected) btn.classList.add("is-selected");
      }
      optsHost.appendChild(btn);
    });

    renderDots();

    // Bind
    document.getElementById("quit").addEventListener("click", confirmQuit);
    if (showFeedback) {
      document.getElementById("next").disabled = false;
    }
    optsHost.addEventListener("click", onPick);
    document.getElementById("next").addEventListener("click", goNext);
    const skipBtn = document.getElementById("skip");
    if (skipBtn) skipBtn.addEventListener("click", goSkip);
  }

  function chapTitre(id) {
    const c = state.mod.chapitres.find((x) => x.id === id);
    return c ? c.titre : "";
  }

  function diffBadgeClass(d) {
    if (d === "facile") return "success";
    if (d === "moyen") return "warning";
    return "danger";
  }

  function renderDots() {
    const host = document.getElementById("dots");
    if (!host) return;
    host.innerHTML = "";
    state.questions.forEach((q, i) => {
      const d = document.createElement("span");
      d.className = "qdot";
      d.setAttribute("role", "listitem");
      d.setAttribute("aria-label", "Question " + (i + 1));
      const a = state.answers[i];
      if (i === state.idx) d.classList.add("is-current");
      else if (a && a.correct) d.classList.add("is-correct");
      else if (a && a.selected !== undefined && !a.correct) d.classList.add("is-wrong");
      else if (a && a.skipped) d.classList.add("is-skipped");
      host.appendChild(d);
    });
  }

  function onPick(e) {
    const btn = e.target.closest(".quiz-opt");
    if (!btn || btn.disabled) return;
    // En mode examen : on bloque après le 1er choix de la question (pas de feedback immédiat)
    // mais on conserve la réponse pour la correction finale.
    if (state.answers[state.idx]) return;

    const i = parseInt(btn.getAttribute("data-i"), 10);
    const q = state.questions[state.idx];
    const correct = i === q.reponse;
    state.answers[state.idx] = { qid: q.id, selected: i, correct };

    if (state.mode === "entrainement") {
      // Feedback immédiat + re-render (montre la bonne réponse + explication)
      render();
      if (correct) window.toast && window.toast.success("Bonne réponse");
      else window.toast && window.toast.error("Mauvaise réponse");
    } else {
      // Examen : on marque visuellement la sélection sans révéler la bonne réponse
      document.querySelectorAll("#opts .quiz-opt").forEach((b) => {
        const bi = parseInt(b.getAttribute("data-i"), 10);
        b.classList.toggle("is-selected", bi === i);
      });
      document.getElementById("next").disabled = false;
      renderDots();
    }
  }

  function goNext() {
    if (state.idx < state.questions.length - 1) {
      state.idx++;
      render();
    } else {
      finish();
    }
  }

  function goSkip() {
    if (!state.answers[state.idx]) {
      const q = state.questions[state.idx];
      state.answers[state.idx] = { qid: q.id, selected: -1, correct: false, skipped: true };
    }
    goNext();
  }

  function confirmQuit() {
    if (confirm("Quitter le quiz ? Votre progression ne sera pas sauvegardée.")) {
      stopTimer();
      location.href = "chapitres.html?matiere=" + encodeURIComponent(state.mod.subjectId);
    }
  }

  function startTimer() {
    stopTimer();
    state.timerHandle = setInterval(tick, 1000);
    tick();
  }
  function stopTimer() {
    if (state.timerHandle) { clearInterval(state.timerHandle); state.timerHandle = null; }
  }
  function tick() {
    if (state.finished) return;
    const valEl = document.getElementById("timer-val");
    const timerEl = document.getElementById("timer");
    if (!valEl) return;

    if (state.mode === "examen") {
      state.remainingSec = Math.max(0, state.remainingSec - 1);
      valEl.textContent = fmt(state.remainingSec);
      if (timerEl) timerEl.classList.toggle("is-low", state.remainingSec <= 30);
      if (state.remainingSec === 0) {
        window.toast && window.toast.warning("Temps écoulé", "Le quiz est terminé automatiquement.");
        finish();
      }
    } else {
      state.elapsedSec = Math.floor((Date.now() - state.startedAt) / 1000);
      valEl.textContent = fmt(state.elapsedSec);
    }
  }
  function fmt(sec) {
    const m = Math.floor(sec / 60);
    const r = sec % 60;
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function finish() {
    if (state.finished) return;
    state.finished = true;
    stopTimer();

    // Complète les réponses manquantes (questions non vues) comme "sautées/fausses"
    state.questions.forEach((q, i) => {
      if (!state.answers[i]) state.answers[i] = { qid: q.id, selected: -1, correct: false, skipped: true };
    });

    const score = state.answers.filter((a) => a.correct).length;
    const total = state.questions.length;
    const dureeSec = state.mode === "examen"
      ? (state.questions.length * 45) - state.remainingSec
      : state.elapsedSec;

    // sauvegarde avec champ mode
    S.saveQuizResult({
      moduleId: state.mod.id,
      subjectId: state.mod.subjectId,
      mode: state.mode,
      score,
      total,
      dureeSec,
      difficulteFiltre: state.diff,
    });

    renderResult(document.getElementById("page-root"));
    window.toast && window.toast.success("Quiz terminé", "Score : " + score + "/" + total);
  }

  function renderResult(root) {
    const score = state.answers.filter((a) => a.correct).length;
    const total = state.questions.length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    const dureeSec = state.mode === "examen"
      ? (state.questions.length * 45) - state.remainingSec
      : state.elapsedSec;

    root.innerHTML =
      '<div class="page-head">' +
        '<button class="page-head__back" id="back">← Retour à la matière</button>' +
      "</div>" +
      '<div class="result-hero">' +
        '<div class="text-xs font-semibold text-muted">Résultat — ' + S.escapeHtml(state.mode === "examen" ? "Examen" : "Entraînement") + "</div>" +
        '<div class="result-score mt-2">' + pct + '%<small> (' + score + "/" + total + ")</small></div>" +
        '<div class="result-stats">' +
          '<div class="result-stat"><div class="v">' + score + "</div><div class=\"l\">Bonnes</div></div>" +
          '<div class="result-stat"><div class="v">' + (total - score) + "</div><div class=\"l\">Fausses</div></div>" +
          '<div class="result-stat"><div class="v">' + S.formatDuration(dureeSec) + "</div><div class=\"l\">Durée</div></div>" +
        "</div>" +
        '<div class="flex gap-3 justify-center flex-wrap mt-6">' +
          '<button class="btn btn--accent btn--lg" id="retry">Recommencer</button>' +
          '<a class="btn btn--lg" href="stats.html">Voir les statistiques</a>' +
          '<a class="btn btn--lg" href="chapitres.html?matiere=' + encodeURIComponent(state.mod.subjectId) + '">Autre module</a>' +
        "</div>" +
      "</div>" +
      // Détail des réponses
      '<section class="panel mt-6">' +
        '<div class="panel__title">Détail des réponses</div>' +
        state.questions.map(function (q, i) {
          const a = state.answers[i] || { selected: -1, correct: false, skipped: true };
          const ok = a.correct;
          let reponseTxt = a.skipped
            ? '<span class="text-muted">(non répondue)</span>'
            : S.escapeHtml(q.choix[a.selected] || "—");
          return (
            '<div class="accordion' + (i === 0 ? "" : " mt-2") + '">' +
              '<div class="acc-item is-open">' +
                '<button class="acc-head" type="button">' +
                  '<span class="badge badge--' + (ok ? "success" : "danger") + '">' + (ok ? "✔" : "✘") + "</span>" +
                  "Q" + (i + 1) + " — " + S.escapeHtml(q.question).slice(0, 60) + (q.question.length > 60 ? "…" : "") +
                  '<span class="chev">›</span>' +
                "</button>" +
                '<div class="acc-body">' +
                  "<p class=\"mb-2\"><strong>Votre réponse :</strong> " + reponseTxt + "</p>" +
                  "<p class=\"mb-2\"><strong>Bonne réponse :</strong> " + S.escapeHtml(q.choix[q.reponse]) + "</p>" +
                  "<p><strong>Explication :</strong> " + S.escapeHtml(q.explication) + "</p>" +
                "</div>" +
              "</div>" +
            "</div>"
          );
        }).join("") +
      "</section>";

    document.getElementById("back").addEventListener("click", () => location.href = "chapitres.html?matiere=" + encodeURIComponent(state.mod.subjectId));
    document.getElementById("retry").addEventListener("click", () => location.reload());
  }

  document.addEventListener("DOMContentLoaded", init);
})();
