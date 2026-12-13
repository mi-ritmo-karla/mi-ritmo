/* =========================================================
   Mi Ritmo — monito animado que muestra cada ejercicio
   El monito se dibuja con líneas (SVG) y se mueve pasando
   suavemente de una postura a otra.
   ========================================================= */
(function () {
  "use strict";

  const G = 176;                       // altura del suelo
  const LEN = { thigh: 36, shin: 36, torso: 46, upper: 26, fore: 26, neck: 4, head: 12 };
  const rad = (d) => (d * Math.PI) / 180;

  /* ---------- Posturas de cada ejercicio ----------
     hip: posición de la cadera · torso: inclinación (0 = derecho)
     piernas/brazos: {a, b} = ángulos (0 = hacia abajo, 90 = hacia adelante)
                     o {ik: [x, y]} = punto donde debe quedar el pie/mano   */
  const STAND = { hip: [100, 104], torso: 0,
    legN: { a: 0, b: 0 }, legF: { a: 0, b: 0 },
    armN: { a: -6, b: 4 }, armF: { a: 6, b: 10 } };

  const ANIMS = {
    marcha: {
      name: "Marcha en el lugar",
      tip: "Sube las rodillas a la altura de la cadera y mueve los brazos al ritmo, como si caminaras.",
      frames: [
        { pose: STAND, move: 0.28 },
        { pose: { ...STAND, legN: { a: 78, b: 4 }, armF: { a: 50, b: 125 }, armN: { a: -38, b: -18 } }, move: 0.32, hold: 0.06 },
        { pose: STAND, move: 0.28 },
        { pose: { ...STAND, legF: { a: 78, b: 4 }, armN: { a: 50, b: 125 }, armF: { a: -38, b: -18 } }, move: 0.32, hold: 0.06 },
      ],
    },
    sentadilla: {
      name: "Sentadilla",
      tip: "Pies al ancho de los hombros. Baja como si fueras a sentarte, con la espalda recta y el peso en los talones.",
      legBend: -1,
      frames: [
        { pose: { hip: [100, 104.1], torso: 0, legN: { ik: [100, G] }, legF: { ik: [97, G] }, armN: { a: 8, b: 10 }, armF: { a: 12, b: 14 } }, move: 0.9, hold: 0.5 },
        { pose: { hip: [78, 140], torso: 40, legN: { ik: [100, G] }, legF: { ik: [97, G] }, armN: { a: 86, b: 90 }, armF: { a: 90, b: 94 } }, move: 0.9, hold: 0.4 },
      ],
    },
    flexion_pared: {
      name: "Flexión en pared",
      tip: "Manos en la pared a la altura del pecho. Dobla los codos acercando el pecho y empuja para volver.",
      prop: "wall",
      armBend: 1,
      frames: [
        { pose: { hip: [85.6, 109.4], torso: 18, legN: { a: -18, b: -18 }, legF: { a: -18, b: -18 }, armN: { ik: [150, 72] }, armF: { ik: [150, 70] } }, move: 0.9, hold: 0.35 },
        { pose: { hip: [96.9, 114.2], torso: 28, legN: { a: -28, b: -28 }, legF: { a: -28, b: -28 }, armN: { ik: [150, 72] }, armF: { ik: [150, 70] } }, move: 0.9, hold: 0.3 },
      ],
    },
    puente: {
      name: "Puente de glúteos",
      tip: "Boca arriba con las rodillas dobladas. Aprieta los glúteos y sube la cadera hasta formar una línea recta.",
      prop: "mat",
      legBend: -1,
      frames: [
        { pose: { hip: [104, 164], torso: -90, legN: { ik: [128, G] }, legF: { ik: [125, G] }, armN: { a: 90, b: 90 }, armF: { a: 90, b: 90 } }, move: 0.9, hold: 0.4 },
        { pose: { hip: [100, 146], torso: -113, legN: { ik: [128, G] }, legF: { ik: [125, G] }, armN: { a: 88, b: 90 }, armF: { a: 88, b: 90 } }, move: 0.9, hold: 0.7 },
      ],
    },
    estiramiento: {
      name: "Estiramiento",
      tip: "Estira los brazos hacia arriba y luego baja lento hacia los pies. Respira profundo y sin rebotes.",
      legBend: -1,
      frames: [
        { pose: { hip: [100, 104.1], torso: 0, legN: { ik: [100, G] }, legF: { ik: [97, G] }, armN: { a: 6, b: 6 }, armF: { a: 10, b: 10 } }, move: 1.0, hold: 0.3 },
        { pose: { hip: [100, 103], torso: -4, legN: { ik: [100, G] }, legF: { ik: [97, G] }, armN: { a: 175, b: 178 }, armF: { a: 172, b: 176 } }, move: 1.3, hold: 1.0 },
        { pose: { hip: [90, 105], torso: 105, legN: { ik: [100, G] }, legF: { ik: [97, G] }, armN: { a: 25, b: 22 }, armF: { a: 28, b: 25 } }, move: 1.3, hold: 1.3 },
      ],
    },
    general: {
      name: "Movimiento general",
      tip: "Mantén una postura cómoda, respira de forma constante y escucha a tu cuerpo.",
      frames: [
        { pose: { ...STAND, hip: [100, 106] }, move: 0.7 },
        { pose: { ...STAND, armN: { a: 170, b: 175 }, armF: { a: 165, b: 172 } }, move: 0.7, hold: 0.2 },
      ],
    },
  };

  /* Elige un monito según el nombre del ejercicio (sirve para ejercicios nuevos) */
  function guess(name) {
    const n = String(name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (/marcha|caminar|rodilla/.test(n)) return "marcha";
    if (/sentadilla|squat/.test(n)) return "sentadilla";
    if (/flexion|push/.test(n)) return "flexion_pared";
    if (/puente|gluteo/.test(n)) return "puente";
    if (/estir|elongar|stretch/.test(n)) return "estiramiento";
    return "general";
  }

  /* ---------- Cálculo de posiciones ---------- */
  const fromAngle = (p, len, deg) => [p[0] + len * Math.sin(rad(deg)), p[1] + len * Math.cos(rad(deg))];

  function ik(base, target, l1, l2, bend) {
    const dx = target[0] - base[0], dy = target[1] - base[1];
    const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
    const theta = Math.atan2(dy, dx);
    const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
    const ang = theta + bend * Math.acos(cosA);
    const joint = [base[0] + l1 * Math.cos(ang), base[1] + l1 * Math.sin(ang)];
    const dir = Math.atan2(target[1] - joint[1], target[0] - joint[0]);
    return [joint, [joint[0] + l2 * Math.cos(dir), joint[1] + l2 * Math.sin(dir)]];
  }

  function limb(base, spec, l1, l2, bend) {
    if (spec.ik) return ik(base, spec.ik, l1, l2, bend);
    const j = fromAngle(base, l1, spec.a);
    return [j, fromAngle(j, l2, spec.b)];
  }

  function solve(pose, anim) {
    const t = rad(pose.torso);
    const dir = [Math.sin(t), -Math.cos(t)];
    const hip = pose.hip;
    const sh = [hip[0] + LEN.torso * dir[0], hip[1] + LEN.torso * dir[1]];
    const hd = LEN.torso + LEN.neck + LEN.head;
    const head = [hip[0] + hd * dir[0], Math.min(hip[1] + hd * dir[1], G - LEN.head)];
    const lb = anim.legBend ?? -1, ab = anim.armBend ?? 1;
    return {
      hip, sh, head,
      legN: limb(hip, pose.legN, LEN.thigh, LEN.shin, lb),
      legF: limb(hip, pose.legF, LEN.thigh, LEN.shin, lb),
      armN: limb(sh, pose.armN, LEN.upper, LEN.fore, ab),
      armF: limb(sh, pose.armF, LEN.upper, LEN.fore, ab),
    };
  }

  /* Mezcla de dos posturas (k entre 0 y 1) */
  const mixN = (a, b, k) => a + (b - a) * k;
  const mixP = (a, b, k) => [mixN(a[0], b[0], k), mixN(a[1], b[1], k)];
  function mixSpec(a, b, k) {
    if (a.ik && b.ik) return { ik: mixP(a.ik, b.ik, k) };
    return { a: mixN(a.a, b.a, k), b: mixN(a.b, b.b, k) };
  }
  function mixPose(a, b, k) {
    return {
      hip: mixP(a.hip, b.hip, k), torso: mixN(a.torso, b.torso, k),
      legN: mixSpec(a.legN, b.legN, k), legF: mixSpec(a.legF, b.legF, k),
      armN: mixSpec(a.armN, b.armN, k), armF: mixSpec(a.armF, b.armF, k),
    };
  }
  const ease = (x) => 0.5 - Math.cos(Math.PI * x) / 2;

  function poseAt(anim, time) {
    const fr = anim.frames;
    const total = fr.reduce((s, f) => s + (f.hold || 0) + f.move, 0);
    let t = time % total;
    for (let i = 0; i < fr.length; i++) {
      const f = fr[i], next = fr[(i + 1) % fr.length];
      const hold = f.hold || 0;
      if (t < hold) return f.pose;
      t -= hold;
      if (t < f.move) return mixPose(f.pose, next.pose, ease(t / f.move));
      t -= f.move;
    }
    return fr[0].pose;
  }

  /* ---------- Dibujo ---------- */
  const seg = (pts) => `M${pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L")}`;

  function draw(svg, s) {
    const q = (sel) => svg.querySelector(sel);
    q(".f-legF").setAttribute("d", seg([s.hip, ...s.legF]));
    q(".f-armF").setAttribute("d", seg([s.sh, ...s.armF]));
    q(".f-body").setAttribute("d", seg([s.hip, s.sh]));
    q(".f-legN").setAttribute("d", seg([s.hip, ...s.legN]));
    q(".f-armN").setAttribute("d", seg([s.sh, ...s.armN]));
    const h = q(".f-head");
    h.setAttribute("cx", s.head[0].toFixed(1));
    h.setAttribute("cy", s.head[1].toFixed(1));
  }

  function props(anim) {
    if (anim.prop === "wall") return '<rect x="152" y="18" width="12" height="158" rx="4" fill="#DCD4FF"/>';
    if (anim.prop === "mat") return '<rect x="22" y="172" width="126" height="6" rx="3" fill="#FFC2B3"/>';
    return "";
  }

  function html(key, still) {
    const anim = ANIMS[key] || ANIMS.general;
    return `
      <svg class="figure"${still ? ' data-still="1" aria-hidden="true"' : ""} data-anim="${key in ANIMS ? key : "general"}" viewBox="18 2 166 186" role="img" aria-label="Animación: ${anim.name}">
        <ellipse cx="100" cy="${G + 2}" rx="78" ry="6" fill="#E3DCFF"/>
        ${props(anim)}
        <g fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path class="f-legF" stroke="#B7A4F7" stroke-width="10"/>
          <path class="f-armF" stroke="#B7A4F7" stroke-width="8.5"/>
          <path class="f-body" stroke="#5B2BD6" stroke-width="13"/>
          <path class="f-legN" stroke="#5B2BD6" stroke-width="10"/>
          <path class="f-armN" stroke="#7B4BF0" stroke-width="8.5"/>
        </g>
        <circle class="f-head" r="${LEN.head}" fill="#FF6B4A"/>
      </svg>`;
  }

  /* ---------- Animación (un solo reloj para todos los monitos visibles) ---------- */
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let running = [];
  let raf = null;
  const t0 = performance.now();

  function tick(now) {
    running = running.filter((r) => r.svg.isConnected);
    if (!running.length) { raf = null; return; }
    const time = (now - t0) / 1000;
    running.forEach((r) => { if (!r.paused) draw(r.svg, solve(poseAt(r.anim, time - r.offset), r.anim)); });
    raf = requestAnimationFrame(tick);
  }

  /* Busca los monitos dentro de "root" y los pone en marcha */
  function start(root) {
    running = running.filter((r) => r.svg.isConnected);
    root.querySelectorAll("svg.figure").forEach((svg) => {
      if (running.some((r) => r.svg === svg)) return;
      const anim = ANIMS[svg.dataset.anim] || ANIMS.general;
      // Postura fija si el celular pide reducir movimiento
      const still = anim.frames[1] ? anim.frames[1].pose : anim.frames[0].pose;
      draw(svg, solve(still, anim));
      if (!reduce.matches && !svg.dataset.still) running.push({ svg, anim, offset: (performance.now() - t0) / 1000, paused: false });
    });
    if (running.length && !raf) raf = requestAnimationFrame(tick);
  }

  function drawAt(svg, key, time) { const a = ANIMS[key] || ANIMS.general; draw(svg, solve(poseAt(a, time), a)); }

  window.Figure = { ANIMS, guess, html, start, drawAt };
})();
