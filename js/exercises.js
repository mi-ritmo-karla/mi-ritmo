/* =========================================================
   Mi Ritmo — biblioteca de ejercicios para hacer en casa
   Ejercicios clásicos con el peso del cuerpo o con elementos
   simples. Cada uno trae: cómo se hace, errores comunes,
   versión más fácil y más difícil, y cuándo tener cuidado.
   El "id" es también la clave del monito (figure.js).

   Campos:
   cat      categoría (ver CATS)
   areas    zonas que trabaja (mismas claves que la encuesta)
   equip    lo que necesita (vacío = solo el cuerpo)
   level    1 principiante · 2 intermedio · 3 avanzado
   type     "reps" (repeticiones) o "time" (segundos) · value: valor inicial
   perSide  se hace con cada lado
   impact   tiene saltos o impacto
   care     molestias (de la encuesta) con las que conviene ir con cuidado
   ========================================================= */
(function () {
  "use strict";

  const CATS = [
    { v: "calentamiento", emoji: "🔥", label: "Calentamiento" },
    { v: "piernas", emoji: "🦵", label: "Piernas y glúteos" },
    { v: "pecho_brazos", emoji: "💪", label: "Pecho y brazos" },
    { v: "espalda", emoji: "🚣", label: "Espalda" },
    { v: "abdomen", emoji: "🎯", label: "Abdomen" },
    { v: "equilibrio", emoji: "🧘", label: "Equilibrio" },
    { v: "estiramiento", emoji: "🌙", label: "Estiramientos" },
  ];

  const EQUIP = { silla: "🪑 Silla firme", colchoneta: "🧘 Colchoneta", banda: "➰ Banda elástica", mancuernas: "🏋️ Mancuernas o botellas" };

  const LIST = [
    // ===================== Calentamiento =====================
    {
      id: "marcha", name: "Marcha en el lugar", cat: "calentamiento", areas: ["completo", "piernas"], equip: [], level: 1,
      type: "time", value: 60,
      tip: "Sube las rodillas por turnos y mueve los brazos al ritmo, como si caminaras sin avanzar.",
      steps: ["Párate con la espalda recta y los pies al ancho de las caderas.", "Sube una rodilla y luego la otra, a un ritmo cómodo.", "Mueve los brazos al lado contrario de la pierna, como al caminar.", "Respira de forma natural y sube el ritmo poco a poco."],
      errors: ["Encorvar la espalda o mirar al suelo.", "Caer con fuerza sobre los talones."],
      easier: null, harder: "saltos_tijera",
    },
    {
      id: "circulos_brazos", name: "Círculos de brazos", cat: "calentamiento", areas: ["completo", "brazos", "espalda"], equip: [], level: 1,
      type: "time", value: 30, care: ["hombros"],
      tip: "Haz círculos amplios y lentos con los brazos, hacia adelante y luego hacia atrás.",
      steps: ["De pie, con los brazos relajados a los costados.", "Dibuja círculos con los brazos, primero pequeños y luego más grandes.", "Después de la mitad del tiempo, cambia de dirección."],
      errors: ["Subir los hombros hacia las orejas.", "Hacer los círculos muy rápido o con tirones."],
      easier: null, harder: null,
    },
    {
      id: "tijeras_sin_salto", name: "Tijeras sin salto", cat: "calentamiento", areas: ["completo"], equip: [], level: 1,
      type: "time", value: 40,
      tip: "Lleva una pierna al costado mientras subes los brazos, y vuelve. Alterna los lados, sin saltar.",
      steps: ["De pie, con los pies juntos y los brazos abajo.", "Da un paso al costado con un pie mientras subes los brazos por los lados.", "Vuelve al centro bajando los brazos.", "Repite hacia el otro lado y mantén un ritmo parejo."],
      errors: ["Bloquear las rodillas.", "Dejar caer los brazos sin control."],
      easier: "marcha", harder: "saltos_tijera",
    },
    {
      id: "saltos_tijera", name: "Saltos de tijera", cat: "calentamiento", areas: ["completo"], equip: [], level: 2,
      type: "time", value: 30, impact: true, care: ["rodillas", "tobillos", "caderas"],
      tip: "Salta abriendo piernas y brazos a la vez, y vuelve a cerrar. Aterriza suave, en la punta de los pies.",
      steps: ["De pie, con los pies juntos y los brazos abajo.", "Salta y abre las piernas mientras subes los brazos.", "Vuelve a saltar para cerrar piernas y bajar los brazos.", "Aterriza suave, con las rodillas un poco dobladas."],
      errors: ["Aterrizar con las piernas rígidas.", "Caer sobre los talones."],
      easier: "tijeras_sin_salto", harder: null,
    },

    // ===================== Piernas y glúteos =====================
    {
      id: "sentadilla", name: "Sentadilla", cat: "piernas", areas: ["piernas", "completo"], equip: [], level: 1,
      type: "reps", value: 12, care: ["rodillas", "caderas"],
      tip: "Lleva la cadera hacia atrás como si te sentaras, con el pecho arriba, y vuelve a subir empujando el suelo.",
      steps: ["Pies al ancho de los hombros, con las puntas un poco hacia afuera.", "Lleva la cadera hacia atrás y abajo, como si fueras a sentarte.", "Baja hasta donde te resulte cómodo, con el pecho arriba.", "Empuja el suelo con todo el pie para volver a subir."],
      errors: ["Juntar las rodillas hacia adentro.", "Levantar los talones del suelo.", "Redondear mucho la espalda."],
      easier: "sentadilla_silla", harder: "zancada_atras",
    },
    {
      id: "sentadilla_silla", name: "Sentadilla a la silla", cat: "piernas", areas: ["piernas", "completo"], equip: ["silla"], level: 1,
      type: "reps", value: 10, care: ["rodillas", "caderas"],
      tip: "Siéntate lento en una silla firme y vuelve a pararte sin ayudarte con las manos.",
      steps: ["Párate delante de una silla firme, que no se deslice.", "Lleva la cadera hacia atrás y baja lento hasta tocar el asiento.", "Sin dejarte caer, empuja el suelo y vuelve a pararte.", "Si lo necesitas al principio, ayúdate con las manos en los muslos."],
      errors: ["Dejarse caer en la silla.", "Echar el cuerpo muy adelante para pararse."],
      easier: null, harder: "sentadilla",
    },
    {
      id: "zancada_atras", name: "Zancada hacia atrás", cat: "piernas", areas: ["piernas"], equip: [], level: 2,
      type: "reps", value: 8, perSide: true, care: ["rodillas", "caderas"],
      tip: "Da un paso largo hacia atrás y baja la rodilla de atrás hacia el suelo. Vuelve y cambia de pierna.",
      steps: ["De pie, con los pies al ancho de las caderas.", "Da un paso largo hacia atrás con una pierna.", "Baja hasta que ambas rodillas queden dobladas, sin golpear el suelo.", "Empuja con la pierna de adelante para volver.", "Haz las repeticiones con una pierna y luego con la otra, o alternando."],
      errors: ["Que la rodilla de adelante se vaya hacia adentro.", "Inclinar el cuerpo muy adelante."],
      easier: "sentadilla", harder: null,
    },
    {
      id: "puente", name: "Puente de glúteos", cat: "piernas", areas: ["piernas", "abdomen"], equip: [], level: 1,
      type: "reps", value: 12, care: ["espalda_baja"],
      tip: "Boca arriba y con las rodillas dobladas, sube la cadera apretando los glúteos y baja lento.",
      steps: ["Acuéstate boca arriba, con las rodillas dobladas y los pies apoyados.", "Brazos al costado del cuerpo.", "Aprieta los glúteos y sube la cadera hasta formar una línea de hombros a rodillas.", "Mantén un segundo arriba y baja lento."],
      errors: ["Arquear la espalda baja para subir más.", "Empujar con los hombros o el cuello."],
      easier: null, harder: "puente_una_pierna",
    },
    {
      id: "puente_una_pierna", name: "Puente de glúteos a una pierna", cat: "piernas", areas: ["piernas", "abdomen"], equip: [], level: 3,
      type: "reps", value: 8, perSide: true, care: ["espalda_baja", "caderas"],
      tip: "Como el puente, pero con una pierna estirada en el aire. Mantén la cadera nivelada.",
      steps: ["Acuéstate boca arriba, con las rodillas dobladas.", "Estira una pierna hacia adelante, a la altura de la otra rodilla.", "Sube la cadera empujando con el pie que está apoyado.", "Baja lento. Haz las repeticiones y cambia de pierna."],
      errors: ["Que la cadera se incline hacia un lado.", "Arquear la espalda baja."],
      easier: "puente", harder: null,
    },
    {
      id: "elevacion_talones", name: "Elevación de talones", cat: "piernas", areas: ["piernas"], equip: [], level: 1,
      type: "reps", value: 15, care: ["tobillos"],
      tip: "Sube en la punta de los pies, quédate un segundo arriba y baja lento.",
      steps: ["De pie, con los pies al ancho de las caderas. Puedes apoyar una mano en la pared.", "Sube los talones y quédate en la punta de los pies.", "Mantén un segundo y baja lento."],
      errors: ["Rebotar o bajar de golpe.", "Inclinar los tobillos hacia afuera."],
      easier: null, harder: null,
    },
    {
      id: "sentadilla_pared", name: "Sentadilla isométrica en pared", cat: "piernas", areas: ["piernas"], equip: [], level: 2,
      type: "time", value: 30, care: ["rodillas"],
      tip: "Apoya la espalda en la pared y baja como si te sentaras en una silla invisible. Mantén la posición.",
      steps: ["Apoya la espalda en una pared y aleja los pies unos dos pasos.", "Desliza la espalda hacia abajo hasta que las rodillas queden dobladas.", "Las rodillas quedan sobre los tobillos, no más adelante.", "Mantén la posición respirando con calma. Si molesta, sube un poco."],
      errors: ["Bajar más de lo cómodo.", "Aguantar la respiración."],
      easier: "sentadilla_silla", harder: null,
    },
    {
      id: "patada_gluteo", name: "Patada de glúteo en cuadrupedia", cat: "piernas", areas: ["piernas"], equip: [], level: 1,
      type: "reps", value: 12, perSide: true, care: ["munecas", "espalda_baja"],
      tip: "En cuatro apoyos, empuja un pie hacia el techo con la rodilla doblada, sin arquear la espalda.",
      steps: ["Apóyate en manos y rodillas: manos bajo los hombros y rodillas bajo la cadera.", "Con la rodilla doblada, sube un pie hacia el techo.", "Sube hasta que el muslo quede en línea con la espalda.", "Baja lento. Haz las repeticiones y cambia de pierna."],
      errors: ["Arquear la espalda baja al subir.", "Girar la cadera hacia un lado."],
      easier: null, harder: "puente_una_pierna",
    },
    {
      id: "elevacion_lateral_pierna", name: "Elevación lateral de pierna", cat: "piernas", areas: ["piernas"], equip: [], level: 1,
      type: "reps", value: 12, perSide: true, care: ["caderas"],
      tip: "De lado en el suelo, sube la pierna de arriba estirada y bájala lento.",
      steps: ["Acuéstate de lado, con la cabeza apoyada en el brazo.", "Puedes doblar la pierna de abajo para tener más estabilidad.", "Sube la pierna de arriba estirada, sin girar el pie hacia el techo.", "Baja lento. Haz las repeticiones y cambia de lado."],
      errors: ["Echar la cadera hacia atrás.", "Subir muy alto con impulso."],
      easier: null, harder: null,
    },

    // ===================== Pecho y brazos =====================
    {
      id: "flexion_pared", name: "Flexión en pared", cat: "pecho_brazos", areas: ["pecho", "brazos"], equip: [], level: 1,
      type: "reps", value: 10, care: ["hombros", "munecas"],
      tip: "Manos en la pared a la altura del pecho. Dobla los codos acercando el pecho y empuja para volver.",
      steps: ["Párate frente a una pared, a un paso largo de distancia.", "Apoya las manos en la pared, a la altura y al ancho de los hombros.", "Dobla los codos y acerca el pecho a la pared, con el cuerpo recto.", "Empuja la pared para volver."],
      errors: ["Doblar la cadera en vez de mantener el cuerpo recto.", "Abrir mucho los codos hacia los lados."],
      easier: null, harder: "flexion_inclinada",
    },
    {
      id: "flexion_inclinada", name: "Flexión inclinada", cat: "pecho_brazos", areas: ["pecho", "brazos"], equip: ["silla"], level: 2,
      type: "reps", value: 8, care: ["hombros", "munecas"],
      tip: "Manos en una mesa, banco o silla firme. Baja el pecho con el cuerpo recto y empuja para subir.",
      steps: ["Apoya las manos en el borde de una mesa, banco o silla firme pegada a la pared.", "Estira las piernas hacia atrás: el cuerpo forma una línea recta.", "Dobla los codos y baja el pecho hacia el borde.", "Empuja para volver arriba."],
      errors: ["Dejar caer la cadera.", "Usar una silla que se pueda mover."],
      easier: "flexion_pared", harder: "flexion_rodillas",
    },
    {
      id: "flexion_rodillas", name: "Flexión con rodillas apoyadas", cat: "pecho_brazos", areas: ["pecho", "brazos"], equip: [], level: 2,
      type: "reps", value: 8, care: ["hombros", "munecas", "rodillas"],
      tip: "En el suelo con las rodillas apoyadas, baja el pecho con el cuerpo recto desde la rodilla hasta la cabeza.",
      steps: ["Apoya manos y rodillas en el suelo, con las manos un poco más abiertas que los hombros.", "Lleva las manos adelante hasta que el cuerpo quede recto de rodillas a cabeza.", "Dobla los codos y baja el pecho hacia el suelo.", "Empuja para volver arriba."],
      errors: ["Levantar la cadera.", "Bajar solo la cabeza en vez del pecho."],
      easier: "flexion_inclinada", harder: "flexion",
    },
    {
      id: "flexion", name: "Flexión de brazos", cat: "pecho_brazos", areas: ["pecho", "brazos", "abdomen"], equip: [], level: 3,
      type: "reps", value: 8, care: ["hombros", "munecas"],
      tip: "Con el cuerpo recto como una tabla, baja el pecho hacia el suelo y empuja para subir.",
      steps: ["Manos en el suelo, un poco más abiertas que los hombros. Piernas estiradas atrás.", "Aprieta el abdomen: el cuerpo forma una línea de cabeza a talones.", "Dobla los codos y baja el pecho cerca del suelo.", "Empuja para volver arriba."],
      errors: ["Hundir la cadera o levantarla mucho.", "Abrir los codos en ángulo recto con el cuerpo."],
      easier: "flexion_rodillas", harder: null,
    },
    {
      id: "fondos_silla", name: "Fondos de tríceps en silla", cat: "pecho_brazos", areas: ["brazos"], equip: ["silla"], level: 2,
      type: "reps", value: 8, care: ["hombros", "munecas"],
      tip: "Manos en el borde de una silla firme detrás de ti. Dobla los codos para bajar y estíralos para subir.",
      steps: ["Siéntate en el borde de una silla firme, pegada a la pared, con las manos junto a la cadera.", "Avanza la cadera para salir del asiento, con las rodillas dobladas.", "Dobla los codos hacia atrás para bajar un poco.", "Estira los brazos para subir. Baja solo hasta donde el hombro esté cómodo."],
      errors: ["Bajar demasiado y forzar el hombro.", "Abrir los codos hacia los lados."],
      easier: null, harder: null,
    },
    {
      id: "curl_biceps", name: "Curl de bíceps", cat: "pecho_brazos", areas: ["brazos"], equip: ["mancuernas"], level: 1,
      type: "reps", value: 12,
      tip: "Con una botella o mancuerna en cada mano, dobla los codos para subir el peso y bájalo lento.",
      steps: ["De pie, con una mancuerna o botella con agua en cada mano.", "Codos pegados al cuerpo y palmas hacia adelante.", "Dobla los codos para subir el peso hacia los hombros.", "Baja lento, sin balancear el cuerpo."],
      errors: ["Balancear la espalda para subir.", "Separar los codos del cuerpo."],
      easier: null, harder: null,
    },
    {
      id: "press_hombros", name: "Press de hombros", cat: "pecho_brazos", areas: ["brazos", "espalda"], equip: ["mancuernas"], level: 2,
      type: "reps", value: 10, care: ["hombros", "cuello"],
      tip: "Con el peso a la altura de los hombros, empuja hacia arriba hasta estirar los brazos y baja lento.",
      steps: ["De pie o en una silla, con una mancuerna o botella en cada mano a la altura de los hombros.", "Aprieta el abdomen para no arquear la espalda.", "Empuja el peso hacia arriba hasta casi estirar los brazos.", "Baja lento hasta la altura de los hombros."],
      errors: ["Arquear la espalda baja.", "Subir los hombros hacia las orejas."],
      easier: null, harder: null,
    },

    // ===================== Espalda =====================
    {
      id: "remo_inclinado", name: "Remo inclinado", cat: "espalda", areas: ["espalda", "brazos"], equip: ["mancuernas"], level: 2,
      type: "reps", value: 10, care: ["espalda_baja"],
      tip: "Inclínate adelante con la espalda recta y lleva los codos hacia atrás, acercando el peso a la cintura.",
      steps: ["De pie, con una mancuerna o botella en cada mano y las rodillas un poco dobladas.", "Inclina el cuerpo adelante desde la cadera, con la espalda recta.", "Lleva los codos hacia atrás, acercando el peso a la cintura.", "Junta un poco los omóplatos arriba y baja lento."],
      errors: ["Redondear la espalda.", "Tirar con el cuello o los hombros."],
      easier: "remo_banda", harder: null,
    },
    {
      id: "remo_banda", name: "Remo con banda elástica", cat: "espalda", areas: ["espalda", "brazos"], equip: ["banda"], level: 1,
      type: "reps", value: 12,
      tip: "En el suelo, con las piernas estiradas y la banda en los pies, tira de los extremos hacia tu cintura.",
      steps: ["Siéntate con las piernas estiradas y pasa la banda por la planta de los pies.", "Toma un extremo con cada mano, con la espalda derecha.", "Lleva los codos hacia atrás, cerca del cuerpo.", "Junta los omóplatos un segundo y vuelve lento."],
      errors: ["Echar el cuerpo hacia atrás para tirar.", "Soltar la banda de golpe."],
      easier: null, harder: "remo_inclinado",
    },
    {
      id: "superman", name: "Superman (extensión de espalda)", cat: "espalda", areas: ["espalda"], equip: [], level: 1,
      type: "reps", value: 10, care: ["espalda_baja", "cuello"],
      tip: "Boca abajo, despega un poco del suelo los brazos, el pecho y las piernas. Mantén y baja lento.",
      steps: ["Acuéstate boca abajo, con los brazos estirados hacia adelante.", "Mira al suelo para no forzar el cuello.", "Despega un poco brazos, pecho y piernas al mismo tiempo.", "Mantén uno o dos segundos y baja lento."],
      errors: ["Subir demasiado y arquear mucho.", "Echar la cabeza hacia atrás."],
      easier: "perro_caza", harder: null,
    },
    {
      id: "perro_caza", name: "Perro de caza (bird dog)", cat: "espalda", areas: ["espalda", "abdomen"], equip: [], level: 1,
      type: "reps", value: 8, perSide: true, care: ["munecas"],
      tip: "En cuatro apoyos, estira un brazo adelante y la pierna contraria atrás. Vuelve y cambia de lado.",
      steps: ["Apóyate en manos y rodillas, con la espalda plana.", "Estira un brazo adelante y la pierna contraria atrás, a la altura del cuerpo.", "Mantén dos segundos sin que la cadera se gire.", "Vuelve al centro y cambia de lado."],
      errors: ["Subir la pierna más alto que la cadera.", "Hundir la espalda baja."],
      easier: null, harder: "superman",
    },

    // ===================== Abdomen =====================
    {
      id: "plancha_rodillas", name: "Plancha con rodillas apoyadas", cat: "abdomen", areas: ["abdomen", "completo"], equip: [], level: 1,
      type: "time", value: 20, care: ["hombros", "rodillas"],
      tip: "Apoya antebrazos y rodillas, con el cuerpo recto de rodillas a cabeza. Mantén respirando.",
      steps: ["Apoya los antebrazos en el suelo, con los codos bajo los hombros.", "Apoya las rodillas y lleva los pies hacia arriba o déjalos en el suelo.", "Aprieta el abdomen: el cuerpo recto de rodillas a cabeza.", "Respira con calma durante todo el tiempo."],
      errors: ["Levantar mucho la cadera.", "Aguantar la respiración."],
      easier: null, harder: "plancha",
    },
    {
      id: "plancha", name: "Plancha sobre antebrazos", cat: "abdomen", areas: ["abdomen", "completo"], equip: [], level: 2,
      type: "time", value: 30, care: ["hombros", "espalda_baja"],
      tip: "Apoya antebrazos y puntas de los pies, con el cuerpo recto como una tabla. Mantén respirando.",
      steps: ["Apoya los antebrazos en el suelo, con los codos bajo los hombros.", "Estira las piernas atrás y apóyate en la punta de los pies.", "Aprieta el abdomen y los glúteos: el cuerpo forma una línea recta.", "Respira con calma. Si la espalda baja molesta, apoya las rodillas."],
      errors: ["Dejar caer la cadera.", "Mirar hacia adelante y tensar el cuello."],
      easier: "plancha_rodillas", harder: "plancha_lateral",
    },
    {
      id: "plancha_lateral", name: "Plancha lateral", cat: "abdomen", areas: ["abdomen"], equip: [], level: 3,
      type: "time", value: 20, perSide: true, care: ["hombros"],
      tip: "De lado, apoyada en un antebrazo, sube la cadera hasta que el cuerpo quede recto. Mantén y cambia de lado.",
      steps: ["Acuéstate de lado, con el codo bajo el hombro.", "Junta las piernas, una sobre la otra (o dobla la de abajo para hacerla más fácil).", "Sube la cadera hasta que el cuerpo quede en línea recta.", "Mantén respirando y luego cambia de lado."],
      errors: ["Dejar caer la cadera.", "Hundir el hombro de apoyo."],
      easier: "plancha_rodillas", harder: null,
    },
    {
      id: "bicho_muerto", name: "Bicho muerto (dead bug)", cat: "abdomen", areas: ["abdomen"], equip: [], level: 1,
      type: "reps", value: 8, perSide: true,
      tip: "Boca arriba con brazos y rodillas arriba, estira un brazo y la pierna contraria sin despegar la espalda baja.",
      steps: ["Acuéstate boca arriba, con los brazos hacia el techo y las rodillas dobladas en el aire.", "Apoya bien la espalda baja en el suelo.", "Estira lento un brazo hacia atrás y la pierna contraria hacia adelante.", "Vuelve al centro y cambia de lado."],
      errors: ["Arquear la espalda baja al estirar.", "Hacerlo rápido y sin control."],
      easier: null, harder: null,
    },
    {
      id: "encogimiento", name: "Encogimiento abdominal", cat: "abdomen", areas: ["abdomen"], equip: [], level: 1,
      type: "reps", value: 12, care: ["cuello"],
      tip: "Boca arriba con las rodillas dobladas, despega un poco los hombros del suelo y baja lento.",
      steps: ["Acuéstate boca arriba, con las rodillas dobladas y los pies apoyados.", "Estira los brazos hacia las rodillas o cruza las manos en el pecho.", "Despega la cabeza y los hombros del suelo, apretando el abdomen.", "Baja lento."],
      errors: ["Tirar del cuello con las manos.", "Subir con impulso."],
      easier: null, harder: "bicho_muerto",
    },
    {
      id: "escaladores", name: "Escaladores", cat: "abdomen", areas: ["abdomen", "completo"], equip: [], level: 3,
      type: "time", value: 30, impact: true, care: ["munecas", "hombros", "caderas"],
      tip: "En posición de flexión con brazos estirados, lleva las rodillas al pecho por turnos, a buen ritmo.",
      steps: ["Manos en el suelo bajo los hombros y piernas estiradas atrás.", "Lleva una rodilla hacia el pecho y vuelve.", "Alterna las piernas a un ritmo que puedas mantener.", "Mantén la cadera a la altura de los hombros."],
      errors: ["Subir mucho la cadera.", "Que las manos queden adelante de los hombros."],
      easier: "plancha", harder: null,
    },

    // ===================== Equilibrio =====================
    {
      id: "equilibrio_un_pie", name: "Equilibrio en un pie", cat: "equilibrio", areas: ["piernas", "completo"], equip: [], level: 1,
      type: "time", value: 30, perSide: true, care: ["tobillos"],
      tip: "Párate en un pie cerca de una pared o silla, con la otra rodilla arriba. Mantén y cambia de pie.",
      steps: ["Párate cerca de una pared o silla, por si necesitas apoyo.", "Sube una rodilla y quédate en un pie.", "Fija la mirada en un punto y aprieta un poco el abdomen.", "Mantén y luego cambia de pie."],
      errors: ["Bloquear la rodilla de apoyo.", "Aguantar la respiración."],
      easier: null, harder: null,
    },

    // ===================== Estiramientos =====================
    {
      id: "estiramiento_cuadriceps", name: "Estiramiento de cuádriceps", cat: "estiramiento", areas: ["piernas"], equip: [], level: 1,
      type: "time", value: 30, perSide: true, care: ["rodillas"],
      tip: "De pie, toma un pie por detrás y acércalo al glúteo. Mantén sin rebotes y cambia de pierna.",
      steps: ["Párate cerca de una pared y apóyate con una mano.", "Dobla una rodilla y toma el pie por detrás con la otra mano.", "Acerca el talón al glúteo hasta sentir un estiramiento suave en el muslo.", "Mantén sin rebotar y cambia de pierna."],
      errors: ["Separar mucho la rodilla hacia afuera.", "Arquear la espalda baja."],
      easier: null, harder: null,
    },
    {
      id: "estiramiento", name: "Brazos arriba y flexión adelante", cat: "estiramiento", areas: ["completo", "espalda"], equip: [], level: 1,
      type: "time", value: 60, care: ["espalda_baja"],
      tip: "Sube los brazos y estírate hacia arriba. Luego baja el tronco suave hacia adelante, con las rodillas un poco dobladas.",
      steps: ["De pie, sube los brazos y estírate hacia el techo.", "Respira profundo.", "Dobla un poco las rodillas y baja el tronco hacia adelante.", "Deja colgar los brazos y la cabeza, sin forzar.", "Sube lento, vértebra por vértebra."],
      errors: ["Rebotar para llegar más abajo.", "Estirar las rodillas por completo."],
      easier: null, harder: null,
    },
    {
      id: "estiramiento_pecho", name: "Apertura de pecho", cat: "estiramiento", areas: ["pecho", "espalda"], equip: [], level: 1,
      type: "time", value: 30, care: ["hombros"],
      tip: "Junta las manos detrás de la espalda y abre el pecho, llevando los hombros hacia atrás.",
      steps: ["De pie, junta las manos detrás de la espalda.", "Lleva los hombros hacia atrás y abajo.", "Abre el pecho y sube un poco las manos, sin forzar.", "Respira con calma."],
      errors: ["Subir los hombros hacia las orejas.", "Arquear la espalda baja."],
      easier: null, harder: null,
    },
    {
      id: "postura_nino", name: "Postura del niño", cat: "estiramiento", areas: ["espalda"], equip: [], level: 1,
      type: "time", value: 45, care: ["rodillas"],
      tip: "De rodillas, siéntate sobre los talones y lleva el pecho hacia los muslos con los brazos estirados adelante.",
      steps: ["Ponte de rodillas y siéntate sobre los talones.", "Separa un poco las rodillas si te resulta más cómodo.", "Lleva el pecho hacia adelante y estira los brazos en el suelo.", "Relaja la frente y respira lento."],
      errors: ["Forzar si las rodillas molestan: pon un cojín bajo los glúteos."],
      easier: null, harder: null,
    },
    {
      id: "gato_vaca", name: "Gato-vaca", cat: "estiramiento", areas: ["espalda"], equip: [], level: 1,
      type: "time", value: 40, care: ["munecas"],
      tip: "En cuatro apoyos, redondea la espalda hacia el techo y luego húndela suave mirando adelante.",
      steps: ["Apóyate en manos y rodillas, con la espalda plana.", "Al soltar el aire, redondea la espalda y mira hacia el ombligo.", "Al tomar aire, hunde suave la espalda y mira hacia adelante.", "Muévete lento, al ritmo de la respiración."],
      errors: ["Hacer el movimiento muy rápido.", "Forzar el cuello hacia atrás."],
      easier: null, harder: null,
    },
  ];

  const BY_ID = Object.fromEntries(LIST.map((e) => [e.id, e]));
  LIST.forEach((e) => { e.equip = e.equip || []; e.care = e.care || []; });

  window.Exercises = { CATS, EQUIP, LIST, get: (id) => BY_ID[id] || null };
})();
