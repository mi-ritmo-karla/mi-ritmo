/* =========================================================
   Mi Ritmo — plan semanal personalizado
   Arma las sesiones de la semana a partir de la encuesta y
   de la biblioteca de ejercicios. Reglas usadas:
   · OMS 2020: fortalecer los músculos 2 o más días por semana;
     150 a 300 min semanales de actividad moderada; desde los
     65 años, sumar equilibrio.
   · ACSM: principiantes 8 a 12 repeticiones (o un poco más en
     ejercicios livianos), progresión gradual, ejercicios que
     usan varias articulaciones primero y 48 horas de descanso
     antes de volver a trabajar el mismo grupo muscular.
   Cada sesión: calentamiento → circuito (1 a 3 vueltas) →
   vuelta a la calma. El plan no promete resultados.
   ========================================================= */
(function () {
  "use strict";

  const LEVEL = { principiante: 1, intermedio: 2, avanzado: 3 };
  const DAY_NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  const SECONDS_PER_REP = 3;
  const REST_IN_CIRCUIT = { 1: 25, 2: 20, 3: 15 };   // segundos entre ejercicios del circuito
  const REST_BETWEEN_ROUNDS = 45;                      // al terminar cada vuelta
  const TRANSITION = 5;                                // en calentamiento y vuelta a la calma

  // Grupos de ejercicios parecidos, ordenados de más fácil a más difícil
  const POOLS = {
    squat: ["sentadilla_silla", "sentadilla", "sentadilla_pared", "zancada_atras"],
    glute: ["puente", "patada_gluteo", "elevacion_lateral_pierna", "puente_una_pierna"],
    calf: ["elevacion_talones"],
    push: ["flexion_pared", "flexion_inclinada", "flexion_rodillas", "flexion"],
    arms: ["curl_biceps", "fondos_silla", "press_hombros"],
    pull: ["perro_caza", "superman", "remo_banda", "remo_inclinado"],
    core: ["plancha_rodillas", "bicho_muerto", "encogimiento", "plancha", "plancha_lateral", "escaladores"],
  };
  // Ejercicio extra según las zonas que la persona eligió
  const AREA_EXTRA = { piernas: "glute", abdomen: "core", brazos: "arms", espalda: "pull", pecho: "push" };

  // Tipos de sesión
  const KINDS = {
    completo: { title: "Cuerpo completo", emoji: "✨", slots: ["squat", "push", "glute", "pull", "core"] },
    inferior: { title: "Piernas, glúteos y abdomen", emoji: "🦵", slots: ["squat", "glute", "core", "squat", "calf", "core"] },
    superior: { title: "Pecho, espalda y brazos", emoji: "💪", slots: ["push", "pull", "arms", "push", "pull"] },
    suave: { title: "Sesión suave: movilidad y equilibrio", emoji: "🌿", slots: [] },
  };

  function profileOf(sv) {
    const pains = (sv.pains || []).filter((p) => p !== "ninguna");
    const equip = (sv.equipment || []).filter((q) => q !== "nada");
    const L = LEVEL[sv.level] || 1;
    // Saltos: solo si no es principiante, sin molestias en piernas, menor de 65 y sin alertas de salud
    const noImpact = L === 1 || (sv.age || 0) >= 65 || (sv.healthRisks || []).length > 0 ||
      pains.some((p) => ["rodillas", "tobillos", "caderas"].includes(p));
    return { L, pains, equip, noImpact, minutes: sv.minutes || 20, age: sv.age || 0 };
  }

  const allowed = (lib, P) =>
    lib && lib.equip.every((q) => P.equip.includes(q)) && !(lib.impact && P.noImpact);
  const hurts = (lib, P) => lib.care.some((c) => P.pains.includes(c));

  /* Elige un ejercicio del grupo: el más exigente que corresponda al nivel,
     sin molestias marcadas. "skip" permite elegir una variante distinta (día B). */
  function pick(poolKey, P, used, skip) {
    const cands = POOLS[poolKey].map((id) => Exercises.get(id)).filter((e) => allowed(e, P) && !used.has(e.id));
    if (!cands.length) return null;
    const score = (e) => {
      let s = 0;
      if (e.level > P.L) s -= 100;                       // nunca por sobre su nivel si hay otra opción
      else s += e.level * 3;                             // dentro del nivel, el más completo
      if (hurts(e, P)) s -= 20 + e.level * 5;            // con molestias: mejor otro, o el más fácil
      return s;
    };
    const sorted = cands.sort((a, b) => score(b) - score(a));
    return sorted[Math.min(skip || 0, sorted.length - 1)];
  }

  // Cuántas repeticiones o segundos, según el nivel
  function dose(lib, P) {
    if (lib.type === "reps") {
      const add = { 1: 0, 2: 2, 3: 4 }[P.L];
      return Math.min(lib.value + add, 20);
    }
    const add = { 1: 0, 2: 10, 3: 20 }[P.L];
    return Math.min(lib.value + add, 60);
  }

  const secondsOf = (e) => (e.type === "time" ? e.value : e.value * SECONDS_PER_REP) * (e.perSide ? 2 : 1);

  function item(lib, value, section, rest) {
    return {
      name: lib.name, type: lib.type, value, anim: lib.id, libId: lib.id, section, rest,
      perSide: !!lib.perSide,
    };
  }

  function warmUp(P, kind) {
    const list = [["marcha", kind === "suave" ? 120 : 60], ["circulos_brazos", 30]];
    if (kind !== "suave" && P.minutes >= 20) {
      const jump = Exercises.get("saltos_tijera");
      list.push(allowed(jump, P) && P.L >= 2 ? ["saltos_tijera", 30] : ["tijeras_sin_salto", 40]);
    }
    return list.map(([id, v]) => item(Exercises.get(id), v, "Calentamiento", TRANSITION));
  }

  function coolDown(P, kind) {
    const ids = kind === "superior" ? ["estiramiento_pecho", "gato_vaca", "estiramiento"]
      : kind === "inferior" ? ["estiramiento_cuadriceps", "postura_nino", "estiramiento"]
      : ["estiramiento_cuadriceps", "estiramiento_pecho", "estiramiento"];
    const list = ids
      .map((id) => Exercises.get(id))
      .filter((e) => !(P.pains.includes("rodillas") && e.id === "postura_nino"))
      .map((e) => item(e, e.value, "Vuelta a la calma", TRANSITION));
    // Desde los 65 años, la OMS recomienda sumar equilibrio: va en todas las sesiones
    if (P.age >= 65 && kind !== "suave") { const b = Exercises.get("equilibrio_un_pie"); list.unshift(item(b, b.value, "Vuelta a la calma", TRANSITION)); }
    return list;
  }

  function mainBlock(kind, P, areas, variant) {
    const used = new Set();
    const slots = [...KINDS[kind].slots];
    // Más trabajo en las zonas elegidas (solo en sesiones que incluyen esa zona)
    const fits = { completo: ["squat", "glute", "push", "pull", "core", "arms"], inferior: ["squat", "glute", "core"], superior: ["push", "pull", "arms"] }[kind];
    areas.forEach((a) => { const k = AREA_EXTRA[a]; if (k && fits.includes(k)) slots.push(k); });
    const list = [];
    slots.forEach((slot, i) => {
      const lib = pick(slot, P, used, variant && i % 2 === 0 ? 1 : 0);
      if (lib) { used.add(lib.id); list.push(lib); }
    });
    return list;
  }

  function buildSession(kind, P, areas, variant) {
    const wu = warmUp(P, kind);
    const cd = coolDown(P, kind);
    if (kind === "suave") {
      const ids = ["gato_vaca", "equilibrio_un_pie", "perro_caza", "puente", "postura_nino"]
        .filter((id) => allowed(Exercises.get(id), P) && !(P.pains.includes("rodillas") && id === "postura_nino"));
      const mid = ids.map((id) => { const e = Exercises.get(id); return item(e, e.type === "time" ? e.value : 8, "Movilidad y equilibrio", 10); });
      const exercises = [...wu, ...mid, ...cd.filter((e) => !ids.includes(e.libId))];
      return { kind, rounds: 1, exercises };
    }
    const base = mainBlock(kind, P, areas, variant);
    const maxRounds = { 1: 2, 2: 3, 3: 4 }[P.L];
    const restIn = REST_IN_CIRCUIT[P.L];
    const budget = P.minutes * 60;
    const fixed = [...wu, ...cd].reduce((s, e) => s + secondsOf(e) + TRANSITION, 0);

    // Busca la combinación de vueltas y ejercicios que mejor llene los minutos elegidos
    let best = null;
    for (let rounds = maxRounds; rounds >= 1; rounds--) {
      for (let n = base.length; n >= Math.min(3, base.length); n--) {
        const chosen = base.slice(0, n);
        const per = chosen.reduce((s, lib) => s + secondsOf({ type: lib.type, value: dose(lib, P), perSide: lib.perSide }) + restIn, 0);
        const total = fixed + per * rounds + REST_BETWEEN_ROUNDS * (rounds - 1);
        if (total <= budget * 1.1 && (!best || total > best.total)) best = { rounds, n, total };
      }
    }
    if (!best) best = { rounds: 1, n: Math.min(3, base.length) };

    const main = [];
    for (let r = 1; r <= best.rounds; r++) {
      base.slice(0, best.n).forEach((lib, i, arr) => {
        const lastOfRound = i === arr.length - 1;
        const rest = lastOfRound ? (r < best.rounds ? REST_BETWEEN_ROUNDS : TRANSITION) : restIn;
        main.push(item(lib, dose(lib, P), best.rounds > 1 ? `Circuito · vuelta ${r} de ${best.rounds}` : "Circuito", rest));
      });
    }
    return { kind, rounds: best.rounds, exercises: [...wu, ...main, ...cd] };
  }

  /* Decide qué tipo de sesión va cada día, cuidando 48 h de descanso por grupo muscular */
  function assignKinds(weekdays, P, areas) {
    const days = [...weekdays].sort((a, b) => a - b);
    const n = days.length;
    const kinds = new Array(n).fill(null);
    // Con 6 o 7 días, dos sesiones suaves; con 5 días siendo principiante, una
    const suaves = n >= 6 ? 2 : n === 5 && P.L === 1 ? 1 : 0;
    if (suaves) {
      const step = n / suaves;
      for (let k = 0; k < suaves; k++) kinds[Math.min(n - 1, Math.round(step * (k + 1)) - 1)] = "suave";
    }
    const mod = (d) => ((d % 7) + 7) % 7;
    const idx = (d) => days.indexOf(mod(d));
    const strength = (d) => idx(d) >= 0 && kinds[idx(d)] !== "suave";
    const GROUPS = { completo: ["baja", "alta"], inferior: ["baja"], superior: ["alta"], suave: [] };
    let alt = !areas.length || areas.some((a) => ["piernas", "abdomen"].includes(a)) ? "inferior" : "superior";
    days.forEach((d, i) => {
      if (kinds[i]) return;
      // Sin días de fuerza al lado: cuerpo completo
      if (!strength(d - 1) && !strength(d + 1)) { kinds[i] = "completo"; return; }
      // Con un día de fuerza al lado: parte baja o alta, sin repetir la del vecino ya decidido
      const taken = new Set([d - 1, d + 1].flatMap((x) => (strength(x) && kinds[idx(x)] ? GROUPS[kinds[idx(x)]] : [])));
      const free = ["inferior", "superior"].filter((k) => !GROUPS[k].some((g) => taken.has(g)));
      if (!free.length) { kinds[i] = "suave"; return; }
      kinds[i] = free.includes(alt) ? alt : free[0];
      alt = kinds[i] === "inferior" ? "superior" : "inferior";
    });
    return days.map((d, i) => ({ day: d, kind: kinds[i] }));
  }

  function build(sv) {
    const P = profileOf(sv);
    const areas = (sv.areas || []).filter((a) => a !== "completo");
    const weekdays = Array.isArray(sv.weekdays) && sv.weekdays.length ? sv.weekdays : [0, 2, 4].slice(0, sv.days || 3);
    const plan = assignKinds(weekdays, P, areas);
    const seen = {};
    const sessions = plan.map(({ day, kind }) => {
      seen[kind] = (seen[kind] || 0) + 1;
      const variant = seen[kind] % 2 === 0;           // la 2.ª sesión del mismo tipo usa otras variantes
      const s = buildSession(kind, P, areas, variant);
      const letter = kind !== "suave" && plan.filter((p) => p.kind === kind).length > 1 ? (variant ? " B" : " A") : "";
      return { day, kind, title: KINDS[kind].title + letter, emoji: KINDS[kind].emoji, rounds: s.rounds, exercises: s.exercises };
    });
    return { sessions, profile: P, areas };
  }

  // ¿Sirve este ejercicio para esta persona? (equipamiento y saltos; con "gentle", además sin molestias marcadas)
  function canUse(lib, sv, gentle) {
    const P = profileOf(sv || {});
    return allowed(lib, P) && !(gentle && hurts(lib, P));
  }

  window.Plan = { build, KINDS, DAY_NAMES, secondsOf, canUse };
})();
