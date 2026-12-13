/* =========================================================
   Mi Ritmo — conexión con el servidor (Supabase)
   Se usa para la cuenta (respaldo de los datos de cada persona)
   y para el modo grupo. La app funciona sin internet y guarda
   los cambios en la cuenta cuando vuelve la conexión.
   La clave de abajo es pública: está pensada para ir dentro de la app.
   Lo que cada persona puede ver lo deciden las reglas del servidor
   (supabase/g1-grupos.sql y supabase/cuenta.sql).
   ========================================================= */
(function () {
  "use strict";

  const API_URL = "https://skypmuvjquuuxybzclnq.supabase.co";
  const KEY = "sb_publishable_ruf9s6zEPVTC3BZCTsG0SQ_mWgOBRmy";
  const APP_URL = "https://mi-ritmo-karla.github.io/mi-ritmo/";

  let client = null;
  let loading = null;

  // La librería de Supabase se carga solo cuando se usa el grupo
  function load() {
    if (client) return Promise.resolve(client);
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const done = () => {
        try {
          client = window.supabase.createClient(API_URL, KEY, {
            auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "miRitmo.nube" },
          });
          resolve(client);
        } catch (e) { reject(e); }
      };
      if (window.supabase) return done();
      const s = document.createElement("script");
      s.src = "js/vendor/supabase.js";
      s.onload = done;
      s.onerror = () => { loading = null; reject(new Error("sin_internet")); };
      document.head.appendChild(s);
    });
    return loading;
  }

  // Sesión guardada en el celular (no necesita internet)
  function hasSession() {
    try { return !!localStorage.getItem("miRitmo.nube"); } catch (e) { return false; }
  }

  // Convierte los errores en mensajes simples
  function friendly(err) {
    const m = String((err && (err.message || err.error_description)) || err || "");
    if (/sin_sesion|JWT|not authenticated|session/i.test(m)) return "Tu sesión terminó. Vuelve a entrar con tu correo.";
    if (/ya_en_grupo/.test(m)) return "Ya estás en un grupo. Sal de él para unirte a otro.";
    if (/grupo_lleno/.test(m)) return "Ese grupo ya tiene 5 personas.";
    if (/codigo_invalido/.test(m)) return "No encontramos un grupo con ese código. Revísalo.";
    if (/expired|invalid.*(otp|token)|token.*(invalid|expired)/i.test(m)) return "El código no es correcto o ya venció. Pide uno nuevo.";
    if (/muy_grande/.test(m)) return "Tus datos son demasiado grandes para guardarlos en la cuenta.";
    if (/security purposes|rate limit|too many/i.test(m)) return "Espera un minuto antes de pedir otro código.";
    if (/email.*invalid|invalid.*email|validate email/i.test(m)) return "Revisa que el correo esté bien escrito.";
    if (/sin_internet|Failed to fetch|NetworkError|network/i.test(m)) return "No hay conexión a internet. Inténtalo de nuevo.";
    return "Algo no funcionó. Inténtalo de nuevo en un momento.";
  }

  async function call(fn) {
    try {
      const c = await load();
      const { data, error } = await fn(c);
      if (error) throw error;
      return data;
    } catch (e) {
      const err = new Error(friendly(e));
      err.raw = e;
      throw err;
    }
  }

  const Cloud = {
    APP_URL,
    hasSession,

    async user() {
      if (!hasSession()) return null;
      const c = await load();
      const { data } = await c.auth.getSession();
      return data.session ? data.session.user : null;
    },

    // Paso 1: enviar el código al correo
    sendCode: (email) => call((c) => c.auth.signInWithOtp({
      email, options: { shouldCreateUser: true, emailRedirectTo: APP_URL },
    })),

    // Paso 2: comprobar el código que llegó
    verifyCode: (email, token) => call((c) => c.auth.verifyOtp({ email, token, type: "email" })),

    signOut: async () => {
      try { const c = await load(); await c.auth.signOut({ scope: "local" }); } catch (e) { /* nada */ }
      try { localStorage.removeItem("miRitmo.nube"); } catch (e) { /* nada */ }
    },

    // Todos los datos de la app guardados en la cuenta (o null si aún no hay)
    async loadData() {
      const rows = await call((c) => c.from("user_data").select("data,updated_at").limit(1));
      return rows.length ? rows[0] : null;
    },
    // Guarda solo si nadie guardó entremedio desde otro aparato (si no, ok=false)
    saveData: (data, base) => call((c) => c.rpc("save_data", { p_data: data, p_base: base })),

    // Mi grupo con sus integrantes (o null si no estoy en uno)
    async myGroup() {
      const u = await Cloud.user();
      if (!u) return null;
      const members = await call((c) => c.from("members").select("user_id,name,share,trained_on,joined_at").order("joined_at"));
      if (!members.length) return null;
      const groups = await call((c) => c.from("groups").select("id,code,name").limit(1));
      if (!groups.length) return null;
      return {
        id: groups[0].id, code: groups[0].code, name: groups[0].name,
        members: members.map((m) => ({ name: m.name, me: m.user_id === u.id, share: m.share, trainedOn: m.trained_on })),
      };
    },

    createGroup: (groupName, memberName) => call((c) => c.rpc("create_group", { p_group_name: groupName, p_member_name: memberName })),
    joinGroup: (code, memberName) => call((c) => c.rpc("join_group", { p_code: code, p_member_name: memberName })),
    leaveGroup: () => call((c) => c.rpc("leave_group")),
    // Cambia lo mío en el grupo: nombre, lo que comparto (share) o el día que entrené (trained_on)
    async updateMe(fields) {
      const u = await Cloud.user();
      return call((c) => c.from("members").update(fields).eq("user_id", u.id));
    },
    rename: (name) => Cloud.updateMe({ name }),
    async deleteAccount() {
      await call((c) => c.rpc("delete_my_account"));
      await Cloud.signOut();
    },

    friendly,
  };

  window.Cloud = Cloud;
})();
