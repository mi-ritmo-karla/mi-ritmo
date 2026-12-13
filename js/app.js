/* =========================================================
   Mi Ritmo — lógica de la app
   Los datos se guardan en el celular (localStorage), así la app
   funciona sin internet, y se respaldan en la cuenta de cada persona
   (Supabase) cuando hay conexión.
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

  const HABIT_COLORS = ["#FFE1D9", "#D6F6FC", "#FFF3C4", "#FFE0F2"];
  function defaultHabits() {
    return [
      { id: uid(), name: "Tomar agua", icon: "💧" },
      { id: uid(), name: "Dormir bien", icon: "🌙" },
      { id: uid(), name: "Caminar", icon: "🚶" },
      { id: uid(), name: "Estirar", icon: "🧘" },
    ];
  }
  const HABIT_EMOJIS = ["💧", "🌙", "🚶", "🧘", "🍎", "🥗", "📖", "☀️", "🧠", "💊", "🦷", "🚴", "🏃", "😴", "🎵", "✨"];

  /* ---------- Estado de la app ---------- */
  const state = {
    profile: null, // { name, goals: { water, steps, sleep, workouts } }
    routines: [],
    plan: null,          // plan semanal generado con la encuesta
    dayChoice: null,     // rutina elegida a mano para hoy: { date, routineId }
    progress: { values: {}, swaps: {} }, // lo que se ajustó con "fácil / adecuada / difícil"
    wins: [],            // logros personales: { id, date, text }
    badges: null,        // logros por constancia ya ganados: { id: fecha }
    weight: null,        // opcional: { height, target, entries: [{ date, kg }], hidden }
    activeRoutineId: null,
    habits: defaultHabits(),
    days: {},      // "AAAA-MM-DD": { water, steps, sleep, habitsDone: [ids] }
    history: [],   // { date, routineId, routineName, seconds }
  };
  state.activeRoutineId = state.routines[0] ? state.routines[0].id : null;

  /* =========================================================
     Guardado en el dispositivo
     ========================================================= */
  const STORAGE_KEY = "miRitmo.datos";
  const SESSION_KEY = "miRitmo.sesion";
  const DATA_VERSION = 2; // v2: se agrega la encuesta inicial (profile.survey)
  let saveWarned = false;
  let savedAt = null;   // cuándo cambiaron los datos por última vez
  let lastJson = null;  // para saber si algo cambió de verdad

  // Si en el futuro cambia la forma de los datos, aquí se actualizan los guardados antiguos
  function migrate(data) {
    if (!data.version) data.version = 1;
    // v1 -> v2: no cambia la forma de los datos; la encuesta se pide al abrir la app
    if (data.version < 2) data.version = 2;
    return data;
  }

  // Pone en la app los datos guardados (del celular o de la cuenta)
  function applyDoc(raw) {
    const data = migrate(raw);
    state.profile = null; state.routines = []; state.plan = null; state.dayChoice = null;
    state.progress = { values: {}, swaps: {} }; state.wins = []; state.badges = null; state.weight = null;
    state.habits = defaultHabits(); state.days = {}; state.history = [];
    if (data.profile && data.profile.goals) state.profile = data.profile;
    if (Array.isArray(data.routines)) state.routines = data.routines;
    if (Array.isArray(data.habits)) state.habits = data.habits;
    if (data.days && typeof data.days === "object") state.days = data.days;
    if (Array.isArray(data.history)) state.history = data.history;
    if (data.plan && Array.isArray(data.plan.sessions)) state.plan = data.plan;
    if (data.dayChoice) state.dayChoice = data.dayChoice;
    if (data.progress && data.progress.values && data.progress.swaps) state.progress = data.progress;
    if (Array.isArray(data.wins)) state.wins = data.wins;
    if (data.badges && typeof data.badges === "object") state.badges = data.badges;
    if (data.weight && Array.isArray(data.weight.entries)) state.weight = data.weight;
    state.activeRoutineId = state.routines.some((r) => r.id === data.activeRoutineId)
      ? data.activeRoutineId : (state.routines[0] ? state.routines[0].id : null);
    savedAt = data.savedAt || null;
    lastJson = state.profile ? JSON.stringify(snapshot()) : null;
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      applyDoc(JSON.parse(raw));
    } catch (e) {
      console.error("No se pudieron leer los datos guardados", e);
    }
  }

  function snapshot() {
    return {
      version: DATA_VERSION,
      profile: state.profile,
      routines: state.routines,
      activeRoutineId: state.activeRoutineId,
      plan: state.plan,
      dayChoice: state.dayChoice,
      progress: state.progress,
      wins: state.wins,
      badges: state.badges,
      weight: state.weight,
      habits: state.habits,
      days: state.days,
      history: state.history,
    };
  }

  // Lo que se guarda en el celular y en la cuenta
  function currentDoc() { return { ...snapshot(), savedAt }; }

  function saveData() {
    if (!state.profile) return; // aún no termina la bienvenida
    try {
      const json = JSON.stringify(snapshot());
      if (json !== lastJson) {
        lastJson = json;
        savedAt = new Date().toISOString();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(currentDoc()));
        dataChanged(); // avisa a la cuenta que hay algo nuevo que guardar
      }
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
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* opcional */ }
  }


  const ui = { tab: "hoy", sub: null, draft: null, previewIndex: 0 };

  function today() {
    const k = dateKey();
    if (!state.days[k]) state.days[k] = { water: 0, steps: null, sleep: null, habitsDone: [] };
    return state.days[k];
  }
  const weekdayIdx = (d = new Date()) => (d.getDay() + 6) % 7; // 0 = lunes
  const routineById = (id) => state.routines.find((r) => r.id === id);
  const planSessionOn = (day) => (state.plan ? state.plan.sessions.find((x) => x.day === day) : null);
  // Rutina de hoy: la elegida a mano hoy; si no, la del plan; si no hay plan, la marcada como rutina del día.
  // Devuelve null en un día de descanso del plan.
  function activeRoutine() {
    const c = state.dayChoice;
    if (c && c.date === dateKey() && routineById(c.routineId)) return routineById(c.routineId);
    if (state.plan) {
      const ps = planSessionOn(weekdayIdx());
      return ps ? routineById(ps.routineId) || null : null;
    }
    return routineById(state.activeRoutineId) || state.routines[0] || null;
  }
  const isRestDay = () => !!state.plan && !activeRoutine();

  function routineMinutes(r) {
    if (!r) return 0;
    const work = r.exercises.reduce((s, e) => s + (e.type === "time" ? e.value : e.value * SECONDS_PER_REP) * (libOf(e) && libOf(e).perSide ? 2 : 1), 0);
    const rest = r.exercises.slice(0, -1).reduce((s, e) => s + restAfter(r, e), 0);
    return Math.max(1, Math.round((work + rest) / 60));
  }
  const animOf = (e) => (e.anim && Figure.ANIMS[e.anim] ? e.anim : Figure.guess(e.name));
  // Ficha del ejercicio en la biblioteca (también reconoce los ejercicios antiguos por su monito)
  const libOf = (e) => (e && (Exercises.get(e.libId) || Exercises.get(e.anim))) || null;
  const exerciseDetail = (e) => {
    const lib = libOf(e);
    return (e.type === "time" ? `${e.value} segundos` : `${e.value} repeticiones`) + (lib && lib.perSide ? " por lado" : "");
  };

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
  function viewSettings() {
    const p = state.profile;
    return `
      <section class="welcome" style="padding:0">
        <header class="screen-head" style="display:block">
          <h1 class="screen-title">Ajustes</h1>
          <p class="screen-sub">Cambia tu nombre y tus metas cuando quieras.</p>
        </header>
        <form class="card" id="profileForm" autocomplete="off">
          <label class="field"><span>¿Cómo te llamas?</span>
            <input class="input" name="name" required maxlength="30" value="${esc(p.name)}" placeholder="Tu nombre">
          </label>
          <label class="field"><span>Meta de agua (vasos al día)</span>
            <input class="input" name="water" type="number" inputmode="numeric" min="1" max="30" required value="${esc(p.goals.water)}">
          </label>
          <label class="field"><span>Meta de pasos al día</span>
            <input class="input" name="steps" type="number" inputmode="numeric" min="100" max="100000" step="100" required value="${esc(p.goals.steps)}" placeholder="Ej: 7000">
          </label>
          <label class="field"><span>Meta de sueño (horas)</span>
            <input class="input" name="sleep" type="number" inputmode="decimal" min="1" max="14" step="0.5" required value="${esc(p.goals.sleep)}">
          </label>
          <label class="field"><span>🎵 Mi playlist <small style="display:inline">(opcional)</small></span>
            <input class="input" name="music" type="url" inputmode="url" maxlength="300" value="${esc(p.music || "")}" placeholder="Pega aquí el enlace de Spotify">
            <small>En Spotify: abre tu playlist → ⋯ → Compartir → Copiar enlace. Si lo dejas vacío, el botón abre Spotify.</small>
          </label>
          <div class="sheet-actions">
            <button type="button" class="btn suave" data-action="close-sheet">Cancelar</button>
            <button class="btn coral block" type="submit">Guardar</button>
          </div>
        </form>
        <div class="card">
          <h2>Tu plan</h2>
          <p class="muted">Objetivo, nivel, días por semana, salud y más.</p>
          <button type="button" class="btn amarillo block" data-action="edit-survey" style="margin-top:14px">✏️ Editar mis respuestas</button>
          <button type="button" class="btn suave block" data-action="weight-toggle" style="margin-top:10px">${state.weight && state.weight.hidden ? "⚖️ Mostrar peso en Progreso" : "⚖️ Ocultar peso en Progreso"}</button>
        </div>
        <div class="card">
          <h2>🤝 Mi grupo</h2>
          <p class="muted">${group ? `Estás en "${esc(group.name)}".` : "Entrena con tu pareja, amigos o familia."}</p>
          <button type="button" class="btn suave block" data-action="group-open" style="margin-top:14px">Abrir mi grupo</button>
        </div>
        <div class="card">
          ${isInstalled() ? '<p class="muted" style="margin:0">✅ Mi Ritmo está instalada en este dispositivo.</p>'
            : '<button type="button" class="btn morado block" data-action="install">📲 Instalar en este celular</button>'}
        </div>
        ${accountCardHtml()}
      </section>`;
  }

  /* =========================================================
     Encuesta inicial (una pregunta por pantalla)
     ========================================================= */
  const SURVEY = {
    sex: [
      { v: "mujer", emoji: "👩", label: "Mujer" },
      { v: "hombre", emoji: "👨", label: "Hombre" },
      { v: "no_decir", emoji: "🙂", label: "Prefiero no decirlo" },
    ],
    goal: [
      { v: "bajar_peso", emoji: "⚖️", label: "Bajar de peso", desc: "Moverme más y cuidar mi salud" },
      { v: "musculo", emoji: "💪", label: "Ganar músculo", desc: "Ponerme más fuerte" },
      { v: "tonificar", emoji: "✨", label: "Tonificar / estar en forma", desc: "Sentirme más firme y con energía" },
      { v: "resistencia", emoji: "🫀", label: "Mejorar la resistencia", desc: "Cansarme menos en el día a día" },
      { v: "moverme", emoji: "🚶", label: "Moverme más", desc: "Pasar menos tiempo sin moverme" },
      { v: "bienestar", emoji: "🌈", label: "Sentirme mejor conmigo", desc: "Ánimo, autoestima y bienestar" },
    ],
    level: [
      { v: "principiante", emoji: "🌱", label: "Principiante", desc: "Hago poco o nada de ejercicio, o estoy retomando" },
      { v: "intermedio", emoji: "🌿", label: "Intermedio", desc: "Entreno a veces y conozco los ejercicios básicos" },
      { v: "avanzado", emoji: "🌳", label: "Avanzado", desc: "Entreno con regularidad hace varios meses" },
    ],
    areas: [
      { v: "completo", emoji: "🧍", label: "Cuerpo completo" },
      { v: "piernas", emoji: "🦵", label: "Piernas y glúteos" },
      { v: "abdomen", emoji: "🎯", label: "Abdomen y zona media" },
      { v: "brazos", emoji: "💪", label: "Brazos" },
      { v: "espalda", emoji: "🚣", label: "Espalda" },
      { v: "pecho", emoji: "🫁", label: "Pecho" },
    ],
    days: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ v: n, label: String(n), desc: n === 1 ? "día" : "días" })),
    weekdays: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
      .map((d, i) => ({ v: i, label: ["L", "M", "X", "J", "V", "S", "D"][i], desc: d.slice(0, 3) })),
    minutes: [10, 15, 20, 30, 45, 60].map((n) => ({ v: n, label: String(n), desc: "minutos" })),
    place: [
      { v: "casa", emoji: "🏠", label: "En casa" },
      { v: "aire_libre", emoji: "🌳", label: "Al aire libre" },
      { v: "ambos", emoji: "🔄", label: "En los dos lugares" },
    ],
    equipment: [
      { v: "nada", emoji: "🙌", label: "Nada, solo mi cuerpo", exclusive: true },
      { v: "silla", emoji: "🪑", label: "Silla firme o banco" },
      { v: "colchoneta", emoji: "🧘", label: "Colchoneta" },
      { v: "banda", emoji: "➰", label: "Banda elástica" },
      { v: "mancuernas", emoji: "🏋️", label: "Mancuernas o botellas con agua" },
    ],
    pains: [
      { v: "ninguna", emoji: "👍", label: "Ninguna", exclusive: true },
      { v: "cuello", emoji: "🦒", label: "Cuello" },
      { v: "hombros", emoji: "🤷", label: "Hombros" },
      { v: "munecas", emoji: "✋", label: "Muñecas" },
      { v: "espalda_baja", emoji: "🧍", label: "Espalda baja" },
      { v: "caderas", emoji: "🦴", label: "Caderas" },
      { v: "rodillas", emoji: "🦵", label: "Rodillas" },
      { v: "tobillos", emoji: "🦶", label: "Tobillos" },
    ],
  };

  // Preguntas de salud escritas con base en la evaluación previa al ejercicio del ACSM.
  // No reemplazan una evaluación médica.
  const HEALTH_QS = [
    { k: "heart", q: "¿Un médico te ha dicho que tienes una enfermedad del corazón o presión arterial alta?" },
    { k: "chest", q: "¿Sientes dolor o presión en el pecho, en reposo o al hacer actividad física?" },
    { k: "dizzy", q: "En el último año, ¿te has desmayado o perdido el equilibrio por mareos?" },
    { k: "chronic", q: "¿Tienes otra enfermedad crónica diagnosticada? (por ejemplo diabetes, enfermedad renal o pulmonar, osteoporosis)" },
    { k: "meds", q: "¿Tomas medicamentos recetados para una enfermedad crónica?" },
    { k: "injury", q: "¿Tienes una lesión o problema en huesos, articulaciones o músculos que pueda empeorar al moverte?" },
    { k: "pregnant", q: "¿Estás embarazada o tuviste un parto en los últimos 6 meses?", na: true, notFor: "hombre" },
  ];
  const HEALTH_RISK_TEXT = {
    heart: "enfermedad del corazón o presión alta",
    chest: "dolor o presión en el pecho",
    dizzy: "desmayos o mareos",
    chronic: "enfermedad crónica",
    meds: "medicamentos para una enfermedad crónica",
    injury: "lesión o problema muscular, óseo o articular",
    pregnant: "embarazo o parto reciente",
  };

  const SURVEY_STEPS = ["intro", "name", "sex", "goal", "level", "areas", "days", "weekdays", "minutes", "place", "equipment", "age", "health", "risk", "pains", "daily", "summary"];
  const COUNTED_STEPS = SURVEY_STEPS.filter((s) => !["intro", "risk", "summary"].includes(s));

  const healthQsFor = (a) => HEALTH_QS.filter((h) => !h.notFor || h.notFor !== a.sex);
  const healthRisks = (a) => healthQsFor(a).filter((h) => a.health && a.health[h.k] === "si").map((h) => h.k);
  const labelOf = (key, v) => { const o = SURVEY[key].find((x) => x.v === v); return o ? o.label : ""; };

  function newSurveyAnswers() {
    const p = state.profile;
    return {
      name: p ? p.name : "",
      sex: null, goal: null, level: null, areas: [], weekdays: [], days: p && p.goals.workouts ? p.goals.workouts : null, minutes: null,
      place: null, equipment: [], age: "", health: {}, riskAck: false, pains: [],
      water: p ? p.goals.water : 8, steps: p ? p.goals.steps : "", sleep: p ? p.goals.sleep : 8,
    };
  }

  // mode: "new" (primera vez), "migrate" (ya usaba la app), "edit" (desde Ajustes)
  function openSurvey(mode, step) {
    const answers = mode === "edit" && state.profile.survey
      ? JSON.parse(JSON.stringify({ ...state.profile.survey, name: state.profile.name, ...state.profile.goals, riskAck: true }))
      : newSurveyAnswers();
    if (!Array.isArray(answers.weekdays)) answers.weekdays = [];
    ui.survey = { mode, step: step || (mode === "edit" ? "summary" : "intro"), a: answers, editing: null, dir: 1 };
    window.scrollTo({ top: 0 });
    render(true);
  }

  function stepValid(step, a) {
    switch (step) {
      case "name": return String(a.name).trim().length > 0;
      case "sex": case "goal": case "level": case "days": case "minutes": case "place": return a[step] != null;
      case "areas": case "equipment": case "pains": return a[step].length > 0;
      case "weekdays": return a.weekdays.length === a.days;
      case "age": { const n = Number(a.age); return Number.isInteger(n) && n >= 18 && n <= 100; }
      case "health": return healthQsFor(a).every((h) => a.health[h.k]);
      case "risk": return a.riskAck;
      case "summary":
        return COUNTED_STEPS.every((s) => stepValid(s, a)) && (!healthRisks(a).length || a.riskAck);
      case "daily": {
        const w = Number(a.water), st = Number(a.steps), sl = Number(a.sleep);
        return Number.isInteger(w) && w >= 1 && w <= 30 && Number.isInteger(st) && st >= 100 && st <= 100000 && sl >= 1 && sl <= 14;
      }
      default: return true;
    }
  }

  function nextStepOf(step, a) {
    let i = SURVEY_STEPS.indexOf(step) + 1;
    if (SURVEY_STEPS[i] === "risk" && !healthRisks(a).length) i++;
    return SURVEY_STEPS[i];
  }
  function prevStepOf(step, a) {
    let i = SURVEY_STEPS.indexOf(step) - 1;
    if (SURVEY_STEPS[i] === "risk" && !healthRisks(a).length) i--;
    return SURVEY_STEPS[Math.max(0, i)];
  }

  function choiceHtml(key, multi, opts, compact, extraClass) {
    const a = ui.survey.a;
    const sel = (v) => (multi ? a[key].includes(v) : a[key] === v);
    return `<div class="opts ${compact ? "compact" : ""} ${extraClass || ""}" role="${multi ? "group" : "radiogroup"}">
      ${opts.map((o) => `
        <button type="button" class="opt" data-action="sv-pick" data-key="${key}" data-v="${o.v}" data-multi="${multi ? 1 : 0}"
          role="${multi ? "checkbox" : "radio"}" aria-checked="${sel(o.v)}">
          ${o.emoji ? `<span class="opt-emoji" aria-hidden="true">${o.emoji}</span>` : ""}
          <span class="opt-text"><strong>${esc(o.label)}</strong>${o.desc ? `<small>${esc(o.desc)}</small>` : ""}</span>
          <span class="opt-check" aria-hidden="true">${ICON.check}</span>
        </button>`).join("")}
    </div>`;
  }

  function surveyStepContent(step) {
    const a = ui.survey.a;
    switch (step) {
      case "intro": {
        const migrate = ui.survey.mode === "migrate";
        return {
          title: migrate ? `¡Novedades, ${esc(a.name)}!` : "¡Hola! Soy Mi Ritmo",
          hint: migrate
            ? "Ahora Mi Ritmo puede armar un plan pensado para ti. Responde unas preguntas cortas: tus datos, rutinas y progreso se mantienen."
            : "Te haré unas preguntas cortas (unos 2 minutos) para armar un plan a tu medida.",
          top: `<div class="logo-big" aria-hidden="true">${ICON.heart}</div>`,
          body: `
            <ul class="intro-list">
              <li>🎯 Un plan según tu objetivo, tu tiempo y tu lugar</li>
              <li>🔒 Tus respuestas se guardan en tu cuenta. Solo tú puedes verlas</li>
              <li>✏️ Puedes cambiarlas cuando quieras desde Ajustes</li>
              <li>💜 Sin dietas extremas ni comparaciones: aquí cada avance cuenta</li>
            </ul>`,
          next: "Empezar",
        };
      }
      case "name":
        return {
          title: "¿Cómo te llamas?",
          hint: "Así te saludaré cada día.",
          body: `<input class="input big-input" data-sv-input="name" maxlength="30" value="${esc(a.name)}" placeholder="Tu nombre" autocomplete="given-name">`,
        };
      case "sex":
        return {
          title: "¿Eres mujer u hombre?",
          hint: "Mi Ritmo es para todas las personas. Lo usamos para hablarte como prefieras y mostrarte solo las preguntas de salud que te corresponden. Las recomendaciones de ejercicio de la OMS son las mismas para todos.",
          body: choiceHtml("sex", false, SURVEY.sex),
        };
      case "goal":
        return { title: "¿Cuál es tu objetivo principal?", hint: "Elige el que más te motive hoy. Puedes cambiarlo después.", body: choiceHtml("goal", false, SURVEY.goal) };
      case "level":
        return { title: "¿Cuál es tu nivel actual?", hint: "No hay respuestas malas: así empezamos a tu ritmo.", body: choiceHtml("level", false, SURVEY.level) };
      case "areas": {
        const specific = a.areas.some((x) => x !== "completo");
        const note = specific ? `
          <div class="note">💡 <b>Dato real:</b> entrenar una zona la hace más fuerte y firme, pero no quema la grasa solo de esa zona.
          La grasa se reduce en todo el cuerpo, con movimiento constante, buen descanso y alimentación equilibrada.
          Por eso tu plan siempre incluirá ejercicios para todo el cuerpo.</div>` : "";
        return { title: "¿Qué áreas quieres enfocar?", hint: "Puedes elegir varias.", body: choiceHtml("areas", true, SURVEY.areas) + note };
      }
      case "days":
        return {
          title: "¿Cuántos días a la semana quieres entrenar?",
          hint: "La OMS recomienda fortalecer los músculos al menos 2 días por semana. Si estás empezando, 2 o 3 días es un gran comienzo.",
          body: choiceHtml("days", false, SURVEY.days, true) +
            (a.days >= 6 ? '<div class="note">💜 Tu plan incluirá sesiones suaves para que tu cuerpo descanse y se recupere: el descanso también es parte del progreso.</div>' : ""),
        };
      case "weekdays": {
        const n = a.weekdays.length;
        const sorted = [...a.weekdays].sort();
        const consecutive = sorted.some((d, i) => i > 0 && d - sorted[i - 1] === 1) || (sorted.includes(0) && sorted.includes(6));
        const count = n === a.days ? `✅ Elegiste ${n} ${n === 1 ? "día" : "días"}.`
          : n < a.days ? `Elige ${a.days - n} ${a.days - n === 1 ? "día" : "días"} más (${n} de ${a.days}).`
          : `Elegiste ${n}: quita ${n - a.days} para quedar con ${a.days}.`;
        return {
          title: "¿Qué días quieres entrenar?",
          hint: `Elige ${a.days} ${a.days === 1 ? "día" : "días"}. Te dejamos una sugerencia: cámbiala como quieras.`,
          body: choiceHtml("weekdays", true, SURVEY.weekdays, true, "week") +
            `<p class="week-count" aria-live="polite">${count}</p>` +
            (consecutive && a.days < 7 ? '<div class="note">💡 Si entrenas días seguidos, tu plan alternará las zonas del cuerpo para que tus músculos descansen al menos 48 horas, como recomienda el ACSM.</div>' : ""),
        };
      }
      case "minutes":
        return { title: "¿Cuántos minutos por sesión?", hint: "Incluye calentamiento y vuelta a la calma. Todo movimiento suma.", body: choiceHtml("minutes", false, SURVEY.minutes, true) };
      case "place":
        return { title: "¿Dónde vas a entrenar?", hint: "Tu plan usará ejercicios que puedes hacer en casa o al aire libre.", body: choiceHtml("place", false, SURVEY.place) };
      case "equipment":
        return { title: "¿Con qué cuentas?", hint: "Elige todo lo que tengas. Muchos ejercicios no necesitan nada.", body: choiceHtml("equipment", true, SURVEY.equipment) };
      case "age": {
        const n = Number(a.age);
        let note = "";
        if (a.age !== "" && Number.isInteger(n) && n < 18) {
          note = `<div class="note warn">Mi Ritmo está pensada para personas de 18 años o más.
            Para niños, niñas y adolescentes, la OMS recomienda en promedio 60 minutos diarios de actividad física, idealmente con la guía de una persona adulta o un profesional.</div>`;
        } else if (Number.isInteger(n) && n >= 65 && n <= 100) {
          note = '<div class="note">💡 La OMS recomienda que a partir de los 65 años se incluyan ejercicios de equilibrio. Los sumaremos a tu plan.</div>';
        } else if (a.age !== "" && (!Number.isInteger(n) || n > 100)) {
          note = '<div class="note warn">Escribe tu edad en años, con números.</div>';
        }
        return {
          title: "¿Qué edad tienes?",
          hint: "Nos ayuda a ajustar el plan a lo que recomienda la OMS para tu edad.",
          body: `<div class="input-unit"><input class="input big-input" data-sv-input="age" type="number" inputmode="numeric" min="18" max="100" value="${esc(a.age)}" placeholder="Ej: 32"><span>años</span></div>${note}`,
        };
      }
      case "health":
        return {
          title: "Tu salud",
          hint: "Estas preguntas no reemplazan una evaluación médica: nos ayudan a cuidarte. Se basan en las recomendaciones de evaluación previa del ACSM.",
          body: `<div class="yn-list">${healthQsFor(a).map((h) => `
            <div class="yn">
              <p>${esc(h.q)}</p>
              <div class="yn-btns" role="radiogroup" aria-label="${esc(h.q)}">
                ${[["si", "Sí"], ["no", "No"], ...(h.na ? [["na", "No aplica"]] : [])].map(([v, l]) =>
                  `<button type="button" role="radio" data-action="sv-yn" data-k="${h.k}" data-v="${v}" aria-checked="${a.health[h.k] === v}">${l}</button>`).join("")}
              </div>
            </div>`).join("")}</div>`,
        };
      case "risk": {
        const list = healthRisks(a).map((k) => `<li>${HEALTH_RISK_TEXT[k]}</li>`).join("");
        return {
          title: "Antes de empezar",
          hint: "Gracias por contarnos. Tu bienestar es lo primero.",
          body: `
            <div class="note warn" style="margin-top:0">
              <b>Te recomendamos hablar con un profesional de la salud antes de comenzar</b>, porque mencionaste:
              <ul>${list}</ul>
              Puede indicarte qué tipo de ejercicio e intensidad son seguros para ti.
            </div>
            <div class="note">💜 Mientras tanto, tu plan será de <b>intensidad suave</b> y podrás ajustarlo cuando quieras.</div>
            <div class="note warn">Si durante el ejercicio sientes dolor en el pecho, mareo fuerte, falta de aire inusual o palpitaciones, <b>detente y busca atención médica</b>.</div>
            <button type="button" class="ack" data-action="sv-ack" role="checkbox" aria-checked="${a.riskAck}">
              <span class="opt-check" aria-hidden="true">${ICON.check}</span>
              <span>Entiendo y tendré en cuenta esta recomendación</span>
            </button>`,
        };
      }
      case "pains":
        return {
          title: "¿Tienes alguna lesión o dolor?",
          hint: "Adaptaremos o evitaremos los ejercicios que carguen esas zonas. Si un ejercicio te causa dolor, detente.",
          body: choiceHtml("pains", true, SURVEY.pains, true),
        };
      case "daily":
        return {
          title: "Tus metas diarias",
          hint: "Para el contador de agua, pasos y sueño de la pantalla Hoy.",
          body: `
            <label class="field"><span>Agua (vasos al día)</span>
              <input class="input" data-sv-input="water" type="number" inputmode="numeric" min="1" max="30" value="${esc(a.water)}"></label>
            <label class="field"><span>Pasos al día</span>
              <input class="input" data-sv-input="steps" type="number" inputmode="numeric" min="100" max="100000" step="100" value="${esc(a.steps)}" placeholder="Ej: 7000">
              <small>Puedes partir con lo que caminas hoy y subir de a poco.</small></label>
            <label class="field"><span>Sueño (horas)</span>
              <input class="input" data-sv-input="sleep" type="number" inputmode="decimal" min="1" max="14" step="0.5" value="${esc(a.sleep)}">
              <small>Para personas adultas se recomiendan 7 horas o más por noche.</small></label>`,
        };
      case "summary": {
        const rows = [
          ["name", "Nombre", esc(a.name)],
          ["sex", "Sexo", labelOf("sex", a.sex)],
          ["goal", "Objetivo", labelOf("goal", a.goal)],
          ["level", "Nivel", labelOf("level", a.level)],
          ["areas", "Áreas", a.areas.map((v) => labelOf("areas", v)).join(", ")],
          ["days", "Días por semana", a.days],
          ["weekdays", "Días de entrenamiento", [...a.weekdays].sort().map((d) => SURVEY.weekdays[d].desc).join(", ")],
          ["minutes", "Minutos por sesión", `${a.minutes} min`],
          ["place", "Lugar", labelOf("place", a.place)],
          ["equipment", "Equipamiento", a.equipment.map((v) => labelOf("equipment", v)).join(", ")],
          ["age", "Edad", `${a.age} años`],
          ["health", "Salud", healthRisks(a).length ? "⚠️ Consultar a un profesional antes de empezar" : "Sin alertas"],
          ["pains", "Lesiones o dolores", a.pains.map((v) => labelOf("pains", v)).join(", ")],
          ["daily", "Metas diarias", `${a.water} vasos · ${fmtNum(a.steps)} pasos · ${String(a.sleep).replace(".", ",")} h de sueño`],
        ];
        return {
          title: ui.survey.mode === "edit" ? "Mis respuestas" : "¡Todo listo!",
          hint: "Revisa tus respuestas. Toca cualquiera para cambiarla.",
          body: `<div class="card summary">${rows.map(([st, l, v]) => `
            <button type="button" class="sum-row" data-action="sv-edit" data-step="${st}">
              <span><small>${l}</small><strong>${v}</strong></span><span class="sum-edit">Cambiar</span>
            </button>`).join("")}</div>`,
          next: ui.survey.mode === "edit" ? "Guardar cambios" : "Guardar y empezar",
        };
      }
    }
    return { title: "", body: "" };
  }

  function viewSurvey() {
    const sv = ui.survey;
    const c = surveyStepContent(sv.step);
    const n = COUNTED_STEPS.indexOf(sv.step);
    const pct = sv.step === "summary" ? 100 : n < 0 ? (sv.step === "risk" ? ((COUNTED_STEPS.indexOf("health") + 1) / COUNTED_STEPS.length) * 100 : 0) : ((n + 1) / COUNTED_STEPS.length) * 100;
    const backAction = sv.step === "intro" ? null : sv.mode === "edit" && sv.step === "summary" ? "sv-close" : "sv-back";
    const showProgress = !["intro", "summary"].includes(sv.step);
    return `
      <section class="survey">
        <div class="survey-top">
          ${backAction ? `<button class="icon-btn" data-action="${backAction}" aria-label="${backAction === "sv-close" ? "Cerrar sin guardar" : "Volver"}">${backAction === "sv-close" ? ICON.close : ICON.back}</button>` : '<span style="width:48px"></span>'}
          ${showProgress ? `<div class="survey-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><span style="width:${pct}%"></span></div>
            <span class="survey-count">${n >= 0 ? `${n + 1}/${COUNTED_STEPS.length}` : ""}</span>` : ""}
        </div>
        <div class="sv-step ${sv.animate ? "sv-anim" : ""}">
          ${c.top || ""}
          <h1 class="screen-title">${c.title}</h1>
          ${c.hint ? `<p class="screen-sub">${c.hint}</p>` : ""}
          <div class="sv-body">${c.body}</div>
        </div>
        <div class="survey-bottom">
          <button class="btn coral block ${sv.step === "intro" ? "pulse" : ""}" data-action="sv-next" ${stepValid(sv.step, sv.a) ? "" : "disabled"}>
            ${c.next || (sv.editing ? "Listo" : "Siguiente")}
          </button>
        </div>
      </section>`;
  }

  function finishSurvey() {
    const a = ui.survey.a;
    const survey = {
      sex: a.sex, goal: a.goal, level: a.level, areas: a.areas, days: a.days, weekdays: [...a.weekdays].sort(), minutes: a.minutes,
      place: a.place, equipment: a.equipment, age: Number(a.age),
      health: Object.fromEntries(healthQsFor(a).map((h) => [h.k, a.health[h.k]])),
      healthRisks: healthRisks(a), pains: a.pains,
      completedAt: (state.profile && state.profile.survey && state.profile.survey.completedAt) || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const first = !state.profile;
    state.profile = {
      ...(state.profile || {}),
      name: String(a.name).trim(),
      goals: { water: Number(a.water), steps: Number(a.steps), sleep: Number(a.sleep), workouts: a.days },
      survey,
    };
    const mode = ui.survey.mode;
    ui.survey = null;
    const changed = !state.plan || state.plan.basedOn !== planKey(survey);
    if (changed) buildPlan();
    if (first) { ui.tab = "hoy"; askPersistentStorage(); }
    window.scrollTo({ top: 0 });
    render(true);
    toast(mode === "edit" ? (changed ? "Respuestas guardadas: tu plan se actualizó" : "Respuestas guardadas") : "¡Listo! Tu plan semanal está listo 💜");
  }

  // Días sugeridos, repartidos en la semana (0 = lunes)
  const WEEKDAY_SUGGEST = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };

  function svGo(step, dir) {
    const a = ui.survey.a;
    if (step === "weekdays" && a.weekdays.length !== a.days) a.weekdays = [...(WEEKDAY_SUGGEST[a.days] || [])];
    ui.survey.step = step;
    ui.survey.dir = dir;
    ui.survey.animate = true; // solo al cambiar de pregunta
    window.scrollTo({ top: 0 });
    render();
  }

  const SURVEY_ACTIONS = {
    "sv-pick": (el) => {
      const a = ui.survey.a;
      const key = el.dataset.key;
      const opt = SURVEY[key].find((o) => String(o.v) === el.dataset.v);
      if (el.dataset.multi === "1") {
        let list = a[key];
        if (list.includes(opt.v)) list = list.filter((x) => x !== opt.v);
        else if (opt.exclusive) list = [opt.v];
        else list = [...list.filter((x) => !SURVEY[key].find((o) => o.v === x && o.exclusive)), opt.v];
        a[key] = list;
      } else {
        a[key] = opt.v;
      }
      render();
    },
    "sv-yn": (el) => {
      ui.survey.a.health[el.dataset.k] = el.dataset.v;
      if (el.dataset.v === "si") ui.survey.a.riskAck = false; // una alerta nueva se vuelve a confirmar
      render();
    },
    "sv-ack": () => { ui.survey.a.riskAck = !ui.survey.a.riskAck; render(); },
    "sv-next": () => {
      const sv = ui.survey;
      if (!stepValid(sv.step, sv.a)) return;
      if (sv.step === "summary") return finishSurvey();
      // Editando desde el resumen: vuelve al resumen (salvo si falta confirmar el aviso de salud)
      if (sv.editing) {
        if (sv.step === "health" && healthRisks(sv.a).length && !sv.a.riskAck) return svGo("risk", 1);
        if (sv.step === "days" && sv.a.weekdays.length !== sv.a.days) return svGo("weekdays", 1);
        // Preguntas nuevas pendientes (para quien ya había respondido la encuesta)
        if (sv.pending && sv.pending.length) { const nx = sv.pending.shift(); sv.editing = nx; return svGo(nx, 1); }
        sv.editing = null;
        return svGo("summary", 1);
      }
      svGo(nextStepOf(sv.step, sv.a), 1);
    },
    "sv-back": () => {
      const sv = ui.survey;
      if (sv.editing) { sv.editing = null; return svGo("summary", -1); }
      svGo(prevStepOf(sv.step, sv.a), -1);
    },
    "sv-edit": (el) => { ui.survey.editing = el.dataset.step; svGo(el.dataset.step, 1); },
    "sv-close": () => { ui.survey = null; render(true); },
  };

  // Campos de texto de la encuesta: guardan al escribir y activan "Siguiente" sin redibujar
  document.addEventListener("input", (e) => {
    const el = e.target.closest("[data-sv-input]");
    if (!el || !ui.survey) return;
    ui.survey.a[el.dataset.svInput] = el.value;
    const btn = app.querySelector('[data-action="sv-next"]');
    if (btn) btn.disabled = !stepValid(ui.survey.step, ui.survey.a);
    if (el.dataset.svInput === "age") {
      // Actualiza el aviso de edad sin perder el foco
      const body = app.querySelector(".sv-body");
      const old = body.querySelector(".note");
      if (old) old.remove();
      const tmp = document.createElement("div");
      tmp.innerHTML = surveyStepContent("age").body;
      const note = tmp.querySelector(".note");
      if (note) body.appendChild(note);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && ui.survey && e.target.matches("[data-sv-input]")) {
      e.preventDefault();
      SURVEY_ACTIONS["sv-next"]();
    }
  });

  function viewHoy() {
    if (ui.sub === "group") return viewGroup();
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
        <h2>${isRestDay() ? "Hoy" : "Rutina del día"}</h2>
        ${r ? `
          <h3>${esc(r.name)}</h3>
          <p class="muted" style="position:relative">${r.exercises.length} ejercicios · ≈ ${routineMinutes(r)} min${doneToday ? " · ✅ hecha hoy" : ""}</p>
          <div class="chips">${[...new Set(r.exercises.filter((e) => !["Calentamiento", "Vuelta a la calma"].includes(e.section)).map((e) => e.name))].map((n) => `<span class="chip">${esc(n)}</span>`).join("")}</div>
          <button class="btn coral pulse block" data-action="start">${ICON.play} ${sessionLive() ? "Continuar rutina" : "Comenzar"}</button>
          <button class="link-btn" data-action="${state.plan ? "go-plan" : "go-routines"}">${state.plan ? "Ver mi plan de la semana" : "Cambiar o editar rutinas"}</button>
        ` : isRestDay() ? restHeroHtml() : `<p class="muted" style="position:relative;margin:8px 0 14px">Aún no tienes rutinas.</p>
             <button class="btn amarillo block" data-action="routine-new">Crear rutina</button>`}
        ${state.plan ? weekStripHtml() : ""}
      </article>

      ${moodCardHtml(1)}

      <article class="card accent" style="--i:2;--acento:var(--celeste)">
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
      ${groupCardHtml()}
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
  // Los ejercicios del plan traen su propio descanso (más largo entre vueltas, corto al calentar)
  const restAfter = (r, e) => (e && Number.isFinite(e.rest) ? e.rest : restOf(r));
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
    const rest = restAfter(r, r.exercises[session.index]);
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
    session.result = { seconds, count: new Set(r.exercises.map((e) => e.libId || e.anim || e.name)).size, name: r.name, routineId: r.id, histIdx: state.history.length - 1, feel: null };
    stopTicker();
    keepAwake(false);
    SOUND.finish();
    saveData();
    groupTrained();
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
    if (ui.sub === "library") return viewLibrary();
    if (ui.sub === "plan") return viewPlan();
    if (ui.sub === "why") return viewWhy();
    if (session && session.phase === "done") return viewDone();

    const s = sessionLive() ? session : null;
    const r = s ? sessionRoutine() : activeRoutine();
    if (!s && isRestDay()) {
      return `
        <header class="screen-head"><div><h1 class="screen-title">Rutina</h1><p class="screen-sub">Hoy toca descanso</p></div></header>
        ${restCardHtml(0)}
        <div class="sheet-actions">
          <button class="btn amarillo" data-action="plan">🗓️ Mi plan</button>
          <button class="btn morado" data-action="library">📚 Biblioteca</button>
        </div>`;
    }
    if (!r || !r.exercises.length) {
      return `
        <header class="screen-head"><div><h1 class="screen-title">Rutina</h1><p class="screen-sub">Aún no tienes una rutina lista</p></div></header>
        <article class="card empty-state" style="--i:0"><div class="emoji">🏋️</div>
          <h2>Crea tu primera rutina</h2><p class="muted" style="margin-bottom:16px">Elige ejercicios por tiempo o por repeticiones.</p>
          <button class="btn coral block" data-action="routine-new">+ Nueva rutina</button>
          ${state.routines.length ? '<button class="btn suave block" data-action="routines" style="margin-top:10px">Mis rutinas</button>' : ""}
        </article>
        <button class="btn morado block" data-action="library">📚 Biblioteca de ejercicios</button>`;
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
      if (resting) second = `<button class="btn suave" data-action="skip-rest">${ICON.next} Saltar</button>`;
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
        <span class="step-label">${resting ? (ex.section && shown.section !== ex.section ? `Descansa · ahora: ${esc(shown.section.toLowerCase())}` : "Descansa · ahora viene") : `${shown.section ? esc(shown.section) + " · " : ""}${idx + 1} de ${r.exercises.length}`}</span>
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
        <p class="how-to"><b>Cómo se hace:</b> ${esc(libOf(shown) ? libOf(shown).tip : "Hazlo a tu ritmo, con movimientos controlados y sin dolor.")}
          ${libOf(shown) ? `<button type="button" class="text-link" data-action="ex-info" data-id="${libOf(shown).id}">Ver ficha completa</button>` : ""}</p>
        ${s && !resting && easierOf(ex) ? `<button type="button" class="easier-btn" data-action="ex-easier">⬇️ Muy difícil: cambiar a ${esc(easierOf(ex).name)}</button>` : ""}
        <div class="timer-controls">${controls}</div>
        <a class="music-btn" href="${esc(state.profile.music || "https://open.spotify.com/")}" target="_blank" rel="noopener">🎵 ${state.profile.music ? "Mi playlist" : "Abrir Spotify"}</a>
      </article>

      <article class="card" style="--i:1">
        <h2>Ejercicios</h2>
        <ol class="ex-list">
          ${r.exercises.map((e, i) => {
            const head = e.section && (i === 0 || r.exercises[i - 1].section !== e.section) ? `<li class="ex-section">${esc(e.section)}</li>` : "";
            const cls = s ? (i < idx || (resting && i === idx) ? "done" : i === idx ? "current" : "") : i === idx ? "current" : "";
            const pick = s ? "" : `data-action="preview" data-i="${i}" role="button" tabindex="0"`;
            return `${head}
            <li class="ex-item ${cls} ${s ? "" : "pickable"}" ${pick}>
              <span class="ex-num">${cls === "done" ? "✓" : i + 1}</span>
              <span class="ex-thumb">${Figure.html(animOf(e), true)}</span>
              <div class="ex-info"><strong>${esc(e.name)}</strong><span>${exerciseDetail(e)}</span></div>
            </li>`;
          }).join("")}
        </ol>
        <p class="muted" style="margin-top:10px">${r.exercises.some((e) => Number.isFinite(e.rest)) ? "Los descansos ya están incluidos." : restOf(r) ? `Descanso de ${restOf(r)} s entre ejercicios.` : "Sin descanso entre ejercicios."}${s ? "" : " Toca un ejercicio para empezar desde ahí."}</p>
      </article>
      ${s ? "" : `<div class="sheet-actions">
        ${state.plan ? '<button class="btn amarillo" data-action="plan">🗓️ Mi plan</button>' : ""}
        <button class="btn morado" data-action="library">📚 Biblioteca</button></div>`}`;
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
        <article class="card stat-tile" style="--i:2"><div class="emoji">💪</div><div class="big-num">${res.count}</div><p>${res.count === 1 ? "ejercicio" : "ejercicios"}</p></article>
      </div>
      ${feedbackHtml(res)}
      <button class="btn coral block" data-action="session-close" data-tab="progreso" style="margin-top:16px">Ver mi progreso</button>
      <button class="btn suave block" data-action="session-close" data-tab="hoy" style="margin-top:10px">Volver a Hoy</button>`;
  }

  /* =========================================================
     Progresión (etapa D)
     Al terminar, la persona cuenta cómo se sintió la sesión y
     el plan se ajusta de a poco (ACSM: progresión gradual):
     · Fácil: +1 repetición o +5 s. En el tope, pasa a la versión más difícil.
     · Adecuada: se mantiene. Tres seguidas en la misma rutina: +1 repetición o +5 s.
     · Difícil: −2 repeticiones o −5 s. En el mínimo, pasa a la versión más fácil.
     Calentamiento y estiramientos no cambian.
     ========================================================= */
  const FEELS = [
    { v: "facil", emoji: "😌", label: "Fácil" },
    { v: "adecuada", emoji: "🙂", label: "Adecuada" },
    { v: "dificil", emoji: "😮‍💨", label: "Difícil" },
  ];

  const adjustable = (e) => {
    if (["Calentamiento", "Vuelta a la calma"].includes(e.section)) return false;
    const lib = libOf(e);
    return !(lib && ["calentamiento", "estiramiento"].includes(lib.cat));
  };
  const keyOf = (e) => e.libId || e.anim || e.name;

  function limitsOf(e) {
    const lib = libOf(e);
    const base = lib && lib.type === e.type ? lib.value : e.value;
    return e.type === "reps"
      ? { min: Math.min(6, base), max: Math.min(25, Math.max(15, base + 5)), up: 1, down: 2 }
      : { min: Math.min(15, base), max: Math.min(90, Math.max(60, base * 2)), up: 5, down: 5 };
  }

  const valTxt = (e, v = e.value) => (e.type === "reps" ? `${v} rep.` : `${v} s`) + (libOf(e) && libOf(e).perSide ? " por lado" : "");

  // Cambia todas las veces que aparece un ejercicio en la rutina (por ejemplo, en cada vuelta)
  function swapIn(r, key, lib, value) {
    r.exercises.forEach((e) => {
      if (keyOf(e) !== key) return;
      Object.assign(e, { name: lib.name, anim: lib.id, libId: lib.id, type: lib.type, value });
    });
  }
  function setValue(r, key, value) { r.exercises.forEach((e) => { if (keyOf(e) === key) e.value = value; }); }

  // Lo aprendido se recuerda aunque el plan se vuelva a armar
  function rememberSwap(from, to) {
    state.progress.swaps[from] = to;
    delete state.progress.swaps[to];
  }

  function adjustRoutine(r, feel, streak) {
    const sv = state.profile && state.profile.survey;
    const changes = [];
    const seen = new Set();
    r.exercises.forEach((e) => {
      const key = keyOf(e);
      if (seen.has(key) || !adjustable(e)) return;
      seen.add(key);
      const lib = libOf(e);
      const lim = limitsOf(e);
      const v = e.value;
      if (feel === "facil" || (feel === "adecuada" && streak)) {
        if (v + lim.up <= lim.max) {
          setValue(r, key, v + lim.up);
          changes.push(`${e.name}: ${valTxt(e, v)} → ${valTxt(e, v + lim.up)}`);
        } else if (feel === "facil" && lib && lib.harder) {
          const h = Exercises.get(lib.harder);
          if (Plan.canUse(h, sv, true)) {
            const nv = h.type === "reps" ? Math.max(6, h.value - 2) : h.value;
            swapIn(r, key, h, nv);
            rememberSwap(lib.id, h.id);
            changes.push(`⬆️ ${lib.name} → ${h.name} (${valTxt({ ...e, type: h.type, libId: h.id }, nv)})`);
          }
        }
      } else if (feel === "dificil") {
        if (v - lim.down >= lim.min) {
          setValue(r, key, v - lim.down);
          changes.push(`${e.name}: ${valTxt(e, v)} → ${valTxt(e, v - lim.down)}`);
        } else if (lib && lib.easier && Plan.canUse(Exercises.get(lib.easier), sv)) {
          const ez = Exercises.get(lib.easier);
          swapIn(r, key, ez, ez.value);
          rememberSwap(lib.id, ez.id);
          changes.push(`⬇️ ${lib.name} → ${ez.name} (${valTxt({ ...e, type: ez.type, libId: ez.id }, ez.value)})`);
        } else if (v > lim.min) {
          setValue(r, key, lim.min);
          changes.push(`${e.name}: ${valTxt(e, v)} → ${valTxt(e, lim.min)}`);
        }
      }
    });
    // Guarda los valores nuevos de cada ejercicio para cuando el plan se rehaga
    r.exercises.forEach((e) => { if (adjustable(e) && e.libId) state.progress.values[e.libId] = e.value; });
    return changes;
  }

  // Aplica lo aprendido a un ejercicio de un plan recién armado
  function applyProgress(e) {
    let id = e.libId;
    for (let i = 0; i < 6 && state.progress.swaps[id]; i++) id = state.progress.swaps[id];
    const lib = Exercises.get(id);
    if (lib && id !== e.libId) Object.assign(e, { name: lib.name, anim: lib.id, libId: lib.id, type: lib.type, value: lib.value });
    const v = state.progress.values[e.libId];
    if (adjustable(e) && Number.isFinite(v)) e.value = v;
    return e;
  }

  function rateSession(feel) {
    const res = session && session.result;
    if (!res) return;
    const r = routineById(res.routineId);
    // Si cambia de opinión, primero se deshace el ajuste anterior
    if (res.undo) undoRating(true);
    if (!r) { res.feel = feel; render(); return; }
    res.undo = { exercises: JSON.parse(JSON.stringify(r.exercises)), progress: JSON.parse(JSON.stringify(state.progress)) };
    const h = state.history[res.histIdx];
    if (h) h.feel = feel;
    // Tres "adecuada" seguidas en esta rutina: un pasito más
    const lastFeels = state.history.filter((x) => x.routineId === r.id && x.feel).slice(-3).map((x) => x.feel);
    const streak = feel === "adecuada" && lastFeels.length === 3 && lastFeels.every((f) => f === "adecuada");
    res.feel = feel;
    res.streak = streak;
    res.changes = adjustRoutine(r, feel, streak);
    render();
  }

  function undoRating(silent) {
    const res = session && session.result;
    if (!res || !res.undo) return;
    const r = routineById(res.routineId);
    if (r) r.exercises = res.undo.exercises;
    state.progress = res.undo.progress;
    const h = state.history[res.histIdx];
    if (h) delete h.feel;
    res.undo = null; res.feel = null; res.changes = null; res.streak = false;
    if (!silent) { render(); toast("Listo: dejamos la rutina como estaba"); }
  }

  function feedbackHtml(res) {
    const buttons = `<div class="feel-opts" role="radiogroup" aria-label="¿Cómo te pareció la sesión?">${FEELS.map((f) =>
      `<button type="button" role="radio" aria-checked="${res.feel === f.v}" data-action="rate" data-v="${f.v}"><span>${f.emoji}</span>${f.label}</button>`).join("")}</div>`;
    let body = "";
    if (res.feel) {
      const ch = res.changes || [];
      const list = ch.length ? `<ul class="changes">${ch.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : "";
      const msg = {
        facil: ch.length ? "¡Bien! La próxima vez subimos un poquito:" : "¡Bien! Ya estás en el tope de esta rutina. Mantenerla también es avanzar 💜",
        adecuada: res.streak && ch.length ? "Llevas 3 sesiones en el punto justo: subimos un poquito." : "¡Perfecto! Ese es el punto justo. Mantenemos tu rutina.",
        dificil: ch.length ? "Gracias por contarnos 💜 Bajamos un poco para que la próxima se sienta mejor:" : "Gracias por contarnos 💜 Ya está en su versión más suave. Puedes tomarte más descanso entre ejercicios.",
      }[res.feel];
      body = `<p class="feel-msg">${msg}</p>${list}
        ${res.feel === "dificil" ? '<p class="muted">Si algo te dolió, detente y, si sigue, consulta a un profesional de salud.</p>' : ""}
        ${ch.length ? '<button type="button" class="text-link" data-action="rate-undo">Deshacer este cambio</button>' : ""}`;
    }
    return `<article class="card feel-card" style="--i:3">
      <h2>¿Cómo te pareció la sesión?</h2>
      <p class="muted" style="margin-bottom:12px">Con tu respuesta ajustamos tu rutina de a poco.</p>
      ${buttons}${body}</article>`;
  }

  // Durante la sesión: cambiar el ejercicio actual por su versión más fácil
  function easierOf(e) {
    const lib = libOf(e);
    const ez = lib && lib.easier && Exercises.get(lib.easier);
    return ez && Plan.canUse(ez, state.profile && state.profile.survey) ? ez : null;
  }

  const PROGRESS_ACTIONS = {
    rate: (el) => rateSession(el.dataset.v),
    "rate-undo": () => undoRating(false),
    "ex-easier": () => {
      if (!sessionLive() || session.phase !== "work") return;
      const r = sessionRoutine();
      const e = r.exercises[session.index];
      const ez = easierOf(e);
      if (!ez) return;
      const from = libOf(e);
      swapIn(r, keyOf(e), ez, ez.value);
      rememberSwap(from.id, ez.id);
      state.progress.values[ez.id] = ez.value;
      beginExercise(session.index, Date.now());
      render();
      toast(`Cambiaste a: ${ez.name}. Queda así para la próxima vez.`);
    },
  };

  /* =========================================================
     Plan semanal (etapa C)
     ========================================================= */
  // Respuestas que cambian el plan: si no cambian, el plan se mantiene
  const planKey = (sv) => JSON.stringify([sv.level, sv.areas, sv.weekdays, sv.minutes, sv.equipment, sv.pains, sv.age >= 65, (sv.healthRisks || []).length > 0]);

  function buildPlan() {
    const sv = state.profile && state.profile.survey;
    if (!sv) return;
    const res = Plan.build(sv);
    // Si hay una rutina del plan en curso, se conserva hasta que termine
    const keep = sessionLive() ? session.routineId : null;
    state.routines = state.routines.filter((r) => !r.plan || r.id === keep);
    const kept = keep && routineById(keep);
    if (kept && kept.plan) { kept.plan = false; kept.name = `${kept.name} (plan anterior)`.slice(0, 40); }
    const byTitle = {};
    const sessions = res.sessions.map((s) => {
      if (!byTitle[s.title]) {
        const routine = {
          id: uid(), name: s.title, description: "Parte de mi plan semanal", rest: REST_SECONDS, plan: true,
          exercises: s.exercises.map((e) => applyProgress({ id: uid(), name: e.name, type: e.type, value: e.value, anim: e.anim, libId: e.libId, section: e.section, rest: e.rest })),
        };
        state.routines.unshift(routine);
        byTitle[s.title] = routine.id;
      }
      return { day: s.day, kind: s.kind, title: s.title, emoji: s.emoji, rounds: s.rounds, routineId: byTitle[s.title] };
    });
    state.plan = { createdAt: new Date().toISOString(), basedOn: planKey(sv), sessions };
    state.dayChoice = null;
    ui.previewIndex = 0;
  }

  const DAY_SHORT = ["L", "M", "X", "J", "V", "S", "D"];

  // Próxima sesión del plan después de hoy
  function nextPlanSession() {
    const t = weekdayIdx();
    for (let k = 1; k <= 7; k++) {
      const ps = planSessionOn((t + k) % 7);
      if (ps) return { ps, when: k === 1 ? "Mañana" : Plan.DAY_NAMES[ps.day] };
    }
    return null;
  }

  function weekStripHtml() {
    const monday = mondayOf(new Date());
    const t = weekdayIdx();
    const doneDates = new Set(state.history.map((h) => h.date));
    return `<div class="week-strip" role="list" aria-label="Tu semana">${DAY_SHORT.map((l, i) => {
      const ps = planSessionOn(i);
      const done = doneDates.has(dateKey(addDays(monday, i)));
      const label = `${Plan.DAY_NAMES[i]}: ${ps ? ps.title : "descanso"}${done ? ", hecho" : ""}`;
      return `<span role="listitem" class="wd ${ps ? "train" : "rest"} ${i === t ? "today" : ""} ${done ? "done" : ""}" aria-label="${label}">
        <b>${l}</b><i>${done ? "✓" : ps ? ps.emoji : "🌙"}</i></span>`;
    }).join("")}</div>`;
  }

  function restMessageHtml() {
    const n = nextPlanSession();
    return `<p class="muted" style="position:relative;margin:4px 0 12px">Descansar también es parte del progreso: así tus músculos se recuperan. Si te dan ganas de moverte, una caminata suave o unos estiramientos suman.</p>
      ${n ? `<p class="next-up" style="position:relative">Próxima sesión: <b>${n.when} · ${esc(n.ps.title)}</b></p>` : ""}`;
  }
  function restHeroHtml() {
    return `<h3>Día de descanso 🌙</h3>${restMessageHtml()}
      <button class="btn amarillo block" data-action="go-plan">Ver mi plan</button>
      <button class="link-btn" data-action="go-routines">Quiero entrenar igual</button>`;
  }
  function restCardHtml(i) {
    return `<article class="card accent" style="--i:${i};--acento:var(--celeste)">
      <h2>Día de descanso 🌙</h2>${restMessageHtml()}
      <button class="btn suave block" data-action="routines">Quiero entrenar igual</button>
    </article>`;
  }

  function planWeekMinutes() {
    return state.plan.sessions.reduce((s, ps) => s + routineMinutes(routineById(ps.routineId)), 0);
  }

  function viewPlan() {
    if (!state.plan) { ui.sub = null; return viewRutina(); }
    const t = weekdayIdx();
    const strength = state.plan.sessions.filter((x) => x.kind !== "suave").length;
    const mins = planWeekMinutes();
    return `
      <header class="screen-head">
        <button class="icon-btn" data-action="sub-close" aria-label="Volver">${ICON.back}</button>
        <div style="flex:1"><h1 class="screen-title">Mi plan semanal</h1><p class="screen-sub">Armado con tus respuestas</p></div>
      </header>
      <article class="card hero" style="--i:0">
        <div class="hero-blob b1"></div><div class="hero-blob b2"></div>
        <h2>Tu semana</h2>
        <h3>${state.plan.sessions.length} ${state.plan.sessions.length === 1 ? "sesión" : "sesiones"} · ≈ ${mins} min</h3>
        <p class="muted" style="position:relative">${strength} con ejercicios de fuerza. Caminar y otras actividades también suman a los 150 minutos semanales que recomienda la OMS.</p>
        ${weekStripHtml()}
      </article>
      <article class="card" style="--i:1">
        <ul class="plan-days">
          ${Plan.DAY_NAMES.map((name, i) => {
            const ps = planSessionOn(i);
            const r = ps && routineById(ps.routineId);
            return ps && r ? `
              <li><button type="button" class="plan-day ${i === t ? "today" : ""}" data-action="plan-day" data-day="${i}">
                <span class="pd-emoji">${ps.emoji}</span>
                <span class="pd-info"><small>${name}${i === t ? " · hoy" : ""}</small><strong>${esc(r.name)}</strong>
                  <span>≈ ${routineMinutes(r)} min${ps.rounds > 1 ? ` · ${ps.rounds} vueltas` : ""}</span></span>
                <span class="pd-go" aria-hidden="true">›</span>
              </button></li>`
            : `<li><div class="plan-day rest ${i === t ? "today" : ""}"><span class="pd-emoji">🌙</span>
                <span class="pd-info"><small>${name}${i === t ? " · hoy" : ""}</small><strong>Descanso</strong></span></div></li>`;
          }).join("")}
        </ul>
      </article>
      <button class="btn coral block" data-action="why">💡 ¿Por qué este plan?</button>
      <div class="sheet-actions" style="margin:10px 0 6px">
        <button class="btn suave" data-action="edit-survey">✏️ Mis respuestas</button>
        <button class="btn suave" data-action="plan-rebuild">🔄 Rehacer plan</button>
      </div>
      <p class="muted small-print">Si cambias tus respuestas (días, minutos, nivel, equipamiento o molestias), el plan se vuelve a armar.</p>`;
  }

  function sheetPlanDay(day) {
    const ps = planSessionOn(day);
    const r = ps && routineById(ps.routineId);
    if (!r) return;
    let last = null;
    const rows = r.exercises.map((e) => {
      const head = e.section !== last ? `<li class="ex-section">${esc(e.section || "Ejercicios")}</li>` : "";
      last = e.section;
      return `${head}<li class="ex-item"><span class="ex-thumb">${Figure.html(animOf(e), true)}</span>
        <div class="ex-info"><strong>${esc(e.name)}</strong><span>${exerciseDetail(e)}</span></div></li>`;
    }).join("");
    const isToday = activeRoutine() && activeRoutine().id === r.id;
    openSheet(`
      <h2>${ps.emoji} ${esc(r.name)}</h2>
      <p class="muted" style="margin:-8px 0 12px">${Plan.DAY_NAMES[day]} · ≈ ${routineMinutes(r)} min</p>
      <ol class="ex-list">${rows}</ol>
      <div class="sheet-actions" style="margin-top:16px">
        ${isToday ? '<button type="button" class="btn suave" data-action="close-sheet">Cerrar</button>'
          : `<button type="button" class="btn coral" data-action="routine-use" data-id="${r.id}">Hacerla hoy</button>`}
        <button type="button" class="btn suave" data-action="plan-edit" data-id="${r.id}">${ICON.pencil} Editar</button>
      </div>`);
    Figure.start($("#sheet"));
  }

  const SOURCES = [
    ["OMS (2020): guías de actividad física", "https://www.who.int/news/item/25-11-2020-every-move-counts-towards-better-health-says-who"],
    ["OMS (2020): artículo científico de las guías", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7719906/"],
    ["ACSM (2009): progresión en el entrenamiento de fuerza", "https://pubmed.ncbi.nlm.nih.gov/19204579/"],
    ["ACSM (2026): actualización sobre entrenamiento de fuerza", "https://acsm.org/wp-content/uploads/2026/03/Pronouncement-ppt-deck_resistance-training-ps.pdf"],
    ["ACSM: evaluación antes de empezar a ejercitarse", "https://www.acsm.org/blog-detail/acsm-certified-blog/2018/02/01/exercise-preparticipation-screening-removing-barriers-initiating-exercise"],
    ["Estudio (2023): ¿se puede bajar grasa en una sola zona?", "https://pmc.ncbi.nlm.nih.gov/articles/PMC10680576/"],
  ];

  function viewWhy() {
    const sv = state.profile.survey;
    const sessions = state.plan.sessions;
    const days = sessions.map((x) => Plan.DAY_NAMES[x.day].toLowerCase());
    const listTxt = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} y ${a[a.length - 1]}` : a[0] || "");
    const lv = { principiante: 1, intermedio: 2, avanzado: 3 }[sv.level] || 1;
    const maxR = { 1: 2, 2: 3, 3: 4 }[lv];
    const split = sessions.some((x) => x.kind === "inferior" || x.kind === "superior");
    const suave = sessions.some((x) => x.kind === "suave");
    const equip = (sv.equipment || []).filter((q) => q !== "nada").map((q) => Exercises.EQUIP[q].replace(/^\S+\s/, "").toLowerCase());
    const pains = (sv.pains || []).filter((p) => p !== "ninguna").map((p) => SURVEY.pains.find((o) => o.v === p).label.toLowerCase());
    const areas = (sv.areas || []).filter((a) => a !== "completo").map((a) => SURVEY.areas.find((o) => o.v === a).label.toLowerCase());
    const noJumps = lv === 1 || sv.age >= 65 || (sv.healthRisks || []).length || (sv.pains || []).some((p) => ["rodillas", "tobillos", "caderas"].includes(p));
    const spot = ["bajar_peso", "tonificar"].includes(sv.goal) || (sv.areas || []).includes("abdomen");
    const block = (i, emoji, title, body) => `<article class="card why" style="--i:${i}"><h2>${emoji} ${title}</h2>${body}</article>`;
    let i = 0;
    return `
      <header class="screen-head">
        <button class="icon-btn" data-action="plan" aria-label="Volver al plan">${ICON.back}</button>
        <div style="flex:1"><h1 class="screen-title">¿Por qué este plan?</h1><p class="screen-sub">Lo armamos con tus respuestas y con guías de salud</p></div>
      </header>
      ${block(i++, "📅", "Tus días", `<p>Entrenas ${sessions.length} ${sessions.length === 1 ? "día" : "días"} a la semana: ${listTxt(days)}. La <b>OMS</b> recomienda ejercicios de fuerza al menos <b>2 días por semana</b>${sessions.length < 2 ? ". Con un día ya sumas; cuando quieras, agregar otro te acerca a esa recomendación" : ""}.</p>`)}
      ${block(i++, "🧩", "Cómo es cada sesión", `<ul>
        <li><b>Calentamiento</b> (2 a 3 min): prepara el cuerpo y las articulaciones.</li>
        <li><b>Circuito</b>: ejercicios que usan varias articulaciones a la vez, como recomienda el <b>ACSM</b>. Se repite en vueltas.</li>
        <li><b>Vuelta a la calma</b>: estiramientos suaves para terminar con calma.</li></ul>`)}
      ${block(i++, "🔁", "Repeticiones y vueltas", `<p>Por tu nivel (${esc(SURVEY.level.find((o) => o.v === sv.level).label.toLowerCase())}) usamos entre <b>8 y 15 repeticiones</b> o 20 a 60 segundos por ejercicio, y hasta <b>${maxR} vueltas</b>, según los ${sv.minutes} minutos que elegiste. El ACSM recomienda empezar con 8 a 12 repeticiones e ir subiendo de a poco.</p>`)}
      ${block(i++, "😴", "Descanso y recuperación", `<p>Un mismo grupo muscular necesita unas <b>48 horas</b> para recuperarse (ACSM).
        ${split ? " Como entrenas días seguidos, el plan alterna entre <b>piernas, glúteos y abdomen</b> y <b>pecho, espalda y brazos</b>." : " Por eso entre tus sesiones de cuerpo completo hay al menos un día libre."}
        ${suave ? " También incluye <b>sesiones suaves</b> de movilidad y equilibrio para que tu cuerpo descanse sin dejar de moverse." : ""}</p>
        <p>Entre ejercicios hay descansos cortos, y uno más largo al terminar cada vuelta.</p>`)}
      ${block(i++, "🏠", "Tus ejercicios", `<ul>
        <li>${equip.length ? `Usamos lo que tienes: ${listTxt(equip)}.` : "Todo se hace solo con tu cuerpo."}</li>
        ${noJumps ? "<li>Sin saltos, para cuidar tus articulaciones.</li>" : ""}
        ${pains.length ? `<li>Como nos contaste molestias en ${listTxt(pains)}, elegimos versiones más suaves cuando existen. La ficha de cada ejercicio te avisa. Si algo duele, detente.</li>` : ""}
        ${areas.length ? `<li>Sumamos ejercicios para las zonas que elegiste: ${listTxt(areas)}.</li>` : ""}
        ${sv.age >= 65 ? "<li>Desde los 65 años la OMS recomienda sumar <b>equilibrio</b>: lo incluimos en cada sesión.</li>" : ""}
      </ul>`)}
      ${block(i++, "📈", "Cómo avanza tu plan", `<p>Al terminar cada sesión te preguntamos si fue <b>fácil, adecuada o difícil</b>, y ajustamos de a poco, como recomienda el ACSM:</p><ul>
        <li><b>Fácil:</b> una repetición más o 5 segundos más. Cuando llegas al tope, pasas a la versión más difícil.</li>
        <li><b>Adecuada:</b> se mantiene. Después de 3 sesiones así, subimos un poquito.</li>
        <li><b>Difícil:</b> bajamos un poco o pasamos a la versión más fácil.</li></ul>
        <p>Durante la sesión también puedes cambiar un ejercicio por su versión más fácil.</p>`)}
      ${spot ? block(i++, "🎯", "Sobre bajar en una sola zona", `<p>El cuerpo no pierde grasa solo en la zona que se ejercita: la usa de forma general. Los estudios muestran que entrenar solo el abdomen, por ejemplo, no cambia mucho esa zona por sí solo. Por eso el plan trabaja <b>todo el cuerpo</b> y te invita a moverte durante la semana.</p>`) : ""}
      ${(sv.healthRisks || []).length ? block(i++, "🩺", "Tu salud primero", `<p>Respondiste "Sí" en alguna pregunta de salud. Te recomendamos conversar con un profesional de salud antes de subir la intensidad. El plan empieza de forma suave.</p>`) : ""}
      <article class="card why" style="--i:${i++}">
        <h2>📚 Fuentes</h2>
        <ul class="sources">${SOURCES.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${t}</a></li>`).join("")}</ul>
        <p class="muted" style="margin-top:12px">Mi Ritmo es una guía general y no reemplaza la opinión de un profesional de salud. No prometemos resultados: cada cuerpo avanza a su propio ritmo 💜</p>
      </article>`;
  }

  const PLAN_ACTIONS = {
    plan: () => {
      if (sessionLive()) return toast("Termina o detén la rutina para ver tu plan");
      ui.sub = "plan";
      window.scrollTo({ top: 0 });
      render(true);
    },
    why: () => { ui.sub = "why"; window.scrollTo({ top: 0 }); render(true); },
    "plan-day": (el) => sheetPlanDay(Number(el.dataset.day)),
    "plan-edit": (el) => { closeSheet(); openEditor(routineById(el.dataset.id)); },
    "plan-rebuild": () => {
      if (!confirm("¿Volver a armar tu plan? Si editaste rutinas del plan, esos cambios se reemplazan. Tus otras rutinas y tu progreso se mantienen.")) return;
      buildPlan();
      render(true);
      toast("Tu plan se volvió a armar");
    },
  };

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
        const active = activeRoutine() && r.id === activeRoutine().id;
        return `
        <article class="card ${active ? "accent" : ""}" style="--i:${i};--acento:var(--coral)">
          ${active ? '<span class="badge">⭐ Rutina de hoy</span>' : ""}${r.plan ? '<span class="badge plan">🗓️ De mi plan</span>' : ""}
          <h2>${esc(r.name)}</h2>
          <p class="muted">${r.exercises.length} ejercicios · ≈ ${routineMinutes(r)} min</p>
          <div class="sheet-actions" style="margin-top:14px">
            ${active ? "" : `<button class="btn amarillo small" data-action="routine-use" data-id="${r.id}">Usar hoy</button>`}
            <button class="btn suave small" data-action="routine-edit" data-id="${r.id}">${ICON.pencil} Editar</button>
          </div>
        </article>`;
      }).join("") || '<article class="card empty-state"><div class="emoji">📋</div><p class="muted">No tienes rutinas todavía.</p></article>'}
      <button class="btn morado block" data-action="routine-new" style="margin-top:4px">+ Nueva rutina</button>
      <button class="btn suave block" data-action="library" style="margin-top:10px">📚 Biblioteca de ejercicios</button>`;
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

      <div class="sheet-actions" style="margin:0 0 16px">
        <button class="btn morado" data-action="ex-add">📚 Agregar de la biblioteca</button>
        <button class="btn suave" data-action="ex-add-custom">✏️ Uno propio</button>
      </div>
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
      state.dayChoice = { date: dateKey(), routineId: el.dataset.id };
      closeSheet();
      ui.previewIndex = 0;
      render();
      toast("Listo: esta es tu rutina de hoy");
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
    "ex-add": () => openLibrary(true),
    "ex-add-custom": () => {
      ui.draft.exercises.push({ id: uid(), name: "", type: "reps", value: 10, anim: "" });
      render();
      const inputs = app.querySelectorAll('[data-bind="ex.name"]');
      const last = inputs[inputs.length - 1];
      // Solo se acerca al campo nuevo: el teclado se abre cuando la persona toca donde quiere escribir
      if (last) last.scrollIntoView({ block: "center", behavior: "smooth" });
    },
  };

  /* =========================================================
     Biblioteca de ejercicios
     ========================================================= */
  const LEVELS = { 1: "🌱 Principiante", 2: "🌿 Intermedio", 3: "🌳 Avanzado" };
  const plain = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  function openLibrary(pick) {
    ui.libFrom = ui.sub;          // a dónde volver
    ui.libPick = !!pick;          // true = elegir para agregar a la rutina
    ui.libCat = ui.libCat || "todos";
    ui.sub = "library";
    window.scrollTo({ top: 0 });
    render(true);
  }
  function closeLibrary() {
    ui.sub = ui.libPick ? "editor" : ui.libFrom || null;
    ui.libPick = false;
    window.scrollTo({ top: 0 });
    render(true);
  }

  // Molestias que la persona marcó en la encuesta y que piden cuidado en este ejercicio
  function careFor(lib) {
    const pains = (state.profile && state.profile.survey && state.profile.survey.pains) || [];
    return lib.care.filter((c) => pains.includes(c)).map((c) => SURVEY.pains.find((o) => o.v === c).label.toLowerCase());
  }

  function libMeta(lib) {
    const val = lib.type === "time" ? `${lib.value} s` : `${lib.value} rep.`;
    return [LEVELS[lib.level].split(" ")[1], val + (lib.perSide ? " por lado" : ""), ...lib.equip.map((q) => Exercises.EQUIP[q].split(" ")[0])].join(" · ");
  }

  function viewLibrary() {
    const cat = ui.libCat;
    const cats = [{ v: "todos", emoji: "✨", label: "Todos" }, ...Exercises.CATS];
    const list = Exercises.LIST.filter((e) => cat === "todos" || e.cat === cat);
    return `
      <header class="screen-head">
        <button class="icon-btn" data-action="lib-close" aria-label="Volver">${ICON.back}</button>
        <div style="flex:1"><h1 class="screen-title">${ui.libPick ? "Agregar ejercicio" : "Biblioteca"}</h1>
          <p class="screen-sub">${ui.libPick ? "Toca + para sumarlo a tu rutina" : `${Exercises.LIST.length} ejercicios para hacer en casa`}</p></div>
      </header>
      <input class="input lib-search" type="search" data-lib-search placeholder="🔎 Buscar ejercicio" aria-label="Buscar ejercicio" autocomplete="off">
      <div class="filters" role="group" aria-label="Categorías">
        ${cats.map((c) => `<button type="button" class="filter-chip" data-action="lib-cat" data-v="${c.v}" aria-pressed="${c.v === cat}">${c.emoji} ${c.label}</button>`).join("")}
      </div>
      <article class="card" style="--i:0">
        <ul class="ex-list lib-list">
          ${list.map((e) => `
            <li class="ex-item lib-item" data-search="${esc(plain(e.name + " " + e.cat))}">
              <button type="button" class="lib-open" data-action="ex-info" data-id="${e.id}">
                <span class="ex-thumb">${Figure.html(e.id, true)}</span>
                <span class="ex-info"><strong>${esc(e.name)}</strong><span>${libMeta(e)}</span></span>
              </button>
              ${ui.libPick ? `<button type="button" class="btn coral round small" data-action="lib-add" data-id="${e.id}" aria-label="Agregar ${esc(e.name)}">+</button>` : ""}
            </li>`).join("")}
        </ul>
        <p class="muted lib-empty" hidden>No encontramos ese ejercicio. Prueba con otra palabra.</p>
      </article>
      <p class="muted small-print">Ejercicios clásicos con el peso del cuerpo, basados en las guías de la OMS y del ACSM. Si algo duele, detente y prueba la versión más fácil.</p>`;
  }

  function sheetExercise(id) {
    const lib = Exercises.get(id);
    if (!lib) return;
    const cat = Exercises.CATS.find((c) => c.v === lib.cat);
    const care = careFor(lib);
    const link = (k, label) => lib[k] ? `<button type="button" class="btn suave small" data-action="ex-info" data-id="${lib[k]}">${label}: ${esc(Exercises.get(lib[k]).name)}</button>` : "";
    openSheet(`
      <h2>${esc(lib.name)}</h2>
      <div class="ex-tags">
        <span>${cat.emoji} ${cat.label}</span><span>${LEVELS[lib.level]}</span>
        ${lib.equip.map((q) => `<span>${Exercises.EQUIP[q]}</span>`).join("")}
        ${lib.perSide ? "<span>↔️ Con cada lado</span>" : ""}${lib.impact ? "<span>⚡ Con saltos</span>" : ""}
      </div>
      <div class="figure-stage ficha">${Figure.html(lib.id, false)}</div>
      ${care.length ? `<div class="note warn">💜 Nos contaste que tienes molestias en: ${care.join(", ")}. Hazlo suave y sin dolor. Si molesta, para y prueba la versión más fácil.</div>` : ""}
      <h3 class="ficha-h">Cómo se hace</h3>
      <ol class="ficha-steps">${lib.steps.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
      <h3 class="ficha-h">Errores comunes</h3>
      <ul class="ficha-errors">${lib.errors.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      ${lib.easier || lib.harder ? `<h3 class="ficha-h">Cambiar la dificultad</h3><div class="ficha-links">${link("easier", "⬇️ Más fácil")}${link("harder", "⬆️ Más difícil")}</div>` : ""}
      <div class="sheet-actions" style="margin-top:18px">
        ${ui.libPick && ui.sub === "library" ? `<button type="button" class="btn coral" data-action="lib-add" data-id="${lib.id}">+ Agregar a la rutina</button>` : ""}
        <button type="button" class="btn suave" data-action="close-sheet">Cerrar</button>
      </div>`);
    const sheet = $("#sheet");
    sheet.scrollTop = 0;
    Figure.start(sheet);
  }

  const LIBRARY_ACTIONS = {
    library: () => {
      if (sessionLive()) return toast("Termina o detén la rutina para ver la biblioteca");
      openLibrary(false);
    },
    "lib-close": closeLibrary,
    "lib-cat": (el) => { ui.libCat = el.dataset.v; render(); },
    "ex-info": (el) => sheetExercise(el.dataset.id),
    "lib-add": (el) => {
      const lib = Exercises.get(el.dataset.id);
      if (!lib || !ui.draft) return;
      ui.draft.exercises.push({ id: uid(), name: lib.name, type: lib.type, value: lib.value, anim: lib.id, libId: lib.id });
      closeSheet();
      closeLibrary();
      toast(`Agregaste: ${lib.name}`);
      const cards = app.querySelectorAll(".ex-edit");
      const last = cards[cards.length - 1];
      if (last) last.scrollIntoView({ block: "center" });
    },
  };

  // Buscar en la biblioteca sin redibujar la pantalla (así no se cierra el teclado)
  document.addEventListener("input", (e) => {
    if (!e.target.matches("[data-lib-search]")) return;
    const q = plain(e.target.value.trim());
    let shown = 0;
    app.querySelectorAll(".lib-item").forEach((li) => {
      const ok = !q || li.dataset.search.includes(q);
      li.hidden = !ok;
      if (ok) shown++;
    });
    app.querySelector(".lib-empty").hidden = shown > 0;
  });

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
    // Semanas seguidas con al menos una sesión (los días de descanso no cortan nada).
    // Cuenta hasta esta semana, o hasta la anterior si esta aún no tiene sesiones.
    const weeksWith = new Set(hist.map((h) => dateKey(mondayOf(new Date(h.date + "T12:00:00")))));
    let streak = 0;
    let cursor = new Date(mon);
    if (!weeksWith.has(dateKey(cursor))) cursor = addDays(cursor, -7);
    while (weeksWith.has(dateKey(cursor))) { streak++; cursor = addDays(cursor, -7); }
    return { week, trainedDays, totalRoutines: hist.length, streak, weekMinutes: week.reduce((s, d) => s + d.minutes, 0) };
  }

  /* =========================================================
     Bienestar (etapa E): ánimo, logros y peso opcional
     Lenguaje positivo, sin culpa ni comparaciones.
     ========================================================= */
  const MOODS = [
    { v: 1, emoji: "😞", label: "Difícil" },
    { v: 2, emoji: "😕", label: "Bajo" },
    { v: 3, emoji: "😐", label: "Normal" },
    { v: 4, emoji: "🙂", label: "Bien" },
    { v: 5, emoji: "😄", label: "Muy bien" },
  ];
  const MOOD_MSG = {
    1: "Está bien tener días así 💜 Sé amable contigo. Moverte un poco, tomar aire o conversar con alguien de confianza puede ayudar. Si te sientes así seguido, busca apoyo de un profesional de salud.",
    2: "Gracias por contarlo 💜 Hoy puedes ir más suave: una caminata corta o unos estiramientos también suman.",
    3: "Un día tranquilo también vale. Haz lo que te haga bien hoy.",
    4: "¡Qué bueno! Aprovecha esa energía a tu ritmo.",
    5: "¡Qué alegría! Disfruta este día 🌟",
  };

  function moodCardHtml(i) {
    const m = today().mood;
    return `<article class="card accent" style="--i:${i};--acento:var(--rosado)">
      <h2>¿Cómo te sientes hoy?</h2>
      <p class="muted" style="margin-bottom:12px">Opcional. Solo tú lo ves.</p>
      <div class="mood-opts" role="radiogroup" aria-label="Tu ánimo de hoy">${MOODS.map((o) =>
        `<button type="button" role="radio" aria-checked="${m === o.v}" data-action="mood" data-v="${o.v}"><span>${o.emoji}</span>${o.label}</button>`).join("")}</div>
      ${m ? `<p class="mood-msg">${MOOD_MSG[m]}</p>` : ""}
      <button class="btn suave block" data-action="win-add" style="margin-top:12px">✨ Anotar un logro de hoy</button>
    </article>`;
  }

  /* ----- Logros por constancia (se calculan con tu historial) ----- */
  function weeksSummary() {
    const byWeek = {};
    state.history.forEach((h) => {
      const k = dateKey(mondayOf(new Date(h.date + "T12:00:00")));
      const w = byWeek[k] || (byWeek[k] = { days: new Set(), seconds: 0 });
      w.days.add(h.date);
      w.seconds += h.seconds || 0;
    });
    return byWeek;
  }
  function weeksInARow(byWeek) {
    const keys = Object.keys(byWeek).sort();
    let best = 0, run = 0, prev = null;
    keys.forEach((k) => {
      const d = new Date(k + "T12:00:00");
      run = prev && dateKey(addDays(prev, 7)) === k ? run + 1 : 1;
      best = Math.max(best, run);
      prev = d;
    });
    return best;
  }
  function daysWith(fn) { return Object.values(state.days).filter(fn).length; }

  function badgeList() {
    const n = state.history.length;
    const weeks = Object.values(weeksSummary());
    const goal = (state.profile && state.profile.goals.workouts) || 3;
    const rated = state.history.filter((h) => h.feel).length;
    const water = (state.profile && state.profile.goals.water) || 8;
    return [
      { id: "s1", emoji: "🌱", name: "Primer paso", desc: "Completaste tu primera sesión.", ok: n >= 1 },
      { id: "s3", emoji: "🔁", name: "Tomando ritmo", desc: "3 sesiones completadas.", ok: n >= 3 },
      { id: "s10", emoji: "💪", name: "Constancia", desc: "10 sesiones completadas.", ok: n >= 10 },
      { id: "s25", emoji: "🏅", name: "Hábito en marcha", desc: "25 sesiones completadas.", ok: n >= 25 },
      { id: "s50", emoji: "🏆", name: "Gran camino", desc: "50 sesiones completadas.", ok: n >= 50 },
      { id: "w2", emoji: "🫀", name: "Fuerza 2 días", desc: "2 días de ejercicio en una semana, como recomienda la OMS.", ok: weeks.some((w) => w.days.size >= 2) },
      { id: "wgoal", emoji: "📅", name: "Semana completa", desc: "Cumpliste tu meta de días en una semana.", ok: weeks.some((w) => w.days.size >= goal) },
      { id: "m150", emoji: "⏱️", name: "150 minutos", desc: "150 minutos de ejercicio en una semana (OMS).", ok: weeks.some((w) => w.seconds >= 150 * 60) },
      { id: "r4", emoji: "🔥", name: "Un mes de ritmo", desc: "4 semanas seguidas moviéndote.", ok: weeksInARow(weeksSummary()) >= 4 },
      { id: "feel5", emoji: "👂", name: "Te escuchas", desc: "Contaste cómo te sentiste en 5 sesiones.", ok: rated >= 5 },
      { id: "mood7", emoji: "🌈", name: "En sintonía contigo", desc: "Anotaste tu ánimo 7 días.", ok: daysWith((d) => d.mood) >= 7 },
      { id: "water7", emoji: "💧", name: "Agua al día", desc: "7 días con tu meta de agua.", ok: daysWith((d) => d.water >= water) >= 7 },
      { id: "win1", emoji: "✨", name: "Celebras tus logros", desc: "Anotaste tu primer logro personal.", ok: state.wins.length >= 1 },
    ];
  }

  // Avisa una sola vez cuando se gana un logro nuevo
  function checkBadges() {
    if (!state.profile) return;
    const earned = badgeList().filter((b) => b.ok);
    if (!state.badges) { state.badges = Object.fromEntries(earned.map((b) => [b.id, dateKey()])); return; }
    const fresh = earned.filter((b) => !state.badges[b.id]);
    fresh.forEach((b) => (state.badges[b.id] = dateKey()));
    if (fresh.length) setTimeout(() => toast(`${fresh[0].emoji} ¡Nuevo logro: ${fresh[0].name}!`), 700);
  }

  function achievementsHtml(i) {
    const list = badgeList();
    const got = list.filter((b) => b.ok);
    const next = list.find((b) => !b.ok);
    const wins = [...state.wins].reverse();
    return `<article class="card" style="--i:${i}">
      <div class="card-row"><h2>Mis logros</h2><span class="muted"><b>${got.length}</b> de ${list.length}</span></div>
      <div class="badges">${list.map((b) => `<div class="badge-item ${b.ok ? "ok" : ""}" title="${esc(b.desc)}">
        <span class="b-emoji">${b.ok ? b.emoji : "🔒"}</span><span class="b-name">${esc(b.name)}</span></div>`).join("")}</div>
      ${next ? `<p class="muted" style="margin-top:12px">Próximo: <b>${next.emoji} ${esc(next.name)}</b> · ${esc(next.desc)}</p>` : '<p class="muted" style="margin-top:12px">¡Tienes todos los logros! 🎉</p>'}
      <h3 class="ficha-h">Mis logros personales</h3>
      ${wins.length ? `<ul class="wins">${wins.slice(0, ui.allWins ? 999 : 5).map((w) => `<li>
          <span class="w-date">${esc(fmtDateShort(w.date))}</span><span class="w-text">${esc(w.text)}</span>
          <button type="button" class="w-del" data-action="win-del" data-id="${w.id}" aria-label="Borrar logro">✕</button></li>`).join("")}</ul>
        ${wins.length > 5 && !ui.allWins ? '<button type="button" class="text-link" data-action="wins-all">Ver todos</button>' : ""}`
        : '<p class="muted">Anota lo que te haga sentir orgullo: subir una escalera con más energía, dormir mejor, animarte a empezar…</p>'}
      <button class="btn suave block" data-action="win-add" style="margin-top:12px">+ Anotar un logro</button>
    </article>`;
  }
  const fmtDateShort = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("es-CL", { day: "numeric", month: "short" }); };

  function moodWeekHtml(i) {
    const mon = mondayOf(new Date());
    const days = Array.from({ length: 7 }, (_, k) => { const key = dateKey(addDays(mon, k)); return { key, m: state.days[key] && state.days[key].mood }; });
    if (!days.some((d) => d.m)) return "";
    return `<article class="card" style="--i:${i}">
      <h2>Tu ánimo esta semana</h2>
      <div class="mood-week">${days.map((d, k) => {
        const o = MOODS.find((x) => x.v === d.m);
        return `<span aria-label="${Plan.DAY_NAMES[k]}: ${o ? o.label : "sin registro"}"><i>${o ? o.emoji : "·"}</i><b>${DAY_SHORT[k]}</b></span>`;
      }).join("")}</div>
      <p class="muted" style="margin-top:10px">Mira cómo te sientes los días que te mueves: muchas personas notan más energía y mejor ánimo.</p>
    </article>`;
  }

  /* ----- Peso e IMC (opcional) ----- */
  const BMI_CATS = [
    { max: 18.5, label: "bajo peso" },
    { max: 25, label: "rango saludable" },
    { max: 30, label: "sobrepeso" },
    { max: Infinity, label: "obesidad" },
  ];
  const bmiOf = (kg, cm) => kg / Math.pow(cm / 100, 2);
  const bmiCat = (b) => BMI_CATS.find((c) => b < c.max).label;
  const healthyRange = (cm) => { const h2 = Math.pow(cm / 100, 2); return [Math.ceil(18.5 * h2 * 2) / 2, Math.floor(24.9 * h2 * 2) / 2]; };
  const kgTxt = (n) => `${String(Math.round(n * 10) / 10).replace(".", ",")} kg`;
  const lastWeight = () => state.weight && state.weight.entries.length ? state.weight.entries[state.weight.entries.length - 1] : null;

  function weightHtml(i) {
    const w = state.weight;
    if (w && w.hidden) return "";
    if (!w || !w.entries.length) {
      return `<article class="card" style="--i:${i}">
        <h2>⚖️ Peso e IMC <small class="muted">(opcional)</small></h2>
        <p class="muted" style="margin-bottom:12px">Si quieres, registra tu peso y una meta para ver tu IMC y tu avance. Es totalmente opcional y solo queda en tu celular.</p>
        <button class="btn suave block" data-action="weight-setup">Configurar</button>
      </article>`;
    }
    const cur = lastWeight();
    const start = w.entries[0];
    const bmi = bmiOf(cur.kg, w.height);
    const [lo, hi] = healthyRange(w.height);
    const diff = cur.kg - start.kg;
    let goalHtml = "";
    if (w.target) {
      const total = start.kg - w.target;
      const pct = total === 0 ? 100 : clampPct(((start.kg - cur.kg) / total) * 100);
      const left = Math.abs(cur.kg - w.target);
      goalHtml = `<div class="w-goal"><span>Inicio <b>${kgTxt(start.kg)}</b></span><span>Meta <b>${kgTxt(w.target)}</b></span></div>
        <div class="bar"><span style="--w:${pct}%"></span></div>
        <p class="muted">${left < 0.5 ? "🎉 ¡Llegaste a tu meta! Ahora el foco es mantenerte con energía." : `Para tu meta: ${kgTxt(left)} · vas a tu ritmo`}</p>`;
    }
    const recent = [...w.entries].slice(-4).reverse();
    return `<article class="card" style="--i:${i}">
      <div class="card-row"><h2>⚖️ Peso e IMC</h2><button class="icon-btn small" data-action="weight-setup" aria-label="Editar peso y meta">${ICON.pencil}</button></div>
      <div class="w-stats">
        <div><small>Peso actual</small><b>${kgTxt(cur.kg)}</b></div>
        <div><small>IMC</small><b>${String(Math.round(bmi * 10) / 10).replace(".", ",")}</b></div>
      </div>
      <p class="muted">Según la OMS, tu IMC está en el <b>${bmiCat(bmi)}</b>. Para tu estatura, el rango saludable es de ${kgTxt(lo)} a ${kgTxt(hi)}.</p>
      ${w.entries.length > 1 ? `<p class="muted">Cambio desde el inicio: <b>${diff > 0 ? "+" : diff < 0 ? "−" : ""}${kgTxt(Math.abs(diff))}</b></p>` : ""}
      ${goalHtml}
      <button class="btn coral block" data-action="weight-log" style="margin-top:14px">Anotar peso de hoy</button>
      <ul class="w-list">${recent.map((e) => `<li><span>${esc(fmtDateShort(e.date))}</span><b>${kgTxt(e.kg)}</b></li>`).join("")}</ul>
      <p class="muted small-print" style="margin:8px 0 0">El peso cambia de un día a otro por el agua y otros factores: mira la tendencia, no un día suelto. El IMC es una referencia general y no distingue músculo de grasa. Para un plan de alimentación, consulta a un profesional; Mi Ritmo no recomienda dietas.</p>
    </article>`;
  }

  function sheetWeightSetup() {
    const w = state.weight || { height: null, target: null, entries: [] };
    const cur = lastWeight();
    openSheet(`
      <h2>Peso e IMC</h2>
      <form autocomplete="off" id="weightForm">
        <label class="field"><span>Estatura</span>
          <div class="input-unit"><input class="input" name="height" type="number" inputmode="numeric" min="120" max="230" step="1" required value="${w.height ?? ""}" placeholder="Ej: 162"><span>cm</span></div></label>
        <label class="field"><span>Peso actual</span>
          <div class="input-unit"><input class="input" name="kg" type="number" inputmode="decimal" min="30" max="300" step="0.1" required value="${cur ? cur.kg : ""}" placeholder="Ej: 64,5"><span>kg</span></div></label>
        <label class="field"><span>Peso meta <small style="display:inline">(opcional)</small></span>
          <div class="input-unit"><input class="input" name="target" type="number" inputmode="decimal" min="30" max="300" step="0.1" value="${w.target ?? ""}"><span>kg</span></div></label>
        <div class="w-check" aria-live="polite"></div>
        <div class="sheet-actions">
          <button type="button" class="btn suave" data-action="close-sheet">Cancelar</button>
          <button class="btn coral" type="submit">Guardar</button>
        </div>
        ${state.weight ? '<button type="button" class="btn peligro block" data-action="weight-delete" style="margin-top:10px">Borrar mis datos de peso</button>' : ""}
      </form>`, (fd) => {
      const height = Number(fd.get("height")), kg = Number(fd.get("kg"));
      const target = fd.get("target") === "" ? null : Number(fd.get("target"));
      if (!(height >= 120 && height <= 230) || !(kg >= 30 && kg <= 300)) return toast("Revisa la estatura y el peso");
      const [lo] = healthyRange(height);
      if (target != null && bmiOf(target, height) < 18.5) {
        return toast(`Esa meta queda bajo el rango saludable. Mínimo sugerido: ${kgTxt(lo)}`);
      }
      const nw = state.weight || { entries: [], hidden: false };
      nw.height = height;
      nw.target = target;
      if (!cur || Math.abs(cur.kg - kg) > 0.001 || cur.date !== dateKey()) addWeight(nw, kg);
      state.weight = nw;
      closeSheet();
      render();
      toast("Guardado 💜");
    });
    // Revisa la meta mientras se escribe, con un aviso amable
    const form = $("#weightForm");
    const check = () => {
      const h = Number(form.height.value), t = Number(form.target.value);
      const box = form.querySelector(".w-check");
      if (!(h >= 120 && h <= 230) || !form.target.value) { box.innerHTML = ""; return; }
      const [lo, hi] = healthyRange(h);
      box.innerHTML = bmiOf(t, h) < 18.5
        ? `<div class="note warn">💜 Esa meta queda bajo el rango saludable para tu estatura (IMC menor a 18,5), lo que puede afectar tu energía y tu salud. Te sugerimos una meta entre <b>${kgTxt(lo)} y ${kgTxt(hi)}</b>.
            <button type="button" class="text-link" data-action="weight-use-min" data-v="${lo}">Usar ${kgTxt(lo)}</button></div>`
        : `<p class="muted" style="margin:-6px 0 12px">Rango saludable para tu estatura: ${kgTxt(lo)} a ${kgTxt(hi)}.</p>`;
    };
    form.addEventListener("input", check);
    check();
  }

  function addWeight(w, kg) {
    const k = dateKey();
    const same = w.entries.find((e) => e.date === k);
    if (same) same.kg = kg; else w.entries.push({ date: k, kg });
  }

  const WELLBEING_ACTIONS = {
    mood: (el) => {
      const d = today();
      const v = Number(el.dataset.v);
      d.mood = d.mood === v ? null : v;
      render();
    },
    "win-add": () => {
      openSheet(`
        <h2>Anotar un logro ✨</h2>
        <form autocomplete="off">
          <label class="field"><span>¿Qué lograste?</span>
            <input class="input" name="text" required maxlength="120" placeholder="Ej: Subí la escalera sin cansarme"></label>
          <p class="muted" style="margin:-6px 0 14px">Grande o pequeño, todo cuenta.</p>
          <div class="sheet-actions">
            <button type="button" class="btn suave" data-action="close-sheet">Cancelar</button>
            <button class="btn coral" type="submit">Guardar</button>
          </div>
        </form>`, (fd) => {
        const text = String(fd.get("text")).trim();
        if (!text) return;
        state.wins.push({ id: uid(), date: dateKey(), text });
        closeSheet();
        render();
        toast("¡Bien hecho! Logro guardado 💜");
      });
    },
    "win-del": (el) => {
      if (!confirm("¿Borrar este logro?")) return;
      state.wins = state.wins.filter((w) => w.id !== el.dataset.id);
      render();
    },
    "wins-all": () => { ui.allWins = true; render(); },
    "weight-setup": sheetWeightSetup,
    "weight-use-min": (el) => {
      const f = $("#weightForm");
      f.target.value = el.dataset.v;
      f.target.dispatchEvent(new Event("input", { bubbles: true }));
    },
    "weight-log": () => sheetNumber({
      title: "Peso de hoy", label: "¿Cuánto pesas hoy?", value: lastWeight() && lastWeight().kg, step: 0.1, min: 30, max: 300, suffix: "kg",
      onSave: (v) => { if (v >= 30 && v <= 300) addWeight(state.weight, v); },
    }),
    "weight-delete": () => {
      if (!confirm("¿Borrar tu estatura, tu meta y todos tus registros de peso?")) return;
      state.weight = null;
      closeSheet();
      render();
      toast("Datos de peso borrados");
    },
    "weight-toggle": () => {
      if (!state.weight) state.weight = { height: null, target: null, entries: [], hidden: false };
      state.weight.hidden = !state.weight.hidden;
      closeSheet();
      render();
      toast(state.weight.hidden ? "El peso ya no se muestra en Progreso" : "El peso se muestra en Progreso");
    },
  };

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
        <p class="muted">${done ? `Entrenaste ${s.trainedDays} ${s.trainedDays === 1 ? "día" : "días"} esta semana. ¡Qué constancia! 💜` : (s.trainedDays ? `${s.trainedDays} de ${goal} entrenamientos · ¡cada sesión cuenta!` : `Meta: ${goal} ${goal === 1 ? "entrenamiento" : "entrenamientos"}. Esta semana es una nueva oportunidad 🌱`)}</p>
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
        <article class="card stat-tile" style="--i:3"><div class="emoji">🔥</div><div class="big-num">${s.streak}</div><p>${s.streak === 1 ? "semana" : "semanas"} seguidas moviéndote</p></article>
      </div>
      <article class="card stat-tile" style="--i:4;margin-top:14px">
        <div class="card-row"><div><div class="emoji">🏆</div><p>Rutinas completadas en total</p></div><div class="big-num">${s.totalRoutines}</div></div>
      </article>
      ${moodWeekHtml(5)}
      ${achievementsHtml(6)}
      ${weightHtml(7)}`;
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
     Modo grupo (con servidor): entrar con el correo y armar el grupo
     Lo demás de la app sigue guardado solo en el celular.
     ========================================================= */
  // Si el archivo del grupo no cargó, la app abre igual y solo el grupo avisa del problema
  const Cloud = window.Cloud || (() => {
    const fail = () => Promise.reject(new Error("No se pudo cargar el modo grupo. Revisa tu internet y vuelve a abrir la app."));
    return {
      APP_URL: location.href.split(/[?#]/)[0], hasSession: () => !!readLocal("miRitmo.nube"), user: async () => null, myGroup: async () => null,
      sendCode: fail, verifyCode: fail, createGroup: fail, joinGroup: fail, leaveGroup: fail, rename: fail, deleteAccount: fail,
      signOut: async () => {}, friendly: (e) => String(e),
    };
  })();
  const GROUP_KEY = "miRitmo.grupo";      // copia del grupo para mostrarlo sin esperar al servidor
  const JOIN_KEY = "miRitmo.unirse";      // código de una invitación recibida por enlace
  const GROUP_HIDE_KEY = "miRitmo.grupoOculto";
  const GROUP_MAX = 5;

  function readLocal(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function writeLocal(key, v) { try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch (e) { /* nada */ } }

  let group = null;
  try { group = JSON.parse(readLocal(GROUP_KEY) || "null"); } catch (e) { group = null; }
  let pendingJoin = readLocal(JOIN_KEY) || "";

  // Invitación: https://…/mi-ritmo/?unirse=ABC123
  (function readInvite() {
    const code = new URLSearchParams(location.search).get("unirse");
    if (!code) return;
    if (/^[A-Za-z0-9]{6}$/.test(code)) { pendingJoin = code.toUpperCase(); writeLocal(JOIN_KEY, pendingJoin); }
    history.replaceState(null, "", location.pathname);
  })();

  function saveGroup(g) {
    group = g;
    writeLocal(GROUP_KEY, g ? JSON.stringify(g) : null);
  }

  ui.grp = { step: "email", email: "", busy: false, msg: "", loaded: false };

  // Trae el grupo del servidor y vuelve a dibujar
  async function refreshGroup(quiet) {
    if (!Cloud.hasSession()) { saveGroup(null); ui.grp.loaded = true; return; }
    try {
      const g = await Cloud.myGroup();
      saveGroup(g);
      await syncShare();
      ui.grp.msg = "";
      if (g && pendingJoin === g.code) { pendingJoin = ""; writeLocal(JOIN_KEY, null); }
    } catch (e) {
      if (!quiet) ui.grp.msg = e.message;
      if (/sesión terminó/.test(e.message)) { await Cloud.signOut(); saveGroup(null); }
    }
    ui.grp.loaded = true;
    if (!ui.survey && ui.tab === "hoy" && !sessionLive()) render();
  }

  function openGroup() {
    closeSheet();
    ui.tab = "hoy";
    ui.sub = "group";
    ui.grp.msg = "";
    ui.grp.loaded = !Cloud.hasSession();
    window.scrollTo({ top: 0 });
    render(true);
    if (Cloud.hasSession()) refreshGroup();
  }

  async function groupBusy(task) {
    if (ui.grp.busy) return;
    ui.grp.busy = true; ui.grp.msg = ""; render();
    try { await task(); } catch (e) { ui.grp.msg = e.message; }
    ui.grp.busy = false;
    render();
  }

  const avatarColors = ["var(--coral)", "var(--amarillo)", "var(--celeste)", "var(--rosado)", "var(--lila-medio)"];
  function avatarHtml(name, i) {
    return `<span class="grp-avatar" style="background:${avatarColors[i % avatarColors.length]}" aria-hidden="true">${esc((name || "?").trim().charAt(0).toUpperCase())}</span>`;
  }

  function inviteText() {
    return `¡Entrenemos juntos en Mi Ritmo! 💪 Únete a mi grupo "${group.name}" con este enlace: ${Cloud.APP_URL}?unirse=${group.code} (código ${group.code})`;
  }

  /* ---------- G2: entrenar juntos ---------- */
  const MAIN_SECTION = (e) => !["Calentamiento", "Vuelta a la calma"].includes(e.section);
  const TRAINED_KEY = "miRitmo.grupoEntrene"; // día entrenado que falta avisar al grupo (sin internet)

  // Lo que comparto con el grupo: los días y ejercicios de mi plan. Nada de salud.
  function shareDoc() {
    const days = {};
    if (state.plan) {
      state.plan.sessions.forEach((ps) => {
        const r = routineById(ps.routineId);
        if (!r) return;
        days[ps.day] = {
          title: ps.title, emoji: ps.emoji,
          ex: [...new Set(r.exercises.filter((e) => MAIN_SECTION(e) && e.libId).map((e) => e.libId))],
          routine: { rest: r.rest, exercises: r.exercises.map((e) => ({ name: e.name, type: e.type, value: e.value, anim: e.anim, libId: e.libId, section: e.section, rest: e.rest })) },
        };
      });
    }
    return { v: 1, days };
  }
  const hashOf = (str) => { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return String(h); };

  // Sube mi plan al grupo si cambió, y avisa si entrené hoy
  async function syncShare() {
    if (!group || !Cloud.hasSession() || !navigator.onLine) return;
    const me = group.members.find((m) => m.me);
    if (!me) return;
    const doc = shareDoc();
    const h = hashOf(JSON.stringify(doc));
    const fields = {};
    if (!me.share || me.share.h !== h) fields.share = { ...doc, h };
    const pending = readLocal(TRAINED_KEY);
    if (pending && me.trainedOn !== pending) fields.trained_on = pending;
    if (!Object.keys(fields).length) return;
    try {
      await Cloud.updateMe(fields);
      if (fields.share) me.share = fields.share;
      if (fields.trained_on) me.trainedOn = fields.trained_on;
      writeLocal(TRAINED_KEY, null);
      saveGroup(group);
    } catch (e) { console.warn("No se pudo actualizar el grupo", e.raw || e); }
  }

  // Al terminar una sesión
  function groupTrained() {
    if (!group) return;
    writeLocal(TRAINED_KEY, dateKey());
    syncShare();
  }

  const daysOf = (m) => (m.me ? shareDoc().days : (m.share && m.share.days) || {});
  const trainedToday = (m) => (m.me ? state.history.some((h) => h.date === dateKey()) : m.trainedOn === dateKey());
  const exName = (id) => { const l = Exercises.get(id); return l ? l.name : id; };

  // Ejercicios que tengo en común con otra persona un día
  function commonEx(m, day) {
    const mine = (daysOf(group.members.find((x) => x.me) || {})[day] || {}).ex || [];
    const theirs = (daysOf(m)[day] || {}).ex || [];
    return mine.filter((id) => theirs.includes(id));
  }

  // Días en que entrenan al menos dos personas del grupo
  function togetherDays() {
    const out = [];
    for (let d = 0; d < 7; d++) if (group.members.filter((m) => daysOf(m)[d]).length >= 2) out.push(d);
    return out;
  }

  // Sesión juntos: la más corta de quienes entrenan hoy, adaptada a mis molestias y salud
  function jointRoutine() {
    const t = weekdayIdx();
    const cands = group.members.map((m) => ({ m, d: daysOf(m)[t] })).filter((x) => x.d && x.d.routine && x.d.routine.exercises.length);
    if (!cands.some((x) => !x.m.me)) return null;
    const mins = (x) => routineMinutes({ rest: x.d.routine.rest || REST_SECONDS, exercises: x.d.routine.exercises });
    const pick = cands.reduce((a, b) => (mins(b) < mins(a) ? b : a));
    const sv = state.profile && state.profile.survey;
    const changed = [];
    const exercises = [];
    pick.d.routine.exercises.forEach((e) => {
      const lib = Exercises.get(e.libId);
      if (!lib || !sv || Plan.canUse(lib, sv, true)) { exercises.push({ ...e, id: uid() }); return; }
      const alt = lib.easier && Exercises.get(lib.easier);
      if (alt && Plan.canUse(alt, sv, true)) {
        exercises.push({ ...e, id: uid(), name: alt.name, anim: alt.id, libId: alt.id, type: alt.type, value: alt.value });
      }
      if (!changed.includes(lib.name)) changed.push(lib.name);
    });
    if (!exercises.length) return null;
    return {
      routine: {
        id: uid(), name: `🤝 Juntos: ${pick.d.title}`.slice(0, 40), joint: dateKey(), rest: pick.d.routine.rest || REST_SECONDS,
        description: pick.m.me ? "Tu sesión de hoy, para hacerla en grupo" : `La sesión de hoy de ${pick.m.name}`,
        exercises,
      },
      from: pick.m, changed,
    };
  }

  function cheerLink(m) {
    const text = trainedToday(m)
      ? `¡Bien ahí, ${m.name}! Vi que ya entrenaste hoy 🎉 — desde Mi Ritmo`
      : `¡Vamos, ${m.name}! Hoy toca entrenar 💪 ¡Tú puedes! — desde Mi Ritmo`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  // Resumen corto para la tarjeta de Hoy
  function groupTodayLine() {
    const t = weekdayIdx();
    const others = group.members.filter((m) => !m.me && daysOf(m)[t]);
    const iTrain = !!daysOf(group.members.find((m) => m.me) || {})[t];
    if (others.length) {
      const names = others.map((m) => m.name).join(" y ");
      if (!iTrain) return `Hoy entrena ${names}`;
      const common = others.reduce((n, m) => Math.max(n, commonEx(m, t).length), 0);
      return `Hoy entrenas con ${names}${common ? ` · ${common} ${common === 1 ? "ejercicio" : "ejercicios"} en común` : ""}`;
    }
    const tog = togetherDays().filter((d) => d !== t);
    if (tog.length) {
      const next = tog.map((d) => ({ d, k: (d - t + 7) % 7 })).sort((a, b) => a.k - b.k)[0];
      return `Próximo día juntos: ${next.k === 1 ? "mañana" : Plan.DAY_NAMES[next.d].toLowerCase()}`;
    }
    return `${group.members.length} de ${GROUP_MAX} personas`;
  }

  function groupTodayHtml() {
    const t = weekdayIdx();
    const rows = group.members.map((m, i) => {
      const d = daysOf(m)[t];
      const done = trainedToday(m);
      const common = !m.me && d ? commonEx(m, t) : [];
      const status = done ? "✅ Ya entrenó" : d ? `${d.emoji || "💪"} ${esc(d.title)}` : (m.me || (m.share && m.share.days)) ? "🌙 Descansa" : "Aún no comparte su plan";
      return `
        <li>${avatarHtml(m.name, i)}
          <div class="grp-row-info"><b>${esc(m.name)}${m.me ? " <small>(tú)</small>" : ""}</b>
            <span>${m.me && done ? "✅ Ya entrenaste" : status}</span>
            ${common.length ? `<span class="grp-common">En común contigo: ${common.map((id) => esc(exName(id))).join(", ")}</span>` : ""}
          </div>
          ${m.me ? "" : `<a class="icon-btn small grp-cheer" href="${cheerLink(m)}" target="_blank" rel="noopener" aria-label="Mandar ánimo a ${esc(m.name)} por WhatsApp">💬</a>`}
        </li>`;
    }).join("");
    const joint = jointRoutine();
    return `
      <article class="card" style="--i:0">
        <h2>Hoy</h2>
        <ul class="grp-members">${rows}</ul>
        ${joint ? `<button class="btn coral block" data-action="group-joint" style="margin-top:12px">🤝 Entrenar juntos hoy</button>
          <p class="muted" style="margin:8px 0 0;font-size:.9rem">Usa la sesión más corta de hoy${joint.from.me ? " (la tuya)" : `: la de ${esc(joint.from.name)}`}, adaptada a tus molestias.</p>` : ""}
      </article>`;
  }

  function groupWeekHtml() {
    const t = weekdayIdx();
    const tog = togetherDays();
    return `
      <article class="card" style="--i:1">
        <h2>Esta semana</h2>
        <p class="muted" style="margin:4px 0 12px">${tog.length ? `Entrenan juntos: ${tog.map((d) => Plan.DAY_NAMES[d]).join(", ")}` : "Aún no coinciden en ningún día."}</p>
        <div class="grp-week" role="table" aria-label="Días de entrenamiento del grupo">
          <div class="gw-row" role="row"><span role="columnheader"></span>${DAY_SHORT.map((l, d) => `<span role="columnheader" class="gw-day ${d === t ? "today" : ""} ${tog.includes(d) ? "together" : ""}">${l}</span>`).join("")}</div>
          ${group.members.map((m, i) => `
            <div class="gw-row" role="row"><span role="rowheader" class="gw-name">${avatarHtml(m.name, i)}</span>
              ${DAY_SHORT.map((l, d) => { const x = daysOf(m)[d]; return `<span role="cell" class="gw-cell ${x ? "on" : ""}" aria-label="${esc(m.name)}, ${Plan.DAY_NAMES[d]}: ${x ? esc(x.title) : "descanso"}">${x ? x.emoji || "💪" : ""}</span>`; }).join("")}
            </div>`).join("")}
        </div>
      </article>`;
  }

  function groupCardHtml() {
    if (group) {
      return `
        <article class="card accent grp-card" style="--i:3;--acento:var(--morado)">
          <div class="card-row">
            <div style="min-width:0"><h2>🤝 ${esc(group.name)}</h2>
              <p class="muted">${esc(groupTodayLine())}</p></div>
            <div class="grp-avatars">${group.members.map((m, i) => `<span class="grp-av-wrap">${avatarHtml(m.name, i)}${trainedToday(m) ? '<span class="grp-done" aria-label="ya entrenó">✓</span>' : ""}</span>`).join("")}</div>
          </div>
          <button class="btn suave block" data-action="group-open" style="margin-top:12px">Ver mi grupo</button>
        </article>`;
    }
    if (pendingJoin) {
      return `
        <article class="card accent grp-card" style="--i:3;--acento:var(--rosado)">
          <h2>💜 Te invitaron a un grupo</h2>
          <p class="muted">Entrena con otras personas y anímense entre todos.</p>
          <button class="btn rosado block" data-action="group-open" style="margin-top:12px">Ver invitación</button>
        </article>`;
    }
    if (readLocal(GROUP_HIDE_KEY) === "1") return "";
    return `
      <article class="card accent grp-card" style="--i:3;--acento:var(--morado)">
        <h2>🤝 Entrena en grupo</h2>
        <p class="muted">Invita a tu pareja, amigos o familia (hasta ${GROUP_MAX} personas) y vean qué días entrenan juntos.</p>
        <div class="sheet-actions" style="margin-top:12px">
          <button class="btn suave small" data-action="group-hide">Ahora no</button>
          <button class="btn morado small" data-action="group-open">Conocer</button>
        </div>
      </article>`;
  }

  const SHARED_INFO = `
    <ul class="grp-share">
      <li><b>Se comparte:</b> el nombre que elijas, los días que entrenas, los ejercicios de tu plan y si ya entrenaste hoy.</li>
      <li><b>Nunca se comparte:</b> tus respuestas de salud, peso, ánimo, molestias ni hábitos.</li>
      <li>Las demás personas del grupo no ven tu correo.</li>
    </ul>`;

  function viewGroup() {
    const g = ui.grp;
    const busy = g.busy ? "disabled" : "";
    const msg = g.msg ? `<p class="grp-msg" role="alert">${esc(g.msg)}</p>` : "";
    const head = (title, sub) => `
      <header class="screen-head">
        <button class="icon-btn" data-action="group-close" aria-label="Volver">${ICON.back}</button>
        <div style="flex:1;min-width:0"><h1 class="screen-title">${title}</h1><p class="screen-sub">${sub}</p></div>
      </header>`;

    // 1) Entrar con el correo
    if (!Cloud.hasSession()) {
      if (g.step === "code") {
        return `${head("Revisa tu correo", "Te enviamos un código para entrar")}
          <form class="card" data-group-form="code" autocomplete="off" style="--i:0">
            <p style="margin:0 0 6px">Lo enviamos a <b>${esc(g.email)}</b> desde <b>Mi Ritmo</b>.</p>
            <p class="muted" style="margin:0 0 14px">Si no lo ves en unos minutos, revisa <b>Spam</b> o <b>Promociones</b>.</p>
            <label class="field"><span>Código</span>
              <input class="input big-input grp-otp" name="token" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required placeholder="123456">
            </label>
            ${msg}
            <button class="btn coral block" type="submit" ${busy}>${g.busy ? "Revisando…" : "Entrar"}</button>
            <div class="grp-links">
              <button type="button" class="text-link" data-action="group-resend" ${busy}>Enviar otro código</button>
              <button type="button" class="text-link" data-action="group-email" ${busy}>Usar otro correo</button>
            </div>
          </form>`;
      }
      return `${head(pendingJoin ? "Te invitaron a un grupo" : "Entrena en grupo", `Con tu pareja, amigos o familia · hasta ${GROUP_MAX} personas`)}
        <article class="card why" style="--i:0">
          <p>🤝 Vean qué días entrenan juntos y qué ejercicios tienen en común, y anímense entre todos.</p>
          ${SHARED_INFO}
        </article>
        <form class="card" data-group-form="email" style="--i:1">
          <label class="field"><span>Tu correo</span>
            <input class="input" name="email" type="email" inputmode="email" autocomplete="email" required maxlength="120" value="${esc(g.email)}" placeholder="tucorreo@ejemplo.com">
            <small>Te mandamos un código para entrar. Sin contraseña.</small>
          </label>
          ${msg}
          <button class="btn coral block" type="submit" ${busy}>${g.busy ? "Enviando…" : "Enviarme un código"}</button>
        </form>`;
    }

    // Esperando al servidor la primera vez
    if (!group && !g.loaded) {
      return `${head("Mi grupo", "Cargando…")}<article class="card" style="--i:0"><p class="muted">Conectando con tu grupo…</p></article>`;
    }

    // 2) Con sesión pero sin grupo: unirse o crear uno
    if (!group) {
      return `${head("Mi grupo", "Únete a un grupo o crea el tuyo")}
        ${msg ? `<article class="card" style="--i:0">${msg}<button class="btn suave block" data-action="group-retry">Reintentar</button></article>` : ""}
        <form class="card" data-group-form="join" autocomplete="off" style="--i:0">
          <h2>🔑 Unirme a un grupo</h2>
          <label class="field" style="margin-top:12px"><span>Código de invitación</span>
            <input class="input big-input grp-code-input" name="code" maxlength="6" required pattern="[A-Za-z0-9]{6}" value="${esc(pendingJoin)}" placeholder="ABC123" autocapitalize="characters">
          </label>
          <label class="field"><span>¿Cómo te verán en el grupo?</span>
            <input class="input" name="name" maxlength="30" required value="${esc(state.profile.name)}">
          </label>
          <button class="btn ${pendingJoin ? "coral" : "amarillo"} block" type="submit" ${busy}>Unirme</button>
        </form>
        <form class="card" data-group-form="create" autocomplete="off" style="--i:1">
          <h2>✨ Crear un grupo</h2>
          <label class="field" style="margin-top:12px"><span>Nombre del grupo</span>
            <input class="input" name="group" maxlength="40" required placeholder="Ej: Los del parque">
          </label>
          <label class="field"><span>¿Cómo te verán en el grupo?</span>
            <input class="input" name="name" maxlength="30" required value="${esc(state.profile.name)}">
          </label>
          <button class="btn ${pendingJoin ? "suave" : "coral"} block" type="submit" ${busy}>Crear grupo</button>
        </form>
