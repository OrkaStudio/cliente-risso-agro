// El comprobante del plan por WhatsApp (TASK-083, 23/12). Del equipo: Confirmar, Rechazar y el motivo.
// Del dueño: la foto que manda por acá, y el resultado. Qué dice cada mensaje, en `_shared/cobro/comprobante.ts`.
//
// Secreto WA_EQUIPO_PAGOS («Nombre:549…, Nombre:549…»). Sin él no hay a quién mandarle y nada de esto actúa.
import * as meta from './meta.ts'
import * as db from './db.ts'
import { enVentana } from './avisos.ts'
import type { Mensaje } from '../_shared/wa/tipos.ts'
import * as c from '../_shared/cobro/comprobante.ts'
import { pesos } from '../_shared/wa/texto.ts'

const sql = db.sql
const TOPE = 10 * 1024 * 1024
/** Lo que se le preguntó a alguien del equipo vale una hora: después, lo que escribe es otra cosa. */
const PREGUNTA_VALE = '1 hour'
export const equipo = () => c.leerEquipo(Deno.env.get('WA_EQUIPO_PAGOS'))

type Entrante = {
  id: string; from: string; type: string
  text?: { body: string }
  interactive?: { button_reply?: { id: string }; list_reply?: { id: string } }
  button?: { payload: string }
  image?: { id: string; mime_type: string }
  document?: { id: string; mime_type?: string }
}
type FilaRevision = { orden_id: string; intento: string; empresa: string; monto: string; a_cuenta: string; comprobante: string; recordar: boolean }
const comprobante = (f: FilaRevision): c.Comprobante => ({ orden: f.orden_id, intento: String(f.intento), empresa: f.empresa, monto: Number(f.monto), aCuenta: Number(f.a_cuenta) })

async function decir(telefono: string, m: Mensaje, v: db.Vinculo | null = null): Promise<void> {
  for (const parte of meta.prepararMensajes(m)) {
    const r = await meta.enviar(telefono, parte)
    await db.guardarSaliente({ ...r, telefono, vinculo: v }).catch((e) => console.error('guardar saliente', e))
  }
}

/** Manda una sola vez: lo reserva antes, y si no sale lo suelta para la próxima corrida. */
async function unaVez(orden: string, intento: string, tipo: 'equipo' | 'recordatorio' | 'quien' | 'resultado', telefono: string, mandar: () => Promise<boolean>): Promise<boolean> {
  const [mio] = await sql`insert into interno.comprobante_aviso (orden_id, intento, tipo, telefono) values (${orden}, ${intento}, ${tipo}, ${telefono}) on conflict do nothing returning 1`
  if (!mio) return false
  let salio = false
  try { salio = await mandar() } catch (e) { console.error('comprobante: no salió', tipo, e instanceof Error ? e.message : e) }
  if (!salio) await sql`delete from interno.comprobante_aviso where orden_id=${orden} and intento=${intento} and tipo=${tipo} and telefono=${telefono}`
  return salio
}

async function conPlantilla(telefono: string, cual: keyof typeof c.PLANTILLAS, variables: string[], botones: string[], v: db.Vinculo | null): Promise<boolean> {
  const p = c.PLANTILLAS[cual], nombre = Deno.env.get(p.env)?.trim()
  if (!nombre || !(await meta.plantillaAprobada(nombre, { cuerpo: p.cuerpo, encabezado: 0, botones: p.botones }).catch(() => false))) {
    console.warn('comprobante: sin plantilla aprobada', cual)
    return false
  }
  const r = await meta.enviarPlantilla(telefono, nombre, variables, botones)
  await db.guardarSaliente({ ...r, telefono, vinculo: v }).catch((e) => console.error('guardar saliente', e))
  return true
}

// ── El archivo ───────────────────────────────────────────────────────────
const storage = (ruta: string, init: RequestInit = {}) => {
  const clave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  return fetch(`${Deno.env.get('SUPABASE_URL')}/storage/v1/${ruta}`, { ...init, headers: { apikey: clave, Authorization: `Bearer ${clave}`, ...init.headers }, signal: AbortSignal.timeout(30_000) })
}

