# Assets del mapa de WhatsApp

- `resvg.wasm`: @resvg/resvg-wasm 2.6.2, distribuido por https://unpkg.com/@resvg/resvg-wasm@2.6.2/index_bg.wasm . Licencia MPL-2.0 en `LICENSE-resvg`; fuentes de la versión en https://github.com/thx/resvg-js/tree/v2.6.2 y motor resvg en https://github.com/linebender/resvg . Binario original sin modificaciones.
- Tipografías con **peso fijo**: resvg no maneja tipografías variables (una Inter variable sale siempre en su peso por defecto, aunque se pida negrita). Se generaron con `fontTools.varLib.instancer` desde los WOFF2 de `src/assets/fonts` de la app, sin otros cambios (TASK-077, 30/11):
  - `Archivo-800.ttf`: títulos y números del croquis. Licencia SIL Open Font License 1.1 en `OFL-Archivo.txt` (https://github.com/google/fonts/tree/main/ofl/archivo).
  - `Inter-400.ttf`, `Inter-500.ttf`, `Inter-600.ttf`: textos de la leyenda. Licencia SIL Open Font License 1.1 en `OFL-Inter.txt`.
  - `BarlowCondensed-700.ttf`: nombres de potrero, como en el croquis de la app. Licencia SIL Open Font License 1.1 en `OFL-BarlowCondensed.txt` (https://github.com/google/fonts/tree/main/ofl/barlowcondensed).

Se incluyen mediante `static_files` en `supabase/config.toml`. El render usa archivos locales y no solicita mapas, fuentes o coordenadas a terceros. Verificar que el paquete de la función contenga los assets antes de publicar; la prueba Deno local no valida el empaquetado de Supabase.
