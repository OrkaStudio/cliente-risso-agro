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
async function enVentana(telefono: string): Promise<boolean> {
  const [r] = await sql<{ ok: boolean }[]>`select exists(select 1 from wa_mensaje where telefono=${telefono} and direccion='entrante'
    and created_at>now()-${VENTANA_MS / 1000}::int * interval '1 second') as ok`
  return !!r?.ok
}

/**
 * La puerta: dentro de la ventana, ya; si no, la plantilla aprobada (tanda 5: `WA_PLANTILLA_<TIPO>`, todavía sin usar);
 * si no hay, en cola. Devuelve cómo salió, para las pruebas y los logs.
 */
export async function enviarAviso(d: Destino, tipo: TipoAviso, m: Mensaje): Promise<'enviado' | 'en_cola'> {
  if (await enVentana(d.telefono)) {
    for (const parte of meta.prepararMensajes(m)) {
      const r = await meta.enviar(d.telefono, parte)
      await db.guardarSaliente({ wamid: r.wamid, telefono: d.telefono, vinculo: { id: d.vinculoId, empresa_id: d.empresaId } as Vinculo, cuerpo: r.cuerpo })
    }
    return 'enviado'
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

/** Los dueños de la cuenta con WhatsApp vinculado, menos quien cargó. */
async function duenos(empresaId: string, menos: string): Promise<Destino[]> {
  return (await sql<{ id: string; telefono: string; user_id: string }[]>`select v.id, v.telefono, v.user_id from wa_vinculo v
    join miembro_empresa m on m.user_id=v.user_id and m.empresa_id=${empresaId}
    where v.activo and m.rol='dueno' and v.user_id<>${menos}`).map((r) => ({ vinculoId: r.id, telefono: r.telefono, userId: r.user_id, empresaId }))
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

/**
 * Lau, 03/12: cuando otra persona carga algo urgente, el dueño se entera. «Fran avisó: vaca caída en el 9B de
 * La Porteña» con el croquis a un toque. Quien carga siendo dueño no se avisa a sí mismo ni a los otros dueños
 * (cada uno ve lo suyo en la app); sólo avisa lo que carga el equipo.
 */
export async function avisarAlDueno(v: Vinculo, cargas: { que: string; donde: string; datos: CargaHecha }[]): Promise<void> {
  // Le escribe a un dueño real: se prende por cuenta (WA_AVISOS_EMPRESAS), como el asistente. Apagado si no está.
  if (!empresaEnPiloto(Deno.env.get('WA_AVISOS_EMPRESAS'), v.empresa_id)) return
  const importantes = cargas.map((c) => ({ ...c, g: importaAlDueno(c.datos) })).filter((c) => c.g)
  if (!importantes.length) return
  const [yo] = await sql<{ rol: string }[]>`select rol from miembro_empresa where user_id=${v.user_id} and empresa_id=${v.empresa_id}`
  if (!yo || yo.rol === 'dueno') return
  const destinos = await duenos(v.empresa_id, v.user_id)
  if (!destinos.length) return
  const quien = await nombreDe(v)
  const lineas = importantes.map((c) => `${c.g} ${c.que}${c.donde ? ` · ${c.donde}` : ''}`)
  const primero = importantes.find((c) => c.datos.campoId && c.datos.potreroId)
  const m: Mensaje = {
    texto: `*${quien} avisó:*\n${lineas.map((l) => `> ${l}`).join('\n')}\n\nLo ves en la app, en *Campos*.`,
    ...(primero ? { botones: [{ id: `wamapa|${primero.datos.campoId}|${primero.datos.potreroId}`, titulo: 'Ver mapa' }] } : {}),
  }
  for (const d of destinos) {
    try { console.log('wa-aviso', JSON.stringify({ tipo: 'aviso_carga', destino: d.vinculoId, como: await enviarAviso(d, 'aviso_carga', m) })) }
    catch (e) { console.error('aviso al dueño', d.vinculoId, e instanceof Error ? e.message : e) }
  }
}
