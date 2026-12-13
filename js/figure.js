/* =========================================================
   Mi Ritmo — monitos animados que muestran cada ejercicio
   El monito se dibuja con líneas (SVG) y pasa suavemente de
   una postura a otra. Cada ejercicio de la biblioteca tiene
   aquí su movimiento (misma clave que en exercises.js).
   ========================================================= */
(function () {
  "use strict";

  const G = 176;                       // altura del suelo
  const LEN = { thigh: 36, shin: 36, torso: 46, upper: 26, fore: 26, neck: 4, head: 12, foot: 9 };
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;
  const VIEW = "18 2 166 186";         // vista normal
  const WIDE = "2 -32 196 220";        // vista amplia (ejercicios en el suelo)

  /* ---------- Ayudas para describir posturas ----------
     hip: cadera · torso: inclinación (0 = derecho, 90 = acostado mirando a la derecha)
     piernas/brazos: {a, b} = ángulos del muslo/brazo y de la pierna/antebrazo
                     (0 = hacia abajo, 90 = hacia adelante, 180 = hacia arriba)
                     o {ik: [x, y]} = punto exacto donde debe quedar el pie/mano
     foot: inclinación del pie · arch: curva de la espalda · neck: giro de la cabeza */
  const lean = (pivot, len, t) => [pivot[0] + len * Math.sin(rad(t)), pivot[1] - len * Math.cos(rad(t))];
  const angTo = (p, q) => deg(Math.atan2(q[0] - p[0], q[1] - p[1])); // ángulo (desde abajo) para ir de p a q
  const P = (base, extra) => ({ ...base, ...extra });

  const STAND = { hip: [100, 104.1], torso: 0,
    legN: { a: 0, b: 0 }, legF: { a: 0, b: 0 },
    armN: { a: -6, b: 4 }, armF: { a: 6, b: 10 } };
  const STAND_IK = P(STAND, { legN: { ik: [100, G] }, legF: { ik: [97, G] } });
  // De frente: piernas y brazos a cada lado
  const FRONT = { hip: [100, 104.2], torso: 0,
    legN: { a: 4, b: 4 }, legF: { a: -4, b: -4 },
    armN: { a: 12, b: 8 }, armF: { a: -12, b: -8 } };

  // Cuadrupedia (manos y rodillas en el suelo)
  const QUAD = (hipX) => {
    const hip = [hipX, 140];
    return { hip, torso: 70, legN: { a: 0, b: -90 }, legF: { a: 0, b: -90 }, armN: { a: 0, b: 0 }, armF: { a: 0, b: 0 }, foot: 90 };
  };

  // Tabla recta apoyada en los tobillos (flexión, escaladores)
  function plankOnFeet(ankle, t) {
    const hip = lean(ankle, LEN.thigh + LEN.shin, t);
    return { hip, torso: t, legN: { a: -t, b: -t }, legF: { a: -t, b: -t } };
  }
  // Tabla recta apoyada en las rodillas
  function plankOnKnees(knee, t) {
    const hip = lean(knee, LEN.thigh, t);
    return { hip, torso: t, legN: { a: -t, b: -120 }, legF: { a: -t, b: -120 } };
  }
  // Plancha sobre antebrazos: codo bajo el hombro, antebrazo en el suelo
  function forearmPlank(base, shoulder) {
    const elbow = [shoulder[0], G - 5];
    const a = angTo(shoulder, elbow);
    return P(base, { armN: { a, b: 90 }, armF: { a, b: 90 } });
  }

  /* ---------- Movimientos ---------- */
  const ANIMS = {};
  const add = (key, name, def) => (ANIMS[key] = { name, ...def });

  // ===== Calentamiento y cardio =====
  add("marcha", "Marcha en el lugar", {
    frames: [
      { pose: STAND, move: 0.28 },
      { pose: P(STAND, { legN: { a: 78, b: 4 }, armF: { a: 50, b: 125 }, armN: { a: -38, b: -18 } }), move: 0.32, hold: 0.06 },
      { pose: STAND, move: 0.28 },
      { pose: P(STAND, { legF: { a: 78, b: 4 }, armN: { a: 50, b: 125 }, armF: { a: -38, b: -18 } }), move: 0.32, hold: 0.06 },
    ],
  });
  add("circulos_brazos", "Círculos de brazos", {
    frames: [0, 90, 180, 270].map((t) => ({
      pose: P(STAND, { armN: { a: t, b: t }, armF: { a: t + 12, b: t + 12 } }), move: 0.4,
    })),
  });
  add("tijeras_sin_salto", "Tijeras sin salto", {
    front: true,
    frames: [
      { pose: FRONT, move: 0.4 },
      { pose: P(FRONT, { hip: [100, 104.1], legN: { a: 24, b: 24 }, legF: { a: -3, b: -3 }, armN: { a: 150, b: 160 }, armF: { a: -150, b: -160 } }), move: 0.4, hold: 0.1 },
      { pose: FRONT, move: 0.4 },
      { pose: P(FRONT, { hip: [100, 104.1], legF: { a: -24, b: -24 }, legN: { a: 3, b: 3 }, armN: { a: 150, b: 160 }, armF: { a: -150, b: -160 } }), move: 0.4, hold: 0.1 },
    ],
  });
  add("saltos_tijera", "Saltos de tijera", {
    front: true,
    frames: [
      { pose: FRONT, move: 0.3 },
      { pose: P(FRONT, { hip: [100, 109.2], legN: { a: 22, b: 22 }, legF: { a: -22, b: -22 }, armN: { a: 165, b: 170 }, armF: { a: -165, b: -170 } }), move: 0.3 },
    ],
  });

  // ===== Piernas y glúteos =====
  const SQUAT_DOWN = { hip: [78, 140], torso: 40, legN: { ik: [100, G] }, legF: { ik: [97, G] }, armN: { a: 86, b: 90 }, armF: { a: 90, b: 94 } };
  add("sentadilla", "Sentadilla", {
    frames: [
      { pose: P(STAND_IK, { armN: { a: 8, b: 10 }, armF: { a: 12, b: 14 } }), move: 0.9, hold: 0.5 },
      { pose: SQUAT_DOWN, move: 0.9, hold: 0.4 },
    ],
  });
  add("sentadilla_silla", "Sentadilla a la silla", {
    prop: "chair",
    frames: [
      { pose: P(STAND_IK, { armN: { a: 8, b: 10 }, armF: { a: 12, b: 14 } }), move: 1.1, hold: 0.5 },
      { pose: SQUAT_DOWN, move: 1.0, hold: 0.5 },
    ],
  });
  const LUNGE_MID = P(STAND_IK, { hip: [94, 112], torso: 4, legF: { ik: [72, 166] }, armN: { a: 4, b: 4 }, armF: { a: 8, b: 8 } });
  add("zancada_atras", "Zancada hacia atrás", {
    frames: [
      { pose: P(STAND_IK, { armN: { a: 4, b: 4 }, armF: { a: 8, b: 8 } }), move: 0.45, hold: 0.3 },
      { pose: LUNGE_MID, move: 0.45 },
      { pose: P(LUNGE_MID, { hip: [82, 134], torso: 8, legF: { ik: [48, G] } }), move: 0.45, hold: 0.4 },
      { pose: LUNGE_MID, move: 0.45 },
    ],
  });
  const BRIDGE_DOWN = { hip: [104, 164], torso: -90, legN: { ik: [128, G] }, legF: { ik: [125, G] }, armN: { a: 90, b: 90 }, armF: { a: 90, b: 90 } };
  const BRIDGE_UP = { hip: [100, 146], torso: -113, legN: { ik: [128, G] }, legF: { ik: [125, G] }, armN: { a: 88, b: 90 }, armF: { a: 88, b: 90 } };
  add("puente", "Puente de glúteos", {
    prop: "mat",
    frames: [{ pose: BRIDGE_DOWN, move: 0.9, hold: 0.4 }, { pose: BRIDGE_UP, move: 0.9, hold: 0.7 }],
  });
  add("puente_una_pierna", "Puente de glúteos a una pierna", {
    prop: "mat",
    frames: [
      { pose: P(BRIDGE_DOWN, { legF: { a: 100, b: 100 } }), move: 0.9, hold: 0.4 },
      { pose: P(BRIDGE_UP, { legF: { a: 113, b: 113 } }), move: 0.9, hold: 0.7 },
    ],
  });
  add("elevacion_talones", "Elevación de talones", {
    frames: [
      { pose: STAND, move: 0.8, hold: 0.3 },
      { pose: P(STAND, { hip: [100, 97], foot: 40 }), move: 0.8, hold: 0.5 },
    ],
  });
  const WALL_SIT = { hip: [68, 140], torso: 0, legN: { a: 90, b: 0 }, legF: { a: 90, b: 0 }, armN: { a: 10, b: 12 }, armF: { a: 14, b: 16 } };
  add("sentadilla_pared", "Sentadilla isométrica en pared", {
    prop: "wall_left",
    frames: [{ pose: WALL_SIT, move: 1.6 }, { pose: P(WALL_SIT, { armN: { a: 12, b: 16 }, armF: { a: 16, b: 20 } }), move: 1.6 }],
  });
  add("patada_gluteo", "Patada de glúteo en cuadrupedia", {
    prop: "mat",
    view: WIDE,
    frames: [
      { pose: QUAD(84), move: 0.6, hold: 0.2 },
      { pose: P(QUAD(84), { legN: { a: -110, b: 180 } }), move: 0.6, hold: 0.4 },
    ],
  });
  const SIDE_LYING = { hip: [106, 166], torso: -90, legN: { a: 90, b: 90 }, legF: { a: 90, b: 90 },
    armN: { a: 90, b: 90 }, armF: { a: -90, b: -90 }, foot: 0 };
  add("elevacion_lateral_pierna", "Elevación lateral de pierna", {
    prop: "mat",
    view: WIDE,
    frames: [
      { pose: SIDE_LYING, move: 0.8, hold: 0.2 },
      { pose: P(SIDE_LYING, { legN: { a: 125, b: 125 } }), move: 0.8, hold: 0.4 },
    ],
  });

  // ===== Pecho y brazos =====
  add("flexion_pared", "Flexión en pared", {
    prop: "wall",
    armBend: 1,
    frames: [
      { pose: { hip: [85.6, 109.4], torso: 18, legN: { a: -18, b: -18 }, legF: { a: -18, b: -18 }, armN: { ik: [150, 72] }, armF: { ik: [150, 70] } }, move: 0.9, hold: 0.35 },
      { pose: { hip: [96.9, 114.2], torso: 28, legN: { a: -28, b: -28 }, legF: { a: -28, b: -28 }, armN: { ik: [150, 72] }, armF: { ik: [150, 70] } }, move: 0.9, hold: 0.3 },
    ],
  });
  add("flexion_inclinada", "Flexión inclinada", {
    prop: "bench",
    frames: [
      { pose: P(plankOnFeet([48, 172], 45), { armN: { ik: [148, 141] }, armF: { ik: [146, 141] } }), move: 0.9, hold: 0.3 },
      { pose: P(plankOnFeet([48, 172], 56), { armN: { ik: [148, 141] }, armF: { ik: [146, 141] } }), move: 0.9, hold: 0.3 },
    ],
  });
  add("flexion_rodillas", "Flexión con rodillas apoyadas", {
    prop: "mat",
    frames: [
      { pose: P(plankOnKnees([62, 171], 55), { armN: { ik: [129, G] }, armF: { ik: [127, G] } }), move: 0.9, hold: 0.3 },
      { pose: P(plankOnKnees([62, 171], 70), { armN: { ik: [129, G] }, armF: { ik: [127, G] } }), move: 0.9, hold: 0.3 },
    ],
  });
  add("flexion", "Flexión de brazos", {
    view: WIDE,
    frames: [
      { pose: P(plankOnFeet([26, 172], 66), { armN: { ik: [134, G] }, armF: { ik: [132, G] } }), move: 0.9, hold: 0.3 },
      { pose: P(plankOnFeet([26, 172], 78), { armN: { ik: [134, G] }, armF: { ik: [132, G] } }), move: 0.9, hold: 0.3 },
    ],
  });
  add("fondos_silla", "Fondos de tríceps en silla", {
    prop: "bench_left",
    frames: [
      { pose: { hip: [84, 134], torso: 0, legN: { ik: [140, G] }, legF: { ik: [137, G] }, armN: { ik: [80, 140] }, armF: { ik: [78, 140] } }, move: 0.9, hold: 0.3 },
      { pose: { hip: [86, 158], torso: 0, legN: { ik: [140, G] }, legF: { ik: [137, G] }, armN: { ik: [80, 140] }, armF: { ik: [78, 140] } }, move: 0.9, hold: 0.3 },
    ],
  });
  add("curl_biceps", "Curl de bíceps", {
    weights: true,
    frames: [
      { pose: P(STAND, { armN: { a: 4, b: 4 }, armF: { a: 8, b: 8 } }), move: 0.8, hold: 0.2 },
      { pose: P(STAND, { armN: { a: 4, b: 150 }, armF: { a: 8, b: 150 } }), move: 0.8, hold: 0.3 },
    ],
  });
  add("press_hombros", "Press de hombros", {
    front: true,
    weights: true,
    frames: [
      { pose: P(FRONT, { armN: { a: 90, b: 178 }, armF: { a: -90, b: -178 } }), move: 0.8, hold: 0.2 },
      { pose: P(FRONT, { armN: { a: 165, b: 172 }, armF: { a: -165, b: -172 } }), move: 0.8, hold: 0.3 },
    ],
  });

  // ===== Espalda =====
  const HINGE = { hip: [88, 110], torso: 60, legN: { ik: [100, G] }, legF: { ik: [97, G] }, armN: { a: 0, b: 0 }, armF: { a: 4, b: 4 } };
  add("remo_inclinado", "Remo inclinado", {
    weights: true,
    frames: [
      { pose: HINGE, move: 0.8, hold: 0.2 },
      { pose: P(HINGE, { armN: { a: -60, b: 0 }, armF: { a: -56, b: 4 } }), move: 0.8, hold: 0.3 },
    ],
  });
  const SEATED = { hip: [60, 168], torso: 0, legN: { a: 90, b: 90 }, legF: { a: 90, b: 90 }, armN: { a: 80, b: 85 }, armF: { a: 84, b: 88 } };
  add("remo_banda", "Remo con banda elástica", {
    band: true,
    prop: "mat",
    frames: [
      { pose: SEATED, move: 0.8, hold: 0.2 },
      { pose: P(SEATED, { torso: -5, armN: { a: -40, b: 75 }, armF: { a: -36, b: 79 } }), move: 0.8, hold: 0.3 },
    ],
  });
  const PRONE = { hip: [82, 166], torso: 90, legN: { a: -90, b: -90 }, legF: { a: -90, b: -90 }, armN: { a: 90, b: 90 }, armF: { a: 90, b: 90 }, foot: 90 };
  add("superman", "Superman (extensión de espalda)", {
    prop: "mat",
    view: WIDE,
    frames: [
      { pose: PRONE, move: 0.9, hold: 0.3 },
      { pose: P(PRONE, { torso: 80, legN: { a: -100, b: -100 }, legF: { a: -100, b: -100 }, armN: { a: 100, b: 100 }, armF: { a: 100, b: 100 } }), move: 0.9, hold: 0.6 },
    ],
  });
  add("perro_caza", "Perro de caza (bird dog)", {
    prop: "mat",
    view: WIDE,
    frames: [
      { pose: QUAD(84), move: 0.7 },
      { pose: P(QUAD(84), { armN: { a: 95, b: 95 }, legF: { a: -95, b: -95 } }), move: 0.7, hold: 0.6 },
      { pose: QUAD(84), move: 0.7 },
      { pose: P(QUAD(84), { armF: { a: 95, b: 95 }, legN: { a: -95, b: -95 } }), move: 0.7, hold: 0.6 },
    ],
  });

  // ===== Abdomen y zona media =====
  const SHOULDER_PLANK = [126, 145];
  const plankForearmPose = (t, dip) => {
    const ankle = [SHOULDER_PLANK[0] - 118 * Math.sin(rad(t)), SHOULDER_PLANK[1] + 118 * Math.cos(rad(t))];
    const base = plankOnFeet(ankle, t);
    return forearmPlank(P(base, { hip: [base.hip[0], base.hip[1] + (dip || 0)] }), SHOULDER_PLANK);
  };
  add("plancha", "Plancha sobre antebrazos", {
    prop: "mat",
    view: WIDE,
    frames: [{ pose: plankForearmPose(77, 0), move: 1.4 }, { pose: plankForearmPose(77, 1.5), move: 1.4 }],
  });
  const plankKneesPose = (dip) => {
    const t = 71.6;
    const knee = [SHOULDER_PLANK[0] - 82 * Math.sin(rad(t)), SHOULDER_PLANK[1] + 82 * Math.cos(rad(t))];
    const base = plankOnKnees(knee, t);
    return forearmPlank(P(base, { hip: [base.hip[0], base.hip[1] + (dip || 0)] }), SHOULDER_PLANK);
  };
  add("plancha_rodillas", "Plancha con rodillas apoyadas", {
    prop: "mat",
    view: WIDE,
    frames: [{ pose: plankKneesPose(0), move: 1.4 }, { pose: plankKneesPose(1.5), move: 1.4 }],
  });
  add("plancha_lateral", "Plancha lateral", {
    prop: "mat",
    view: WIDE,
    front: true,
    frames: [
      { pose: P(plankForearmPose(77, 7), { armF: { a: 150, b: 160 } }), move: 0.9, hold: 0.2 },
      { pose: P(plankForearmPose(77, 0), { armF: { a: 178, b: 180 } }), move: 0.9, hold: 0.8 },
    ],
  });
  const DEAD_BUG = { hip: [112, 166], torso: -90, legN: { a: 180, b: 90 }, legF: { a: 180, b: 90 }, armN: { a: 180, b: 180 }, armF: { a: 180, b: 180 } };
  add("bicho_muerto", "Bicho muerto (dead bug)", {
    prop: "mat",
    view: WIDE,
    frames: [
      { pose: DEAD_BUG, move: 0.9 },
      { pose: P(DEAD_BUG, { armN: { a: -95, b: -95 }, legF: { a: 95, b: 95 } }), move: 0.9, hold: 0.4 },
      { pose: DEAD_BUG, move: 0.9 },
      { pose: P(DEAD_BUG, { armF: { a: -95, b: -95 }, legN: { a: 95, b: 95 } }), move: 0.9, hold: 0.4 },
    ],
  });
  const CRUNCH = { hip: [100, 166], torso: -90, legN: { ik: [136, G] }, legF: { ik: [133, G] }, armN: { a: 90, b: 90 }, armF: { a: 92, b: 92 } };
  add("encogimiento", "Encogimiento abdominal", {
    prop: "mat",
    frames: [
      { pose: CRUNCH, move: 0.8, hold: 0.3 },
      { pose: P(CRUNCH, { torso: -64, armN: { a: 78, b: 78 }, armF: { a: 80, b: 80 } }), move: 0.8, hold: 0.3 },
    ],
  });
  const CLIMB = P(plankOnFeet([26, 172], 66), { armN: { ik: [134, G] }, armF: { ik: [132, G] } });
  add("escaladores", "Escaladores", {
    view: WIDE,
    frames: [
      { pose: CLIMB, move: 0.22 },
      { pose: P(CLIMB, { legN: { a: 70, b: -60 } }), move: 0.22 },
      { pose: CLIMB, move: 0.22 },
      { pose: P(CLIMB, { legF: { a: 70, b: -60 } }), move: 0.22 },
    ],
  });

  // ===== Equilibrio =====
  const ONE_LEG = P(STAND, { legF: { a: 70, b: 0 }, armN: { a: 30, b: 34 }, armF: { a: 26, b: 30 } });
  add("equilibrio_un_pie", "Equilibrio en un pie", {
    frames: [{ pose: ONE_LEG, move: 1.4 }, { pose: P(ONE_LEG, { hip: [101, 104.1], torso: 2 }), move: 1.4 }],
  });

  // ===== Estiramientos y vuelta a la calma =====
  add("estiramiento", "Brazos arriba y flexión adelante", {
    legBend: -1,
    frames: [
      { pose: P(STAND_IK, { armN: { a: 6, b: 6 }, armF: { a: 10, b: 10 } }), move: 1.0, hold: 0.3 },
      { pose: P(STAND_IK, { hip: [100, 103], torso: -4, armN: { a: 175, b: 178 }, armF: { a: 172, b: 176 } }), move: 1.3, hold: 1.0 },
      { pose: P(STAND_IK, { hip: [90, 105], torso: 105, armN: { a: 25, b: 22 }, armF: { a: 28, b: 25 } }), move: 1.3, hold: 1.3 },
    ],
  });
  const QUAD_STRETCH_HAND = (() => {
    const knee = [100 + 36 * Math.sin(rad(-20)), 104.1 + 36 * Math.cos(rad(-20))];
    return [knee[0] + 36 * Math.sin(rad(-168)), knee[1] + 36 * Math.cos(rad(-168)) + 2];
  })();
  add("estiramiento_cuadriceps", "Estiramiento de cuádriceps", {
    frames: [
      { pose: STAND, move: 0.9, hold: 0.3 },
      { pose: P(STAND, { legF: { a: -20, b: -168 }, footF: 0, armF: { ik: QUAD_STRETCH_HAND }, armN: { a: 40, b: 50 } }), move: 0.9, hold: 2.2 },
    ],
  });
  add("estiramiento_pecho", "Apertura de pecho", {
    frames: [
      { pose: STAND, move: 0.9, hold: 0.3 },
      { pose: P(STAND, { torso: -6, armN: { a: -38, b: -38 }, armF: { a: -32, b: -32 } }), move: 0.9, hold: 2.0 },
    ],
  });
  const CHILD = { hip: [66, 150], torso: 104, legN: { a: 50, b: -90 }, legF: { a: 50, b: -90 },
    armN: { ik: [158, G - 3] }, armF: { ik: [155, G - 3] }, foot: 90 };
  add("postura_nino", "Postura del niño", {
    prop: "mat",
    frames: [{ pose: CHILD, move: 1.8 }, { pose: P(CHILD, { hip: [66, 148], torso: 102 }), move: 1.8 }],
  });
  add("gato_vaca", "Gato-vaca", {
    prop: "mat",
    view: WIDE,
    frames: [
      { pose: P(QUAD(84), { arch: 11, neck: 45, armN: { ik: [127, G] }, armF: { ik: [125, G] } }), move: 1.2, hold: 0.4 },
      { pose: P(QUAD(84), { arch: -9, neck: -35, armN: { ik: [127, G] }, armF: { ik: [125, G] } }), move: 1.2, hold: 0.4 },
    ],
  });

  // Movimiento genérico para ejercicios personalizados
  add("general", "Movimiento general", {
    frames: [
      { pose: P(STAND, { hip: [100, 106] }), move: 0.7 },
      { pose: P(STAND, { armN: { a: 170, b: 175 }, armF: { a: 165, b: 172 } }), move: 0.7, hold: 0.2 },
    ],
  });

  /* Elige un monito según el nombre del ejercicio (para ejercicios personalizados) */
  function guess(name) {
    const n = String(name || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const rules = [
      [/tijera.*salto|jumping/, "saltos_tijera"], [/tijera/, "tijeras_sin_salto"],
      [/marcha|caminar|rodilla.*arriba/, "marcha"], [/circulo.*braz/, "circulos_brazos"],
      [/sentadilla.*(pared|isometr)/, "sentadilla_pared"], [/sentadilla.*silla/, "sentadilla_silla"], [/sentadilla|squat/, "sentadilla"],
      [/zancada|estocada|lunge/, "zancada_atras"], [/puente.*(una|1)/, "puente_una_pierna"], [/puente|gluteo/, "puente"],
      [/talon|pantorrilla/, "elevacion_talones"], [/patada/, "patada_gluteo"], [/lateral.*pierna|abduccion/, "elevacion_lateral_pierna"],
      [/flexion.*pared/, "flexion_pared"], [/flexion.*(inclinad|mesa|banco)/, "flexion_inclinada"], [/flexion.*rodilla/, "flexion_rodillas"], [/flexion|push/, "flexion"],
      [/fondo|tricep/, "fondos_silla"], [/curl|bicep/, "curl_biceps"], [/press|hombro/, "press_hombros"],
      [/remo.*banda/, "remo_banda"], [/remo/, "remo_inclinado"], [/superman|extension.*espalda/, "superman"], [/perro|bird/, "perro_caza"],
      [/plancha.*lateral/, "plancha_lateral"], [/plancha.*rodilla/, "plancha_rodillas"], [/plancha|plank/, "plancha"],
      [/bicho|dead.?bug/, "bicho_muerto"], [/encogimiento|crunch|abdominal/, "encogimiento"], [/escalador|climber/, "escaladores"],
      [/equilibrio|balance/, "equilibrio_un_pie"], [/cuadricep/, "estiramiento_cuadriceps"], [/pecho/, "estiramiento_pecho"],
      [/nino|child/, "postura_nino"], [/gato|vaca/, "gato_vaca"], [/estir|elongar|stretch/, "estiramiento"],
    ];
    const hit = rules.find(([re]) => re.test(n));
    return hit ? hit[1] : "general";
  }

  /* ---------- Cálculo de posiciones ---------- */
  const fromAngle = (p, len, d) => [p[0] + len * Math.sin(rad(d)), p[1] + len * Math.cos(rad(d))];

  function ik(base, target, l1, l2, bend) {
    const dx = target[0] - base[0], dy = target[1] - base[1];
    const d = Math.max(0.01, Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01));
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

  // El pie sale del tobillo, perpendicular a la pierna (pitch lo inclina)
  function footOf(knee, ankle, pitch, mirror) {
    const len = Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1]) || 1;
    const sx = (ankle[0] - knee[0]) / len, sy = (ankle[1] - knee[1]) / len;
    const r = rad(mirror ? -(-90 + pitch) : -90 + pitch);
    const fx = sx * Math.cos(r) - sy * Math.sin(r), fy = sx * Math.sin(r) + sy * Math.cos(r);
    return [ankle[0] + LEN.foot * fx, ankle[1] + LEN.foot * fy];
  }

  function solve(pose, anim) {
    const t = rad(pose.torso);
    const dir = [Math.sin(t), -Math.cos(t)];
    const hip = pose.hip;
    const sh = [hip[0] + LEN.torso * dir[0], hip[1] + LEN.torso * dir[1]];
    // Curva de la espalda (gato-vaca): punto de control hacia "arriba" del torso
    const arch = pose.arch || 0;
    const ctrl = [(hip[0] + sh[0]) / 2 + dir[1] * arch, (hip[1] + sh[1]) / 2 - dir[0] * arch];
    const nr = rad(pose.neck || 0);
    const hd = [dir[0] * Math.cos(nr) - dir[1] * Math.sin(nr), dir[0] * Math.sin(nr) + dir[1] * Math.cos(nr)];
    const hl = LEN.neck + LEN.head;
    const head = [sh[0] + hl * hd[0], Math.min(sh[1] + hl * hd[1], G - LEN.head)];
    const lb = anim.legBend ?? -1, ab = anim.armBend ?? 1;
    const legN = limb(hip, pose.legN, LEN.thigh, LEN.shin, lb);
    const legF = limb(hip, pose.legF, LEN.thigh, LEN.shin, lb);
    const fN = pose.footN ?? pose.foot ?? 0, fF = pose.footF ?? pose.foot ?? 0;
    return {
      hip, sh, ctrl, head, legN, legF,
      footN: footOf(legN[0], legN[1], fN, false),
      footF: footOf(legF[0], legF[1], fF, !!anim.front),
      armN: limb(sh, pose.armN, LEN.upper, LEN.fore, ab),
      armF: limb(sh, pose.armF, LEN.upper, LEN.fore, ab),
    };
  }

  /* Mezcla de dos posturas (k entre 0 y 1). Los ángulos toman el camino más corto. */
  const mixN = (a, b, k) => a + (b - a) * k;
  const mixA = (a, b, k) => a + ((((b - a) % 360) + 540) % 360 - 180) * k;
  const mixP = (a, b, k) => [mixN(a[0], b[0], k), mixN(a[1], b[1], k)];
  function mixSpec(a, b, k) {
    if (a.ik && b.ik) return { ik: mixP(a.ik, b.ik, k) };
    return { a: mixA(a.a, b.a, k), b: mixA(a.b, b.b, k) };
  }
  const opt = (a, b, k) => mixN(a || 0, b || 0, k);
  function mixPose(a, b, k) {
    return {
      hip: mixP(a.hip, b.hip, k), torso: mixA(a.torso, b.torso, k),
      legN: mixSpec(a.legN, b.legN, k), legF: mixSpec(a.legF, b.legF, k),
      armN: mixSpec(a.armN, b.armN, k), armF: mixSpec(a.armF, b.armF, k),
      foot: opt(a.foot, b.foot, k), footN: a.footN != null || b.footN != null ? opt(a.footN ?? a.foot, b.footN ?? b.foot, k) : undefined,
      footF: a.footF != null || b.footF != null ? opt(a.footF ?? a.foot, b.footF ?? b.foot, k) : undefined,
      arch: opt(a.arch, b.arch, k), neck: opt(a.neck, b.neck, k),
    };
  }
  const ease = (x) => 0.5 - Math.cos(Math.PI * x) / 2;

  function poseAt(anim, time) {
    const fr = anim.frames;
    const total = fr.reduce((s, f) => s + (f.hold || 0) + f.move, 0);
    let t = ((time % total) + total) % total;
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
  const f1 = (n) => n.toFixed(1);
  const seg = (pts) => `M${pts.map((p) => f1(p[0]) + " " + f1(p[1])).join("L")}`;

  function draw(svg, s, anim) {
    const q = (sel) => svg.querySelector(sel);
    q(".f-legF").setAttribute("d", seg([s.hip, ...s.legF, s.footF]));
    q(".f-armF").setAttribute("d", seg([s.sh, ...s.armF]));
    q(".f-body").setAttribute("d", `M${f1(s.hip[0])} ${f1(s.hip[1])}Q${f1(s.ctrl[0])} ${f1(s.ctrl[1])} ${f1(s.sh[0])} ${f1(s.sh[1])}`);
    q(".f-legN").setAttribute("d", seg([s.hip, ...s.legN, s.footN]));
    q(".f-armN").setAttribute("d", seg([s.sh, ...s.armN]));
    const h = q(".f-head");
    h.setAttribute("cx", f1(s.head[0]));
    h.setAttribute("cy", f1(s.head[1]));
    if (anim.weights) {
      for (const [cls, arm] of [[".f-wN", s.armN], [".f-wF", s.armF]]) {
        const w = q(cls);
        w.setAttribute("cx", f1(arm[1][0]));
        w.setAttribute("cy", f1(arm[1][1]));
      }
    }
    if (anim.band) {
      q(".f-band").setAttribute("d", seg([s.armN[1], s.footN]) + seg([s.armF[1], s.footF]));
    }
  }

  function props(anim) {
    switch (anim.prop) {
      case "wall": return '<rect x="152" y="18" width="12" height="158" rx="4" fill="#DCD4FF"/>';
      case "wall_left": return '<rect x="44" y="18" width="12" height="158" rx="4" fill="#DCD4FF"/>';
      case "mat": return '<rect x="6" y="172" width="188" height="6" rx="3" fill="#FFC2B3"/>';
      case "bench": return '<rect x="128" y="142" width="48" height="34" rx="5" fill="#DCD4FF"/>';
      case "bench_left": return '<rect x="30" y="140" width="50" height="36" rx="5" fill="#DCD4FF"/>';
      case "chair": return '<g fill="#DCD4FF"><rect x="44" y="96" width="7" height="80" rx="3"/><rect x="44" y="143" width="44" height="7" rx="3"/><rect x="81" y="146" width="6" height="30" rx="3"/></g>';
      default: return "";
    }
  }

  function html(key, still) {
    const k = key in ANIMS ? key : "general";
    const anim = ANIMS[k];
    const lightLimb = anim.front ? "#9877F2" : "#B7A4F7";
    return `
      <svg class="figure"${still ? ' data-still="1" aria-hidden="true"' : ` role="img" aria-label="Animación: ${anim.name}"`} data-anim="${k}" viewBox="${anim.view || VIEW}">
        <ellipse cx="100" cy="${G + 2}" rx="${anim.view === WIDE ? 92 : 78}" ry="6" fill="#E3DCFF"/>
        ${props(anim)}
        <g fill="none" stroke-linecap="round" stroke-linejoin="round">
          ${anim.band ? '<path class="f-band" stroke="#FF7AC6" stroke-width="3" stroke-dasharray="1 0"/>' : ""}
          <path class="f-legF" stroke="${lightLimb}" stroke-width="10"/>
          <path class="f-armF" stroke="${lightLimb}" stroke-width="8.5"/>
          <path class="f-body" stroke="#5B2BD6" stroke-width="13"/>
          <path class="f-legN" stroke="#5B2BD6" stroke-width="10"/>
          <path class="f-armN" stroke="#7B4BF0" stroke-width="8.5"/>
        </g>
        ${anim.weights ? '<circle class="f-wF" r="6" fill="#17113A" opacity=".55"/><circle class="f-wN" r="6" fill="#17113A"/>' : ""}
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
    running.forEach((r) => draw(r.svg, solve(poseAt(r.anim, time - r.offset), r.anim), r.anim));
    raf = requestAnimationFrame(tick);
  }

  // Postura que mejor muestra el ejercicio cuando el monito está quieto
  const keyPose = (anim) => (anim.frames[1] ? anim.frames[1].pose : anim.frames[0].pose);

  /* Busca los monitos dentro de "root" y los pone en marcha */
  function start(root) {
    running = running.filter((r) => r.svg.isConnected);
    root.querySelectorAll("svg.figure").forEach((svg) => {
      if (running.some((r) => r.svg === svg)) return;
      const anim = ANIMS[svg.dataset.anim] || ANIMS.general;
      draw(svg, solve(keyPose(anim), anim), anim);
      if (!reduce.matches && !svg.dataset.still) running.push({ svg, anim, offset: (performance.now() - t0) / 1000 });
    });
    if (running.length && !raf) raf = requestAnimationFrame(tick);
  }

  function drawAt(svg, key, time) { const a = ANIMS[key] || ANIMS.general; draw(svg, solve(poseAt(a, time), a), a); }

  window.Figure = { ANIMS, guess, html, start, drawAt };
})();
