# AGENTS.md — Troppero (Risso Agro)

> Reglas para **cualquier IA** que trabaje en este repo: Claude, Codex, la IA de Lau o la que venga.
> Si algo de acá choca con lo que te pide una tarea, frená y preguntá en el issue de Linear.
> Las decisiones de producto viven en el cerebro (`orka-brain/clientes/risso-agro/`). El estado de cada tarea vive en **Linear** (workspace `troppero`, equipo **TRO**).

## Qué es

- **Cliente:** Risso Agro (ganadería de cría + agricultura). **Vertical:** agropecuaria.
- **Producto:** una sola app para web de escritorio (Modo Oficina) e iOS/Android vía **Capacitor** (Modo Campo, offline-first). Hacienda por caravana RFID, recorridas por potrero, contable, planificación. Multi-cliente desde el día 1 (`empresa_id`).
- **Marca: Troppero, con doble p** (Lau, 05/11) en todo texto que lea alguien: pantallas, WhatsApp, mails, títulos, legales. El logo sale de `src/components/tropero/logo.tsx`. Las carpetas y nombres internos `tropero/` quedan como están.

## Stack (no es el boilerplate Next.js de Orka)

Vite · React 19 · TypeScript strict · Supabase (DB + Auth, publishable key en el cliente) · TanStack Query · React Router · Tailwind v4 + shadcn/ui · Zod · Capacitor · Vercel (estático).

El porqué está en `orka-brain/decisiones/agro-stack-vite-spa.md` (decisión difícil de revertir: leela antes de proponer cambios estructurales). Capacitor empaqueta un bundle estático sin servidor Node, así que no hay SSR ni Server Actions.

## Qué no tocar nunca

1. **Producción.** Nada contra el Supabase de prod (proyecto `risso-agro`, ref `voippiczkxbxsreiqiqu`): ni SQL, ni migraciones, ni datos, ni secrets, ni Edge Functions. Los tests corren contra el **Supabase local**.
2. **Migraciones sin OK.** No aplicar migraciones SQL a una base real sin confirmación explícita de Lau o Fran. Escribirlas y probarlas en local sí.
3. **`service_role` key.** Jamás en `src/`, en el bundle ni en un commit. Sólo en Edge Functions y scripts server-side.
4. **Secretos.** No commitear `.env`, `.env.*` (salvo `.env.example`), `supabase/.env` ni `supabase/functions/.env`.
5. **`supabase/config.toml` para tu máquina.** Si cambiás un puerto porque el tuyo está ocupado, que quede en tu copia: `git restore supabase/config.toml` antes de commitear.
6. **Deploy.** No desplegar a Vercel ni a Supabase. Eso lo hace una persona.
7. **`main` sin PR.** Todo cambio entra por un PR. No pushear a `main` y no mergear tu propio PR.
8. **Ramas ajenas.** No pushear ni reescribir la rama de otra persona o de otra IA. Si tu cambio va encima de otro PR, armá tu rama desde la suya y decilo en el PR.
9. **Zonas sensibles.** No tocar `src/lib/supabase/`, auth ni RLS sin riesgo alto clasificado en `/intake` (o, sin acceso al cerebro, sin el OK escrito en el issue).
10. **Dependencias.** No agregar paquetes fuera del stack sin justificarlo en el PR.

## Invariantes de seguridad (no negociables)

El cliente habla directo con Postgres, así que:

1. **RLS es LA seguridad.** Toda tabla con RLS, scopeada por `empresa_id` con el helper `SECURITY DEFINER` `auth_empresa_ids()`.
2. **Las invariantes duras viven en Postgres, no en Zod.** Zod valida UX; un cliente con bugs lo saltea. Duro: montos `numeric` + checks, aislamiento multi-tenant, historial de eventos append-only, identidad de caravana al reemplazarla. **Advisory (nunca bloquea):** cruce de RENSPA, transición de categoría del animal, sugerencias de planificación ("sugiere, no impone").
3. **Operaciones de Hacienda = RPCs transaccionales** (`SECURITY INVOKER`): `crear_animal`, `cambiar_caravana`, `dar_baja_animal`. `registrar_evento` es un insert directo (append-only).

## Comandos

