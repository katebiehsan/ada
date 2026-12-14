/* Ramz – ein Toast (nach Emils Sonner).
   SBToast("Text") oder SBToast({ title, desc, type: "info"|"success"|"error"|"loading", duration, action: { label, fn } })
   Rückgabe: { update(neu), dismiss() } – update ändert denselben Toast (wie toast.promise statt zwei Toasts). */
(function () {
  const ICON = {
    success: SFI("checkmark.circle.fill"),
    error: SFI("exclamationmark.circle.fill"),
    info: SFI("info.circle", { b: 2.4 }),
    loading: SFI("progress.indicator", { cls: "sbt-spin" })
  };
  const DUR = { info: 4000, success: 4000, error: 6000, loading: Infinity };
  const ACTION_MIN = 5000;   // mit „Rückgängig“ etwas länger sichtbar
  const reduce = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let toaster = null, expanded = false, paused = false;
  const toasts = [];   // neuester zuerst

  function host() {
    if (toaster) return toaster;
    toaster = document.createElement("ol");
    toaster.className = "sbt-toaster";
    toaster.setAttribute("aria-live", "polite");
    document.body.appendChild(toaster);
    // Antippen eines hinteren Toasts fächert den Stapel auf; Tippen daneben klappt ihn zu
    toaster.addEventListener("pointerdown", e => { const li = e.target.closest(".sbt"); if (li && li.dataset.i !== "0" && !expanded) setExpanded(true); });
    document.addEventListener("pointerdown", e => { if (expanded && !e.target.closest(".sbt-toaster")) setExpanded(false); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) toasts.forEach(pauseTimer); else if (!paused) toasts.forEach(startTimer); });
    return toaster;
  }

  function layout() {
    const live = toasts.filter(t => !t.removed);
    live.forEach(t => { t.el.style.height = ""; });
    const hs = live.map(t => t.el.offsetHeight);
    let off = 0;
    live.forEach((t, i) => {
      const k = Math.min(i, 3);
      t.el.dataset.i = k;
      t.el.style.zIndex = 10 - i;
      if (expanded) {
        t.el.style.setProperty("--y", -off + "px"); t.el.style.setProperty("--s", 1);
        off += hs[i] + 8;
      } else {
        t.el.style.setProperty("--y", k * -10 + "px"); t.el.style.setProperty("--s", 1 - k * 0.05);
        if (i) t.el.style.height = hs[0] + "px";
      }
    });
    if (!live.length && expanded) setExpanded(false);
  }
  function setExpanded(v) {
    if (expanded === v) return;
    expanded = v;
    if (v) toaster.setAttribute("data-expanded", ""); else toaster.removeAttribute("data-expanded");
    if (v) pauseAll(); else resumeAll();
    layout();
  }

  function startTimer(t) {
    clearTimeout(t.timer);
    if (t.removed || !isFinite(t.left) || paused || document.hidden) return;
    t.started = Date.now();
    t.timer = setTimeout(() => dismiss(t), t.left);
  }
  function pauseTimer(t) {
    if (!t.started || !isFinite(t.left)) return;
    clearTimeout(t.timer);
    t.left = Math.max(1000, t.left - (Date.now() - t.started)); t.started = 0;
  }
  function pauseAll() { paused = true; toasts.forEach(pauseTimer); }
  function resumeAll() { if (expanded) return; paused = false; toasts.forEach(startTimer); }

  function render(t) {
    const o = t.o, el = t.el;
    el.dataset.type = o.type;
    el.setAttribute("role", o.type === "error" ? "alert" : "status");
    el.querySelector(".sbt-ic").innerHTML = ICON[o.type] || ICON.info;
    const body = el.querySelector(".sbt-body");
    body.textContent = "";
    const ti = document.createElement("div"); ti.className = "sbt-ti"; ti.textContent = o.title || ""; body.appendChild(ti);
    if (o.desc) { const de = document.createElement("div"); de.className = "sbt-de"; de.textContent = o.desc; body.appendChild(de); }
    const old = el.querySelector(".sbt-act"); if (old) old.remove();
    if (o.action) {
      const a = document.createElement("button");
      a.type = "button"; a.className = "sbt-act"; a.textContent = o.action.label;
      a.addEventListener("click", e => { e.stopPropagation(); try { o.action.fn(); } finally { dismiss(t); } });
      el.appendChild(a);
    }
  }
  function durOf(o) {
    const d = o.duration != null ? o.duration : (DUR[o.type] != null ? DUR[o.type] : DUR.info);
    return o.action && isFinite(d) ? Math.max(d, ACTION_MIN) : d;
  }

  function dismiss(t) {
    if (t.removed) return;
    t.removed = true; clearTimeout(t.timer);
    t.el.dataset.removed = "";
    layout();
    setTimeout(() => { t.el.remove(); const i = toasts.indexOf(t); if (i >= 0) toasts.splice(i, 1); layout(); }, 220);
  }

  // Wischen nach unten: Schwelle 45px oder Schwung (> 0,11 px/ms wie Sonner); nach oben nur mit Reibung
  function swipe(t) {
    const el = t.el; let y0 = null, t0 = 0, dy = 0, id = null;
    el.addEventListener("pointerdown", e => {
      if (e.target.closest(".sbt-act") || (el.dataset.i !== "0" && !expanded)) return;
      y0 = e.clientY; t0 = Date.now(); dy = 0; id = e.pointerId;
      try { el.setPointerCapture(id); } catch (x) {}
      el.style.transition = "none"; pauseAll();
    });
    el.addEventListener("pointermove", e => {
      if (y0 == null || e.pointerId !== id) return;
      const d = e.clientY - y0;
      dy = d > 0 ? d : d / (1 + Math.abs(d) / 20);
      el.style.transform = "translateY(calc(var(--y) + " + dy + "px)) scale(var(--s))";
    });
    const end = e => {
      if (y0 == null || e.pointerId !== id) return;
      const v = Math.abs(dy) / Math.max(1, Date.now() - t0);
      y0 = null; el.style.transition = ""; el.style.transform = "";
      if (dy > 45 || (dy > 8 && v > 0.11)) { el.dataset.swiped = ""; dismiss(t); }
      resumeAll();
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  // Haken im Button statt Toast, wenn man direkt auf den Button schaut (Emil: Zustandswechsel mit leichtem Weichzeichner).
  // Der Text bleibt unsichtbar im Button, damit sich die Breite nicht ändert; label wird für VoiceOver angesagt.
  const OK_ICON = SFI("checkmark.circle.fill");
  window.SBDone = function (btn, label, ms) {
    if (!btn) return;
    if (!btn.classList.contains("sb-okm")) {
      const txt = document.createElement("span"); txt.className = "sb-okt";
      while (btn.firstChild) txt.appendChild(btn.firstChild);
      const ic = document.createElement("span"); ic.className = "sb-oki"; ic.innerHTML = OK_ICON;
      const sr = document.createElement("span"); sr.className = "sb-oks"; sr.setAttribute("role", "status");
      btn.append(txt, ic, sr); btn.classList.add("sb-okm");
    }
    clearTimeout(btn._okT);
    btn.classList.remove("is-ok"); void btn.offsetWidth;
    btn.classList.add("is-ok");
    btn.querySelector(".sb-oks").textContent = label || "Erledigt";
    btn._okT = setTimeout(() => { btn.classList.remove("is-ok"); btn.querySelector(".sb-oks").textContent = ""; }, ms || 1500);
  };

  window.SBToast = function (input) {
    const o = Object.assign({ type: "info" }, typeof input === "string" ? { title: input } : input);
    const box = host();
    const el = document.createElement("li");
    el.className = "sbt";
    el.innerHTML = '<span class="sbt-ic" aria-hidden="true"></span><div class="sbt-body"></div>';
    const t = { el, o, left: durOf(o), removed: false, started: 0, timer: null };
    render(t);
    box.insertBefore(el, box.firstChild);
    toasts.unshift(t);
    toasts.filter(x => !x.removed).slice(3).forEach(x => setTimeout(() => dismiss(x), 400));   // höchstens drei gleichzeitig
    layout();
    requestAnimationFrame(() => requestAnimationFrame(() => { el.dataset.mounted = ""; layout(); }));
    swipe(t);
    startTimer(t);
    return {
      update(n) {
        if (t.removed) return;
        const body = el.querySelector(".sbt-body");
        body.classList.add("sbt-swap");
        setTimeout(() => {
          t.o = Object.assign({}, t.o, n); render(t); layout();
          el.querySelector(".sbt-body").classList.remove("sbt-swap");
          t.left = durOf(t.o); startTimer(t);
        }, reduce() ? 0 : 120);
      },
      dismiss() { dismiss(t); }
    };
  };
})();
