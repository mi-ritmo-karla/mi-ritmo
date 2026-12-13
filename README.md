# Mi Ritmo

App personal de ejercicios y bienestar. Es gratis, sin cuentas, sin publicidad y sin funciones bloqueadas.

- Se instala en el celular (PWA) y funciona sin internet.
- Tus datos se guardan solo en tu dispositivo.
- Está hecha con HTML, CSS y JavaScript, sin herramientas de compilación.

## Probar en el computador

Abre `index.html` en el navegador. Para probar la instalación y el modo sin internet, sirve la carpeta con un servidor local:

```
python -m http.server 8765
```

## Publicar una versión nueva

1. Sube el número de `VERSION` en `sw.js`.
2. Si agregaste archivos, súmalos a la lista `ASSETS` en `sw.js`.
3. Haz commit y push a `main`. GitHub Pages publica los cambios solo.
