# Avisos diarios por WhatsApp

Spec del cerebro: `clientes/risso-agro/especificaciones/2026-12-07-avisos-pagos-recordatorios-invitacion` (decisiones del 09/12: pagos **y** cobros, recordatorio de tareas, cada persona elige qué avisos recibe y a qué hora).

| Aviso | Qué | A quién | Plantilla (fuera de 24 h) |
|---|---|---|---|
| `pagos` | gastos pendientes que vencen **mañana** | dueño o Plata «Anota» | `WA_PLANTILLA_PAGO` (`util_pago_v1`) |
| `cobros` | ingresos pendientes que vencen **mañana** | dueño o Plata «Anota» | `WA_PLANTILLA_COBRO` (`util_cobro_v1`) |
| `tareas` | tareas abiertas que vencen **hoy** | la persona responsable | `WA_PLANTILLA_RECORDATORIO` (`util_recordatorio_v1`) |
| `pagos_hoy` / `cobros_hoy` | lo que pidió «Avisame mañana», el día que vence | quien lo pidió | ninguna: sólo dentro de las 24 h |

Un mensaje por persona, cuenta, tipo y día, aunque venzan varios («3 pagos», «$120.000 en total»). Dentro de las 24 h va como texto libre con botones; fuera, la plantilla, **sólo si Meta la tiene aprobada en es_AR con la forma esperada** (variables del encabezado y del cuerpo, cantidad de botones; `FORMA` en `_shared/wa/avisos-diarios.ts`). Si no, se saltea y queda en el log (`wa-avisos … sin_plantilla`).

Piloto (10/12): sólo reciben avisos diarios y ven la elección en la app quienes están en `interno.aviso_piloto` (se carga a mano en producción; `avisos_habilitados()` para la app).

Preferencias: `public.aviso_preferencia` (una fila por persona, cuenta y tipo; RLS: cada uno las suyas en la cuenta pedida). Sin fila: pagos, cobros, tareas y urgente prendidos, repite y resumen apagados, hora 9. `aviso_preferencias_de(empresa)` devuelve lo efectivo para la app. `urgente` lo respeta el aviso al dueño (`util_aviso_carga_v1`); `resumen` el resumen semanal (vale la última elección entre el comando del bot y la app: `interno.wa_resumen_suscripcion`).

Botones (wa-webhook → `vencimientos.ts`, siempre como la persona):

- `wavence|ya|<mov>`: lo marca liquidado con fecha de hoy (AR); contesta «Listo, lo marqué como pagado/cobrado» con **Deshacer** (`wavence|deshacer|<mov>|<fecha>`: vuelve a pendiente si sigue con esa fecha, hoy o ayer). Con varios (`g:<aviso>`), lista cada uno con su botón.
- `wavence|manana|<mov>`: un aviso más el día del vencimiento, una sola vez (`interno.wa_aviso_pospuesto`).
- `wavence|ver|<mov>`: concepto, categoría, campo, quién lo cargó y si tiene factura.
- `watarea|hecha|<tarea>` (ya existía) y `watarea|manana|<tarea>`: corre el vencimiento a mañana (la base lo permite sólo hacia adelante y en el mismo estado abierto).

## Verificación local

```bash
TZ=America/Argentina/Buenos_Aires npx vitest run supabase/functions/_shared/wa
python3 supabase/tests/wa/avisos/run.py          # Postgres descartable en 127.0.0.1:55448, Meta simulada
deno run --check --no-config --no-lock --node-modules-dir=none --allow-env --allow-read supabase/tests/wa/avisos/protocol.test.ts
```

## Activación (en este orden, cada paso con autorización)

1. Migración `20261210120000_avisos_diarios.sql`. Regenerar `src/lib/supabase/types.ts` (tabla `aviso_preferencia`, función `aviso_preferencias_de`).
2. Publicar `wa-webhook`, `wa-resumen-semanal` y `wa-avisos-diarios` (las tres con `verify_jwt = false`: el webhook verifica la firma de Meta; las otras dos, su token).
3. Secrets: `WA_AVISOS_JOB_TOKEN` (aleatorio, 32+ caracteres; el mismo valor en Vault como `wa_avisos_job_token`), `WA_PLANTILLA_PAGO=util_pago_v1`, `WA_PLANTILLA_COBRO=util_cobro_v1`, `WA_PLANTILLA_RECORDATORIO=util_recordatorio_v1`, `WA_AVISOS_DIARIOS_EMPRESAS=<id de Orka Pruebas>`, y `WA_AVISOS_DIARIOS_ENABLED=true` al final. Ya deben estar `WA_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_BUSINESS_ACCOUNT_ID`.
4. `cron.sql`.

Para suspender: `select cron.unschedule('wa-avisos-diarios')` o `WA_AVISOS_DIARIOS_ENABLED` distinto de `true`.
