<!-- Título: tipo(scope): qué cambia (TRO-12) -->

## Qué y por qué

<!-- Qué cambia para quien usa la app, en una o dos frases. Antes / Después si ayuda. -->

Issue de Linear: TRO-
<!-- Si viene de la auditoría, el ID del hallazgo (ej. CAM-06). -->

## Qué queda fuera

<!-- Lo que este PR no resuelve a propósito, o lo que espera una decisión. -->

## Cómo probarlo

<!-- Pasos concretos, con la base local y la cuenta de prueba de seed.sql. -->

1.

**Verificado:** `pnpm lint` (sin errores nuevos) · `pnpm test` · `pnpm build`
<!-- Decí qué no pudiste verificar (por ejemplo, no lo vi en el celular). -->

## Riesgos y migraciones

- Migraciones: no / sí → `supabase/migrations/...sql` (versión única, tipos regenerados)
- Toca RLS, auth o `src/lib/supabase/`: no / sí → por qué
- Depende de otro PR / va encima de: <!-- #número o "no" -->

## Evidencia antes / después

<!-- Capturas si cambia algo que se ve. Sacalas de la base local, nunca de la empresa del productor. -->
