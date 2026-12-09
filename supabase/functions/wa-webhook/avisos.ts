// Avisos del bot a otra persona (plan del 03/12, tanda 1): una sola puerta para todo lo que Troppero le escribe a alguien
// que no le habló. WhatsApp entrega un texto libre sólo dentro de las 24 h desde el último mensaje de esa persona; fuera
// de esa ventana hace falta una plantilla aprobada por Meta (tanda 5, cuando llegue la verificación). Mientras tanto el
// aviso queda en cola (un saliente con estado «en_cola» en wa_mensaje) y se entrega la próxima vez que esa persona escriba.
import * as meta from './meta.ts'
import * as db from './db.ts'
import { sql, type Vinculo } from './db.ts'
import type { Mensaje } from '../_shared/wa/tipos.ts'
import { gravedad } from './resumen-campo.ts'
import { empresaEnPiloto } from '../_shared/wa/servicios.ts'

export type TipoAviso = 'aviso_carga'
type Destino = { vinculoId: string; telefono: string; userId: string; empresaId: string }

const VENTANA_MS = 24 * 3600_000

/** Escribió al bot en las últimas 24 h: se le puede mandar un texto libre. */
export async function enVentana(telefono: string): Promise<boolean> {
  const [r] = await sql<{ ok: boolean }[]>`select exists(select 1 from wa_mensaje where telefono=${telefono} and direccion='entrante'
    and created_at>now()-${VENTANA_MS / 1000}::int * interval '1 second') as ok`
  return !!r?.ok
}

/** La plantilla aprobada de cada aviso: el nombre en `WA_PLANTILLA_<TIPO>` (p. ej. WA_PLANTILLA_AVISO_CARGA=util_aviso_carga_v1). */
export type Plantilla = { variables: string[]; botones: string[] }
const plantillaDe = (tipo: TipoAviso) => Deno.env.get(`WA_PLANTILLA_${tipo.toUpperCase()}`)?.trim() || null

/**
 * La puerta: dentro de la ventana, ya, como texto libre; si no, la plantilla aprobada, si está configurada; si no,
 * en cola. Devuelve cómo salió, para las pruebas y los logs.
 */
export async function enviarAviso(d: Destino, tipo: TipoAviso, m: Mensaje, plantilla?: Plantilla): Promise<'enviado' | 'plantilla' | 'en_cola'> {
  const vinculo = { id: d.vinculoId, empresa_id: d.empresaId } as Vinculo
  if (await enVentana(d.telefono)) {
    for (const parte of meta.prepararMensajes(m)) {
      const r = await meta.enviar(d.telefono, parte)
      await db.guardarSaliente({ wamid: r.wamid, telefono: d.telefono, vinculo, cuerpo: r.cuerpo })
    }
    return 'enviado'
  }
  const nombre = plantillaDe(tipo)
  if (nombre && plantilla) {
    const r = await meta.enviarPlantilla(d.telefono, nombre, plantilla.variables, plantilla.botones)
    await db.guardarSaliente({ wamid: r.wamid, telefono: d.telefono, vinculo, cuerpo: r.cuerpo })
    return 'plantilla'
  }
  await sql`insert into wa_mensaje (wamid, direccion, telefono, vinculo_id, empresa_id, tipo, cuerpo, estado, estado_at)
    values (${'cola:' + crypto.randomUUID()}, 'saliente', ${d.telefono}, ${d.vinculoId}, ${d.empresaId}, ${tipo},
      ${sql.json({ aviso: tipo, mensaje: m } as never)}, 'en_cola', now())`
  return 'en_cola'
}

/** Lo que quedó en cola para esta persona, al escribir (ya está dentro de la ventana). Una vez cada uno. */
export async function entregarPendientes(v: Vinculo): Promise<number> {
  const filas = await sql<{ id: string; cuerpo: { mensaje: Mensaje } }[]>`update wa_mensaje set estado='entregando', estado_at=now()
    where id in (select id from wa_mensaje where telefono=${v.telefono} and direccion='saliente' and estado='en_cola'
      and created_at>now()-interval '7 days' order by created_at limit 5 for update skip locked)
    returning id, cuerpo`
  for (const f of filas) {
    try {
      for (const parte of meta.prepararMensajes(f.cuerpo.mensaje)) {
        const r = await meta.enviar(v.telefono, parte)
        await db.guardarSaliente({ wamid: r.wamid, telefono: v.telefono, vinculo: v, cuerpo: r.cuerpo })
      }
      await sql`update wa_mensaje set estado='entregado_tarde', estado_at=now() where id=${f.id}`
    } catch (e) {
      console.error('aviso en cola', f.id, e instanceof Error ? e.message : e)
      await sql`update wa_mensaje set estado='en_cola' where id=${f.id}`
    }
  }
  return filas.length
}

/** Los dueños de la cuenta con WhatsApp vinculado, menos quien cargó y quien apagó «urgente» en la app (10/12; prendido por defecto). */
async function duenos(empresaId: string, menos: string): Promise<Destino[]> {
  return (await sql<{ id: string; telefono: string; user_id: string }[]>`select v.id, v.telefono, v.user_id from wa_vinculo v
    join miembro_empresa m on m.user_id=v.user_id and m.empresa_id=${empresaId}
    where v.activo and m.rol='dueno' and v.user_id<>${menos}
      and coalesce((select p.activo from aviso_preferencia p where p.user_id=v.user_id and p.empresa_id=${empresaId} and p.tipo='urgente'), true)`)
    .map((r) => ({ vinculoId: r.id, telefono: r.telefono, userId: r.user_id, empresaId }))
}