Requisitos: Node 24+, pnpm 10+, Docker (u OrbStack) para la base local.

```bash
pnpm install --frozen-lockfile
pnpm lint            # ESLint
pnpm typecheck       # sólo tipos
pnpm test            # vitest (unit), con TZ de Buenos Aires
pnpm build           # tsc -b && vite build: el build que manda, correlo antes de pushear
pnpm test:e2e:todo   # Playwright contra el Supabase local (online + manga/offline)
```

`pnpm test` usa la sintaxis `TZ=... vitest` de bash: en Windows correlo desde Git Bash o WSL.

### Supabase local

CLI de Supabase: Mac `brew install supabase/tap/supabase`; Windows `scoop install supabase`; Linux/WSL `npx supabase` (o el paquete de las releases de GitHub).

```bash
supabase start       # base, login y funciones locales; aplica migraciones y seed.sql
pnpm dev             # la app apunta a la base local por .env.development.local
supabase db reset    # vuelve la base local a cero (migraciones + seed)
```

- `.env.development.local` y `.env.localdb.local` (ignorados) llevan `VITE_SUPABASE_URL=http://127.0.0.1:54321` y la clave pública que imprime `supabase status`. `.env.local` apunta a prod sólo para `pnpm build`.
- `supabase/.env` y `supabase/functions/.env` (ignorados) llevan `SEND_SMS_HOOK_SECRETS=v1,whsec_…` (cualquier secreto de 32 bytes en base64). Sin `WA_*`, el código para entrar se ve con `pnpm codigo`.
- Cuenta de prueba: la de `supabase/seed.sql` (empresa «E2E Pruebas», campo «E2E Campo base»), celular `+54 9 2240 00-0001` y el código fijo de `[auth.sms.test_otp]`, que sólo existe en local. **Nunca** probar contra la empresa «Risso Agro»: es del productor.
- Si el puerto 54321 está ocupado en tu máquina, cambialo sólo en tu copia (ver regla 5).
- `/estilo` (sólo en dev) muestra los componentes de Troppero para compararlos con el Figma.

## Cómo trabajar una tarea

1. **Leé el issue de Linear** (equipo TRO) entero, con sus comentarios. Si no hay issue, pedí que se cree uno antes de arrancar.
2. **Rama** desde `main` actualizado (o desde la rama del PR del que dependés): `quien/tro-12-descripcion-corta` (ej. `claude/tro-12-nombres-de-potreros`, o el nombre que da «Copy git branch name» en Linear). Con la clave del issue en el nombre, Linear enlaza la rama y el PR solo.
3. Trabajá. Mantené el cambio chico y sólo dentro de lo que pide el issue; lo que encuentres de más va a otro issue.
4. Verificá: `pnpm lint` sin errores nuevos, `pnpm test`, `pnpm build`. Si tocaste una pantalla, mirala en el navegador o con Playwright contra la base local.
5. **PR en borrador** con la plantilla de `.github/pull_request_template.md` y la clave en el título.
6. **Linear:** pasá el issue a **In Review**, ponele la etiqueta **Para probar** y dejá un comentario «Cómo probarlo» con los pasos y el link al PR.
   Además, la descripción del issue **empieza siempre con tres secciones** (actualizalas cada vez que tocás la tarea, con un patch que no borre lo de abajo):
   - `## Qué se pidió`: el problema o pedido en palabras simples y de dónde salió (auditoría, Lau, Fran…).
   - `## Qué se hizo`: qué cambió en la app, el PR (borrador o no), qué se probó y qué no. Si no hubo cambio: «Todavía nada» y por qué.
   - `## Info`: prioridad, rama, base y PRs que van antes, orden de merge, migraciones sin aplicar, qué falta que decida Lau, y quién la hizo y cuándo.
   Lo que no sepas va como «sin dato»; no inventes. Debajo, separado con `---`, sigue el detalle (Cómo probarlo, antes/después, Agent notes).
7. **Aviso:** si tenés acceso a Slack, un mensaje corto en español en `#avisos` con qué se hizo y el link al issue. Si no, alcanza con el aviso automático de Linear.
8. En Claude Code con acceso al cerebro, el flujo de Lau sigue: `/intake` → trabajar → `pnpm build` → `/post` → commit del repo → commit de `orka-brain`. No commitear sin `/post`. Cada tarea tiene su registro en `orka-brain/clientes/risso-agro/tareas/`.

