/* =========================================================
   Mi Ritmo — lógica de la app
   Los datos se guardan solo en este dispositivo (localStorage):
   no hay cuentas ni servidor.
   ========================================================= */
(function () {
  "use strict";

  /* ---------- Utilidades ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const pad = (n) => String(n).padStart(2, "0");
  const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmtNum = (n) => Number(n || 0).toLocaleString("es-CL");
  const fmtTime = (sec) => `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;
  const clampPct = (v) => Math.max(0, Math.min(100, v));

  function mondayOf(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = (x.getDay() + 6) % 7; // lunes = 0
    x.setDate(x.getDate() - day);
    return x;
  }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

  /* ---------- Datos iniciales (editables por la usuaria) ---------- */
  const REST_SECONDS = 15;
  const SECONDS_PER_REP = 3; // para estimar la duración de ejercicios por repeticiones

  function defaultRoutine() {
    return {
      id: uid(),
      name: "Cuerpo completo",
      description: "Sin equipo",
      rest: REST_SECONDS,
      exercises: [
        { id: uid(), name: "Marcha en el lugar", type: "time", value: 60, anim: "marcha" },
        { id: uid(), name: "Sentadillas", type: "reps", value: 12, anim: "sentadilla" },
        { id: uid(), name: "Flexiones en pared", type: "reps", value: 10, anim: "flexion_pared" },
        { id: uid(), name: "Puente de glúteos", type: "reps", value: 12, anim: "puente" },
        { id: uid(), name: "Estiramiento", type: "time", value: 60, anim: "estiramiento" },
      ],
    };
  }
  const HABIT_COLORS = ["#FFE1D9", "#D6F6FC", "#FFF3C4", "#FFE0F2"];
  function defaultHabits() {
    return [
      { id: uid(), name: "Tomar agua", icon: "💧" },
      { id: uid(), name: "Dormir bien", icon: "🌙" },
      { id: uid(), name: "Caminar", icon: "🚶‍♀️" },
      { id: uid(), name: "Estirar", icon: "🧘‍♀️" },
    ];
  }
  const HABIT_EMOJIS = ["💧", "🌙", "🚶‍♀️", "🧘‍♀️", "🍎", "🥗", "📖", "☀️", "🧠", "💊", "🦷", "🚴‍♀️", "🏃‍♀️", "😴", "🎵", "✨"];

  /* ---------- Estado de la app ---------- */
  const state = {
    profile: null, // { name, goals: { water, steps, sleep, workouts } }
    routines: [defaultRoutine()],
    activeRoutineId: null,
    habits: defaultHabits(),
    days: {},      // "AAAA-MM-DD": { water, steps, sleep, habitsDone: [ids] }
    history: [],   // { date, routineId, routineName, seconds }
  };
  state.activeRoutineId = state.routines[0].id;

  /* =========================================================
     Guardado en el dispositivo
     ========================================================= */
  const STORAGE_KEY = "miRitmo.datos";
  const SESSION_KEY = "miRitmo.sesion";
  const DATA_VERSION = 1;
  let saveWarned = false;

  // Si en el futuro cambia la forma de los datos, aquí se actualizan los guardados antiguos
  function migrate(data) {
    if (!data.version) data.version = 1;
    return data;
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = migrate(JSON.parse(raw));
      if (data.profile && data.profile.goals) state.profile = data.profile;
      if (Array.isArray(data.routines)) state.routines = data.routines;
      if (Array.isArray(data.habits)) state.habits = data.habits;
      if (data.days && typeof data.days === "object") state.days = data.days;
      if (Array.isArray(data.history)) state.history = data.history;
      state.activeRoutineId = state.routines.some((r) => r.id === data.activeRoutineId)
        ? data.activeRoutineId : (state.routines[0] ? state.routines[0].id : null);
    } catch (e) {
      console.error("No se pudieron leer los datos guardados", e);
    }
  }

  function saveData() {
    if (!state.profile) return; // aún no termina la bienvenida
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: DATA_VERSION,
        savedAt: new Date().toISOString(),
        profile: state.profile,
        routines: state.routines,
        activeRoutineId: state.activeRoutineId,
        habits: state.habits,
        days: state.days,
        history: state.history,
      }));
      if (sessionLive()) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) {
      console.error("No se pudo guardar", e);
      if (!saveWarned) { saveWarned = true; toast("⚠️ No se pudieron guardar tus datos en este navegador"); }
    }
  }

  // Si cerraste la app en medio de una rutina, se retoma donde quedó
  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      const r = state.routines.find((x) => x.id === s.routineId);
      const tooOld = Date.now() - (s.lastTick || 0) > 3 * 60 * 60 * 1000;
      if (!r || !r.exercises[s.index] || s.phase === "done" || tooOld) { localStorage.removeItem(SESSION_KEY); return; }
      session = s;
      ui.tab = "rutina";
      if (session.running) startTicker();
    } catch (e) {
      localStorage.removeItem(SESSION_KEY);
    }
  }

  // Pide al navegador que no borre los datos para liberar espacio
  function askPersistentStorage() {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* opcional */ }
  }


  const ui = { tab: "hoy", sub: null, draft: null, previewIndex: 0 };

  function today() {
    const k = dateKey();
    if (!state.days[k]) state.days[k] = { water: 0, steps: null, sleep: null, habitsDone: [] };
    return state.days[k];
  }
  const activeRoutine = () => state.routines.find((r) => r.id === state.activeRoutineId) || state.routines[0];

  function routineMinutes(r) {
    if (!r) return 0;
    const work = r.exercises.reduce((s, e) => s + (e.type === "time" ? e.value : e.value * SECONDS_PER_REP), 0);
    const rest = Math.max(0, r.exercises.length - 1) * restOf(r);
    return Math.max(1, Math.round((work + rest) / 60));
  }
  const animOf = (e) => (e.anim && Figure.ANIMS[e.anim] ? e.anim : Figure.guess(e.name));
  const exerciseDetail = (e) => (e.type === "time" ? `${e.value} segundos` : `${e.value} repeticiones`);

  /* ---------- Íconos ---------- */
  const ICON = {
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.2-6.5a1 1 0 0 0 0-1.7L9.5 4.6A1 1 0 0 0 8 5.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4.5" height="14" rx="1.5"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.5"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M5 6.2v11.6a1 1 0 0 0 1.6.8l8-5.8a1 1 0 0 0 0-1.6l-8-5.8A1 1 0 0 0 5 6.2z"/><rect x="16.5" y="5" width="3" height="14" rx="1.3"/></svg>',
    check: '<svg class="i-stroke" viewBox="0 0 24 24"><path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg>',
    pencil: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M3 12h4l2-5 3.5 10 2.5-7 1.5 2H21"/></svg>',
  };
  const glassSvg = '<svg viewBox="0 0 30 40" aria-hidden="true"><path class="vaso" d="M3 3h24l-3 33.5a2 2 0 0 1-2 1.5H8a2 2 0 0 1-2-1.5z"/><path class="agua" d="M5.2 14h19.6l-2.2 22.2a1.4 1.4 0 0 1-1.4 1.3H8.8a1.4 1.4 0 0 1-1.4-1.3z"/></svg>';

  /* =========================================================
     Pantallas
     ========================================================= */
  function viewWelcome(editing) {
    const p = state.profile || { name: "", goals: { water: 8, steps: "", sleep: 8, workouts: 3 } };
    return `
      <section class="welcome">
        ${editing ? "" : `<div class="logo card" style="--i:0;padding:0">${ICON.heart}</div>`}
        <header class="screen-head" style="display:block">
          <h1 class="screen-title">${editing ? "Ajustes" : "¡Hola! Soy Mi Ritmo"}</h1>
          <p class="screen-sub">${editing ? "Cambia tu nombre y tus metas cuando quieras." : "Cuéntame un poco de ti para armar tus metas."}</p>
        </header>
        <form class="card" id="profileForm" style="--i:1" autocomplete="off">
          <label class="field"><span>¿Cómo te llamas?</span>
            <input class="input" name="name" required maxlength="30" value="${esc(p.name)}" placeholder="Tu nombre">
          </label>
          <label class="field"><span>Meta de agua (vasos al día)</span>
            <input class="input" name="water" type="number" inputmode="numeric" min="1" max="30" required value="${esc(p.goals.water)}">
          </label>
          <label class="field"><span>Meta de pasos al día</span>
            <input class="input" name="steps" type="number" inputmode="numeric" min="100" max="100000" step="100" required value="${esc(p.goals.steps)}" placeholder="Ej: 8000">
          </label>
          <label class="field"><span>Meta de sueño (horas)</span>
            <input class="input" name="sleep" type="number" inputmode="decimal" min="1" max="14" step="0.5" required value="${esc(p.goals.sleep)}">
          </label>
          <label class="field"><span>Entrenamientos por semana</span>
            <input class="input" name="workouts" type="number" inputmode="numeric" min="1" max="7" required value="${esc(p.goals.workouts)}">
          </label>
          <div class="sheet-actions">
            ${editing ? '<button type="button" class="btn suave" data-action="close-sheet">Cancelar</button>' : ""}
            <button class="btn coral ${editing ? "" : "pulse"} block" type="submit">${editing ? "Guardar" : "¡Empezar!"}</button>
          </div>
        </form>
        ${editing ? `
        <div class="card" style="--i:2">
          ${isInstalled() ? '<p class="muted" style="margin-bottom:14px">✅ Mi Ritmo está instalada en este dispositivo.</p>'
            : '<button type="button" class="btn morado block" data-action="install" style="margin-bottom:16px">📲 Instalar en este celular</button>'}
          <h2>Tus datos</h2>
          <p class="muted">Se guardan solo en este dispositivo. Nadie más puede verlos.</p>
          <button type="button" class="btn peligro block" data-action="reset-all" style="margin-top:14px">Borrar todos mis datos</button>
        </div>` : ""}
      </section>`;
  }

  function viewHoy() {
    const p = state.profile;
    const d = today();
    const r = activeRoutine();
    const fecha = new Date().toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
    const wGoal = p.goals.water;
    const glasses = Array.from({ length: Math.max(wGoal, d.water) }, (_, i) =>
      `<div class="glass ${i < d.water ? "full" : ""}">${glassSvg}</div>`).join("");
    const stepsPct = d.steps == null ? 0 : clampPct((d.steps / p.goals.steps) * 100);
    const sleepPct = d.sleep == null ? 0 : clampPct((d.sleep / p.goals.sleep) * 100);
    const doneToday = currentHistory().some((h) => h.date === dateKey());

    return `
      <header class="screen-head">
        <div>
          <h1 class="screen-title">¡Vamos, ${esc(p.name)}!</h1>
          <p class="screen-sub">${esc(fecha.charAt(0).toUpperCase() + fecha.slice(1))}</p>
        </div>
        <button class="icon-btn" data-action="settings" aria-label="Ajustes">${ICON.gear}</button>
      </header>

      <article class="card hero" style="--i:0">
        <div class="hero-blob b1"></div><div class="hero-blob b2"></div>
        <h2>Rutina del día</h2>
        ${r ? `
          <h3>${esc(r.name)}</h3>
          <p class="muted" style="position:relative">${r.exercises.length} ejercicios · ≈ ${routineMinutes(r)} min${doneToday ? " · ✅ hecha hoy" : ""}</p>
          <div class="chips">${r.exercises.map((e) => `<span class="chip">${esc(e.name)}</span>`).join("")}</div>
          <button class="btn coral pulse block" data-action="start">${ICON.play} ${sessionLive() ? "Continuar rutina" : "Comenzar"}</button>
          <button class="link-btn" data-action="go-routines">Cambiar o editar rutinas</button>
        ` : `<p class="muted" style="position:relative;margin:8px 0 14px">Aún no tienes rutinas.</p>
             <button class="btn amarillo block" data-action="routine-new">Crear rutina</button>`}
      </article>

      <article class="card accent" style="--i:1;--acento:var(--celeste)">
        <div class="card-row">
          <div><h2>Agua</h2><p class="muted">Meta: ${wGoal} vasos</p></div>
          <div class="big-num" aria-live="polite">${d.water}<small> / ${wGoal}</small></div>
        </div>
        <div class="glasses ${glasses.length > 8 ? "many" : ""}" aria-hidden="true">${glasses}</div>
        <div class="water-actions">
          <button class="btn celeste" data-action="water-add">+1 vaso</button>
          <button class="btn suave round" data-action="water-sub" aria-label="Quitar un vaso" ${d.water ? "" : "disabled"}>−</button>
        </div>
      </article>

      <div class="grid-2">
        <article class="card stat-card accent" style="--i:2;--acento:var(--amarillo)">
          <h2>Pasos</h2>
          <div class="big-num">${d.steps == null ? "—" : fmtNum(d.steps)}</div>
          <div class="bar"><span style="--w:${stepsPct}%;--bar-color:var(--amarillo)"></span></div>
          <p class="muted">Meta ${fmtNum(p.goals.steps)}</p>
          <button class="btn suave small" data-action="log-steps">Anotar</button>
        </article>
        <article class="card stat-card accent" style="--i:3;--acento:var(--rosado)">
          <h2>Sueño</h2>
          <div class="big-num">${d.sleep == null ? "—" : String(d.sleep).replace(".", ",")}<small>${d.sleep == null ? "" : " h"}</small></div>
          <div class="bar"><span style="--w:${sleepPct}%;--bar-color:var(--rosado)"></span></div>
          <p class="muted">Meta ${String(p.goals.sleep).replace(".", ",")} h</p>
          <button class="btn suave small" data-action="log-sleep">Anotar</button>
        </article>
      </div>
      ${installCardHtml()}`;
  }

  /* =========================================================
     Temporizador: sesión de entrenamiento
     ========================================================= */
  let session = null;
  // { routineId, index, phase: "work" | "rest" | "done", running, endAt, remaining, total,
  //   exMs (tiempo en el ejercicio actual), activeMs (tiempo activo total), lastTick, lastBeep, result }
  let ticker = null;

  const restOf = (r) => (r && Number.isFinite(r.rest) ? r.rest : REST_SECONDS);
  const sessionRoutine = () => session && state.routines.find((r) => r.id === session.routineId);
  const sessionLive = () => !!session && session.phase !== "done";
  const isTimed = () => session.phase === "rest" || sessionRoutine().exercises[session.index].type === "time";
  const remainingOf = () => {
    if (!session || session.remaining == null) return 0;
    return session.running && session.endAt ? Math.max(0, (session.endAt - Date.now()) / 1000) : session.remaining;
  };

  /* ----- Sonidos (se generan en el momento, sin archivos) ----- */
  let audioCtx = null;
  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) { audioCtx = null; }
  }
  function beep(freq, dur, delay = 0, vol = 0.3) {
    if (!audioCtx) return;
    const t = audioCtx.currentTime + delay;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  const vibrate = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* sin vibración */ } };
  const SOUND = {
    count: () => beep(660, 0.1),
    endExercise: () => { beep(880, 0.18); beep(1175, 0.32, 0.2); vibrate([250, 120, 250]); },
    go: () => { beep(988, 0.25); vibrate(180); },
    finish: () => { [784, 988, 1175, 1568].forEach((f, i) => beep(f, 0.24, i * 0.16)); vibrate([200, 100, 200, 100, 450]); },
  };

  /* ----- Mantener la pantalla encendida mientras entrenas ----- */
  let wakeLock = null;
  async function keepAwake(on) {
    try {
      if (on && "wakeLock" in navigator && !wakeLock && document.visibilityState === "visible") {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => (wakeLock = null));
      } else if (!on && wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch (e) { wakeLock = null; }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && session && session.running) { keepAwake(true); tick(); }
    if (document.visibilityState === "hidden") { if (sessionLive()) accrue(); saveData(); }
  });
  window.addEventListener("pagehide", () => { if (sessionLive()) accrue(); saveData(); });

  /* ----- Motor ----- */
  function startTicker() { if (!ticker) ticker = setInterval(tick, 200); }
  function stopTicker() { clearInterval(ticker); ticker = null; }

  function accrue(now = Date.now()) {
    if (session.running) {
      const d = Math.max(0, now - session.lastTick);
      session.activeMs += d;
      if (session.phase === "work") session.exMs += d;
    }
    session.lastTick = now;
  }

  function setCountdown(sec, at) {
    session.total = sec;
    session.remaining = sec;
    session.endAt = session.running ? at + sec * 1000 : null;
    session.lastBeep = null;
  }

  function beginExercise(i, at) {
    const ex = sessionRoutine().exercises[i];
    session.index = i;
    session.phase = "work";
    session.exMs = 0;
    if (ex.type === "time") setCountdown(ex.value, at);
    else { session.total = null; session.remaining = null; session.endAt = null; }
  }

  function afterWork(at) {
    const r = sessionRoutine();
    if (session.index >= r.exercises.length - 1) return finishSession();
    const rest = restOf(r);
    if (rest > 0) { session.phase = "rest"; setCountdown(rest, at); }
    else beginExercise(session.index + 1, at);
  }

  function startSession(index) {
    const r = activeRoutine();
    if (!r || !r.exercises.length) return;
    unlockAudio();
    const now = Date.now();
    session = { routineId: r.id, index: 0, phase: "work", running: true, activeMs: 0, exMs: 0, lastTick: now };
    beginExercise(Math.min(index || 0, r.exercises.length - 1), now);
    SOUND.go();
    keepAwake(true);
    startTicker();
  }

  function finishSession() {
    const r = sessionRoutine();
    const seconds = Math.max(1, Math.round(session.activeMs / 1000));
    state.history.push({ date: dateKey(), routineId: r.id, routineName: r.name, seconds });
    session.phase = "done";
    session.running = false;
    session.result = { seconds, count: r.exercises.length, name: r.name };
    stopTicker();
    keepAwake(false);
    SOUND.finish();
    saveData();
  }

  function tick() {
    if (!sessionLive()) return;
    const now = Date.now();
    accrue(now);
    let changed = false;
    let guard = 0;
    // Si el celular estuvo en segundo plano, puede que haya que avanzar varios pasos de una vez
    while (session.running && session.endAt && now >= session.endAt && guard++ < 100) {
      const at = session.endAt;
      const live = now - at < 1500;
      changed = true;
      if (session.phase === "work") {
        afterWork(at);
        if (session.phase === "done") break;
        if (live) SOUND.endExercise();
      } else {
        beginExercise(session.index + 1, at);
        if (live) SOUND.go();
      }
    }
    if (sessionLive() && session.running && session.endAt) {
      const whole = Math.ceil((session.endAt - now) / 1000);
      if (whole >= 1 && whole <= 3 && whole !== session.lastBeep) { session.lastBeep = whole; SOUND.count(); }
    }
    if (changed) { if (ui.tab === "rutina" && !ui.sub) render(); else { updateTabs(); saveData(); } }
    else updateTimerDOM();
  }

  const RING_C = 2 * Math.PI * 110;
  function updateTimerDOM() {
    const timeEl = app.querySelector(".ring-time");
    if (!timeEl || !sessionLive()) return;
    if (isTimed()) {
      const rem = remainingOf();
      timeEl.textContent = fmtTime(Math.ceil(rem));
      app.querySelector(".ring-fill").style.strokeDashoffset = String(RING_C * (1 - rem / session.total));
    } else {
      const clock = app.querySelector(".ring-clock");
      if (clock) clock.textContent = `⏱ ${fmtTime(Math.floor(session.exMs / 1000))}`;
    }
  }

  /* ----- Acciones del temporizador ----- */
  const TIMER_ACTIONS = {
    "session-start": () => { startSession(ui.previewIndex); render(); },
    "session-pause": () => {
      if (!sessionLive()) return;
      accrue();
      if (session.endAt) session.remaining = Math.max(0, (session.endAt - Date.now()) / 1000);
      session.endAt = null;
      session.running = false;
      keepAwake(false);
      render();
    },
    "session-resume": () => {
      if (!sessionLive()) return;
      unlockAudio();
      const now = Date.now();
      session.running = true;
      session.lastTick = now;
      if (session.remaining != null) session.endAt = now + session.remaining * 1000;
      keepAwake(true);
      startTicker();
      render();
    },
    "session-next": () => {
      if (!sessionLive()) return;
      const now = Date.now();
      accrue(now);
      const r = sessionRoutine();
      if (session.index >= r.exercises.length - 1) finishSession();
      else { beginExercise(session.index + 1, now); if (session.running) SOUND.go(); }
      render();
    },
    "reps-done": () => {
      if (!sessionLive()) return;
      const now = Date.now();
      accrue(now);
      afterWork(now);
      if (sessionLive()) SOUND.endExercise();
      render();
    },
    "skip-rest": () => {
      if (!sessionLive()) return;
      const now = Date.now();
      accrue(now);
      beginExercise(session.index + 1, now);
      if (session.running) SOUND.go();
      render();
    },
    "session-stop": () => {
      if (!confirm("¿Terminar la rutina ahora? No se contará como completada.")) return;
      session = null;
      stopTicker();
      keepAwake(false);
      render();
    },
    "session-close": (el) => {
      session = null;
      ui.previewIndex = 0;
      if (el.dataset.tab) go(el.dataset.tab); else render(true);
    },
    preview: (el) => { if (!sessionLive()) { ui.previewIndex = Number(el.dataset.i); render(); } },
    "preview-next": () => {
      const r = activeRoutine();
      ui.previewIndex = (ui.previewIndex + 1) % r.exercises.length;
      render();
    },
  };

  /* ----- Pantalla del temporizador ----- */
  function viewRutina() {
    if (ui.sub === "routines") return viewRoutines();
    if (ui.sub === "editor") return viewEditor();
    if (session && session.phase === "done") return viewDone();

    const s = sessionLive() ? session : null;
    const r = s ? sessionRoutine() : activeRoutine();
    if (!r || !r.exercises.length) {
      return `
        <header class="screen-head"><div><h1 class="screen-title">Rutina</h1><p class="screen-sub">Aún no tienes una rutina lista</p></div></header>
        <article class="card empty-state" style="--i:0"><div class="emoji">🏋️‍♀️</div>
          <h2>Crea tu primera rutina</h2><p class="muted" style="margin-bottom:16px">Elige ejercicios por tiempo o por repeticiones.</p>
          <button class="btn coral block" data-action="routine-new">+ Nueva rutina</button>
          ${state.routines.length ? '<button class="btn suave block" data-action="routines" style="margin-top:10px">Mis rutinas</button>' : ""}
        </article>`;
    }

    const idx = s ? s.index : Math.min(ui.previewIndex, r.exercises.length - 1);
    const ex = r.exercises[idx];
    const resting = s && s.phase === "rest";
    const shown = resting ? r.exercises[idx + 1] : ex;
    const isLast = idx >= r.exercises.length - 1;

    let timeTxt, caption, clock = "", offset = 0;
    if (resting) {
      const rem = remainingOf();
      timeTxt = fmtTime(Math.ceil(rem));
      caption = "descanso";
      offset = RING_C * (1 - rem / s.total);
    } else if (ex.type === "time") {
      const rem = s ? remainingOf() : ex.value;
      timeTxt = fmtTime(Math.ceil(rem));
      caption = !s ? "listo" : s.running ? "¡dale!" : "en pausa";
      offset = RING_C * (1 - rem / ex.value);
    } else {
      timeTxt = String(ex.value);
      caption = "repeticiones";
      if (s) clock = `<div class="ring-clock">⏱ ${fmtTime(Math.floor(s.exMs / 1000))}</div>`;
    }

    let controls;
    if (!s) {
      controls = `
        <button class="btn coral pulse" data-action="session-start">${ICON.play} Iniciar</button>
        <button class="btn suave" data-action="preview-next">${ICON.next} Siguiente</button>`;
    } else {
      const pr = s.running
        ? `<button class="btn amarillo" data-action="session-pause">${ICON.pause} Pausar</button>`
        : `<button class="btn coral pulse" data-action="session-resume">${ICON.play} Continuar</button>`;
      let second;
      if (resting) second = `<button class="btn suave" data-action="skip-rest">${ICON.next} Saltar descanso</button>`;
      else if (ex.type === "reps") second = `<button class="btn ${s.running ? "coral pulse" : "suave"}" data-action="reps-done">${ICON.check} ${isLast ? "Terminar" : "¡Listo!"}</button>`;
      else second = `<button class="btn suave" data-action="session-next">${ICON.next} ${isLast ? "Terminar" : "Siguiente"}</button>`;
      controls = pr + second;
    }

    const status = !s ? `${r.exercises.length} ejercicios · ≈ ${routineMinutes(r)} min`
      : s.running ? "⏱️ Entrenando" : "⏸️ En pausa";

    return `
      <header class="screen-head">
        <div><h1 class="screen-title">${esc(r.name)}</h1><p class="screen-sub">${status}</p></div>
        ${s ? `<button class="icon-btn" data-action="session-stop" aria-label="Terminar rutina">${ICON.close}</button>`
            : `<button class="icon-btn" data-action="routines" aria-label="Mis rutinas">${ICON.pencil}</button>`}
      </header>

      <article class="card timer-card ${resting ? "is-rest" : ""}" style="--i:0">
        <span class="step-label">${resting ? "Descansa · ahora viene" : `Ejercicio ${idx + 1} de ${r.exercises.length}`}</span>
        <div class="exercise-name">${esc(shown.name)}</div>
        <p class="muted">${exerciseDetail(shown)}</p>
        <div class="exercise-visual">
          <div class="figure-stage">${Figure.html(animOf(shown), !!s && !s.running)}</div>
          <div class="ring-wrap">
            <svg viewBox="0 0 260 260" aria-hidden="true">
              <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#FF6B4A"/><stop offset="1" stop-color="#FF7AC6"/></linearGradient></defs>
              <circle class="ring-track" cx="130" cy="130" r="110"/>
              <circle class="ring-fill" cx="130" cy="130" r="110" stroke-dasharray="${RING_C}" style="stroke-dashoffset:${offset}"/>
            </svg>
            <div class="ring-center"><div class="ring-time" role="timer">${timeTxt}</div><div class="ring-caption">${caption}</div>${clock}</div>
          </div>
        </div>
        <p class="how-to"><b>Cómo se hace:</b> ${esc(Figure.ANIMS[animOf(shown)].tip)}</p>
        <div class="timer-controls">${controls}</div>
      </article>

      <article class="card" style="--i:1">
        <h2>Ejercicios</h2>
        <ol class="ex-list">
          ${r.exercises.map((e, i) => {
            const cls = s ? (i < idx || (resting && i === idx) ? "done" : i === idx ? "current" : "") : i === idx ? "current" : "";
            const pick = s ? "" : `data-action="preview" data-i="${i}" role="button" tabindex="0"`;
            return `
            <li class="ex-item ${cls} ${s ? "" : "pickable"}" ${pick}>
              <span class="ex-num">${cls === "done" ? "✓" : i + 1}</span>
              <span class="ex-thumb">${Figure.html(animOf(e), true)}</span>
              <div class="ex-info"><strong>${esc(e.name)}</strong><span>${exerciseDetail(e)}</span></div>
            </li>`;
          }).join("")}
        </ol>
        <p class="muted" style="margin-top:10px">${restOf(r) ? `Descanso de ${restOf(r)} s entre ejercicios.` : "Sin descanso entre ejercicios."}${s ? "" : " Toca un ejercicio para empezar desde ahí."}</p>
      </article>`;
  }

  function viewDone() {
    const res = session.result;
    const confetti = Array.from({ length: 22 }, (_, i) =>
      `<i style="left:${(i * 29) % 100}%;background:${["#5B2BD6", "#FF6B4A", "#4DD8F0", "#fff"][i % 4]};animation-delay:${(i % 7) * 0.3}s"></i>`).join("");
    const mins = Math.floor(res.seconds / 60), secs = res.seconds % 60;
    return `
      <header class="screen-head"><div><h1 class="screen-title">¡Lo lograste!</h1><p class="screen-sub">${esc(res.name)}</p></div></header>
      <article class="card goal-card done" style="--i:0;text-align:center;padding:30px 20px">
        <div class="confetti" aria-hidden="true">${confetti}</div>
        <div style="font-size:3.4rem">🏆</div>
        <h2 style="font-size:1.6rem">¡Rutina completada!</h2>
        <p class="muted">Tu progreso de hoy ya está registrado.</p>
      </article>
      <div class="grid-2">
        <article class="card stat-tile" style="--i:1"><div class="emoji">⏱️</div><div class="big-num">${mins ? `${mins}<small> min${secs ? ` ${secs} s` : ""}</small>` : `${secs}<small> s</small>`}</div><p>de tiempo activo</p></article>
        <article class="card stat-tile" style="--i:2"><div class="emoji">💪</div><div class="big-num">${res.count}</div><p>ejercicios</p></article>
      </div>
      <button class="btn coral block" data-action="session-close" data-tab="progreso" style="margin-top:16px">Ver mi progreso</button>
      <button class="btn suave block" data-action="session-close" data-tab="hoy" style="margin-top:10px">Volver a Hoy</button>`;
  }

  /* =========================================================
     Mis rutinas y editor
     ========================================================= */
  function viewRoutines() {
    return `
      <header class="screen-head">
        <button class="icon-btn" data-action="sub-close" aria-label="Volver">${ICON.back}</button>
        <div style="flex:1"><h1 class="screen-title">Mis rutinas</h1><p class="screen-sub">Elige tu rutina del día o crea una nueva</p></div>
      </header>
      ${state.routines.map((r, i) => {
        const active = r.id === state.activeRoutineId;
        return `
        <article class="card ${active ? "accent" : ""}" style="--i:${i};--acento:var(--coral)">
          ${active ? '<span class="badge">⭐ Rutina del día</span>' : ""}
          <h2>${esc(r.name)}</h2>
          <p class="muted">${r.exercises.length} ejercicios · ≈ ${routineMinutes(r)} min</p>
          <div class="sheet-actions" style="margin-top:14px">
            ${active ? "" : `<button class="btn amarillo small" data-action="routine-use" data-id="${r.id}">Usar hoy</button>`}
            <button class="btn suave small" data-action="routine-edit" data-id="${r.id}">${ICON.pencil} Editar</button>
          </div>
        </article>`;
      }).join("") || '<article class="card empty-state"><div class="emoji">📋</div><p class="muted">No tienes rutinas todavía.</p></article>'}
      <button class="btn morado block" data-action="routine-new" style="margin-top:4px">+ Nueva rutina</button>`;
  }

  function animOptions(selected) {
    return `<option value="" ${selected ? "" : "selected"}>Automático (según el nombre)</option>` +
      Object.entries(Figure.ANIMS).map(([k, a]) => `<option value="${k}" ${k === selected ? "selected" : ""}>${esc(a.name)}</option>`).join("");
  }

  function viewEditor() {
    const d = ui.draft;
    const isNew = !state.routines.some((r) => r.id === d.id);
    return `
      <header class="screen-head">
        <button class="icon-btn" data-action="editor-cancel" aria-label="Volver sin guardar">${ICON.back}</button>
        <div style="flex:1"><h1 class="screen-title">${isNew ? "Nueva rutina" : "Editar rutina"}</h1><p class="screen-sub">Los cambios se aplican al tocar Guardar</p></div>
      </header>

      <article class="card" style="--i:0">
        <label class="field"><span>Nombre de la rutina</span>
          <input class="input" data-bind="name" maxlength="40" value="${esc(d.name)}" placeholder="Ej: Piernas fuertes">
        </label>
        <label class="field" style="margin-bottom:0"><span>Descanso entre ejercicios</span>
          <div class="input-unit"><input class="input" data-bind="rest" type="number" inputmode="numeric" min="0" max="300" value="${esc(d.rest)}"><span>segundos</span></div>
        </label>
      </article>

      ${d.exercises.map((e, i) => `
        <article class="card ex-edit" data-i="${i}" style="--i:${i + 1}">
          <div class="ex-edit-head">
            <span class="ex-num">${i + 1}</span>
            <span class="ex-thumb big">${Figure.html(animOf(e), true)}</span>
            <input class="input" data-bind="ex.name" data-i="${i}" maxlength="40" value="${esc(e.name)}" placeholder="Nombre del ejercicio" aria-label="Nombre del ejercicio ${i + 1}">
          </div>
          <div class="seg" role="group" aria-label="Tipo de ejercicio">
            <button type="button" data-action="ex-type" data-i="${i}" data-type="time" aria-pressed="${e.type === "time"}">⏱️ Por tiempo</button>
            <button type="button" data-action="ex-type" data-i="${i}" data-type="reps" aria-pressed="${e.type === "reps"}">🔁 Repeticiones</button>
          </div>
          <div class="input-unit">
            <input class="input" data-bind="ex.value" data-i="${i}" type="number" inputmode="numeric" min="1" max="${e.type === "time" ? 3600 : 500}" value="${esc(e.value)}" aria-label="${e.type === "time" ? "Segundos" : "Repeticiones"}">
            <span>${e.type === "time" ? "segundos" : "repeticiones"}</span>
          </div>
          <label class="field" style="margin:12px 0 0"><span class="small-label">Monito que lo muestra</span>
            <select class="input" data-bind="ex.anim" data-i="${i}">${animOptions(e.anim)}</select>
          </label>
          <div class="ex-tools">
            <button type="button" class="btn suave small" data-action="ex-up" data-i="${i}" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
            <button type="button" class="btn suave small" data-action="ex-down" data-i="${i}" ${i === d.exercises.length - 1 ? "disabled" : ""} aria-label="Bajar">↓</button>
            <button type="button" class="btn peligro small" data-action="ex-del" data-i="${i}">Quitar</button>
          </div>
        </article>`).join("")}

      <button class="btn suave block" data-action="ex-add" style="margin-bottom:16px">+ Agregar ejercicio</button>
      <button class="btn coral block" data-action="editor-save">Guardar rutina</button>
      ${isNew ? "" : '<button class="btn peligro block" data-action="routine-delete" style="margin-top:10px">Borrar rutina</button>'}`;
  }

  function openEditor(routine) {
    ui.draft = routine
      ? JSON.parse(JSON.stringify({ ...routine, rest: restOf(routine) }))
      : { id: uid(), name: "", description: "", rest: REST_SECONDS, exercises: [{ id: uid(), name: "", type: "time", value: 30, anim: "" }] };
    ui.sub = "editor";
    window.scrollTo({ top: 0 });
    render(true);
  }

  function validateDraft(d) {
    if (!String(d.name).trim()) return "Ponle un nombre a la rutina.";
    if (!Number.isInteger(d.rest) || d.rest < 0 || d.rest > 300) return "El descanso debe ser entre 0 y 300 segundos.";
    if (!d.exercises.length) return "Agrega al menos un ejercicio.";
    for (let i = 0; i < d.exercises.length; i++) {
      const e = d.exercises[i];
      if (!String(e.name).trim()) return `Ponle nombre al ejercicio ${i + 1}.`;
      const max = e.type === "time" ? 3600 : 500;
      const min = e.type === "time" ? 5 : 1;
      if (!Number.isInteger(e.value) || e.value < min || e.value > max) {
        return e.type === "time" ? `El ejercicio ${i + 1} debe durar entre 5 y 3600 segundos.` : `El ejercicio ${i + 1} debe tener entre 1 y 500 repeticiones.`;
      }
    }
    return null;
  }

  function refreshThumb(i) {
    const box = app.querySelector(`.ex-edit[data-i="${i}"] .ex-thumb`);
    if (!box) return;
    box.innerHTML = Figure.html(animOf(ui.draft.exercises[i]), true);
    Figure.start(box);
  }

  // Lo que escribes en el editor se guarda en el borrador al instante
  document.addEventListener("input", (e) => {
    const el = e.target.closest("[data-bind]");
    if (!el || ui.sub !== "editor") return;
    const d = ui.draft;
    const key = el.dataset.bind;
    if (key === "name") d.name = el.value;
    else if (key === "rest") d.rest = el.value === "" ? NaN : Number(el.value);
    else {
      const i = Number(el.dataset.i);
      const ex = d.exercises[i];
      if (key === "ex.name") { ex.name = el.value; refreshThumb(i); }
      else if (key === "ex.value") ex.value = el.value === "" ? NaN : Number(el.value);
      else if (key === "ex.anim") { ex.anim = el.value; refreshThumb(i); }
    }
  });

  const ROUTINE_ACTIONS = {
    routines: () => {
      if (sessionLive()) return toast("Termina o detén la rutina antes de editar");
      ui.sub = "routines";
      window.scrollTo({ top: 0 });
      render(true);
    },
    "sub-close": () => { ui.sub = null; render(true); },
    "routine-use": (el) => {
      state.activeRoutineId = el.dataset.id;
      ui.previewIndex = 0;
      render();
      toast("Listo: esta es tu rutina del día");
    },
    "routine-edit": (el) => openEditor(state.routines.find((r) => r.id === el.dataset.id)),
    "routine-new": () => {
      if (sessionLive()) return toast("Termina o detén la rutina antes de editar");
      if (ui.tab !== "rutina") ui.tab = "rutina";
      openEditor(null);
    },
    "editor-cancel": () => {
      if (!confirm("¿Salir sin guardar los cambios?")) return;
      ui.sub = "routines";
      render(true);
    },
    "editor-save": () => {
      const d = ui.draft;
      d.name = String(d.name).trim();
      d.exercises.forEach((e) => (e.name = String(e.name).trim()));
      const err = validateDraft(d);
      if (err) return toast(err);
      const i = state.routines.findIndex((r) => r.id === d.id);
      if (i >= 0) state.routines[i] = d; else state.routines.push(d);
      if (!state.routines.some((r) => r.id === state.activeRoutineId)) state.activeRoutineId = d.id;
      ui.draft = null;
      ui.sub = "routines";
      ui.previewIndex = 0;
      render(true);
      toast(i >= 0 ? "Rutina guardada" : "Rutina creada");
    },
    "routine-delete": () => {
      const d = ui.draft;
      if (!confirm(`¿Borrar la rutina "${d.name || "sin nombre"}"? Tu historial de progreso se mantiene.`)) return;
      state.routines = state.routines.filter((r) => r.id !== d.id);
      if (state.activeRoutineId === d.id) state.activeRoutineId = state.routines[0] ? state.routines[0].id : null;
      ui.draft = null;
      ui.sub = "routines";
      ui.previewIndex = 0;
      render(true);
      toast("Rutina borrada");
    },
    "ex-type": (el) => {
      const ex = ui.draft.exercises[Number(el.dataset.i)];
      if (ex.type === el.dataset.type) return;
      ex.type = el.dataset.type;
      ex.value = ex.type === "time" ? 30 : 10;
      render();
    },
    "ex-up": (el) => moveEx(Number(el.dataset.i), -1),
    "ex-down": (el) => moveEx(Number(el.dataset.i), 1),
    "ex-del": (el) => {
      const i = Number(el.dataset.i);
      const ex = ui.draft.exercises[i];
      if (ex.name && !confirm(`¿Quitar "${ex.name}" de la rutina?`)) return;
      ui.draft.exercises.splice(i, 1);
      render();
    },
    "ex-add": () => {
      ui.draft.exercises.push({ id: uid(), name: "", type: "reps", value: 10, anim: "" });
      render();
      const inputs = app.querySelectorAll('[data-bind="ex.name"]');
      const last = inputs[inputs.length - 1];
      if (last) { last.scrollIntoView({ block: "center", behavior: "smooth" }); last.focus({ preventScroll: true }); }
    },
  };

  function moveEx(i, dir) {
    const list = ui.draft.exercises;
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    render();
  }

  /* ----- Progreso ----- */
  const currentHistory = () => state.history;

  function progressStats() {
    const hist = currentHistory();
    const now = new Date();
    const mon = mondayOf(now);
    const week = Array.from({ length: 7 }, (_, i) => {
      const k = dateKey(addDays(mon, i));
      const secs = hist.filter((h) => h.date === k).reduce((s, h) => s + h.seconds, 0);
      return { key: k, minutes: secs > 0 ? Math.max(1, Math.round(secs / 60)) : 0 };
    });
    const trainedDays = week.filter((d) => d.minutes > 0).length;
    // Racha: días seguidos con al menos una rutina (cuenta hasta hoy, o hasta ayer si hoy aún no entrenas)
    const dates = new Set(hist.map((h) => h.date));
    let streak = 0;
    let cursor = new Date(now);
    if (!dates.has(dateKey(cursor))) cursor = addDays(cursor, -1);
    while (dates.has(dateKey(cursor))) { streak++; cursor = addDays(cursor, -1); }
    return { week, trainedDays, totalRoutines: hist.length, streak, weekMinutes: week.reduce((s, d) => s + d.minutes, 0) };
  }

  function viewProgreso() {
    const s = progressStats();
    const goal = state.profile.goals.workouts;
    const max = Math.max(30, ...s.week.map((d) => d.minutes));
    const letters = ["L", "M", "X", "J", "V", "S", "D"];
    const names = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
    const tk = dateKey();
    const done = s.trainedDays >= goal;
    const confetti = done ? `<div class="confetti" aria-hidden="true">${Array.from({ length: 18 }, (_, i) =>
      `<i style="left:${(i * 37) % 100}%;background:${["#5B2BD6", "#FF6B4A", "#4DD8F0", "#fff"][i % 4]};animation-delay:${(i % 6) * 0.35}s"></i>`).join("")}</div>` : "";

    return `
      <header class="screen-head"><div><h1 class="screen-title">Progreso</h1><p class="screen-sub">Esta semana (lunes a domingo)</p></div></header>


      <article class="card goal-card ${done ? "done" : ""}" style="--i:0">
        ${confetti}
        <h2>${done ? "🎉 ¡Meta cumplida!" : "Meta semanal"}</h2>
        <p class="muted">${done ? `Entrenaste ${s.trainedDays} días esta semana. ¡Eres imparable!` : `${s.trainedDays} de ${goal} entrenamientos · te ${goal - s.trainedDays === 1 ? "falta 1" : `faltan ${goal - s.trainedDays}`}`}</p>
        <div class="bar"><span style="--w:${clampPct((s.trainedDays / goal) * 100)}%"></span></div>
      </article>

      <article class="card" style="--i:1">
        <div class="card-row">
          <h2>Minutos activos</h2>
          <span class="muted"><b>${s.weekMinutes}</b> min en total</span>
        </div>
        <div class="chart">
          <div class="chart-plot">
            ${s.week.map((d, i) => `
              <button class="chart-col ${d.key === tk ? "today" : ""}" style="--i:${i};--h:${(d.minutes / max) * 100}%"
                aria-label="${names[i]}: ${d.minutes} minutos" data-action="bar">
                <span class="chart-bar"></span>
                <span class="chart-tip">${d.minutes} min</span>
              </button>`).join("")}
            ${s.weekMinutes === 0 ? '<div class="chart-empty">Completa una rutina y verás crecer tus barras aquí ✨</div>' : ""}
          </div>
          <div class="chart-labels" aria-hidden="true">${letters.map((l, i) => `<span class="${s.week[i].key === tk ? "today" : ""}">${s.week[i].key === tk ? "Hoy" : l}</span>`).join("")}</div>
        </div>
      </article>

      <div class="grid-2">
        <article class="card stat-tile" style="--i:2"><div class="emoji">📅</div><div class="big-num">${s.trainedDays}</div><p>días entrenados esta semana</p></article>
        <article class="card stat-tile" style="--i:3"><div class="emoji">🔥</div><div class="big-num">${s.streak}</div><p>${s.streak === 1 ? "día" : "días"} de racha</p></article>
      </div>
      <article class="card stat-tile" style="--i:4;margin-top:14px">
        <div class="card-row"><div><div class="emoji">🏆</div><p>Rutinas completadas en total</p></div><div class="big-num">${s.totalRoutines}</div></div>
      </article>`;
  }

  /* ----- Hábitos ----- */
  function viewHabitos() {
    const d = today();
    const total = state.habits.length;
    const done = state.habits.filter((h) => d.habitsDone.includes(h.id)).length;
    const pct = total ? (done / total) * 100 : 0;
    return `
      <header class="screen-head"><div><h1 class="screen-title">Hábitos</h1><p class="screen-sub">Marca lo que ya hiciste hoy</p></div></header>

      <article class="card" style="--i:0">
        <div class="card-row"><h2>Avance de hoy</h2><span class="big-num" style="font-size:1.5rem">${done}<small> / ${total}</small></span></div>
        <div class="bar"><span style="--w:${pct}%;--bar-color:linear-gradient(90deg,var(--rosado),var(--coral))"></span></div>
        <p class="muted">${total === 0 ? "Agrega tu primer hábito." : done === total ? "¡Todo listo por hoy! 🌟" : "Cada pequeño paso cuenta."}</p>
      </article>

      ${state.habits.map((h, i) => {
        const isDone = d.habitsDone.includes(h.id);
        return `
        <div class="habit ${isDone ? "done" : ""}" style="--i:${i + 1}">
          <span class="habit-icon" style="--hc:${HABIT_COLORS[i % HABIT_COLORS.length]}" aria-hidden="true">${esc(h.icon)}</span>
          <span class="habit-name">${esc(h.name)}</span>
          <button class="edit-btn" data-action="habit-edit" data-id="${h.id}" aria-label="Editar ${esc(h.name)}">${ICON.pencil}</button>
          <button class="check" data-action="habit-toggle" data-id="${h.id}" role="checkbox" aria-checked="${isDone}" aria-label="${esc(h.name)}">${ICON.check}</button>
        </div>`;
      }).join("")}

      <button class="btn morado block" data-action="habit-add" style="margin-top:6px">+ Agregar hábito</button>`;
  }

  /* =========================================================
     Dibujar y navegar
     ========================================================= */
  const VIEWS = { hoy: viewHoy, rutina: viewRutina, progreso: viewProgreso, habitos: viewHabitos };
  const app = $("#app");

  function render(animate = false) {
    const tabbar = $("#tabbar");
    if (!state.profile) {
      tabbar.hidden = true;
      app.innerHTML = viewWelcome(false);
    } else {
      tabbar.hidden = false;
      app.innerHTML = VIEWS[ui.tab]();
      updateTabs();
    }
    Figure.start(app);
    saveData();
    if (animate) {
      app.classList.remove("entering");
      void app.offsetWidth; // reinicia la animación
      app.classList.add("entering");
      clearTimeout(render._t);
      render._t = setTimeout(() => app.classList.remove("entering"), 1800);
    }
  }

  function updateTabs() {
    document.querySelectorAll(".tab").forEach((t) => {
      if (t.dataset.tab === ui.tab) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current");
      t.classList.toggle("live", t.dataset.tab === "rutina" && sessionLive());
    });
  }

  function go(tab) {
    if (tab === ui.tab && state.profile) {
      if (ui.sub === "routines") { ui.sub = null; render(true); }
      return;
    }
    if (ui.sub === "editor" && !confirm("¿Salir sin guardar los cambios de la rutina?")) return;
    if (ui.sub) { ui.sub = null; ui.draft = null; }
    ui.tab = tab;
    window.scrollTo({ top: 0 });
    render(true);
  }

  /* ---------- Hoja inferior ---------- */
  function openSheet(html, onSubmit) {
    const sheet = $("#sheet");
    sheet.innerHTML = html;
    sheet.hidden = false;
    $("#sheetBackdrop").hidden = false;
    const form = sheet.querySelector("form");
    if (form && onSubmit) {
      form.addEventListener("submit", (e) => { e.preventDefault(); onSubmit(new FormData(form), form); });
    }
    const first = sheet.querySelector("input");
    if (first) setTimeout(() => first.focus(), 250);
  }
  function closeSheet() {
    $("#sheet").hidden = true;
    $("#sheetBackdrop").hidden = true;
    $("#sheet").innerHTML = "";
  }

  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2600);
  }

  function readProfile(fd) {
    return {
      name: String(fd.get("name")).trim(),
      goals: {
        water: Math.round(Number(fd.get("water"))),
        steps: Math.round(Number(fd.get("steps"))),
        sleep: Number(fd.get("sleep")),
        workouts: Math.round(Number(fd.get("workouts"))),
      },
    };
  }

  /* ---------- Formularios ---------- */
  function sheetNumber({ title, label, value, step, min, max, suffix, onSave }) {
    openSheet(`
      <h2>${title}</h2>
      <form autocomplete="off">
        <label class="field"><span>${label}</span>
          <input class="input" name="v" type="number" inputmode="${step < 1 ? "decimal" : "numeric"}" step="${step}" min="${min}" max="${max}" required value="${value ?? ""}">
          ${suffix ? `<small>${suffix}</small>` : ""}
        </label>
        <div class="sheet-actions">
          <button type="button" class="btn suave" data-action="close-sheet">Cancelar</button>
          <button class="btn coral" type="submit">Guardar</button>
        </div>
      </form>`, (fd) => { onSave(Number(fd.get("v"))); closeSheet(); render(); });
  }

  function sheetHabit(habit) {
    const editing = !!habit;
    let icon = habit ? habit.icon : HABIT_EMOJIS[4];
    openSheet(`
      <h2>${editing ? "Editar hábito" : "Nuevo hábito"}</h2>
      <form autocomplete="off">
        <label class="field"><span>Nombre</span>
          <input class="input" name="name" required maxlength="30" value="${esc(habit ? habit.name : "")}" placeholder="Ej: Comer fruta">
        </label>
        <div class="field"><span>Ícono</span>
          <div class="emoji-picker">${HABIT_EMOJIS.map((e) => `<button type="button" data-emoji="${e}" aria-pressed="${e === icon}">${e}</button>`).join("")}</div>
        </div>
        <div class="sheet-actions">
          ${editing ? '<button type="button" class="btn peligro" data-action="habit-delete">Borrar</button>' : '<button type="button" class="btn suave" data-action="close-sheet">Cancelar</button>'}
          <button class="btn coral" type="submit">Guardar</button>
        </div>
      </form>`, (fd) => {
      const name = String(fd.get("name")).trim();
      if (!name) return;
      if (editing) Object.assign(habit, { name, icon });
      else state.habits.push({ id: uid(), name, icon });
      closeSheet();
      render();
      toast(editing ? "Hábito actualizado" : "Hábito agregado");
    });
    const sheet = $("#sheet");
    sheet.querySelectorAll("[data-emoji]").forEach((b) => b.addEventListener("click", () => {
      icon = b.dataset.emoji;
      sheet.querySelectorAll("[data-emoji]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
    const del = sheet.querySelector('[data-action="habit-delete"]');
    if (del) del.addEventListener("click", () => {
      if (!confirm(`¿Borrar el hábito "${habit.name}"?`)) return;
      state.habits = state.habits.filter((h) => h.id !== habit.id);
      Object.values(state.days).forEach((d) => (d.habitsDone = d.habitsDone.filter((id) => id !== habit.id)));
      closeSheet();
      render();
      toast("Hábito borrado");
    });
  }

  /* ---------- Acciones (todos los toques pasan por aquí) ---------- */
  const ACTIONS = {
    ...TIMER_ACTIONS,
    ...ROUTINE_ACTIONS,
    go: (el) => go(el.dataset.tab),
    start: () => {
      if (!sessionLive()) { session = null; ui.previewIndex = 0; startSession(0); }
      go("rutina");
    },
    "go-routines": () => { go("rutina"); ROUTINE_ACTIONS.routines(); },
    settings: () => openSheet(viewWelcome(true).replace('class="welcome"', 'class="welcome" style="padding:0"'), null),
    "close-sheet": closeSheet,
    "reset-all": () => {
      if (!confirm("¿Borrar TODOS tus datos? Se perderán tus rutinas, hábitos y progreso.")) return;
      if (!confirm("Esta acción no se puede deshacer. ¿Seguro?")) return;
      session = null;
      stopTicker();
      state.profile = null; // evita que se vuelva a guardar al recargar
      try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(SESSION_KEY); } catch (e) { /* nada */ }
      location.reload();
    },
    "water-add": () => {
      today().water++;
      render();
      const glasses = document.querySelectorAll(".glass");
      const g = glasses[today().water - 1];
      if (g) { g.classList.remove("full"); void g.offsetWidth; g.classList.add("full"); }
      if (today().water === state.profile.goals.water) toast("💧 ¡Meta de agua cumplida!");
    },
    "water-sub": () => { if (today().water > 0) { today().water--; render(); } },
    "log-steps": () => sheetNumber({
      title: "Pasos de hoy", label: "¿Cuántos pasos llevas?", value: today().steps, step: 1, min: 0, max: 100000,
      suffix: "Puedes verlo en la app de salud de tu celular.", onSave: (v) => (today().steps = Math.round(v)),
    }),
    "log-sleep": () => sheetNumber({
      title: "Sueño", label: "¿Cuántas horas dormiste anoche?", value: today().sleep, step: 0.5, min: 0, max: 16,
      suffix: "Puedes usar medias horas, por ejemplo 7,5.", onSave: (v) => (today().sleep = v),
    }),
    "habit-toggle": (el) => {
      const d = today();
      const id = el.dataset.id;
      d.habitsDone = d.habitsDone.includes(id) ? d.habitsDone.filter((x) => x !== id) : [...d.habitsDone, id];
      render();
      const btn = app.querySelector(`.check[data-id="${id}"]`);
      if (btn) btn.classList.add("pop");
      if (state.habits.length && state.habits.every((h) => d.habitsDone.includes(h.id))) toast("🌟 ¡Todos tus hábitos de hoy listos!");
    },
    "habit-edit": (el) => sheetHabit(state.habits.find((h) => h.id === el.dataset.id)),
    "habit-add": () => sheetHabit(null),
    bar: (el) => {
      app.querySelectorAll(".chart-col.show").forEach((c) => c !== el && c.classList.remove("show"));
      el.classList.toggle("show");
    },
  };

  document.addEventListener("click", (e) => {
    if (sessionLive()) unlockAudio();
    const el = e.target.closest("[data-action]");
    if (el && ACTIONS[el.dataset.action]) { ACTIONS[el.dataset.action](el); return; }
    const tab = e.target.closest(".tab");
    if (tab) go(tab.dataset.tab);
  });
  $("#sheetBackdrop").addEventListener("click", closeSheet);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSheet();
    // Elementos tipo botón (por ejemplo, la lista de ejercicios) también responden al teclado
    if ((e.key === "Enter" || e.key === " ") && e.target.matches('[role="button"][data-action]')) {
      e.preventDefault();
      e.target.click();
    }
  });

  // Formulario de bienvenida y de ajustes
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "profileForm") return;
    e.preventDefault();
    const first = !state.profile;
    state.profile = readProfile(new FormData(e.target));
    closeSheet();
    if (first) { ui.tab = "hoy"; askPersistentStorage(); render(true); } else { render(); toast("Ajustes guardados"); }
  });

  /* =========================================================
     Instalación en el celular y funcionamiento sin internet
     ========================================================= */
  let installPrompt = null;
  const INSTALL_DISMISSED = "miRitmo.instalarOculto";
  const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // la app muestra su propio botón
    installPrompt = e;
    if (state.profile && ui.tab === "hoy" && !ui.sub) render();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    toast("🎉 ¡Mi Ritmo quedó instalada en tu celular!");
    render();
  });

  async function installApp() {
    if (!installPrompt) {
      toast("Abre el menú ⋮ del navegador y elige \"Instalar aplicación\"");
      return;
    }
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    installPrompt = null;
    render();
  }

  function installCardHtml() {
    let hidden = false;
    try { hidden = localStorage.getItem(INSTALL_DISMISSED) === "1"; } catch (e) { /* nada */ }
    if (!installPrompt || isInstalled() || hidden) return "";
    return `
      <article class="card install-card" style="--i:4">
        <div class="card-row" style="align-items:flex-start">
          <img src="icons/icon-192.png" alt="" width="52" height="52" style="border-radius:14px">
          <div style="flex:1"><h2>Instala Mi Ritmo</h2><p class="muted">Ábrela desde tu pantalla de inicio y úsala sin internet.</p></div>
        </div>
        <div class="sheet-actions" style="margin-top:14px">
          <button class="btn suave small" data-action="install-dismiss">Ahora no</button>
          <button class="btn coral small" data-action="install">Instalar</button>
        </div>
      </article>`;
  }
  ACTIONS.install = installApp;
  ACTIONS["install-dismiss"] = () => {
    try { localStorage.setItem(INSTALL_DISMISSED, "1"); } catch (e) { /* nada */ }
    render();
    toast("Puedes instalarla después desde Ajustes ⚙️");
  };

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", async () => {
      try {
        const reg = await navigator.serviceWorker.register("sw.js");
        const offerUpdate = (worker) => {
          $("#updateBar").hidden = false;
          $("#updateBtn").onclick = () => worker.postMessage("SKIP_WAITING");
        };
        if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const w = reg.installing;
          w.addEventListener("statechange", () => {
            if (w.state === "installed" && navigator.serviceWorker.controller) offerUpdate(w);
          });
        });
        // Busca versiones nuevas cada vez que vuelves a abrir la app
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
        let reloading = false;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (reloading) return;
          reloading = true;
          if (sessionLive()) accrue();
          saveData();
          location.reload();
        });
      } catch (e) {
        console.error("No se pudo activar el modo sin internet", e);
      }
    });
  }

  loadData();
  loadSession();
  render(true);
})();