async function nombreDe(v: Vinculo): Promise<string> {
  try {
    const [r] = await db.comoUsuario(v, (tx) => tx<{ nombre: string }[]>`select nombre from nombres_de_empresa() where user_id=${v.user_id}`)
    const n = r?.nombre?.trim().split(/\s+/)[0]
    return n && n !== 'Alguien' ? n : 'Alguien del equipo'
  } catch { return 'Alguien del equipo' }
}

export type CargaHecha = { tipo?: string; agua?: string | null; electrico?: string | null; descripcion?: string; motivo?: string; campoId?: string; potreroId?: string }

/** Urgente (🔴) o para atender (🟡): lo que el dueño querría saber en el momento. Lo demás lo ve en la app. */
export function importaAlDueno(d: CargaHecha): '🔴' | '🟡' | null {
  if (d.tipo === 'muerte' || (d.tipo === 'salida' && d.motivo === 'muerte')) return '🔴'
  if (d.tipo !== 'observacion') return null
  const g = gravedad({ agua: d.agua ?? null, electrico: d.electrico ?? null, novedad: d.descripcion ?? null }).circulo
  return g === '🔴' || g === '🟡' ? g : null
}

/** «14:20», en la hora de Argentina. */
export function horaAR(d = new Date()): string {
  return cuandoAR(d).split(' a las ')[1]
}

/** «04/12 a las 14:20», en la hora de Argentina. */
export function cuandoAR(d = new Date()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d).map((x) => [x.type, x.value]))
  const dos = (x: string) => x.padStart(2, '0')
  return `${dos(p.day)}/${dos(p.month)} a las ${p.hour === '24' ? '00' : dos(p.hour)}:${dos(p.minute)}`
}

/**
 * Lau, 03/12: cuando otra persona carga algo urgente, el dueño se entera, y sigue por WhatsApp (sin mandarlo a la app).
 * Mismo formato que la plantilla util_aviso_carga_v1 (header «Novedad cargada»; cuerpo con {{1}} quién, {{2}} qué con
 * su círculo, {{3}} dónde, {{4}} cuándo; botones «Ver mapa» y «Ya lo sé»). Quien carga siendo dueño no avisa.
 */
export async function avisarAlDueno(v: Vinculo, cargas: { que: string; donde: string; datos: CargaHecha }[], ahora = new Date()): Promise<void> {
  // Le escribe a un dueño real: se prende por cuenta (WA_AVISOS_EMPRESAS), como el asistente. Apagado si no está.
  if (!empresaEnPiloto(Deno.env.get('WA_AVISOS_EMPRESAS'), v.empresa_id)) return
  const importantes = cargas.map((c) => ({ ...c, g: importaAlDueno(c.datos) })).filter((c) => c.g)
    .sort((a, b) => (a.g === b.g ? 0 : a.g === '🔴' ? -1 : 1))
  if (!importantes.length) return
  const [yo] = await sql<{ rol: string }[]>`select rol from miembro_empresa where user_id=${v.user_id} and empresa_id=${v.empresa_id}`
  if (!yo || yo.rol === 'dueno') return
  const destinos = await duenos(v.empresa_id, v.user_id)
  if (!destinos.length) return
  const quien = await nombreDe(v)
  const cuando = cuandoAR(ahora)
  const [primero] = importantes
  const conMapa = importantes.find((c) => c.datos.campoId && c.datos.potreroId) ?? importantes.find((c) => c.datos.campoId)
  const mapa = conMapa ? `wamapa|${conMapa.datos.campoId}${conMapa.datos.potreroId ? `|${conMapa.datos.potreroId}` : ''}` : 'wamapa|'
  const ya = 'waok|aviso'
  const bloque = (c: typeof primero) => `*${c.g} ${c.que}*${c.donde ? `\n📍 ${c.donde}` : ''}`
  const m: Mensaje = {
    texto: `*Novedad cargada*\n\nHola 👋 ${quien} anotó:\n\n${importantes.map(bloque).join('\n\n')}\n🕒 ${cuando}\n\n${conMapa ? '¿Querés verlo en el mapa?' : ''}`.trim(),
    botones: [...(conMapa ? [{ id: mapa, titulo: 'Ver mapa' }] : []), { id: ya, titulo: 'Ya lo sé' }],
  }
  // En la plantilla todo va en una línea por variable: la más grave y cuántas más.
  const mas = importantes.length - 1
  const plantilla: Plantilla = {
    variables: [quien, `${primero.g} ${primero.que}${mas ? ` y ${mas} ${mas === 1 ? 'aviso' : 'avisos'} más` : ''}`, primero.donde || 'sin potrero', cuando],
    botones: [mapa, ya],
  }
  for (const d of destinos) {
    try { console.log('wa-aviso', JSON.stringify({ tipo: 'aviso_carga', destino: d.vinculoId, como: await enviarAviso(d, 'aviso_carga', m, plantilla) })) }
    catch (e) { console.error('aviso al dueño', d.vinculoId, e instanceof Error ? e.message : e) }
  }
}