`;
    }

    // 3) En un grupo
    const me = group.members.find((m) => m.me);
    const full = group.members.length >= GROUP_MAX;
    return `${head(`🤝 ${esc(group.name)}`, `${group.members.length} de ${GROUP_MAX} personas`)}
      ${msg ? `<article class="card" style="--i:0">${msg}</article>` : ""}
      ${groupTodayHtml()}
      ${groupWeekHtml()}

      ${full ? "" : `
      <article class="card" style="--i:1">
        <h2>Invitar</h2>
        <p class="muted">Manda el enlace o el código. Caben ${GROUP_MAX - group.members.length} ${GROUP_MAX - group.members.length === 1 ? "persona más" : "personas más"}.</p>
        <p class="grp-code" aria-label="Código ${group.code.split("").join(" ")}">${esc(group.code)}</p>
        <a class="btn coral block" href="https://wa.me/?text=${encodeURIComponent(inviteText())}" target="_blank" rel="noopener">💬 Invitar por WhatsApp</a>
        <button class="btn suave block" data-action="group-share" style="margin-top:10px">🔗 Compartir enlace</button>
      </article>`}
      <form class="card" data-group-form="rename" autocomplete="off" style="--i:2">
        <label class="field"><span>¿Cómo te ven en el grupo?</span>
          <input class="input" name="name" maxlength="30" required value="${esc(me ? me.name : state.profile.name)}">
        </label>
        <button class="btn suave block" type="submit" ${busy}>Guardar nombre</button>
      </form>
      <article class="card why" style="--i:3">
        <h2>Tu privacidad</h2>
        ${SHARED_INFO}
        <button class="btn peligro block" data-action="group-leave" style="margin-top:14px" ${busy}>Salir del grupo</button>
      </article>`;
  }


  async function sendGroupCode(email) {
    await groupBusy(async () => {
      await Cloud.sendCode(email);
      ui.grp.email = email;
      ui.grp.step = "code";
      toast("📩 Te enviamos un código");
    });
  }

  const GROUP_FORMS = {
    email: (fd) => sendGroupCode(String(fd.get("email")).trim().toLowerCase()),
    code: (fd) => groupBusy(async () => {
      await Cloud.verifyCode(ui.grp.email, String(fd.get("token")).replace(/\s/g, ""));
      ui.grp.step = "email";
      ui.grp.loaded = false;
      toast("✅ ¡Listo, entraste!");
      refreshGroup();
    }),
    join: (fd) => groupBusy(async () => {
      await Cloud.joinGroup(String(fd.get("code")).trim().toUpperCase(), String(fd.get("name")).trim());
      pendingJoin = ""; writeLocal(JOIN_KEY, null);
      await refreshGroup();
      toast("🎉 ¡Te uniste al grupo!");
    }),
    create: (fd) => groupBusy(async () => {
      await Cloud.createGroup(String(fd.get("group")).trim(), String(fd.get("name")).trim());
      await refreshGroup();
      toast("🎉 ¡Grupo creado! Ahora invita a alguien");
    }),
    rename: (fd) => groupBusy(async () => {
      await Cloud.rename(String(fd.get("name")).trim());
      await refreshGroup();
      toast("Nombre guardado");
    }),
  };

  document.addEventListener("submit", (e) => {
    const kind = e.target.dataset && e.target.dataset.groupForm;
    if (!kind) return;
    e.preventDefault();
    GROUP_FORMS[kind](new FormData(e.target));
  });

  const GROUP_ACTIONS = {
    "group-open": openGroup,
    "group-joint": () => {
      if (sessionLive()) return toast("Termina o detén la rutina que tienes en curso");
      const j = jointRoutine();
      if (!j) return toast("Hoy no hay otra sesión del grupo");
      state.routines = state.routines.filter((r) => !r.joint);
      state.routines.unshift(j.routine);
      state.dayChoice = { date: dateKey(), routineId: j.routine.id };
      ui.sub = null;
      ui.previewIndex = 0;
      go("rutina");
      toast(j.changed.length ? `Listo. Adaptamos ${j.changed.length} ${j.changed.length === 1 ? "ejercicio" : "ejercicios"} a tus molestias` : "Listo: hoy entrenan la misma sesión 🤝");
    },
    "group-close": () => { ui.sub = null; render(true); },
    "group-hide": () => { writeLocal(GROUP_HIDE_KEY, "1"); render(); toast("Puedes abrirlo cuando quieras desde Ajustes ⚙️"); },
    "group-email": () => { ui.grp.step = "email"; ui.grp.msg = ""; render(); },
    "group-resend": () => sendGroupCode(ui.grp.email),
    "group-retry": () => { ui.grp.loaded = false; render(); refreshGroup(); },
    "group-share": async () => {
      const text = inviteText();
      if (navigator.share) {
        try { await navigator.share({ title: "Mi Ritmo", text }); } catch (e) { /* la persona canceló */ }
        return;
      }
      try { await navigator.clipboard.writeText(text); toast("Enlace copiado 📋"); }
      catch (e) { toast(`Tu código es ${group.code}`); }
    },
    "group-leave": () => {
      if (!confirm(`¿Salir de "${group.name}"? Se borra lo que compartías con el grupo.`)) return;
      groupBusy(async () => { await Cloud.leaveGroup(); saveGroup(null); toast("Saliste del grupo"); });
    },
  };

  // Al abrir la app, se actualiza el grupo en silencio
  if (Cloud.hasSession() && navigator.onLine) setTimeout(() => refreshGroup(true), 1500);

  /* =========================================================
     Cuenta: entrar con el correo y respaldar los datos
     La app siempre trabaja con la copia del celular (funciona sin
     internet) y la guarda en la cuenta cuando hay conexión.
     ========================================================= */
  const SYNC_KEY = "miRitmo.sync"; // { owner: id de la cuenta, base: versión en la cuenta, dirty: cambios por subir }
  let sync = { owner: null, base: null, dirty: false };
  try { sync = { ...sync, ...JSON.parse(readLocal(SYNC_KEY) || "{}") }; } catch (e) { /* nada */ }
  const writeSync = () => writeLocal(SYNC_KEY, JSON.stringify(sync));
  let syncState = "idle"; // idle | saving | ok | offline | error
  let pushTimer = null, pushing = false, edits = 0, lastPull = 0;
  ui.login = { step: "email", email: "", busy: false, msg: "" };

  // Se llama cada vez que cambian los datos
  function dataChanged() {
    edits++;
    if (!Cloud.hasSession()) return;
    sync.dirty = true; writeSync();
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushNow, 2500);
  }

  async function pushNow() {
    clearTimeout(pushTimer);
    if (!Cloud.hasSession() || !state.profile || !sync.dirty) return;
    if (!navigator.onLine) { syncState = "offline"; return; }
    if (pushing) { pushTimer = setTimeout(pushNow, 2000); return; }
    pushing = true; syncState = "saving";
    const v = edits;
    try {
      const r = await Cloud.saveData(currentDoc(), sync.base);
      if (r && r.ok) {
        sync.base = r.updated_at;
        if (v === edits) sync.dirty = false;
        writeSync();
        syncState = "ok";
        syncShare();
      } else {
        // Se guardó algo desde otro aparato: se juntan ambos cambios
        pushing = false;
        await pullNow(true);
        return;
      }
    } catch (e) {
      syncState = navigator.onLine ? "error" : "offline";
      console.warn("No se pudo guardar en la cuenta", e.raw || e);
    }
    pushing = false;
    if (sync.dirty && v !== edits) pushTimer = setTimeout(pushNow, 2000);
  }

  // Trae los datos de la cuenta. Si también hay cambios en este celular, se juntan.
  async function pullNow(force) {
    if (!Cloud.hasSession() || !navigator.onLine) return;
    lastPull = Date.now();
    try {
      const row = await Cloud.loadData();
      if (!row) { // cuenta nueva: se sube lo que hay en el celular
        sync.base = null;
        if (state.profile) { sync.dirty = true; writeSync(); await pushNow(); }
        return;
      }
      if (!force && row.updated_at === sync.base) { syncState = sync.dirty ? syncState : "ok"; if (sync.dirty) pushNow(); return; }
      const doc = sync.dirty && state.profile ? mergeDocs(currentDoc(), row.data) : row.data;
      const before = lastJson;
      applyDoc(doc);
      writeLocal(STORAGE_KEY, JSON.stringify(currentDoc()));
      sync.base = row.updated_at;
      writeSync();
      syncState = "ok";
      if (sync.dirty) await pushNow();
      if (before !== lastJson && !ui.survey) render();
    } catch (e) {
      syncState = navigator.onLine ? "error" : "offline";
      console.warn("No se pudieron traer los datos de la cuenta", e.raw || e);
    }
  }

  // Junta los datos de dos aparatos sin perder entrenamientos, días ni logros.
  // Para lo demás (rutinas, plan, encuesta...) queda lo que se cambió más recientemente.
  function mergeDocs(a, b) {
    const newer = String(a.savedAt || "") >= String(b.savedAt || "") ? a : b;
    const older = newer === a ? b : a;
    const byKey = (lists, key) => {
      const m = new Map();
      lists.forEach((l) => (l || []).forEach((x) => m.set(key(x), x)));
      return [...m.values()];
    };
    const out = { ...newer };
    out.history = byKey([older.history, newer.history], (h) => `${h.date}|${h.routineId}|${h.seconds}`)
      .sort((x, y) => String(x.date).localeCompare(String(y.date)));
    out.wins = byKey([older.wins, newer.wins], (w) => w.id || `${w.date}|${w.text}`);
    out.days = { ...(older.days || {}) };
    Object.entries(newer.days || {}).forEach(([d, v]) => {
      const o = out.days[d] || {};
      out.days[d] = { ...o, ...v, habitsDone: [...new Set([...(o.habitsDone || []), ...(v.habitsDone || [])])] };
    });
    if (older.badges || newer.badges) out.badges = { ...(older.badges || {}), ...(newer.badges || {}) };
    if (newer.weight && older.weight) {
      out.weight = { ...newer.weight, entries: byKey([older.weight.entries, newer.weight.entries], (w) => w.date)
        .sort((x, y) => String(x.date).localeCompare(String(y.date))) };
    }
    return out;
  }

  // Al entrar con el correo
  async function afterLogin() {
    const u = await Cloud.user();
    if (!u) throw new Error("Tu sesión terminó. Vuelve a entrar con tu correo.");
    if (sync.owner && sync.owner !== u.id) {
      // Los datos de este celular eran de otra cuenta: no se mezclan
      applyDoc({});
      [STORAGE_KEY, SESSION_KEY, GROUP_KEY].forEach((k) => writeLocal(k, null));
      session = null;
      saveGroup(null);
      sync = { owner: null, base: null, dirty: false };
    }
    sync.owner = u.id;
    sync.email = u.email;
    sync.dirty = !!state.profile; // lo que había en el celular se sube a la cuenta
    sync.base = null;
    writeSync();
    await pullNow(true);
    refreshGroup(true);
  }

  const PRIVACY_INFO = `
    <ul class="grp-share">
      <li><b>Qué se guarda:</b> todo lo que anotas en Mi Ritmo: rutinas, plan, progreso, hábitos, ánimo, peso y tus respuestas de salud.</li>
      <li><b>Para qué:</b> para que no pierdas nada si cambias de celular y puedas usarla en más de un aparato.</li>
      <li><b>Dónde:</b> en un servidor de Supabase en São Paulo (Brasil). Solo tú puedes entrar a tus datos con tu correo. La persona que administra Mi Ritmo puede acceder a la base de datos para mantenerla, pero no la usa para nada más ni la comparte.</li>
      <li><b>Sin publicidad:</b> Mi Ritmo es gratis y no vende ni comparte tus datos.</li>
      <li><b>Tú decides:</b> puedes borrar tu cuenta y todos tus datos cuando quieras desde Ajustes.</li>
    </ul>`;

  function viewLogin() {
    const L = ui.login;
    const busy = L.busy ? "disabled" : "";
    const msg = L.msg ? `<p class="grp-msg" role="alert">${esc(L.msg)}</p>` : "";
    const hasLocal = !!state.profile;
    if (L.step === "code") {
      return `
        <section class="welcome login">
          <img class="login-logo" src="icons/icon-192.png" alt="" width="72" height="72">
          <h1 class="screen-title">Revisa tu correo</h1>
          <form class="card" data-login-form="code" autocomplete="off">
            <p style="margin:0 0 6px">Enviamos un código a <b>${esc(L.email)}</b> desde <b>Mi Ritmo</b>.</p>
            <p class="muted" style="margin:0 0 14px">Si no lo ves en unos minutos, revisa <b>Spam</b> o <b>Promociones</b>.</p>
            <label class="field"><span>Código</span>
              <input class="input big-input grp-otp" name="token" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required placeholder="123456">
            </label>
            ${msg}
            <button class="btn coral block" type="submit" ${busy}>${L.busy ? "Revisando…" : "Entrar"}</button>
            <div class="grp-links">
              <button type="button" class="text-link" data-action="login-resend" ${busy}>Enviar otro código</button>
              <button type="button" class="text-link" data-action="login-email" ${busy}>Usar otro correo</button>
            </div>
          </form>
        </section>`;
    }
    return `
      <section class="welcome login">
        <img class="login-logo" src="icons/icon-192.png" alt="" width="72" height="72">
        <h1 class="screen-title">${hasLocal ? "Ahora Mi Ritmo tiene cuenta" : "Te damos la bienvenida a Mi Ritmo"}</h1>
        <p class="screen-sub" style="margin-bottom:18px">${hasLocal
          ? "Entra con tu correo. Todo lo que tienes en este celular se guarda en tu cuenta, así no lo pierdes nunca."
          : "Entra con tu correo para guardar tu progreso y usarlo en cualquier aparato. Sin contraseña: te mandamos un código."}</p>
        <form class="card" data-login-form="email">
          <label class="field"><span>Tu correo</span>
            <input class="input" name="email" type="email" inputmode="email" autocomplete="email" required maxlength="120" value="${esc(L.email)}" placeholder="tucorreo@ejemplo.com">
          </label>
          <label class="check-row">
            <input type="checkbox" name="consent" required>
            <span>Acepto que mis datos, incluidas mis respuestas de salud, se guarden en mi cuenta de Mi Ritmo.</span>
          </label>
          <details class="privacy"><summary>🔒 Qué se guarda y dónde</summary>${PRIVACY_INFO}</details>
          ${msg}
          <button class="btn coral block" type="submit" ${busy}>${L.busy ? "Enviando…" : "Enviarme un código"}</button>
        </form>
        <p class="muted" style="text-align:center;font-size:.9rem">Necesitas internet solo para entrar. Después Mi Ritmo funciona también sin conexión.</p>
      </section>`;
  }

  async function loginBusy(task) {
    if (ui.login.busy) return;
    ui.login.busy = true; ui.login.msg = ""; render();
    try { await task(); } catch (e) { ui.login.msg = e.message; }
    ui.login.busy = false;
    render(true);
  }

  async function sendLoginCode(email) {
    await loginBusy(async () => {
      await Cloud.sendCode(email);
      ui.login.email = email;
      ui.login.step = "code";
      toast("📩 Te enviamos un código");
    });
  }

  const LOGIN_FORMS = {
    email: (fd) => sendLoginCode(String(fd.get("email")).trim().toLowerCase()),
    code: (fd) => loginBusy(async () => {
      await Cloud.verifyCode(ui.login.email, String(fd.get("token")).replace(/\s/g, ""));
      ui.login.step = "email";
      await afterLogin();
      toast(state.profile ? "✅ ¡Listo! Tus datos están en tu cuenta" : "✅ ¡Listo, entraste!");
    }),
  };

  document.addEventListener("submit", (e) => {
    const kind = e.target.dataset && e.target.dataset.loginForm;
    if (!kind) return;
    e.preventDefault();
    LOGIN_FORMS[kind](new FormData(e.target));
  });

  function syncLabel() {
    if (sync.dirty) return navigator.onLine ? "⏳ Guardando cambios en tu cuenta…" : "📴 Sin internet: tus cambios se guardan en la cuenta al volver la conexión.";
    if (syncState === "error") return "⚠️ No se pudo guardar en la cuenta. Se intentará de nuevo.";
    return "✅ Todo guardado en tu cuenta.";
  }

  function accountCardHtml() {
    return `
      <div class="card">
        <h2>Tu cuenta</h2>
        <p style="margin:8px 0 4px;word-break:break-all"><b>${esc(sync.email || "")}</b></p>
        <p class="muted">${syncLabel()}</p>
        <details class="privacy"><summary>🔒 Qué se guarda y dónde</summary>${PRIVACY_INFO}</details>
        <button type="button" class="btn suave block" data-action="account-signout" style="margin-top:14px">Cerrar sesión</button>
        <button type="button" class="btn peligro block" data-action="reset-all" style="margin-top:10px">Borrar mi cuenta y todos mis datos</button>
      </div>`;
  }

  function wipeLocalAndReload() {
    session = null;
    stopTicker();
    state.profile = null; // evita que se vuelva a guardar al recargar
    [STORAGE_KEY, SESSION_KEY, SYNC_KEY, GROUP_KEY, JOIN_KEY, GROUP_HIDE_KEY].forEach((k) => writeLocal(k, null));
    location.reload();
  }

  const ACCOUNT_ACTIONS = {
    "login-email": () => { ui.login.step = "email"; ui.login.msg = ""; render(); },
    "login-resend": () => sendLoginCode(ui.login.email),
    "account-signout": async () => {
      if (sync.dirty) await pushNow();
      if (sync.dirty && !confirm("Hay cambios que aún no se guardan en tu cuenta (falta internet). Si cierras sesión se perderán. ¿Cerrar sesión igual?")) return;
      if (!sync.dirty && !confirm("¿Cerrar sesión? Tus datos quedan guardados en tu cuenta y se borran de este aparato.")) return;
      await Cloud.signOut();
      wipeLocalAndReload();
    },
    "reset-all": async () => {
      if (!navigator.onLine) return toast("Necesitas internet para borrar tu cuenta");
      if (!confirm("¿Borrar tu cuenta y TODOS tus datos? Se borran tus rutinas, hábitos, progreso y salud, de este aparato y del servidor. También sales de tu grupo.")) return;
      if (!confirm("Esta acción no se puede deshacer. ¿Seguro?")) return;
      try {
        await Cloud.deleteAccount();
      } catch (e) {
        return toast(e.message);
      }
      wipeLocalAndReload();
    },
  };

  // Mantener la cuenta al día
  window.addEventListener("online", () => { pullNow(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { if (sync.dirty) pushNow(); }
    else if (Date.now() - lastPull > 30000) { pullNow(); if (group) refreshGroup(true); }
  });

  /* =========================================================
     Dibujar y navegar
     ========================================================= */
  const VIEWS = { hoy: viewHoy, rutina: viewRutina, progreso: viewProgreso, habitos: viewHabitos };
  const app = $("#app");

  function render(animate = false) {
    const tabbar = $("#tabbar");
    if (!Cloud.hasSession()) {
      // Primero se entra con el correo
      tabbar.hidden = true;
      app.innerHTML = viewLogin();
      return;
    }
    if (!state.profile && !ui.survey) {
      ui.survey = { mode: "new", step: "intro", a: newSurveyAnswers(), editing: null, dir: 1 };
    }
    if (ui.survey) {
      tabbar.hidden = true;
      app.innerHTML = viewSurvey();
      ui.survey.animate = false; // tocar opciones no vuelve a animar la pantalla
    } else {
      tabbar.hidden = false;
      app.innerHTML = VIEWS[ui.tab]();
      updateTabs();
    }
    Figure.start(app);
    checkBadges();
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
      if (["routines", "plan", "why", "group"].includes(ui.sub) || (ui.sub === "library" && !ui.libPick)) { ui.sub = null; render(true); }
      return;
    }
    if ((ui.sub === "editor" || ui.libPick) && !confirm("¿Salir sin guardar los cambios de la rutina?")) return;
    if (ui.sub) { ui.sub = null; ui.draft = null; ui.libPick = false; }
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
    // No se abre el teclado solo: aparece cuando la persona toca el campo.
    // El foco va a la hoja (no a un campo), para quien usa lector de pantalla o teclado.
    sheet.scrollTop = 0;
    sheet.setAttribute("tabindex", "-1");
    sheet.focus({ preventScroll: true });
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

  // Solo se aceptan enlaces de Spotify (por seguridad, nada más se abre desde el botón de música)
  function musicLink(url) {
    if (!url) return "";
    try {
      const u = new URL(url);
      return u.protocol === "https:" && /(^|\.)spotify\.com$|(^|\.)spotify\.link$/.test(u.hostname) ? u.href : "";
    } catch (e) { return ""; }
  }

  function readProfile(fd) {
    return {
      ...state.profile,
      name: String(fd.get("name")).trim(),
      goals: {
        ...state.profile.goals,
        water: Math.round(Number(fd.get("water"))),
        steps: Math.round(Number(fd.get("steps"))),
        sleep: Number(fd.get("sleep")),
      },
      music: musicLink(String(fd.get("music") || "").trim()),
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
    ...LIBRARY_ACTIONS,
    ...PROGRESS_ACTIONS,
    ...WELLBEING_ACTIONS,
    ...GROUP_ACTIONS,
    ...ACCOUNT_ACTIONS,
    go: (el) => go(el.dataset.tab),
    start: () => {
      if (!sessionLive()) { session = null; ui.previewIndex = 0; startSession(0); }
      go("rutina");
    },
    "go-routines": () => { go("rutina"); ROUTINE_ACTIONS.routines(); },
    "go-plan": () => { go("rutina"); PLAN_ACTIONS.plan(); },
    ...PLAN_ACTIONS,
    ...SURVEY_ACTIONS,
    settings: () => openSheet(viewSettings(), null),
    "edit-survey": () => { closeSheet(); openSurvey("edit"); },
    "close-sheet": closeSheet,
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
    if (!state.profile) return;
    const fd = new FormData(e.target);
    const typed = String(fd.get("music") || "").trim();
    if (typed && !musicLink(typed)) return toast("Ese enlace no es de Spotify. Revisa que empiece con https://open.spotify.com");
    state.profile = readProfile(fd);
    closeSheet();
    render();
    toast("Ajustes guardados");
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
  // Quien ya usaba la app responde la encuesta una vez (sus datos se mantienen)
  if (state.profile && !state.profile.survey) {
    ui.survey = { mode: "migrate", step: "intro", a: newSurveyAnswers(), editing: null, dir: 1 };
  } else if (state.profile && state.profile.survey) {
    // Preguntas agregadas después: se hacen una sola vez y luego se vuelve al resumen
    const sv0 = state.profile.survey;
    const missing = [];
    if (!sv0.sex) missing.push("sex");
    if (!Array.isArray(sv0.weekdays) || sv0.weekdays.length !== sv0.days) missing.push("weekdays");
    if (missing.length) {
      openSurvey("edit", missing[0]);
      if (!ui.survey.a.weekdays) ui.survey.a.weekdays = [];
      ui.survey.editing = missing[0];
      ui.survey.pending = missing.slice(1);
      svGo(missing[0], 1);
    }
  }
  // Las sesiones "juntos" son solo del día en que se eligieron
  if (state.routines.some((r) => r.joint && r.joint !== dateKey() && !(sessionLive() && session.routineId === r.id))) {
    state.routines = state.routines.filter((r) => !r.joint || r.joint === dateKey() || (sessionLive() && session.routineId === r.id));
    if (!routineById(state.activeRoutineId)) state.activeRoutineId = state.routines[0] ? state.routines[0].id : null;
  }
  // Quien ya respondió la encuesta recibe su plan semanal la primera vez
  let planNew = false;
  if (state.profile && state.profile.survey && !state.plan && !ui.survey) { buildPlan(); planNew = true; }
  try {
    render(true);
  } catch (e) {
    console.error(e);
    window.__errores && window.__errores.push(`${e.message} ${String(e.stack || "").split("\n")[1] || ""}`.trim());
    window.__planB && window.__planB();
  }
  if (planNew && Cloud.hasSession()) toast("🗓️ ¡Tu plan semanal está listo!");
  // Cuenta: quien ya había entrado (por ejemplo, para el grupo) queda conectado; luego se trae lo último de la cuenta
  if (Cloud.hasSession()) {
    if (!sync.owner) afterLogin().catch((e) => console.warn(e));
    else setTimeout(() => pullNow(), 600);
  }
})();