/** El comprobante con sus botones. Si WhatsApp no muestra ese formato, un botón que lo abre (vale un día). */
async function mandarParaRevisar(telefono: string, f: FilaRevision, recordatorio = false): Promise<void> {
  const m = c.paraRevisar(comprobante(f), recordatorio)
  const guardar = (r: { wamid: string; cuerpo: unknown }) => db.guardarSaliente({ ...r, telefono, vinculo: null }).catch((e) => console.error('guardar saliente', e))
  try {
    const res = await storage(`object/authenticated/comprobantes-plan/${f.comprobante}`)
    if (!res.ok) throw new Error(`Storage ${res.status}`)
    const mime = res.headers.get('content-type')?.split(';')[0] ?? '', bytes = new Uint8Array(await res.arrayBuffer())
    if (mime === 'application/pdf') {
      const r = await meta.enviarDocumentoConBotones(telefono, await meta.subirDocumento(bytes, 'comprobante.pdf'), 'comprobante.pdf', m.texto, m.botones!)
      return void await guardar(r)
    }
    if ((mime === 'image/jpeg' || mime === 'image/png') && bytes.length <= 5 * 1024 * 1024) {
      const r = await meta.enviarImagenConBotones(telefono, await meta.subirImagen(bytes, mime === 'image/png' ? 'comprobante.png' : 'comprobante.jpg'), m.texto, m.botones!)
      return void await guardar(r)
    }
  } catch (e) { console.error('comprobante: va sin el archivo', e instanceof Error ? e.message : e) }
  const firma = await storage(`object/sign/comprobantes-plan/${f.comprobante}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 86_400 }) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null) as { signedURL?: string } | null
  if (firma?.signedURL) await decir(telefono, { texto: `Comprobante de *${f.empresa}*`, enlace: { titulo: 'Ver comprobante', url: `${Deno.env.get('SUPABASE_URL')}/storage/v1${firma.signedURL}` } })
  await decir(telefono, m)
}

// ── Lo que sale solo ─────────────────────────────────────────────────────
/** A cada uno del equipo, los comprobantes sin revisar; y un recordatorio al día si nadie contestó. */
export async function avisarAlEquipo(): Promise<number> {
  const gente = equipo()
  if (!gente.length) return 0
  let n = 0
  for (const f of await sql<FilaRevision[]>`select * from interno.comprobantes_en_revision()`)
    for (const p of gente)
      for (const tipo of f.recordar ? (['equipo', 'recordatorio'] as const) : (['equipo'] as const)) {
        // Si recién se lo mandamos en esta corrida, no se le recuerda enseguida.
        const salio = await unaVez(f.orden_id, String(f.intento), tipo, p.telefono, async () => {
          if (await enVentana(p.telefono)) { await mandarParaRevisar(p.telefono, f, tipo === 'recordatorio'); return true }
          const x = comprobante(f)
          return await conPlantilla(p.telefono, 'equipo', [x.empresa, pesos(x.monto - x.aCuenta)], [c.botonVer(x)], null)
        })
        if (salio) { n++; break }
      }
  return n
}

type FilaResultado = { orden_id: string; intento: string; estado: string; motivo: string | null; monto: string; a_cuenta: string; pagado_hasta: Date | null; fundador: number | null; vinculo_id: string; telefono: string; user_id: string; empresa_id: string }
/** Al dueño, cómo salió. Con `orden`, sólo ésa; devuelve cuántos mensajes salieron. */
export async function avisarResultados(orden?: string): Promise<number> {
  let n = 0
  for (const f of await sql<FilaResultado[]>`select * from interno.comprobantes_resueltos()`) {
    if (orden && f.orden_id !== orden) continue
    const v: db.Vinculo = { id: f.vinculo_id, telefono: f.telefono, user_id: f.user_id, empresa_id: f.empresa_id, pendiente: null, pendiente_at: null }
    const r: c.Resultado = { estado: f.estado, motivo: f.motivo, monto: Number(f.monto), aCuenta: Number(f.a_cuenta), pagadoHasta: f.pagado_hasta, fundador: f.fundador }
    if (await unaVez(f.orden_id, String(f.intento), 'resultado', f.telefono, async () => {
      if (await enVentana(f.telefono)) { await decir(f.telefono, c.avisoResultado(r), v); return true }
      return r.estado === 'confirmada'
        ? await conPlantilla(f.telefono, 'confirmada', [r.pagadoHasta ? c.fechaLarga(r.pagadoHasta) : '-'], [], v)
        : await conPlantilla(f.telefono, 'rechazada', [c.quePaso(r)], [], v)
    })) n++
  }
  return n
}

/** Plata que el sistema no resuelve solo (un pago doble, algo para devolver): a cada uno, una vez. */
export async function avisarARevisar(): Promise<number> {
  let n = 0
  for (const p of equipo()) {
    if (!(await enVentana(p.telefono))) continue
    for (const f of await sql<{ id: string; motivo: string; monto: string | null; empresa: string; referencia: string }[]>`
      select r.id, r.motivo, r.monto, e.nombre as empresa, r.referencia from interno.cobro_a_revisar r join empresa e on e.id=r.empresa_id
      where r.resuelto_at is null and not (${p.telefono} = any(r.avisado_a)) order by r.id limit 20`) {
      const [mio] = await sql`update interno.cobro_a_revisar set avisado_a = array_append(avisado_a, ${p.telefono}) where id=${f.id} and not (${p.telefono} = any(avisado_a)) returning 1`
      if (!mio) continue
      try { await decir(p.telefono, c.paraDevolver({ ...f, monto: f.monto === null ? null : Number(f.monto) })); n++ } catch (e) {
        console.error('a revisar: no salió', e instanceof Error ? e.message : e)
        await sql`update interno.cobro_a_revisar set avisado_a = array_remove(avisado_a, ${p.telefono}) where id=${f.id}`
      }
    }
  }
  return n
}

// ── Lo que contestan ─────────────────────────────────────────────────────
async function resolver(p: c.Persona, x: c.Comprobante, aprobada: boolean, motivo: string | null, recibido: number | null): Promise<void> {
  const [r] = await sql<{ resultado: string; por: string | null; estado: string | null }[]>`
    select * from interno.resolver_comprobante(${x.orden}, ${x.intento}, ${aprobada}, ${p.nombre}, ${motivo}, ${recibido})`
  if (r.resultado === 'vieja') return decir(p.telefono, c.VIEJO)
  if (r.resultado === 'ya') return decir(p.telefono, c.yaResuelto(r.por, r.estado))
  await sql`delete from interno.comprobante_pregunta where orden_id=${x.orden}`
  const avisado = (await avisarResultados(x.orden).catch((e) => (console.error('avisar resultado', e), 0))) > 0
  await decir(p.telefono, c.quedoResuelto(x.empresa, aprobada, avisado))
  for (const otro of equipo().filter((o) => o.telefono !== p.telefono))
    await unaVez(x.orden, x.intento, 'quien', otro.telefono, async () => {
      if (!(await enVentana(otro.telefono))) return false
      await decir(otro.telefono, c.quedoResuelto(x.empresa, aprobada, avisado, p.nombre))
      return true
    })
}

const preguntar = (telefono: string, x: c.Comprobante, espera: 'cuanto' | 'motivo') => sql`
  insert into interno.comprobante_pregunta (telefono, orden_id, intento, espera) values (${telefono}, ${x.orden}, ${x.intento}, ${espera})
  on conflict (telefono) do update set orden_id=excluded.orden_id, intento=excluded.intento, espera=excluded.espera, texto=null, preguntado_at=now()`

async function delEquipo(m: Entrante, p: c.Persona): Promise<boolean> {
  const b = c.leerBotonPago(m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id ?? m.button?.payload)
  const revision = async (orden: string, intento: string) => (await sql<FilaRevision[]>`select * from interno.comprobantes_en_revision() where orden_id=${orden} and intento=${intento}`)[0]
  if (b) {
    const f = await revision(b.orden, b.intento)
    if (!f) {
      // Ya no está en revisión: dice quién lo resolvió, sin tocar nada.
      const [o] = await sql<{ por: string | null; estado: string; mismo: boolean }[]>`select resuelta_por as por, estado, interno.intento_de(enviada_at)=${b.intento} as mismo from orden_pago where id=${b.orden}`
      await decir(p.telefono, o?.mismo && o.estado !== 'en_revision' ? c.yaResuelto(o.por, o.estado) : c.VIEJO)
      return true
    }
    const x = comprobante(f)
    if (b.accion === 'ver') await mandarParaRevisar(p.telefono, f)
    else if (b.accion === 'ok') await resolver(p, x, true, null, b.dato ? Number(b.dato) : null)
    else if (b.accion === 'no') await decir(p.telefono, c.elegirMotivo(x))
    else if (b.accion === 'mo') {
      if (b.dato === 'monto') { await preguntar(p.telefono, x, 'cuanto'); await decir(p.telefono, c.preguntarCuanto(x)) }
      else if (b.dato === 'otro') { await preguntar(p.telefono, x, 'motivo'); await decir(p.telefono, c.preguntarMotivo(x)) }
      else if ((c.MOTIVOS as readonly string[]).includes(b.dato)) await resolver(p, x, false, b.dato, null)
    } else if (b.dato.startsWith('m')) await resolver(p, x, false, 'monto', Number(b.dato.slice(1)))
    else {
      const [q] = await sql<{ texto: string | null }[]>`select texto from interno.comprobante_pregunta where telefono=${p.telefono} and orden_id=${x.orden} and intento=${x.intento} and espera='motivo'`
      if (q?.texto) await resolver(p, x, false, q.texto, null)
      else { await preguntar(p.telefono, x, 'motivo'); await decir(p.telefono, c.preguntarMotivo(x)) }
    }
    return true
  }
  const texto = m.type === 'text' ? m.text?.body?.trim() : ''
  if (!texto) return false
  const [q] = await sql<{ orden_id: string; intento: string; espera: string; texto: string | null }[]>`
    select orden_id, intento, espera, texto from interno.comprobante_pregunta where telefono=${p.telefono} and preguntado_at > now() - ${PREGUNTA_VALE}::interval`
  // Ya lo escribió y está por confirmarlo: lo que sigue es otra charla.
  if (!q || q.texto) return false
  const f = await revision(q.orden_id, String(q.intento))
  if (!f) return false
  if (q.espera === 'cuanto') {
    const n = c.leerMonto(texto)
    if (n === null) return false
    await sql`update interno.comprobante_pregunta set texto=${String(n)} where telefono=${p.telefono}`
    await decir(p.telefono, c.confirmarCuanto(comprobante(f), n))
    return true
  }
  const motivo = texto.replace(/\s+/g, ' ').slice(0, 400)
  await sql`update interno.comprobante_pregunta set texto=${motivo} where telefono=${p.telefono}`
  await decir(p.telefono, c.confirmarMotivo(comprobante(f), motivo))
  return true
}

const archivo = (m: Entrante) => m.type === 'image' ? m.image : m.type === 'document' && /^(application\/pdf|image\/)/.test(m.document?.mime_type ?? '') ? m.document : undefined

/** La foto que manda el dueño: si le debemos un comprobante, se pregunta de qué es antes de cargarla como gasto. */
async function delDueno(m: Entrante, mensajeId: string, v: db.Vinculo, seguir: (m: Entrante, mensajeId: string) => Promise<void>): Promise<boolean> {
  const b = c.leerBotonFoto(m.interactive?.button_reply?.id)
  if (!b) {
    if (!archivo(m)) return false
    const [o] = await sql<{ monto: string }[]>`select monto from interno.espera_comprobante(${v.user_id})`
    if (!o) return false
    await decir(m.from, c.esDelPlan(mensajeId, Number(o.monto)), v)
    return true
  }
  const [original] = await sql<{ cuerpo: Entrante }[]>`select cuerpo from wa_mensaje where id=${b.mensajeId} and telefono=${m.from} and direccion='entrante'`
  const a = original && archivo(original.cuerpo)
  if (!a) { await decir(m.from, { texto: 'No encuentro esa foto. Mandámela de nuevo.' }, v); return true }
  const [mio] = await sql`insert into interno.comprobante_por_whatsapp (mensaje_id, respuesta) values (${b.mensajeId}, ${b.plan ? 'plan' : 'campo'}) on conflict do nothing returning 1`
  if (!mio) { await decir(m.from, { texto: 'Ya me habías contestado por esa foto. No cambié nada.' }, v); return true }
  if (!b.plan) { await seguir(original.cuerpo, b.mensajeId); return true }
  try {
    const [o] = await sql<{ orden_id: string; empresa_id: string }[]>`select orden_id, empresa_id from interno.espera_comprobante(${v.user_id})`
    if (!o) { await decir(m.from, { texto: 'Ese pago ya no está esperando comprobante. Fijate cómo está en tu plan.', enlace: { titulo: 'Ver mi plan', url: 'https://app.troppero.com/configuracion?tab=plan' } }, v); return true }
    const { bytes, mime } = await meta.descargarMedia(a.id, TOPE)
    const tipo = mime.split(';')[0], ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf' } as Record<string, string>)[tipo]
    if (!ext) throw new Error(`formato ${tipo}`)
    const ruta = `${o.empresa_id}/${crypto.randomUUID()}.${ext}`
    const subida = await storage(`object/comprobantes-plan/${ruta}`, { method: 'POST', headers: { 'Content-Type': tipo }, body: bytes as Uint8Array<ArrayBuffer> })
    if (!subida.ok) throw new Error(`Storage ${subida.status}`)
    await db.comoUsuario({ user_id: v.user_id, empresa_id: o.empresa_id }, (tx) => tx`select public.mandar_comprobante(${o.orden_id}, ${ruta})`)
  } catch (e) {
    console.error('comprobante por WhatsApp', e instanceof Error ? e.message : e)
    await sql`delete from interno.comprobante_por_whatsapp where mensaje_id=${b.mensajeId}`
    await decir(m.from, { texto: 'No pude guardar el comprobante. Mandámelo de nuevo, en foto o en PDF.' }, v)
    return true
  }
  await decir(m.from, c.RECIBIDO, v)
  await avisarAlEquipo().catch((e) => console.error('avisar al equipo', e))
  return true
}

/** True si el mensaje era de un comprobante del plan y ya se contestó. */
export async function atenderComprobante(m: Entrante, mensajeId: string, v: db.Vinculo | null, seguir: (m: Entrante, mensajeId: string) => Promise<void>): Promise<boolean> {
  const gente = equipo()
  if (!gente.length) return false
  const p = gente.find((x) => x.telefono === m.from)
  if (p && await delEquipo(m, p)) return true
  return v ? await delDueno(m, mensajeId, v, seguir) : false
}
