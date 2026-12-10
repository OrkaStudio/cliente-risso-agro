// Avisos diarios contra PostgreSQL descartable: quién recibe, una vez por día, a su hora, y los botones como la persona.
// Meta se simula (Envio): ninguna llamada de red fuera del Postgres local.
import postgres from 'npm:postgres@3.4.5'
import type { Vinculo } from '../../../functions/wa-webhook/db.ts'
import { correrAvisos, type Envio } from '../../../functions/wa-avisos-diarios/servicio.ts'
import { atenderVencimiento, posponerTarea, tareasDelGrupo } from '../../../functions/wa-webhook/vencimientos.ts'
import type { AvisoArmado } from '../../../functions/_shared/wa/avisos-diarios.ts'

if (Deno.env.get('WA_QA_AVISOS_LOCAL_DB') !== '1' || !Deno.env.get('SUPABASE_DB_URL')?.includes('@127.0.0.1:55448/postgres')) throw Error('Sólo el fixture local de avisos')
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, onnotice: () => {} })
const id = (p: string, n: number) => `${p}000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const E = id('e1', 1), X = id('e2', 1), C = id('c1', 1), CX = id('c2', 1), CAT = id('f1', 1)
const U = id('a1', 1), UF = id('a1', 2), UV = id('a1', 3), UJ = id('a1', 4), UX = id('a1', 5)
const vin = (n: number, user: string, empresa: string): Vinculo => ({ id: id('d1', n), telefono: `5491100000${n}`, user_id: user, empresa_id: empresa, pendiente: null, pendiente_at: null })
const vL = vin(1, U, E), vF = vin(2, UF, E), vV = vin(3, UV, E), vJ = vin(4, UJ, E), vX = vin(5, UX, X)
// 10/12 09:00 Argentina = 12:00 UTC. Mañana: 11/12.
const NUEVE = new Date('2026-12-10T12:00:00Z'), OCHO = new Date('2026-12-10T11:00:00Z'), HOY = '2026-12-10', MANANA = '2026-12-11'
const PASADO_NUEVE = new Date('2026-12-11T12:00:00Z')

for (const [u, nombre] of [[U, 'Lautaro Risso'], [UF, 'Francisco'], [UV, 'Vero'], [UJ, 'Juan Pérez'], [UX, 'Otro']])
  await sql`insert into auth.users(id, raw_user_meta_data) values(${u}, ${sql.json({ nombre })})`
await sql`insert into empresa values(${E}, 'Orka Pruebas'), (${X}, 'Otra cuenta')`
await sql`insert into miembro_empresa(user_id, empresa_id, rol, niveles) values
  (${U}, ${E}, 'dueno', null),
  (${UF}, ${E}, 'encargado', ${sql.json({ plata: 'carga', campos: 'carga', hacienda: 've' })}),
  (${UV}, ${E}, 'encargado', ${sql.json({ plata: 've', campos: 've', hacienda: 've' })}),
  (${UJ}, ${E}, 'encargado', ${sql.json({ plata: 'no', campos: 've', hacienda: 'no' })}),
  (${UX}, ${X}, 'dueno', null)`
await sql`insert into campo values(${C}, ${E}, 'La Porteña'), (${CX}, ${X}, 'Ajeno')`
await sql`insert into categoria_movimiento(id, empresa_id, nombre) values(${CAT}, ${E}, 'Sanidad')`
for (const v of [vL, vF, vV, vJ, vX]) await sql`insert into wa_vinculo(id, telefono, user_id, empresa_id) values(${v.id}, ${v.telefono}, ${v.user_id}, ${v.empresa_id})`
// El piloto (10/12): todos; un test saca a uno.
for (const u of [U, UF, UV, UJ, UX]) await sql`insert into interno.aviso_piloto(user_id) values(${u})`

let fallas = 0, casos = 0
const eq = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`${m} ${JSON.stringify(a)} != ${JSON.stringify(b)}`) }
const ok = (c: unknown, m = 'falló') => { if (!c) throw Error(m) }

type Enviado = { vinculo: string; empresa: string; como: 'texto' | 'plantilla'; plantilla?: string; aviso: AvisoArmado }
let enviados: Enviado[] = []
let fueraDeVentana = new Set<string>()
let sinPlantilla = false
const envio: Envio = {
  enVentana: async (v) => !fueraDeVentana.has(v.id),
  enviarTexto: async (v, a) => { enviados.push({ vinculo: v.id, empresa: v.empresa_id, como: 'texto', aviso: a }); return 'wamid.' + crypto.randomUUID() },
  enviarPlantilla: async (v, plantilla, a) => { enviados.push({ vinculo: v.id, empresa: v.empresa_id, como: 'plantilla', plantilla, aviso: a }); return 'wamid.' + crypto.randomUUID() },
  plantilla: async (cual) => (sinPlantilla ? null : `util_${cual}_v1`),
}
const correr = (ahora = NUEVE, empresas = [E]) => correrAvisos(ahora, empresas, envio)
const de = (v: Vinculo, tipo?: string) => enviados.filter((e) => e.vinculo === v.id && (!tipo || e.aviso.botones[0]?.startsWith(tipo === 'tareas' ? 'watarea' : 'wavence') && (tipo === 'tareas' || e.aviso.mensaje.texto.includes(tipo === 'pagos' ? 'de pago' : 'de cobro'))))

let n = 0
async function mov(m: { tipo?: string; estado?: string; vence?: string | null; pagado?: string | null; monto?: number; quien?: string; contraparte?: string | null; empresa?: string; descripcion?: string | null }) {
  const mid = id('b1', ++n)
  await sql`insert into movimiento_financiero(id, empresa_id, campo_id, categoria_id, tipo, monto, fecha_devengo, estado, fecha_vencimiento, fecha_cobro_pago, contraparte, descripcion, created_by, revisado_at)
    values(${mid}, ${m.empresa ?? E}, ${m.empresa === X ? CX : C}, ${m.empresa === X ? null : CAT}, ${m.tipo ?? 'gasto'}, ${m.monto ?? 1000}, ${HOY}, ${m.estado ?? 'pendiente'},
      ${m.vence === undefined ? MANANA : m.vence}, ${m.pagado ?? null}, ${m.contraparte === undefined ? 'Veterinaria' : m.contraparte}, ${m.descripcion ?? null}, ${m.quien ?? U}, now())`
  return mid
}
async function tarea(t: { responsable: string; vence?: string; estado?: string; descripcion?: string; quien?: string }) {
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: t.quien ?? U, role: 'authenticated' })}, true)`
    const [r] = await tx<{ id: string }[]>`insert into campo_tarea(empresa_id, campo_id, descripcion, responsable_id, vence, created_by, estado, completada_at, version)
      values(${E}, ${C}, ${t.descripcion ?? 'Revisar el molino'}, ${t.responsable}, ${t.vence ?? HOY}, ${t.quien ?? U}, ${t.estado ?? 'pendiente'},
        ${t.estado === 'completa' ? new Date().toISOString() : null}::timestamptz, ${t.estado === 'completa' ? 2 : 1}) returning id`
    return r.id
  })
}
/** Como la persona, en esa cuenta (lo que hace la app con su sesión). */
async function comoPersona<T>(user: string, empresa: string, fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: user, role: 'authenticated' })}, true)`
    await tx`select set_config('request.headers', ${JSON.stringify({ 'x-troppero-cuenta': empresa })}, true)`
    await tx.unsafe('set local role authenticated')
    return await fn(tx)
  }) as T
}
async function test(nombre: string, fn: () => Promise<void>) {
  await sql`truncate interno.wa_aviso_envio, interno.wa_aviso_pospuesto, interno.wa_resumen_config, aviso_preferencia, movimiento_financiero, wa_piloto_evento`
  await sql`delete from campo_tarea`
  enviados = []; fueraDeVentana = new Set(); sinPlantilla = false
  casos++
  try { await fn(); console.log('PASA', nombre) } catch (e) { fallas++; console.log('FALLA', nombre, String(e)) }
}

await test('varios pagos que vencen mañana: un solo mensaje por persona; dueño y Plata «Anota» sí, quien sólo mira no', async () => {
  await mov({ monto: 50000 }); await mov({ monto: 40000, contraparte: null, descripcion: 'Gasoil' }); await mov({ monto: 30000 })
  await mov({ tipo: 'ingreso', monto: 900000, contraparte: 'Frigorífico' })
  const r = await correr()
  eq(de(vL, 'pagos').length, 1, 'Lau pagos'); eq(de(vF, 'pagos').length, 1, 'Fran pagos')
  eq(de(vL, 'cobros').length, 1, 'Lau cobros'); eq(de(vV).length, 0, 'Vero'); eq(de(vJ).length, 0, 'Juan')
  const a = de(vL, 'pagos')[0].aviso
  eq(a.variables, ['Lautaro', '3 pagos', '$120.000 en total', 'viernes 11/12'])
  ok(a.botones[0].startsWith('wavence|ya|g:'), a.botones[0])
  eq((await sql`select count(*)::int as n from interno.wa_aviso_envio where estado = 'enviado'`)[0].n, 4)
  ok(r.every((x) => x.resultado === 'enviado'), JSON.stringify(r))
})
await test('lo ya pagado, anulado, de otro día o de una cuenta no habilitada no se avisa', async () => {
  await mov({ estado: 'liquidado', pagado: HOY }); await mov({ estado: 'anulado' }); await mov({ vence: '2026-12-12' }); await mov({ vence: HOY })
  await mov({ empresa: X, quien: UX })
  await correr(NUEVE, [E])
  eq(enviados.length, 0, JSON.stringify(enviados.map((e) => e.aviso.mensaje.texto)))
  // Con la otra cuenta habilitada, le llega sólo a su dueño y sólo lo suyo.
  await correr(NUEVE, [E, X])
  eq(enviados.map((e) => [e.vinculo, e.aviso.variables[1]]), [[vX.id, 'Veterinaria']])
})
await test('si el cron corre dos veces (o a la vez), nada sale dos veces', async () => {
  await mov({}); await tarea({ responsable: UJ })
  await correr(); const primera = enviados.length
  ok(primera === 3, `primera ${primera}`)
  await correr(); eq(enviados.length, primera, 'segunda corrida')
  await sql`truncate interno.wa_aviso_envio`; enviados = []
  await Promise.all([correr(), correr(), correr()])
  eq(enviados.length, primera, 'tres a la vez')
})
await test('una preparación fallida se reintenta; un envío incierto no', async () => {
  const m = await mov({})
  await correr()
  await sql`update interno.wa_aviso_envio set estado = 'error_preparacion' where user_id = ${U}`
  await sql`update interno.wa_aviso_envio set estado = 'incierto' where user_id = ${UF}`
  enviados = []
  await correr()
  eq(enviados.map((e) => e.vinculo), [vL.id])
  ok(m)
})
await test('con el aviso apagado en la app no se manda; los demás siguen', async () => {
  await mov({}); await mov({ tipo: 'ingreso' })
  await comoPersona(U, E, (tx) => tx`insert into aviso_preferencia(user_id, empresa_id, tipo, activo) values(${U}, ${E}, 'pagos', false)`)
  await correr()
  eq(de(vL, 'pagos').length, 0, 'Lau pagos'); eq(de(vL, 'cobros').length, 1, 'Lau cobros'); eq(de(vF, 'pagos').length, 1, 'Fran pagos')
})
await test('la hora elegida se respeta: a las 9 no, a las 8 sí', async () => {
  await mov({})
  await comoPersona(UF, E, (tx) => tx`insert into aviso_preferencia(user_id, empresa_id, tipo, activo, hora) values(${UF}, ${E}, 'pagos', true, 8)`)
  await correr(NUEVE)
  eq(de(vF).length, 0, 'Fran a las 9'); eq(de(vL).length, 1, 'Lau a las 9')
  await correr(OCHO)
  eq(de(vF).length, 1, 'Fran a las 8'); eq(de(vL).length, 1, 'Lau sigue con uno')
})
await test('preferencias: cada uno sólo las suyas, hora entre 7 y 10, y los valores por defecto', async () => {
  let negado = false
  try { await comoPersona(U, E, (tx) => tx`insert into aviso_preferencia(user_id, empresa_id, tipo, activo) values(${UF}, ${E}, 'pagos', false)`) } catch { negado = true }
  ok(negado, 'escribió la preferencia de otro')
  negado = false
  try { await comoPersona(U, E, (tx) => tx`insert into aviso_preferencia(user_id, empresa_id, tipo, activo) values(${U}, ${X}, 'pagos', false)`) } catch { negado = true }
  ok(negado, 'escribió en una cuenta ajena')
  negado = false
  try { await comoPersona(U, E, (tx) => tx`insert into aviso_preferencia(user_id, empresa_id, tipo, activo, hora) values(${U}, ${E}, 'pagos', true, 6)`) } catch { negado = true }
  ok(negado, 'aceptó las 6')
  await comoPersona(UF, E, (tx) => tx`insert into aviso_preferencia(user_id, empresa_id, tipo, activo, hora) values(${UF}, ${E}, 'tareas', false, 10)`)
  eq((await comoPersona(U, E, (tx) => tx`select count(*)::int as n from aviso_preferencia`))[0].n, 0, 'vio las de otro')
  const efectivas = await comoPersona(UF, E, (tx) => tx`select tipo, activo, hora, elegida from aviso_preferencias_de(${E})`)
  eq(efectivas.map((r) => [r.tipo, r.activo, r.hora, r.elegida]), [['pagos', true, 9, false], ['cobros', true, 9, false], ['tareas', false, 10, true],
    ['urgente', true, 9, false], ['repite', false, 9, false], ['resumen', false, 9, false]])
  eq((await comoPersona(UF, E, (tx) => tx`select count(*)::int as n from aviso_preferencias_de(${X})`))[0].n, 0, 'defaults de cuenta ajena')
})
await test('fuera de las 24 h sale la plantilla aprobada; sin plantilla aprobada, nada (y se puede mandar después)', async () => {
  await mov({ monto: 50000 }); await tarea({ responsable: UJ, descripcion: 'Vacunar la recría' })
  fueraDeVentana = new Set([vL.id, vJ.id]); sinPlantilla = true
  const r = await correr()
  eq(de(vL).length, 0); ok(r.some((x) => x.vinculo_id === vL.id && x.resultado === 'sin_plantilla'))
  eq((await sql`select count(*)::int as n from interno.wa_aviso_envio where user_id = ${U}`)[0].n, 0, 'reclamó sin mandar')
  sinPlantilla = false
  await correr()
  const p = de(vL, 'pagos')[0]
  eq([p.como, p.plantilla, p.aviso.variables], ['plantilla', 'util_pago_v1', ['Lautaro', 'Veterinaria', '$50.000', 'viernes 11/12']])
  const t = de(vJ, 'tareas')[0]
  eq([t.como, t.plantilla, t.aviso.encabezado, t.aviso.variables], ['plantilla', 'util_recordatorio_v1', ['10/12'], ['Juan', 'La Porteña', 'Vacunar la recría']])
  eq(de(vF)[0].como, 'texto')
})
await test('tareas: al responsable, sólo las abiertas que vencen hoy', async () => {
  await tarea({ responsable: UJ, descripcion: 'Hoy' }); await tarea({ responsable: UJ, vence: MANANA, descripcion: 'Mañana' })
  await tarea({ responsable: UJ, estado: 'completa', descripcion: 'Hecha' }); await tarea({ responsable: U, descripcion: 'De Lau' })
  await correr()
  eq(de(vJ, 'tareas').map((e) => e.aviso.variables[2]), ['Hoy'])
  eq(de(vL, 'tareas').map((e) => e.aviso.variables[2]), ['De Lau'])
  eq(de(vF).length + de(vV).length, 0)
})
await test('«Ya está»: lo marca pagado como la persona, hoy; dos toques no cambian nada; Deshacer lo vuelve a pendiente', async () => {
  const m = await mov({ monto: 50000 })
  const a = await atenderVencimiento(vL, `wavence|ya|${m}`, HOY)
  ok(/Listo, lo marqué como pagado/.test(a.texto), a.texto)
  const [x] = await sql`select estado, fecha_cobro_pago::text as f, canal, created_by from movimiento_financiero where id = ${m}`
  eq([x.estado, x.f, x.canal, x.created_by], ['liquidado', HOY, 'app', U])
  const b = await atenderVencimiento(vL, `wavence|ya|${m}`, HOY)
  ok(/Ya estaba marcado como pagado/.test(b.texto), b.texto)
  const deshacer = a.botones!.find((x) => x.titulo === 'Deshacer')!.id
  eq(deshacer, `wavence|deshacer|${m}|${HOY}`)
  const c = await atenderVencimiento(vL, deshacer, HOY)
  ok(/volví a pendiente/.test(c.texto), c.texto)
  const [y] = await sql`select estado, fecha_cobro_pago, fecha_vencimiento::text as v from movimiento_financiero where id = ${m}`
  eq([y.estado, y.fecha_cobro_pago, y.v], ['pendiente', null, MANANA])
  const d = await atenderVencimiento(vL, deshacer, HOY)
  ok(/Ya estaba pendiente/.test(d.texto), d.texto)
})
await test('«Ya está» respeta los permisos: quien sólo mira no marca; otra cuenta no lo encuentra; un Deshacer viejo no pisa un pago posterior', async () => {
  const m = await mov({})
  const v = await atenderVencimiento(vV, `wavence|ya|${m}`, HOY)
  ok(/Con tu acceso no puedo/.test(v.texto), v.texto)
  const x = await atenderVencimiento(vX, `wavence|ya|${m}`, HOY)
  ok(/No lo encuentro/.test(x.texto), x.texto)
  eq((await sql`select estado from movimiento_financiero where id = ${m}`)[0].estado, 'pendiente')
  await atenderVencimiento(vF, `wavence|ya|${m}`, HOY)
  const viejo = await atenderVencimiento(vF, `wavence|deshacer|${m}|2026-12-08`, HOY)
  ok(/ya no lo puedo deshacer/.test(viejo.texto), viejo.texto)
  eq((await sql`select estado from movimiento_financiero where id = ${m}`)[0].estado, 'liquidado')
})
await test('con varios: «Ya está» lista cada uno con su botón; «Ver detalle» dice categoría, campo y quién lo cargó', async () => {
  const m1 = await mov({ monto: 50000 }), m2 = await mov({ monto: 40000, contraparte: 'Gomería', quien: UF })
  await correr()
  const g = de(vL, 'pagos')[0].aviso.botones[0]
  const l = await atenderVencimiento(vL, g, HOY)
  eq(l.lista?.filas.map((f) => f.id), [`wavence|ya|${m1}`, `wavence|ya|${m2}`])
  await atenderVencimiento(vL, `wavence|ya|${m1}`, HOY)
  eq((await atenderVencimiento(vL, g, HOY)).lista?.filas.map((f) => f.id), [`wavence|ya|${m2}`])
  const d = await atenderVencimiento(vL, `wavence|ver|${m2}`, HOY)
  ok(/Sanidad/.test(d.texto) && /La Porteña/.test(d.texto) && /Lo cargó Francisco/.test(d.texto) && /Gomería/.test(d.texto), d.texto)
  // El grupo de otro no se abre.
  ok(/No lo encuentro/.test((await atenderVencimiento(vF, g, HOY)).texto))
})
await test('«Avisame mañana»: vuelve a avisar el día del vencimiento, una sola vez, y no si ya se pagó', async () => {
  const m = await mov({ monto: 50000 }), pagado = await mov({ monto: 10 })
  const a = await atenderVencimiento(vL, `wavence|manana|${m}`, HOY)
  ok(/te lo recuerdo el viernes 11\/12/.test(a.texto), a.texto)
  ok(/Ya te lo iba a recordar/.test((await atenderVencimiento(vL, `wavence|manana|${m}`, HOY)).texto))
  await atenderVencimiento(vL, `wavence|manana|${pagado}`, HOY)
  await sql`update movimiento_financiero set estado = 'liquidado', fecha_cobro_pago = ${HOY} where id = ${pagado}`
  await correr(PASADO_NUEVE)
  const hoy = de(vL, 'pagos')
  eq(hoy.length, 1, JSON.stringify(hoy.map((e) => e.aviso.mensaje.texto)))
  ok(/se paga hoy/.test(hoy[0].aviso.mensaje.texto)); eq(hoy[0].aviso.botones, [`wavence|ya|${m}`, `wavence|ver|${m}`])
  eq(de(vF).length, 0, 'Fran no lo pidió')
  ok(/Vence hoy/.test((await atenderVencimiento(vL, `wavence|manana|${m}`, MANANA)).texto))
  await correr(PASADO_NUEVE); eq(de(vL, 'pagos').length, 1, 'otra vez')
  // Fuera de las 24 h no hay plantilla para «hoy»: no se manda.
  await sql`truncate interno.wa_aviso_envio`; enviados = []; fueraDeVentana = new Set([vL.id])
  const r = await correr(PASADO_NUEVE)
  eq(de(vL).length, 0); ok(r.some((x) => x.resultado === 'sin_ventana'))
})
await test('«Recordámelo mañana» corre la tarea un día como la persona; dos toques no la corren dos veces', async () => {
  const t = await tarea({ responsable: UJ })
  await correr()
  const a = await posponerTarea(vJ, t, false, HOY)
  ok(/para mañana, viernes 11\/12/.test(a.texto), a.texto)
  const [x] = await sql`select vence::text as v, version, estado from campo_tarea where id = ${t}`
  eq([x.v, x.version, x.estado], [MANANA, 2, 'pendiente'])
  ok(/Ya la había pasado/.test((await posponerTarea(vJ, t, false, HOY)).texto))
  eq((await sql`select version from campo_tarea where id = ${t}`)[0].version, 2)
  const [ev] = await sql`select actor_id from wa_piloto_evento where objeto_id = ${t} and tipo = 'tarea_estado'`
  eq(ev?.actor_id, UJ, 'auditoría')
  ok(/no la encuentro/.test((await posponerTarea(vX, t, false, HOY)).texto))
  // Mañana vuelve a llegar.
  enviados = []
  await correr(PASADO_NUEVE)
  eq(de(vJ, 'tareas').length, 1)
})
await test('la base no deja mover el vencimiento hacia atrás ni cambiarlo al cerrar; con varias tareas, «Listo» las lista', async () => {
  const t = await tarea({ responsable: UJ }), t2 = await tarea({ responsable: UJ, descripcion: 'Otra' })
  let negado = false
  try { await comoPersona(UJ, E, (tx) => tx`update campo_tarea set vence = '2026-12-01', version = version + 1 where id = ${t}`) } catch { negado = true }
  ok(negado, 'movió hacia atrás')
  negado = false
  try { await comoPersona(UJ, E, (tx) => tx`update campo_tarea set estado = 'completa', completada_at = now(), vence = '2026-12-20', version = version + 1 where id = ${t}`) } catch { negado = true }
  ok(negado, 'cambió el vencimiento al cerrar')
  negado = false
  try { await comoPersona(UJ, E, (tx) => tx`update campo_tarea set descripcion = 'otra' where id = ${t}`) } catch { negado = true }
  ok(negado, 'cambió la descripción')
  await correr()
  const g = de(vJ, 'tareas')[0].aviso.botones
  eq(g[0].startsWith('watarea|hecha|g:'), true)
  const l = await tareasDelGrupo(vJ, g[0].split('|')[2].slice(2))
  eq(l.lista?.filas.map((f) => f.id), [`watarea|hecha|${t}`, `watarea|hecha|${t2}`])
  const p = await posponerTarea(vJ, g[1].split('|')[2].slice(2), true, HOY)
  ok(/las paso para mañana/.test(p.texto), p.texto)
  eq((await sql`select count(*)::int as n from campo_tarea where vence = ${MANANA}`)[0].n, 2)
})
await test('resumen semanal: la preferencia de la app y el comando del bot; vale la última', async () => {
  const sus = async () => (await sql`select activo from interno.wa_resumen_suscripcion where vinculo_id = ${vL.id} and empresa_id = ${E}`)[0]?.activo ?? null
  eq(await sus(), null)
  await comoPersona(U, E, (tx) => tx`insert into aviso_preferencia(user_id, empresa_id, tipo, activo) values(${U}, ${E}, 'resumen', true)`)
  eq(await sus(), true, 'app prende')
  await sql`insert into interno.wa_resumen_config(vinculo_id, empresa_id, activo, actualizado_at) values(${vL.id}, ${E}, false, now() + interval '1 second')`
  eq(await sus(), false, 'bot apaga después')
  await comoPersona(U, E, (tx) => tx`update aviso_preferencia set activo = true where user_id = ${U} and tipo = 'resumen'`)
  await sql`update interno.wa_resumen_config set actualizado_at = now() - interval '1 minute'`
  eq(await sus(), true, 'app prende de nuevo')
})

await test('piloto: a quien no está en interno.aviso_piloto no le llega nada, y la app no le muestra los avisos', async () => {
  await mov({ monto: 50000 })
  await sql`delete from interno.aviso_piloto where user_id = ${UF}`
  try {
    await correr()
    eq(de(vF).length, 0, 'Fran fuera del piloto'); eq(de(vL, 'pagos').length, 1, 'Lau sigue')
    eq((await comoPersona(UF, E, (tx) => tx`select public.avisos_habilitados() as si`))[0].si, false, 'app Fran')
    eq((await comoPersona(U, E, (tx) => tx`select public.avisos_habilitados() as si`))[0].si, true, 'app Lau')
  } finally { await sql`insert into interno.aviso_piloto(user_id) values(${UF})` }
})

await sql.end()
console.log(JSON.stringify({ tests: casos, passed: casos - fallas, failed: fallas }))
Deno.exit(fallas ? 1 : 0)
