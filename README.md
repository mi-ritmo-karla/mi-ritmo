# Mi Ritmo

App personal de ejercicios y bienestar. Es gratis, sin publicidad y sin funciones bloqueadas.

- Se instala en el celular (PWA) y funciona sin internet.
- Se entra con el correo (un código, sin contraseña). Los datos se guardan en el celular y se respaldan en la cuenta de cada persona (Supabase), para no perderlos y usarlos en más de un aparato.
- Está hecha con HTML, CSS y JavaScript, sin herramientas de compilación.

## Qué hace

- **Encuesta inicial:** objetivo, nivel, días, minutos, equipamiento, salud (basada en la evaluación previa del ACSM) y molestias. Solo para personas de 18 años o más.
- **Biblioteca:** 36 ejercicios para hacer en casa. Cada uno tiene un monito animado, pasos, errores comunes y versión más fácil y más difícil.
- **Plan semanal:** sesiones con calentamiento, circuito y vuelta a la calma. Cada grupo muscular descansa 48 horas. La pantalla "¿Por qué este plan?" muestra las fuentes (OMS 2020 y ACSM).
- **Progresión:** después de cada sesión, la persona dice si fue fácil, adecuada o difícil, y la rutina se ajusta de a poco.
- **Bienestar:** ánimo del día, logros personales y por constancia, y peso e IMC opcionales. No se puede fijar una meta de peso bajo el rango saludable.
- **Temporizador:** sonido, vibración, descansos y pantalla siempre encendida.
- **Hábitos:** agua, pasos y sueño.
- **Grupo:** hasta 5 personas. Se invita por WhatsApp con un enlace o un código. Solo se comparte el nombre, los días y los ejercicios del plan.
- **Música:** un botón abre Spotify o la playlist guardada en Ajustes.

Mi Ritmo es una guía general: no reemplaza a un profesional de salud ni promete resultados.

## Archivos

| Archivo | Qué contiene |
|---|---|
| `index.html` | La página principal |
| `css/styles.css` | El diseño |
| `js/figure.js` | Los monitos animados |
| `js/exercises.js` | La biblioteca de ejercicios |
| `js/plan.js` | Cómo se arma el plan semanal |
| `js/app.js` | Las pantallas, el temporizador y el guardado |
| `js/cloud.js` | La conexión con Supabase (cuenta y grupo) |
| `js/vendor/supabase.js` | La librería de Supabase |
| `supabase/*.sql` | Las tablas y reglas de privacidad del servidor |
| `sw.js` | El modo sin internet |

## Probar en el computador

Abre `index.html` en el navegador. Para probar la instalación y el modo sin internet, sirve la carpeta con un servidor local:

```
python -m http.server 8765
```

## Publicar una versión nueva

1. Sube el número de `VERSION` en `sw.js`.
2. Si agregaste archivos, súmalos a la lista `ASSETS` en `sw.js`.
3. Haz commit y push a `main`. GitHub Pages publica los cambios solo.