Una IA no edita `orka-brain` ni comenta en PRs de GitHub salvo que se lo pidan en el issue.

## Convenciones

- **Commits:** `tipo(scope): descripción corta`, en español. Ej.: `feat(hacienda): alta de animal con caravana manual`, `fix(auth): persistir sesión tras refresh`.
- **Título del PR:** igual que un commit, con la clave al final: `fix(campos): nombres de potreros que no se pisan (TRO-12)`.
- **Migraciones:** `supabase/migrations/AAAAMMDDHHMMSS_nombre_en_castellano.sql`. La versión tiene que ser **única**: antes de crearla, mirá `main` y los PRs abiertos (ya chocaron dos PRs con la misma). Nada de usar `…120000` por costumbre: poné la hora real.
- **Tras cada migración:** regenerá los tipos en `src/lib/supabase/types.ts` (en local: `supabase gen types typescript --local > src/lib/supabase/types.ts`) y commitealos junto con la migración.
- **Tipografía: una sola escala** (Lau, 05/11) en `src/index.css`. Títulos y números con `t-pagina`, `t-seccion`, `t-tarjeta`, `t-numero-hero`, `t-numero`, `t-cifra`, `t-cifra-chica`, `t-cifra-mini`; nada de `text-[Npx]` sueltos. El texto va en Inter. Si hace falta otro tamaño, se suma a la escala.
- **Cadena de altura (mordió cuatro veces):** `html/body/#root` son `height:100%` + `overflow:hidden`, así que el scroll vive siempre en un contenedor interno. Todo `overflow-y-auto` dentro de `h-full` necesita la fila o ítem acotado: `grid-rows-[minmax(0,1fr)]` en grids, `min-h-0` en ítems flex que scrollean, `shrink-0` en los que no deben encogerse. Verificalo con `scrollHeight` vs `clientHeight` en Playwright, no a ojo: lo recortado en silencio se ve "bien". Lecciones en el cerebro: `2026-07-02-…scroll-mobile-shell-flexbox`, `2026-09-01-…flex-shrink-recorta-en-silencio`, TASK-059.

## Estado de CI

El check «Lint + Build» corre en cada PR y está rojo en `main` por errores de lint que ya estaban (en `supabase/`). No los arregles en un PR que no es para eso; en tu PR aclará que no sumaste errores nuevos. Los tests de vitest todavía no corren en CI: correlos vos.

## Cuándo está terminado

- El cambio hace lo que pide el issue y nada más.
- Lint sin errores nuevos, `pnpm test` y `pnpm build` en verde, y lo que no pudiste verificar está dicho en el PR.
- PR en borrador con la plantilla completa, incluida la evidencia antes/después si cambia algo que se ve.
- Issue en In Review con la etiqueta Para probar, las tres secciones arriba (Qué se pidió, Qué se hizo, Info) y los pasos para probarlo.
- Una persona lo prueba y lo mergea. La IA no.

## Pendientes técnicos conocidos (no perder)

- **Sesión en Capacitor:** hoy usa localStorage (web); en el shell nativo conviene un storage seguro nativo.
- **Code-splitting:** el bundle inicial supera 500 kB; dividir con `import()` dinámico cuando crezca.
- **Build iOS:** necesita macOS/Xcode o CI con runner Mac. `ios/` y `android/` todavía no están agregadas (gitignoreadas).
- **Acceso sin contraseñas:** se entra con el celular y un código de 6 números que Supabase Auth genera y `supabase/functions/enviar-codigo` manda por WhatsApp. Para prenderlo en prod falta: plantilla aprobada en Meta (`code_login`), «Confirm phone» prendido, los secrets `SEND_SMS_HOOK_SECRETS`, `WA_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_PLANTILLA_CODIGO`, el hook en Auth → Hooks, el proveedor de teléfono con «SMS OTP Expiry» en 600 s, y el celular de los usuarios que hoy entran con mail.
- **Auth, leaked password protection:** desactivado; se prende en el dashboard de Supabase.
