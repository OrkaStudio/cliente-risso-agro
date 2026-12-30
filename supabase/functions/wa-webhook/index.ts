// Edge function: wa-webhook
//
// Recibe los mensajes de WhatsApp (Cloud API de Meta), los guarda crudos y
// responde 200 enseguida; el procesamiento sigue en segundo plano. Spec:
// orka-brain/clientes/risso-agro/especificaciones/2026-09-24-whatsapp-captura-fase1.md
//
// Se publica con verify_jwt = false (Meta no manda JWT): la autenticidad la da
// la firma X-Hub-Signature-256 con el secreto de la app.
//
// Secrets: WA_TOKEN, WA_PHONE_NUMBER_ID, WA_APP_SECRET, WA_VERIFY_TOKEN,
// ANTHROPIC_API_KEY (+ los SUPABASE_* que da la plataforma).
import { noHabilitado, permiso, permisoBorrador, permisoInfra, tieneSeccion, veSeccion, veTodo } from '../_shared/wa/permisos.ts'
import { comandoSemanal } from '../_shared/wa/semanal.ts'
import { botonSemana, elegirSemana, pedidoDeBoton, pedidoSemana, type PedidoSemana } from '../_shared/wa/semana-pedida.ts'
import { enviarSolicitado } from '../wa-resumen-semanal/servicio.ts'
import { configurar } from '../wa-resumen-semanal/store.ts'

import {
  arrancar,
  ayuda,
  ayudaConPendiente,
  comoSePaga,
  AUDIO_PRONTO,
  conUbicacion,
  consultaCamposDirecta,
  corregir,
  datoQueFalta,
  leer,
  NO_SE,
  QUE_PUEDO,
  saludo,
  saludoSolo,
  siguientePaso,
  preguntaRecorrida,
  type Paso,
} from '../_shared/wa/conversacion.ts'
import { confirmarConVerificacion, type EstadoCarga } from '../_shared/wa/confirmacion.ts'
import { niegaRecorrida, nombraHacienda, periodoRepreguntaLluvia, preguntaLluvia } from '../_shared/wa/consulta-lluvia.ts'
import { EntradaIncompleta, limpiarInterpretacion, pistaTranscripcion } from '../_shared/wa/interpretar.ts'
import { Turnos,secretoValido } from '../_shared/wa/servicios.ts'
import * as R from '../_shared/wa/respuestas.ts'
import { campoPorId, potreroEnPunto, potreroPorId, resolverParaMostrar } from '../_shared/wa/resolver.ts'
import { esFecha, finDeMes, hoyAR, inicioSemana, sumarDias, norm, plural } from '../_shared/wa/texto.ts'
import type { Borrador, Contexto, Mensaje, Pendiente, PendienteInfra, PendienteMortandad, PendienteTurno } from '../_shared/wa/tipos.ts'
import * as db from './db.ts'
import { interpretar, leerComprobante, redactarConversacion, transcribir } from './llm.ts'
import { corregirMortandad, resumenMortandad, textoRevisionMortandad } from './mortandad.ts'
import { atenderDocumentosVeterinarios } from './documentos-veterinarios.ts'
import { responderPdf } from './leer-pdf.ts'
import { interpretarConAdjuntos } from './turno-adjuntos.ts'
import { resolverVacunacion } from './vacunacion-planilla.ts'
import { empresaEnPiloto } from '../_shared/wa/servicios.ts'
import { lecturasDelTurno, type LecturasTurno } from './lecturas-turno.ts'
import { actualizarPasoTurno, continuarTurno, incorporarTurno, reubicarObservacion, type BorradorTurno, type IOCompuesto } from './turno-compuesto.ts'
import * as meta from './meta.ts'
import { alertarEquipo } from './alertas.ts'
import { esAgradecimiento } from '../_shared/wa/respuesta-whatsapp.ts'
import { atenderMapa, campoParaMapa, comandoMapa, elegirMapa, noRecuerdaPotrero, type PedidoMapa } from '../_shared/wa/mapa.ts'
import { imagenMapa } from './mapa-imagen.ts'
import { iniciarReloj, marcar, cerrarReloj } from './reloj.ts'
import { asistenteHabilitado,atenderAsistente,botonAsistente } from './asistente.ts'
import { conContextoRecorrida } from '../_shared/wa/recorrida-turno.ts'
import { poligonoMapa } from '../_shared/wa/mapa-svg.ts'
import { colaHabilitada, tomarTrabajo, terminarTrabajo, canalesConTrabajo, reclamarCaidos, cerrarTurnoCaido } from './cola.ts'
import { atenderComprobante } from './comprobantes.ts'
import { atenderPiloto } from './piloto.ts'
import { atenderInfra, cargarEnUbicacion, ofrecerCarga, type IOInfra } from './infra.ts'
import { potreroCercano } from '../_shared/wa/infraestructura.ts'
import * as pilotoStore from './piloto-store.ts'
import { atenderConfirmacion } from './confirmar-celular.ts'
import { fusionarRecorrida } from '../_shared/wa/piloto.ts'
import { ahoraEnVarias, ayudaVariasCuentas, cuentaPorTexto, deQueSeTrata, enLaCuenta, leerBotonCuenta, leerBotonInvitacion, loQueMando, preguntaCuenta, preguntaInvitacion } from '../_shared/wa/cuentas.ts'
import type { Cuenta, MensajeSinCuenta, PendienteCuenta } from '../_shared/wa/tipos.ts'

const NO_VINCULADO =
  'Hola. Tu número no está vinculado a una cuenta de Troppero. Para pedir acceso, escribí a francisco@troppero.com.'
const ERROR = 'No pude procesar el mensaje ahora. Probá de nuevo en un rato.'
/** Después de esto, lo que el bot preguntó se da por abandonado. */
const PENDIENTE_VENCE_MS = 12 * 60 * 60 * 1000
/** La ubicación compartida vale mientras está en ese potrero: después se mueve. */
const UBICADO_VENCE_MS = 60 * 60 * 1000
const turnos = new Turnos()
const recepciones = new Turnos()

type MensajeMeta = {
  id: string
  from: string
  type: string
  text?: { body: string }
  interactive?: { button_reply?: { id: string; title: string }; list_reply?: { id: string; title: string } }
  button?: { payload: string; text: string }
  image?: { id: string; mime_type: string; caption?: string }
  document?: { id: string; mime_type?: string; filename?: string; caption?: string }
  context?: { id?: string }
  audio?: { id: string }
  troppero_origen?: { actor_id?: string; vinculo_id?: string }
  location?: { latitude: number; longitude: number; name?: string; address?: string }
}

Deno.serve(async (req) => {
  const url = new URL(req.url)
  if (url.searchParams.get('job')==='queue') {
    if(req.method!=='POST' || !colaHabilitada() || !secretoValido(Deno.env.get('WA_QUEUE_JOB_TOKEN'),req.headers.get('x-wa-queue-token'))) return new Response('forbidden',{status:403})
    const body=await req.text()
    if(body!==''&&body.trim()!=='{}')return new Response('invalid body',{status:400})
    const trabajos=await canalesConTrabajo()
    const tarea=Promise.all(trabajos.map(v=>turnos.ejecutar(v.telefono,()=>drenarCola(v))))
    const rt=(globalThis as unknown as {EdgeRuntime?:{waitUntil:(p:Promise<unknown>)=>void}}).EdgeRuntime
    if(rt?.waitUntil)rt.waitUntil(tarea);else await tarea
    return new Response('ok')
  }

  // Verificación del webhook al configurarlo en Meta.
  if (req.method === 'GET') {
    const ok =
      url.searchParams.get('hub.mode') === 'subscribe' &&
      url.searchParams.get('hub.verify_token') === Deno.env.get('WA_VERIFY_TOKEN')
    return ok ? new Response(url.searchParams.get('hub.challenge') ?? '') : new Response('forbidden', { status: 403 })
  }
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })

  const crudo = await req.text()
  if (!(await meta.firmaValida(crudo, req.headers.get('x-hub-signature-256')))) {
    console.warn('wa-webhook: firma inválida')
    return new Response('bad signature', { status: 401 })
  }
  // Al lado de la base (TASK-077): Meta llama desde EE.UU. y Supabase ejecuta la función en la región más cercana
  // a quien llama (us-east-2), lejos de la base (sa-east-1). Cada consulta cruzaba el continente: el contexto de un
  // «Hola» tardaba 2,3 s. Se reenvía igual (mismo cuerpo, misma firma) a São Paulo; si el reenvío falla, se procesa acá.
  const reenvio = await alLadoDeLaBase(req, crudo)
  if (reenvio) return reenvio

  let body: { entry?: { changes?: { value?: Record<string, unknown> }[] }[] }
  try {
    body = JSON.parse(crudo)
  } catch {
    return new Response('bad json', { status: 400 })
  }

  const trabajos: Promise<unknown>[] = []
  const mensajesPorNumero = new Map<string, MensajeMeta[]>()
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {}
      for (const s of (value.statuses as { id: string; status: string; errors?: unknown }[]) ?? []) {
        trabajos.push(db.actualizarEstado(s.id, s.status, s.errors ?? null).catch((e) => console.error('estado', e)))
      }
      for (const m of (value.messages as MensajeMeta[]) ?? []) {
        const lote = mensajesPorNumero.get(m.from)
        if (lote) lote.push(m)
        else mensajesPorNumero.set(m.from, [m])
      }
    }
  }
  for (const [numero, lote] of mensajesPorNumero) {
    trabajos.push(recepciones.ejecutar(numero, async () => {
      // Si falta un mensaje, el siguiente podría responder a una propuesta anterior.
      for (const m of lote) await recibir(m)
    }))
  }
  // Sólo confirmar la recepción cuando se guardó el lote completo.
  const fallas = (await Promise.allSettled(trabajos)).filter(r => r.status === 'rejected')
  for (const falla of fallas) console.error('recibir', falla.reason instanceof Error ? falla.reason.message : falla.reason)
  return fallas.length ? new Response('retry', { status: 503 }) : new Response('ok')
})

const REGION_BASE = 'sa-east-1'
async function alLadoDeLaBase(req: Request, crudo: string): Promise<Response | null> {
  const region = Deno.env.get('SB_REGION'), base = Deno.env.get('SUPABASE_URL')
  if (!region || region === REGION_BASE || !base || req.headers.get('x-troppero-reenvio')) return null
  try {
    const r = await fetch(`${base}/functions/v1/wa-webhook?forceFunctionRegion=${REGION_BASE}`, {
      method: 'POST', body: crudo, signal: AbortSignal.timeout(20_000),
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': req.headers.get('x-hub-signature-256') ?? '', 'x-troppero-reenvio': region },
    })
    if (r.status >= 500) return null
    return new Response(await r.text(), { status: r.status })
  } catch (e) { console.error('reenvío a la región de la base', e); return null }
}

/** Guarda el mensaje (una sola vez por wamid) y deja el procesamiento en segundo plano. */
async function recibir(m: MensajeMeta): Promise<void> {
  const vinculo = await db.vinculoDe(m.from) ?? await db.vincularAccesoWhatsapp(m.from)
  // Un número sin vincular: sólo el registro técnico, no su contenido.
  const cuerpo = vinculo ? m : { type: m.type, sin_vincular: true }
  const mensajeId = await db.guardarEntrante({ wamid: m.id, telefono: m.from, tipo: m.type, cuerpo, vinculo })
  if (!mensajeId) return // Meta lo reenvió: ya se procesó.
  const tarea = turnos.ejecutar(m.from, async () => {
    if (!vinculo || !colaHabilitada(vinculo.empresa_id)) return procesar(m, mensajeId, await db.vinculoDe(m.from))
    await drenarCola(vinculo)
  }).catch((e) => console.error('procesar', e))
  const rt = (globalThis as unknown as { EdgeRuntime?: { waitUntil: (task: Promise<unknown>) => void } }).EdgeRuntime
  if (rt?.waitUntil) rt.waitUntil(tarea)
  else await tarea
}

async function drenarCola(vinculo:db.Vinculo):Promise<void>{
    for (let i = 0; i < 8; i++) {
      const job = await tomarTrabajo(vinculo.id)
      // tomarTrabajo pasa a revisión lo que quedó colgado; se avisa antes de atender lo nuevo.
      await avisarCaidos(vinculo).catch((e) => console.error('avisar caídos', e))
      if (!job) break
      try {
        const actual = await db.vinculoDe(vinculo.telefono)
        // La cuenta de la conversación puede cambiar entre mensajes (varias cuentas, 14/11): la persona no.
        if (!actual || actual.id !== vinculo.id || actual.user_id !== vinculo.user_id) throw new Error('El vínculo cambió; revisar antes de procesar')
        if ((job.cuerpo as MensajeMeta).from !== vinculo.telefono) throw new Error('Mensaje de otro vínculo')
        const origen=(job.cuerpo as MensajeMeta).troppero_origen
        if(origen&&(origen.actor_id!==actual!.user_id||origen.vinculo_id!==actual!.id))throw new Error('El titular del mensaje cambió; requiere revisión')
        iniciarReloj(job.mensajeId)
        try { await procesar(job.cuerpo as MensajeMeta, job.mensajeId, actual) } finally { cerrarReloj(job.mensajeId, { tipo: (job.cuerpo as MensajeMeta).type }) }
        await terminarTrabajo(job.mensajeId, job.token)
      } catch (e) {
        await terminarTrabajo(job.mensajeId, job.token, true)
        await alertarEquipo(`mensaje ${job.mensajeId} quedó en revisión (${e instanceof Error ? e.message : 'error'})`, vinculo)
        throw e
      }
    }
}

/** Un mensaje que murió a mitad de camino recibe una sola respuesta honesta, y el equipo se entera (TASK-077). */
async function avisarCaidos(v: db.Vinculo): Promise<void> {
  for (const c of await reclamarCaidos(v.id)) {
    if (c.turnoAsistente) await cerrarTurnoCaido(c.mensajeId)
    await alertarEquipo(`mensaje ${c.mensajeId} ${c.tomado ? 'se cortó mientras se procesaba' : 'quedó sin tomar más de 23 h'}`, v)
    // Si la respuesta ya salía o salió, no se agrega una disculpa que la contradiga.
    if (c.salida === 'enviando' || c.salida === 'enviada') continue
    const cita = c.texto ? `«${c.texto.length > 60 ? c.texto.slice(0, 57).trimEnd() + '…' : c.texto}»` : c.tipo === 'audio' ? 'tu audio' : 'tu mensaje'
    const texto = !c.tomado
      ? `Me quedó sin contestar ${cita}, de hace más de un día. Si todavía hace falta, mandámelo de nuevo.`
      : c.turnoAsistente
        // En el asistente, escribir no guarda nada: sólo el botón confirma.
        ? `Se me cortó mientras respondía ${cita} y no quedó nada cargado. ¿Me lo mandás de nuevo?`
        : `Se me cortó mientras procesaba ${cita}. Lo revisamos con el equipo para no cargarlo dos veces.`
    await responder(v, v.telefono, { texto }).catch((e) => console.error('aviso caído', e))
  }
}

async function responder(v: db.Vinculo | null, to: string, m: Mensaje): Promise<void> {
  // Con varias cuentas, todo lo que se contesta en una lleva su nombre arriba.
  for (const parte of meta.prepararMensajes(enLaCuenta(m, v?.cuenta))) {
    const r = await meta.enviar(to, parte)
    await db.guardarSaliente({ wamid: r.wamid, telefono: to, vinculo: v, cuerpo: r.cuerpo })
  }
}

/** Lo que ya se sabe de un mensaje que se retoma al elegir la cuenta (varias cuentas, 14/11). */
type Previo = { texto: string | null; porAudio: boolean; elegida: boolean }

async function procesar(m: MensajeMeta, mensajeId: string, v: db.Vinculo | null, previo?: Previo): Promise<void> {
  // El comprobante del plan (23/12): lo que contesta el equipo, y la foto del dueño que nos debe uno.
  if (!previo && await atenderComprobante(m, mensajeId, v, (original, id) => procesarMensaje(original as MensajeMeta, id, v))) return
  await procesarMensaje(m, mensajeId, v, previo)
  // Con todo resuelto, si otro campo lo invitó, se le ofrece (como mucho una vez por día).
  if (v && !previo) await ofrecerInvitacion(m.from).catch((e) => console.error('ofrecer invitación', e))
}

async function procesarMensaje(m: MensajeMeta, mensajeId: string, v: db.Vinculo | null, previo?: Previo): Promise<void> {
  // «Sí, soy yo» / «No fui yo»: confirma el celular de quien crea la cuenta, tenga o no una todavía (24/12).
  if (!previo && await atenderConfirmacion(m)) return
  if (!v) {
    // Una cuenta de la empresa o una invitación «Sólo por WhatsApp»: queda vinculado con este mensaje (permisos, 14/11).
    const auto = await db.autovincular(m.from).catch((e) => (console.error('autovincular', e), null))
    if (!auto) {
      await responder(null, m.from, { texto: NO_VINCULADO })
      return
    }
    // Con varias cuentas no se nombra una: se dicen todas y que se va a preguntar (varias cuentas, 14/11).
    if (auto.cuentas.length > 1) {
      await responder(auto.vinculo, m.from, { texto: `Listo: tu WhatsApp quedó conectado a Troppero.\n\n${ayudaVariasCuentas(auto.nombre, auto.cuentas)}` })
      return
    }
    const ctx = await db.contexto(auto.vinculo, hoyAR())
    const hola = auto.nuevo ? `Listo${auto.nombre ? `, ${auto.nombre}` : ''}: ya estás en Troppero, en ${auto.empresa}.` : `Listo: tu WhatsApp quedó conectado a Troppero, en ${auto.empresa}.`
    await responder(auto.vinculo, m.from, { texto: `${hola}\n\n${ayuda(ctx.nombre, ctx)}` })
    return
  }
  // Un «gracias» se contesta con 👍, sin texto: no se muestra «escribiendo…» (quedaba unos segundos colgado; ronda 5, G2).
  if (!previo) await meta.leidoYEscribiendo(m.id, !(m.type === 'text' && m.text?.body && esAgradecimiento(m.text.body)))
  marcar(mensajeId, 'leido_y_escribiendo')

  // «Abrir Troppero» de la plantilla util_invitacion_v1 (botón rápido, pedido de Lau): el link va en un botón, nunca
  // suelto en el texto. Si el envío no puso la payload, Meta manda el texto del botón: se aceptan las dos.
  if (m.button?.payload === 'waapp|abrir' || m.button?.payload === 'Abrir Troppero' || m.interactive?.button_reply?.id === 'waapp|abrir') {
    await responder(null, m.from, abrirTroppero())
    return
  }
  // Aceptar o no la invitación de otro campo: con el botón, en cualquier momento.
  const invitacion = leerBotonInvitacion(m.interactive?.button_reply?.id)
  if (invitacion) {
    const r = await db.responderInvitacion(v, invitacion.token, invitacion.acepta)
    if (!r) { await responder(null, m.from, { texto: 'Esa invitación ya no está disponible. Si la necesitás, pedí que te inviten de nuevo.' }); return }
    if (invitacion.acepta) {
      // Ahora está en varias: lo abierto queda, y lo nuevo se pregunta.
      await responder(null, m.from, { texto: ahoraEnVarias(r.empresa, await db.cuentasDe(v.user_id)) })
    } else {
      await responder(null, m.from, { texto: `Listo, no te sumé a ${r.empresa}. Si cambiás de idea, pedile que te invite de nuevo.` })
    }
    return
  }

  // ── Varias cuentas (Lau, 14/11) ──────────────────────────────────────────
  // Quien está en varias cuentas nunca carga sin decir de cuál: lo nuevo se
  // pregunta, con botones y sin ninguna sugerida. Lo que contesta a algo abierto
  // (el potrero que se le preguntó, el «sí» de una propuesta) sigue en la cuenta
  // de eso. Todo lo que se le contesta lleva el nombre de la cuenta arriba.
  const cuentas: Cuenta[] = v.varias ? await db.cuentasDe(v.user_id) : []
  const varias = cuentas.length > 1
  let aviso = ''
  // Lo que mandó sin decir la cuenta y sigue esperando (lo nuevo se suma).
  let sinCuenta: PendienteCuenta | null = null
  if (!varias && v.pendiente?.tipo === 'cuenta') {
    // Le preguntaron la cuenta y después quedó en una sola (lo sacaron de la otra):
    // aquello no se carga en la que quedó sin que lo diga.
    const pc = v.pendiente
    await db.guardarPendiente(v.id, pc.anterior)
    v = { ...v, pendiente: pc.anterior }
    aviso = `No cargué ${loQueMando(dichosDe(pc))}: no me dijiste de qué cuenta era y ahora estás sólo en ${(await db.cuentasDe(v.user_id))[0]?.nombre ?? 'una cuenta'}. Si era para ésa, mandámelo de nuevo.\n\n`
  }
  if (varias && v.pendiente?.tipo === 'cuenta') {
    const r = await atenderPreguntaDeCuenta(m, v, cuentas)
    if (r === 'listo') return
    v = r.v
    aviso = r.aviso
    sinCuenta = r.sumar
    if (r.previo) previo = r.previo
  }
  // Lo que no se cargó se dice en su propio mensaje, antes de seguir con lo de ahora.
  if (aviso) await responder({ ...v, cuenta: null }, m.from, { texto: aviso.trim() })
  const confirmada = !varias || previo?.elegida === true
  const pilotoHabilitado = Deno.env.get('WA_PILOT_ENABLED') === 'true' && colaHabilitada(v.empresa_id)
  // Mientras espera la cuenta de lo anterior, nada sigue un hilo: todo se suma a la pregunta.
  // Los botones de la planilla de vacunación y de los documentos responden a una propuesta
  // abierta en la cuenta actual (cada uno lo comprueba contra su captura): son hilo (unión, 18/11).
  // Los botones del asistente siguen en la cuenta de la charla (los de TASK-077 también: mapa, opciones y pendientes).
  const botonDelHilo = /^(?:(?:vacplan|vetdoc):|(?:waas|wamapa|waop|wapend|waub|waok|waco|watarea|wavence|wac)\|)/.test(m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id ?? m.button?.payload ?? '')
  const hilo = !sinCuenta && (botonDelHilo || v.pendiente !== null || (varias && pilotoHabilitado && (await pilotoStore.pendiente(v).catch(() => null)) !== null))
  if (varias && (confirmada || hilo)) {
    v = { ...v, cuenta: cuentas.find((c) => c.id === v!.empresa_id)?.nombre ?? null }
    await db.mensajeEnLaCuenta(v, mensajeId)
  }
  const vSinCuenta: db.Vinculo = { ...v, cuenta: null }

  // Cuenta pausada por el cobro (COB-04): no se carga nada y se dice una vez por día. Con
  // varias cuentas y sin decir cuál, todavía no se sabe de qué cuenta es: sigue a la pregunta.
  if ((!varias || confirmada || hilo) && await db.cuentaPausada(v.empresa_id)) {
    if (await db.avisarCuentaPausadaHoy(v)) await responder(v, m.from, cuentaPausada(v.cuenta ?? cuentas.find((c) => c.id === v!.empresa_id)?.nombre ?? null, await db.esDueno(v)))
    return
  }

  const hoy = hoyAR()
  const ctx = { ...await db.contexto(v, hoy),fechaMensaje:await db.fechaDeEntrada(v,mensajeId), semanalHabilitado: Deno.env.get('WA_WEEKLY_ENABLED') === 'true', pilotoHabilitado }
  marcar(mensajeId, 'contexto')
  // Lo que el dueño le habilitó (permisos, 13/11). Sin membresía, vinculoDe ya devolvió null.
  const niveles = ctx.niveles ?? null

  /** Antes de algo nuevo sin la cuenta dicha: la pregunta (true = preguntó, cortar acá). */
  const pedirCuenta = async (textoDicho: string | null, porAudioDicho: boolean): Promise<boolean> => {
    if (confirmada) return false
    const revision = crypto.randomUUID()
    const este = { mensajeId, mensaje: m, texto: textoDicho, porAudio: porAudioDicho }
    const pc: PendienteCuenta = sinCuenta
      ? { ...sinCuenta, revision, mensajes: [...sinCuenta.mensajes, este], cuentas }
      : { tipo: 'cuenta', capturaId: null, revision, mensajes: [este], anterior: crudo, cuentas }
    await db.guardarPendiente(v!.id, pc)
    await responder(vSinCuenta, m.from, preguntaCuenta(cuentas, dichosDe(pc), revision))
    return true
  }

  // Lo que el bot preguntó hace mucho ya no se espera.
  let crudo = v.pendiente as Exclude<db.Vinculo['pendiente'], PendienteCuenta>
  const edad = v.pendiente_at ? Date.now() - new Date(v.pendiente_at).getTime() : 0
  if (crudo && edad > (crudo.tipo === 'ubicado' ? UBICADO_VENCE_MS : PENDIENTE_VENCE_MS)) {
    const ids = crudo.tipo === 'turno'
      ? [...crudo.pasos.map(p => p.pendiente.capturaId), crudo.anterior?.capturaId]
      : [crudo.capturaId]
    for (const id of ids) {
      if (id) await db.actualizarCaptura(id, { estado: 'incompleta', notas: ['Quedó sin respuesta más de 12 horas.'] })
    }
    await db.guardarPendiente(v.id, null)
    crudo = null
  }
  // El inventario lleva su propio pendiente; el resto del flujo no lo ve.
  const pendienteInfra: PendienteInfra | null = crudo?.tipo === 'infra' ? crudo : null
  const pendienteMortandad = crudo?.tipo === 'mortandad' ? crudo : null
  const turno = crudo?.tipo === 'turno' ? crudo : null
  const pendiente: Pendiente | null = crudo?.tipo === 'infra' || crudo?.tipo === 'mortandad' || crudo?.tipo === 'turno' ? null : crudo
  const lecturas = empresaEnPiloto(Deno.env.get('WA_LECTURAS_TURNO_EMPRESAS'), v.empresa_id)
    ? lecturasDelTurno(ctx, b => db.hacienda(v, b)) : undefined
  let historial: Promise<db.MensajeReciente[]> | undefined
  const historialDelTurno = () => historial ??= db.conversacionReciente(v, mensajeId, veTodo(niveles)).catch(() => [])
  const conversar: IOCompuesto['conversar'] = async (mensaje, motivo) => {
    const actual = motivo === 'saludo' ? null : turno?.pasos[0]?.pendiente ?? pendiente
    const falta = datoQueFalta(actual)
    const borrador = actual && actual.tipo !== 'ubicado' ? actual.borrador : null
    const campo = campoPorId(ctx.campos, borrador?.campoId)?.nombre ?? null
    const potrero = potreroPorId(ctx.campos, borrador?.potreroId)?.potrero.nombre ?? null
    const redaccion = await redactarConversacion({
      mensaje, historial: motivo === 'saludo' ? [] : await historialDelTurno(), motivo, pendiente: Boolean(crudo && crudo.tipo !== 'ubicado'),
      datoEsperado: falta ? { operacion: falta.operacion, dato: falta.dato, campo, potrero } : null,
      puedeVerMapas: veSeccion(niveles, 'campos'),
    }).catch(() => null)
    if (redaccion) return redaccion
    if (motivo === 'saludo') return saludo(ctx.nombre)
    return falta?.pregunta ?? NO_SE
  }
  const ioCompuesto: IOCompuesto = {
    conversar,
    responder: mensaje => responder(v, m.from, mensaje),
    consultar: borrador => consultar(v, ctx, borrador, lecturas),
    confirmar: (id, b, p, estado, siguiente) => confirmar(v, ctx, id, b, p, { estado, siguiente }),
  }
  const compuesto = turno ? { turno, io: ioCompuesto } : undefined

  let capturaId: string | null = null
  let texto = ''
  let porAudio = false
  const ioInfra: IOInfra = {
    responder: msg => responder(v, v.telefono, msg),
    enviarImagen: (bytes, caption, campoId) => enviarImagenMapa(v, bytes, caption, campoId, null),
    nuevo: async () => !(await pedirCuenta(texto, porAudio)),
  }
  // Los comandos del resumen semanal son fijos: se atienden sin el modelo, antes que el asistente (17/12: con la clave del
  // modelo caída, «resumen semanal» quedaba sin respuesta).
  type Semanal = NonNullable<ReturnType<typeof comandoSemanal>> | PedidoSemana
  const leerSemanal = (t: string): Semanal | null => comandoSemanal(t) ?? pedidoSemana(t, ctx.hoy)
  async function atenderSemanal(weekly: Semanal, texto: string, porAudio: boolean) {
    if (await pedirCuenta(texto, porAudio)) return
    await responderSemanal(weekly, v!)
  }
  async function responderSemanal(weekly: Semanal, v: db.Vinculo) {
    if (Deno.env.get('WA_WEEKLY_ENABLED') !== 'true') {
      // El paquete puede incluir código preparado, pero no consulta las tablas
      // del resumen ni ofrece documentos hasta activar su piloto completo.
      await responder(v, m.from, { texto: 'El resumen semanal todavía no está activado en este piloto. Tu carga pendiente se conserva. Por ahora podés consultar lluvia, gastos, novedades o qué falta recorrer.' })
    } else if (typeof weekly === 'object' && 'elegir' in weekly) {
      await responder(v, m.from, elegirSemana(weekly.elegir, v.empresa_id, ctx.hoy))
    } else if (typeof weekly === 'object') {
      try { await enviarSolicitado(v, weekly.periodo) } catch (e) {
        // Sin los datos de la semana no hay resumen posible: se dice qué pasó y dónde verlo, y el equipo se entera.
        await alertarEquipo(`no se pudo leer la semana para el resumen (${e instanceof Error ? e.message.slice(0, 160) : 'sin detalle'})`, v, 'resumen-datos').catch(() => {})
        await responder(v, m.from, { texto: 'No pude leer los datos de la semana para armar el resumen. Ya le avisé al equipo de Troppero para que lo revise. Mientras tanto, todo lo de la semana está en la app: Inicio, Hacienda y Plata.' })
      }
    } else {
      await configurar(v, weekly === 'activar')
      await responder(v, m.from, { texto: weekly === 'activar'
        ? 'Activé tu resumen semanal: los lunes a las *09:00, hora de Argentina*. Cubre los siete días completos anteriores, con lluvia, recorridas, novedades, gastos, hacienda y vencimientos. Para dejar de recibirlo: «desactivar resumen semanal».'
        : 'Desactivé el resumen semanal. Podés seguir pidiéndome el documento cuando quieras.' })
    }
  }
  try {
    const botonNuevo=botonAsistente(m)
    // «Semana pasada» / «Elegir semana»: la cuenta es la del resumen que tocó, no la de la última charla.
    const semanaTocada=botonSemana(m.interactive?.button_reply?.id??m.interactive?.list_reply?.id)
    if(semanaTocada){await responderSemanal(pedidoDeBoton(semanaTocada.que,ctx.hoy),{...v,empresa_id:semanaTocada.cuenta});return}
    const semanalDirecto=m.type==='text'&&!m.interactive?leerSemanal(m.text?.body??''):null
    if(semanalDirecto){await atenderSemanal(semanalDirecto,m.text?.body??'',false);return}
    const botonExistente=m.interactive?.button_reply?.id??m.interactive?.list_reply?.id??m.button?.payload
    const textoActual=m.text?.body??''
    const confirmacionAnterior=!asistenteHabilitado(v.empresa_id)&&Boolean(crudo)&&['confirmar','cancelar','pedir_correccion'].includes(leer({texto:textoActual},pendiente,ctx).k)
    const nuevo=asistenteHabilitado(v.empresa_id)&&!botonExistente&&!confirmacionAnterior&&['text','audio','image','document','video','sticker','location'].includes(m.type)
    if(botonNuevo||nuevo){
      if(!botonNuevo&&await pedirCuenta(m.text?.body??m.document?.caption??m.image?.caption??previo?.texto??null,m.type==='audio'))return
      if(!botonNuevo&&!colaHabilitada(v.empresa_id))throw new Error('El asistente requiere la cola durable habilitada para esta cuenta')
      await atenderAsistente(m,mensajeId,v,ctx,{responder:ioCompuesto.responder,consultar:ioCompuesto.consultar,
        enviarImagen:(bytes,caption,campoId)=>enviarImagenMapa(v,bytes,caption,campoId,null),textoPrevio:previo?.texto,
        semanal:async t=>{const s=leerSemanal(t);if(!s)return false;await responderSemanal(s,v);return true}})
      return
    }
    if (m.type === 'location' && m.location) {
      // La ubicación que el bot pidió sigue en esa cuenta; cualquier otra es algo nuevo.
      const pedida = pendienteInfra?.paso === 'ubicacion' || (turno?.pasos[0]?.pendiente ?? pendiente)?.tipo === 'ubicacion'
      if (!pedida && await pedirCuenta(null, false)) return
      if (!tieneSeccion(niveles, 'campos')) {
        await responder(v, m.from, { texto: noHabilitado(niveles, 'campos', 'ver') })
        return
      }
      if (pendienteInfra?.paso === 'ubicacion') {
        const infra = permisoInfra(niveles, 'cargar')
        if (!infra.ok) { await responder(v, m.from, { texto: infra.texto }); return }
        await cargarEnUbicacion({ v, ctx, mensajeId, texto: '', pendiente: pendienteInfra, entrada: 'texto' }, ioInfra, pendienteInfra, [m.location.latitude, m.location.longitude])
        return
      }
      if (pendienteInfra?.capturaId) await abandonar(pendienteInfra.capturaId)
      await ubicacion(v, ctx, turno?.pasos[0]?.pendiente ?? pendiente, m.location, compuesto)
      return
    }
    if (m.type === 'image' && m.image) {
      if (await pedirCuenta(m.image.caption ?? null, false)) return
      const gasto = permiso(niveles, 'gasto')
      if (!gasto.ok) { await responder(v, m.from, { texto: gasto.texto }); return }
      capturaId = await db.crearCaptura({ vinculo: v, mensajeId, entrada: 'foto', texto: m.image.caption ?? null })
      await foto(v, ctx, capturaId, m.image, crudo?.capturaId, compuesto)
      return
    }
    const botonId = m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id ?? m.button?.payload
    texto = m.text?.body ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? m.button?.text ?? ''

    // Nota de voz: se transcribe y sigue el mismo camino que un texto
    // (también sirve para contestar lo que el bot preguntó: "veinticinco").
    if (m.type === 'audio' && m.audio && previo?.texto) {
      // Ya se transcribió al preguntar la cuenta: no se vuelve a escuchar.
      texto = previo.texto
      porAudio = true
    } else if (m.type === 'audio' && m.audio) {
      if (!Deno.env.get('OPENAI_API_KEY')) {
        await responder(v, m.from, { texto: AUDIO_PRONTO })
        return
      }
      const a = await meta.descargarMedia(m.audio.id)
      // Sin la cuenta dicha, los nombres de todas sus cuentas ayudan a entender el audio.
      const pista = varias && !confirmada ? pistaTranscripcion({ ...ctx, campos: await db.camposDeTodas(v.user_id) }) : pistaTranscripcion(ctx)
      texto = await transcribir(a.bytes, a.mime, pista)
      porAudio = true
      if (!texto) {
        await responder(v, m.from, { texto: 'No pude entender el audio. ¿Me lo escribís? No se cargó nada.' })
        return
      }
    }

    // Varias cuentas y nada abierto: antes de entender nada en una cuenta, de cuál es.
    // Va antes de los PDF, las planillas y los adjuntos (unión, 18/11): un archivo también es algo nuevo.
    if (varias && !confirmada && !hilo && norm(texto) !== 'soporte') {
      if (botonId) {
        await responder(vSinCuenta, m.from, { texto: 'Ese botón es de una conversación anterior. Mandame de nuevo lo que necesitás.' })
        return
      }
      if (texto && leer({ texto }, null, ctx).k === 'ayuda') {
        await responder(vSinCuenta, m.from, { texto: ayudaVariasCuentas(ctx.nombre, cuentas) })
        return
      }
      if (await pedirCuenta(m.type === 'document' ? m.document?.caption ?? null : texto, porAudio)) return
    }

    const responderDocumento = (mensaje: Mensaje) => responder(v, m.from, mensaje)
    if (botonId?.startsWith('vacplan:')) {
      const respuesta = await resolverVacunacion(v, botonId)
      if (respuesta) { await responderDocumento(respuesta); return }
    }
    const adjuntosHabilitados = empresaEnPiloto(Deno.env.get('WA_ADJUNTOS_TURNO_EMPRESAS'), v.empresa_id)
    const mapa = comandoMapa(texto, botonId, ctx.campos)
    const esDocumento = m.type === 'document'
    const conAdjuntos = adjuntosHabilitados && !botonId && (esDocumento || texto) && !mapa
      ? await interpretarConAdjuntos(v, ctx, {
        id: mensajeId, texto: m.document?.caption || texto,
        respuestaA: m.context?.id, audio: porAudio,
      }, responderDocumento, historialDelTurno, lecturas)
      : null
    const resultadoConAdjuntos = conAdjuntos?.resultado
    if (conAdjuntos?.atendido && !resultadoConAdjuntos?.pedidos.length) return
    if (resultadoConAdjuntos?.pedidos.length && (conAdjuntos?.atendido || esDocumento)) {
      await atenderPedidosCompuestos(v, ctx, mensajeId, crudo, pendiente, resultadoConAdjuntos,
        porAudio ? 'audio' : 'texto', ioCompuesto)
      return
    }
    if (m.type === 'document') {
      const pdf = m.document
      if (pdf?.id && (pdf.mime_type === 'application/pdf' || /\.pdf$/i.test(pdf.filename ?? ''))) {
        if (await atenderDocumentosVeterinarios(v, mensajeId, { pdf: pdf.id }, responderDocumento)) return
        await responderDocumento({ texto: await responderPdf(pdf.id, { niveles }) })
      } else {
        await responderDocumento({ texto: 'Me llegó el archivo. ¿Podés mandarme el comprobante como PDF o foto?' })
      }
      return
    }
    if (!botonId && !texto) {
      await responder(v, m.from, { texto: 'No puedo leer ese mensaje. Mandame texto, un audio o una foto del ticket o la factura.' })
      return
    }

    if (!botonId && /^(?:(?:si[, ]+)?(?:eso|esto|esa|esta) es (?:una |la )?|es (?:una |la )?)factura[.!?\s]*$/.test(norm(texto))) {
      const pdf = await db.pdfAnterior(v, mensajeId)
      if (pdf) {
        if (await atenderDocumentosVeterinarios(v, pdf.id, { pdf: pdf.media }, responderDocumento)) return
        await responderDocumento({ texto: await responderPdf(pdf.media, { niveles }) })
        return
      }
    }

    if (await atenderDocumentosVeterinarios(v, mensajeId, { texto, boton: botonId, hoy: ctx.fechaMensaje }, responderDocumento)) return

    if (!botonId && pendienteMortandad) {
      const comando = norm(texto).replace(/[¿?¡!.,]+$/g, '').trim()
      if (comando === 'cancelar mortandad' || comando === 'cancelar') {
        await db.guardarPendiente(v.id, null)
        await responder(v, m.from, { texto: 'Dejé sin efecto la revisión de mortandad.' })
        return
      }
      const corregida = corregirMortandad(pendienteMortandad.reporte, texto)
      if (corregida || /^(?:revisar mortandad|si|dale|ok)$/.test(comando)) {
        const reporte = corregida ?? pendienteMortandad.reporte
        if (corregida) await db.guardarPendiente(v.id, { ...pendienteMortandad, reporte })
        await responder(v, m.from, { texto: await textoRevisionMortandad(v, ctx, reporte) })
        return
      }
    }

    // Comandos explícitos: funcionan también por audio y conservan cualquier carga pendiente.
    if(!botonId && norm(texto)==='soporte'){
      await responder(v,m.from,{texto:SOPORTE})
      return
    }
    if (!botonId && saludoSolo(texto)) {
      await responder(v, m.from, { texto: await conversar(texto, 'saludo') })
      return
    }
    if (!botonId && consultaCamposDirecta(texto)) {
      await responder(v, m.from, { texto: await consultar(v, ctx, { tipo: 'consulta_campos' }) })
      return
    }
    if (mapa) { await mostrarMapa(v, ctx, turno?.pasos[0]?.pendiente ?? pendiente, mapa); return }
    if (!turno && await atenderInfra({ v, ctx, mensajeId, texto, botonId, pendiente: pendienteInfra ?? pendiente, entrada: porAudio ? 'audio' : botonId ? 'boton' : 'texto' }, ioInfra)) return
    if (!botonId && veSeccion(niveles, 'campos') && noRecuerdaPotrero(texto, pendiente)) {
      await db.guardarPendiente(v.id, pendiente)
      await responder(v, m.from, { texto: 'Conservé la observación pendiente de ubicar. Podés pedirme «mapa» y responder con el potrero cuando lo reconozcas; no hace falta repetir el audio.', botones: [{ id: 'ver_mapa', titulo: 'Ver mapa' }] })
      return
    }
    if (!botonId) {
      const retomar = /^retomar (recorrida|lluvia|gasto)$/.exec(norm(texto).replace(/[¿?¡!.]/g, '').trim())
      if (pendiente?.tipo === 'corregir' && retomar?.[1] === pendiente.borrador.tipo) {
        capturaId = pendiente.capturaId
        await avanzar(v, ctx, pendiente.capturaId, pendiente.borrador, [], mensajeId)
        return
      }
      const fechaEntrada = ctx.fechaMensaje ?? ctx.hoy
      const repregunta = periodoRepreguntaLluvia(texto, fechaEntrada)
      let lluvia = preguntaLluvia(texto, ctx.campos, fechaEntrada)
      if (repregunta) {
        const anterior = await db.ultimaConsultaLluvia(v)
        lluvia = anterior && (!anterior.campoId || campoPorId(ctx.campos, anterior.campoId))
          ? { borrador: { tipo: 'consulta_lluvia', campoId: anterior.campoId, fecha: repregunta.fecha } }
          : { texto: '¿Qué querés consultar para ese día? Decime también el campo si corresponde.' }
      }
      if (lluvia && !(turno && niegaRecorrida(texto))) {
        if (await pedirCuenta(texto, porAudio)) return
        const habilitado = permiso(niveles, 'consulta_lluvia')
        if (!habilitado.ok) { await responder(v, m.from, { texto: habilitado.texto }); return }
        const pausa = await pausarRecorridaNegada(v, pendiente, texto)
        if ('texto' in lluvia) {
          await responder(v, m.from, { texto: lluvia.texto + pausa })
          return
        }
        const paso = siguientePaso('', lluvia.borrador, ctx)
        if (paso.k !== 'consultar') {
          await responder(v, m.from, { texto: 'mensaje' in paso ? paso.mensaje.texto : '¿De qué campo querés la lluvia?' })
          return
        }
        const respuesta = await consultar(v, ctx, paso.borrador)
        capturaId = await db.crearCaptura({ vinculo: v, mensajeId, entrada: porAudio ? 'audio' : 'texto', texto })
        await db.actualizarCaptura(capturaId, { estado: 'respondida', propuesta: paso.borrador })
        capturaId = null
        await responder(v, m.from, { texto: respuesta + pausa })
        return
      }
    }
    const weekly = !botonId ? leerSemanal(texto ?? '') : null
    if (weekly) { await atenderSemanal(weekly, texto, porAudio); return }
    if (turno && await continuarTurno(v, ctx, turno, { texto, botonId, porAudio }, ioCompuesto)) return
    if (!turno && await atenderPiloto({v,ctx,mensajeId,texto,botonId,pendiente}, {
      responder: msg => responder(v,v.telefono,msg),
      limpiarPendiente: () => db.guardarPendiente(v.id,null),
      nuevo: async () => !(await pedirCuenta(texto, porAudio)),
      avanzar: async b => {
        capturaId = await db.crearCaptura({vinculo:v,mensajeId,entrada:porAudio?'audio':'texto',texto})
        await avanzar(v,ctx,capturaId,b,[],mensajeId)
      },
    })) return
    const l = leer({ texto, botonId }, pendiente, ctx)
    switch (l.k) {
      case 'ayuda':
        if (turno) {
          await responder(v, m.from, { texto: ayudaConPendiente(null, ctx) + '\n\nEscribí «ver pendientes» para seguir con lo que ya me mandaste.' })
          return
        }
        await responder(v, m.from, { texto: ayudaConPendiente(pendiente, ctx) + (pendienteInfra ? '\n\nSigue pendiente la carga de infraestructura. Podés responder la pregunta anterior o escribir «cancelar».' : '') })
        return
      case 'viejo': {
        const guardada = await db.verificarCargaDeCaptura(v, l.capturaId).catch(() => null)
        await responder(v, m.from, {
          texto: guardada === true
            ? 'Esa carga ya está guardada. No la cargué otra vez.'
            : 'Ese botón es de una propuesta anterior. Revisá la última antes de guardar.',
        })
        return
      }
      case 'confirmar':
        capturaId = l.capturaId
        await confirmar(v, ctx, l.capturaId, l.borrador, pendiente)
        return
      case 'cancelar':
        await db.actualizarCaptura(l.capturaId, { estado: 'descartada', notas: ['Cancelada por el productor.'] })
        await db.guardarPendiente(v.id, null)
        await responder(v, m.from, { texto: 'Listo, no anoto nada.' })
        return
      case 'pedir_correccion':
        await db.guardarPendiente(v.id, { tipo: 'corregir', capturaId: l.capturaId, borrador: l.borrador })
        await responder(v, m.from, {
          texto: l.borrador.tipo === 'recorrida'
            ? 'Mandámelo de nuevo como tiene que quedar, en texto o audio.'
            : 'Decime qué cambio. Por ejemplo: "eran 25" o "en otro campo".',
        })
        return
      case 'seguir':
        capturaId = l.capturaId
        await avanzar(v, ctx, l.capturaId, l.borrador, [], mensajeId,pendiente?.tipo==='ubicacion' && pendiente.confirmaAlElegir===true)
        return
      case 'reinterpretar': {
        capturaId = l.capturaId
        if (pendiente?.tipo === 'propuesta') await db.guardarPendiente(v.id, { tipo: 'corregir', capturaId, borrador: l.borrador })
        if (l.borrador.tipo === 'recorrida') {
          if (/^(?:(?:fue|era) )?(?:hoy|ayer|anteayer|\d{4}-\d{2}-\d{2})[.!?\s]*$/.test(l.texto.toLowerCase().trim())) {
            await avanzar(v,ctx,l.capturaId,corregir(l.borrador,limpiarInterpretacion({intent:'novedad'}),ctx,l.texto),[],mensajeId)
            return
          }
          // Una recorrida se corrige mandándola de nuevo: reemplaza la propuesta.
          const { interpretacion, uso } = await interpretar(l.texto, ctx)
          if (interpretacion.intent === 'saludo') {
            capturaId = null
            await responder(v, m.from, { texto: await conversar(l.texto, interpretacion.intent) })
            return
          }
          await db.actualizarCaptura(l.capturaId, {
            notas: [`Corrección: "${l.texto}"`], tokensEntrada: uso.entrada, tokensSalida: uso.salida,
          })
          const a = arrancar(interpretacion, ctx, l.texto, { campoHoy: l.borrador.campoId ?? null })
          if (!('respuesta' in a) && a.borrador.tipo.startsWith('consulta_')) {
            // Una consulta es algo nuevo: con varias cuentas, de cuál.
            if (await pedirCuenta(l.texto, porAudio)) return
            const pausa = await pausarRecorridaNegada(v, pendiente, l.texto)
            if (porAudio && a.borrador.tipo === 'consulta_hacienda' && !nombraHacienda(l.texto)) {
              await responder(v, m.from, { texto: ACLARAR_CONSULTA_AUDIO + pausa })
              return
            }
            capturaId = null
            const respuesta = await responderConsulta(v, ctx, l.capturaId, a)
            await responder(v, m.from, { texto: respuesta + pausa })
            return
          }
          if ('respuesta' in a || a.borrador.tipo !== 'recorrida') {
            await responder(v, m.from, { texto: 'Me perdí en esa parte. Para cambiar la recorrida, decime qué viste y en qué potrero.' })
            return
          }
          await avanzar(v, ctx, l.capturaId, {...a.borrador,sesionId:l.borrador.sesionId,cerrarSesion:l.borrador.cerrarSesion}, [], mensajeId)
          return
        }
        const { interpretacion, uso } = await interpretar(l.texto, ctx, l.borrador)
        if (interpretacion.intent === 'saludo') {
          capturaId = null
          await responder(v, m.from, { texto: await conversar(l.texto, interpretacion.intent) })
          return
        }
        if (interpretacion.intent.startsWith('consulta_')) {
          if (await pedirCuenta(l.texto, porAudio)) return
          capturaId = null
          const tipo = l.borrador.tipo === 'gasto' ? 'el gasto' : 'la lluvia'
          const pausa = `\n\nDejé ${tipo} pendiente. Escribí «retomar ${l.borrador.tipo}» para volver a verlo.`
          const respuesta = porAudio && interpretacion.intent === 'consulta_hacienda' && !nombraHacienda(l.texto)
            ? ACLARAR_CONSULTA_AUDIO
            : await responderConsulta(v, ctx, l.capturaId, arrancar(interpretacion, ctx, l.texto))
          await responder(v, m.from, { texto: respuesta + pausa })
          return
        }
        await db.actualizarCaptura(l.capturaId, {
          notas: [`Corrección: "${l.texto}"`],
          tokensEntrada: uso.entrada,
          tokensSalida: uso.salida,
        })
        await avanzar(v, ctx, l.capturaId, corregir(l.borrador, interpretacion, ctx, l.texto), [], mensajeId)
        return
      }
      case 'nuevo': {
        if (await pedirCuenta(texto, porAudio)) return
        const entrada = porAudio ? 'audio' : botonId ? 'boton' : 'texto'
        capturaId = await db.crearCaptura({ vinculo: v, mensajeId, entrada, texto })
        const { interpretacion, pedidos, uso } = resultadoConAdjuntos ?? await interpretar(texto, ctx, undefined, true, { historial: await historialDelTurno(), lecturas })
        // Lo que quedó sin confirmar no se pierde por mandar otra carga (Lau, 15/11):
        // se muestra primero y lo nuevo sigue después, de a uno.
        // Sólo cuando llega otra carga: un saludo, una consulta o un PDF no la vuelven a mostrar (unión, 18/11).
        const traeCarga = [interpretacion, ...pedidos.map((x) => x.interpretacion)].some((i) => INTENTS_DE_CARGA.has(i.intent))
        const retomable: BorradorTurno | null = !turno && l.abandona && pendiente && 'borrador' in pendiente && pendiente.tipo !== 'corregir'
          && pendiente.capturaId === l.abandona && traeCarga
          ? { capturaId: pendiente.capturaId, borrador: pendiente.borrador } : null
        if (pedidos.length > 1 || turno || retomable || interpretacion.intent === 'reubicar_observacion' || interpretacion.intent === 'consulta_mapa' || interpretacion.intent === 'vacunacion_planilla' || interpretacion.intent === 'revisar_pdf' || interpretacion.intent === 'guardar_pdf' || (interpretacion.mortandad && interpretacion.intent !== 'lluvia')
          || (interpretacion.mortandad && interpretacion.mm == null && !mencionaLluvia(texto))) {
          const primera = capturaId
          capturaId = null
          await atenderPedidosCompuestos(v, ctx, mensajeId, crudo, pendiente, { interpretacion, pedidos, uso }, entrada, ioCompuesto, primera, retomable)
          return
        }
        await db.actualizarCaptura(capturaId, {
          interpretacion,
          interpretadoPor: 'claude-haiku-4-5',
          tokensEntrada: uso.entrada,
          tokensSalida: uso.salida,
        })
        if (porAudio && interpretacion.intent === 'consulta_hacienda' && !nombraHacienda(texto)) {
          await db.actualizarCaptura(capturaId, { estado: 'respondida' })
          await responder(v, m.from, { texto: ACLARAR_CONSULTA_AUDIO })
          return
        }
        const ubicado = pendiente?.tipo === 'ubicado' ? pendiente.ubicado : null
        const campoHoy = interpretacion.intent === 'novedad' ? await db.campoRecorridoHoy(v, ctx.hoy).catch(() => null) ?? await db.campoMapaReciente(v).catch(() => null) : null
        const mortandad = interpretacion.intent === 'lluvia'
          && (interpretacion.otrosRegistros ?? []).every(tipo => tipo === 'novedad' || tipo === 'hacienda')
          ? interpretacion.mortandad : null
        const a = arrancar(mortandad ? { ...interpretacion, otrosRegistros: [] } : interpretacion, ctx, texto, { ubicado, campoHoy })
        if ('respuesta' in a) {
          const motivo = interpretacion.intent === 'saludo' ? 'saludo' : a.respuesta === NO_SE ? 'otro' : null
          await db.actualizarCaptura(capturaId, { estado: motivo ? 'respondida' : a.estado })
          capturaId = null
          await responder(v, m.from, { texto: motivo ? await conversar(texto, motivo) : a.respuesta })
          return
        }
        // Lo que el dueño no le habilitó, se dice (permisos, 13/11): ni se consulta ni se propone cargar.
        const habilitado = permisoBorrador(niveles, a.borrador)
        if (!habilitado.ok) {
          await db.actualizarCaptura(capturaId, { estado: 'respondida' })
          await responder(v, m.from, { texto: habilitado.texto })
          return
        }
        if (a.borrador.tipo.startsWith('consulta_')) {
          const consulta = siguientePaso(capturaId, a.borrador, ctx)
          if (consulta.k === 'consultar') {
            await responder(v, m.from, { texto: await consultar(v, ctx, consulta.borrador, lecturas) })
            await db.actualizarCaptura(capturaId, { estado: 'respondida', propuesta: consulta.borrador })
            return
          }
          if (pendiente?.capturaId || pendienteInfra || pendienteMortandad) {
            const respuesta = consulta.k === 'decir' ? consulta.mensaje.texto : 'Para esa consulta, incluí el campo o potrero en el mismo mensaje.'
            await db.actualizarCaptura(capturaId, { estado: 'respondida', notas: consulta.notas })
            await responder(v, m.from, { texto: respuesta + ' Conservé tu carga pendiente.' })
            return
          }
        }
        let b = mortandad ? { ...a.borrador, mortandad } : a.borrador
        if (ctx.pilotoHabilitado && b.tipo==='recorrida') {
          const s=await pilotoStore.sesionActiva(v)
          if (s) {
            if (b.fecha && b.fecha!==s.fecha) throw new EntradaIncompleta(`La sesión es del ${s.fecha}. Pausala antes de registrar una recorrida de otro día.`)
            b=fusionarRecorrida({...s.borrador,sesionId:s.id,campoId:s.campo_id,fecha:s.fecha},{...b,campoId:s.campo_id})
          }
        }
        // Sólo una nueva carga entendida reemplaza el inventario pendiente.
        // Ayuda, consultas, mensajes incompletos y fallos de IA lo conservan.
        if (pendienteInfra) {
          if (pendienteInfra.capturaId) await abandonar(pendienteInfra.capturaId)
          await db.guardarPendiente(v.id, null)
        }
        if (l.abandona) await abandonar(l.abandona)
        await avanzar(v, ctx, capturaId, b, [], mensajeId)
        return
      }
    }
  } catch (e) {
    const detalle = e instanceof Error ? e.message : String(e)
    console.error('wa-webhook', detalle)
    if (capturaId) await db.actualizarCaptura(capturaId, { estado: 'error', notas: [`Error: ${detalle.slice(0, 500)}`] }).catch(() => {})
    // No borrar el borrador por un fallo de descarga/IA/respuesta.
    const explicacion = detalle.includes('Servicio de interpretación')
      ? 'Ahora no puedo entender mensajes nuevos. Probá más tarde.'
      : m.type === 'audio' ? 'No pude procesar ese audio. Podés mandarme un texto corto con lo mismo.'
      : m.type === 'image' ? 'No pude procesar esa foto. Probá mandarla de nuevo en un rato.' : ERROR
    const conserva = crudo && crudo.tipo !== 'ubicado' ? ' Tu borrador sigue pendiente.' : ''
    await responder(v, m.from, { texto: e instanceof EntradaIncompleta ? e.message : explicacion + conserva }).catch(() => {})
  }
}

/** Lo que propone guardar algo: con esto, una carga sin confirmar vuelve primero (Lau, 15/11). */
const INTENTS_DE_CARGA = new Set<string>(['lluvia', 'novedad', 'gasto', 'nota'])

async function atenderPedidosCompuestos(
  v: db.Vinculo, ctx: Contexto, mensajeId: string, crudo: db.Vinculo['pendiente'], pendiente: Pendiente | null,
  resultado: Awaited<ReturnType<typeof interpretar>>, entrada: 'audio' | 'texto' | 'boton', io: IOCompuesto,
  primera?: string,
  /** La carga sin confirmar que vuelve primero, antes de lo nuevo (Lau, 15/11). */
  retomable: BorradorTurno | null = null,
) {
  const avisos: string[] = []
  const borradores: BorradorTurno[] = retomable ? [retomable] : []
  const mapas: PedidoMapa[] = []
  const ubicado = pendiente?.tipo === 'ubicado' ? pendiente.ubicado : null
  const tieneNovedad = resultado.pedidos.some(p => p.interpretacion.intent === 'novedad')
  const campoHoy = tieneNovedad
    ? await db.campoRecorridoHoy(v, ctx.hoy).catch(() => null) ?? await db.campoMapaReciente(v).catch(() => null)
    : null
  const sesion = ctx.pilotoHabilitado && tieneNovedad ? await pilotoStore.sesionActiva(v) : null
  let estado = crudo
  const pedidos = conContextoRecorrida(resultado.pedidos, ctx)
  for (const [i, { fragmento, interpretacion: it, campoComoAlternativa, sinInterpretar }] of pedidos.entries()) {
    const id = i === 0 && primera ? primera : await db.crearCaptura({ vinculo: v, mensajeId, entrada, texto: fragmento })
    await db.actualizarCaptura(id, {
      interpretacion: { ...it, fragmento }, interpretadoPor: 'claude-haiku-4-5',
      ...(i === 0 ? { tokensEntrada: resultado.uso.entrada, tokensSalida: resultado.uso.salida } : {}),
    })
    if (sinInterpretar || (it.intent === 'otro' && pedidos.length > 1 && !it.mortandad)) {
      await db.actualizarCaptura(id, { estado: 'incompleta', notas: ['Fragmento literal pendiente de aclaración.'] })
      avisos.push(`Me quedó por aclarar «${fragmento}». ¿Qué querés que haga con esa parte?`)
      continue
    }
    let registro = it
    if (it.intent === 'reubicar_observacion') {
      if (estado?.tipo !== 'turno') {
        avisos.push('¿Qué observación querés corregir? Necesito el borrador de la recorrida para poder moverla.')
        await db.actualizarCaptura(id, { estado: 'incompleta' })
        continue
      }
      const movida = await reubicarObservacion(v, ctx, estado, { aspecto: it.aspectoObservacion, potrero: it.potrero, campo: it.campo }, io)
      await db.actualizarCaptura(id, { estado: movida ? 'respondida' : 'incompleta' })
      estado = movida ?? estado
      continue
    }
    if (it.intent === 'consulta_mapa') {
      const nombre = it.campo ?? undefined
      const potrero = it.potrero ?? undefined
      mapas.push({ nombre, potrero, campoComoAlternativa })
      await db.actualizarCaptura(id, { estado: 'respondida' })
      continue
    }
    if (it.mortandad && (it.intent !== 'lluvia' || !mencionaLluvia(fragmento))) {
      try {
        // Sin ver Hacienda, textoRevisionMortandad avisa sin mostrar el stock (permisos, 13/11).
        avisos.push(await textoRevisionMortandad(v, ctx, it.mortandad))
      } catch (e) {
        console.error('wa-webhook revisar mortandad', e)
        avisos.push('Recibí el aviso de mortandad. No pude revisar el stock ahora.')
      }
      if (it.intent !== 'novedad' && !it.mortandad.otrosGrupos?.length) {
        await db.actualizarCaptura(id, { estado: 'incompleta', notas: ['Mortandad informada; queda por revisar en Hacienda.'] })
        continue
      }
      // El audio queda como evidencia en la novedad, aun cuando parte del relato no sea cruzable.
      const { campo, potrero } = it.mortandad
      const observaciones = it.observaciones.some(o => o.novedad === fragmento)
        ? it.observaciones : [...it.observaciones, {
          campo, potrero, aca: !potrero, agua: null, pasto: null, electrico: null, conteo: null, novedad: fragmento,
        }]
      registro = { ...it, intent: 'novedad', observaciones }
    }
    const ambiguo = entrada === 'audio' && it.intent === 'consulta_hacienda' && !nombraHacienda(fragmento)
    if (ambiguo || (sesion && registro.intent === 'novedad')) {
      avisos.push(ambiguo ? ACLARAR_CONSULTA_AUDIO : 'Tenés una recorrida abierta. La novedad quedó en este mensaje para que la retomes desde la sesión.')
      await db.actualizarCaptura(id, { estado: 'incompleta' })
      continue
    }
    if (it.intent === 'vacunacion_planilla' || it.intent === 'revisar_pdf' || it.intent === 'guardar_pdf') {
      avisos.push(it.intent === 'vacunacion_planilla' ? '¿Me adjuntás la planilla de esa vacunación?'
        : it.intent === 'guardar_pdf' ? '¿Cuál PDF querés guardar? Reenviámelo así lo ubico.'
        : '¿Me adjuntás el PDF que querés revisar?')
      await db.actualizarCaptura(id, { estado: 'incompleta' })
      continue
    }
    const a = arrancar(registro, ctx, fragmento, { ubicado, campoHoy })
    if ('respuesta' in a) {
      await db.actualizarCaptura(id, { estado: a.respuesta === NO_SE ? 'respondida' : a.estado })
      if (a.respuesta === NO_SE) avisos.push(await io.conversar(fragmento, 'otro'))
      else if (it.intent !== 'saludo') avisos.push(a.respuesta)
      else if (resultado.pedidos.length === 1) avisos.push(await io.conversar(fragmento, 'saludo'))
      continue
    }
    if (it.mortandad && registro === it) avisos.push('Conservé el aviso de mortandad en el mensaje. Revisá los animales en Hacienda para una baja.')
    const habilitado = permisoBorrador(ctx.niveles ?? null, a.borrador)
    if (!habilitado.ok) {
      await db.actualizarCaptura(id, { estado: 'respondida', notas: ['No habilitado para quien escribe.'] })
      avisos.push(habilitado.texto)
    } else borradores.push({ capturaId: id, borrador: a.borrador })
  }
  if (retomable && borradores.length > 1) avisos.unshift('Antes de lo nuevo, te queda sin guardar lo anterior:')
  await incorporarTurno(v, ctx, estado, borradores, avisos, io, Boolean(retomable))
  for (const mapa of mapas) await mostrarMapa(v, ctx,
    crudo?.tipo === 'turno' ? crudo.pasos[0]?.pendiente ?? pendiente : pendiente, mapa)
}

async function abandonar(capturaId: string): Promise<void> {
  await db.actualizarCaptura(capturaId, {
    estado: 'incompleta',
    notas: ['Quedó a medias: el productor mandó otra cosa.'],
  })
}

async function mostrarMapa(v: db.Vinculo, ctx: Contexto, pendiente: Pendiente | null, pedido: PedidoMapa, automatico = false): Promise<boolean> {
  if (!veSeccion(ctx.niveles ?? null, 'campos')) {
    if (!automatico) await responder(v, v.telefono, { texto: noHabilitado(ctx.niveles ?? null, 'campos', 'ver') })
    return false
  }
  try {
    const reciente = pedido.campoId || pedido.nombre || pedido.potreroId ? null
      : await db.campoMapaReciente(v).catch(() => null) ?? await db.campoRecorridoHoy(v, ctx.hoy).catch(() => null)
    let campo = campoParaMapa(pedido, ctx, pendiente, reciente)
    if (pedido.nombre && !campo) {
      if (!automatico) await responder(v, v.telefono, elegirMapa(ctx, true))
      return false
    }
    let focoId = pedido.potreroId
    let vistaGeneral = false
    if (pedido.potreroId) {
      const elegido = potreroPorId(ctx.campos, pedido.potreroId)
      if (!elegido) { await responder(v, v.telefono, { texto: 'Ese potrero no está disponible para tu cuenta.' }); return false }
      campo = elegido.campo
    } else if (pedido.potrero) {
      const elegido = resolverParaMostrar(pedido.potrero, ctx.campos, campo?.id ?? null)
      if ('ok' in elegido && (!pedido.campoComoAlternativa || !campo || elegido.ok.campo.id === campo.id)) {
        campo = elegido.ok.campo
        focoId = elegido.ok.potrero.id
      } else if (pedido.campoComoAlternativa && campo) {
        vistaGeneral = true
      } else if ('varios' in elegido) {
        await responder(v, v.telefono, { texto: '¿De cuál campo querés el detalle?', lista: { boton: 'Elegir potrero', filas: elegido.varios.slice(0, 10).map(x => ({ id: `acercar@${x.potrero.id}`, titulo: x.potrero.nombre, detalle: x.campo.nombre })) } }); return false
      } else {
        await responder(v, v.telefono, { texto: 'No encontré ese potrero. Decime el nombre como aparece en el mapa.' })
        return false
      }
    }
    if (!campo) { if (!automatico) await responder(v, v.telefono, elegirMapa(ctx, Boolean(pedido.nombre || pedido.campoId))); return false }
    const capturaId = pendiente?.capturaId ?? null
    if (automatico && capturaId && await db.mapaEnviadoParaCaptura(v, capturaId, campo.id)) return false
    if (pedido.conHacienda && focoId) {
      const texto = await consultar(v, ctx, { tipo: 'consulta_hacienda', campoId: campo.id, potreroId: focoId })
        .catch(() => 'No pude consultar los animales de ese potrero ahora.')
      await responder(v, v.telefono, { texto }).catch(() => console.warn('wa-webhook no se pudo enviar la consulta de Hacienda'))
    }
    const datos = await db.datosMapa(v, campo.id, veSeccion(ctx.niveles ?? null, 'hacienda'))
    if (pedido.campoComoAlternativa && focoId && datos?.id === campo.id
      && !poligonoMapa(datos.potreros.find(p => p.id === focoId)?.poligono)) {
      focoId = undefined
      vistaGeneral = true
    }
    const detalle = focoId ? potreroPorId(ctx.campos, focoId)?.potrero.nombre : null
    const pie = automatico && pendiente?.tipo === 'ubicacion' ? preguntaRecorrida(pendiente, ctx)
      : vistaGeneral ? `Te muestro ${campo.nombre} porque no encontré un mapa disponible para el potrero ${pedido.potrero}.`
      : detalle ? `Detalle de ${detalle}.` : undefined
    return await atenderMapa(campo, {
      datos: async id => datos && ctx.pilotoHabilitado
        ? { ...datos, alertas: await pilotoStore.potrerosConProblemas(v, id), equipos: await pilotoStore.equiposConProblemas(v, id) }
        : datos,
      render: datos => imagenMapa(datos, ctx.hoy, fetch, focoId),
      responder: m => responder(v, v.telefono, m),
      enviarImagen: (bytes, caption, campoId) => enviarImagenMapa(v, bytes, caption, campoId, capturaId),
    }, pie)
  } catch (e) {
    console.warn('wa-webhook: no se pudo preparar o enviar el mapa', e instanceof Error ? e.message : String(e))
    if (!automatico) await responder(v, v.telefono, { texto: 'No pude enviar el mapa ahora. Conservé tu carga pendiente; podés escribir el nombre del potrero o pedirme el mapa nuevamente.' }).catch(() => {})
    return false
  }
}

async function avanzar(v: db.Vinculo, ctx: Contexto, capturaId: string, b: Borrador, notasPrevias: string[], mensajeId: string = capturaId, confirmaSeleccion = false): Promise<void> {
  // Toda carga pasa por acá: lo no habilitado no se propone (permisos, 13/11).
  const habilitado = permisoBorrador(ctx.niveles ?? null, b)
  if (!habilitado.ok) {
    await db.actualizarCaptura(capturaId, { estado: 'respondida', notas: ['No habilitado para quien escribe.'] })
    await db.guardarPendiente(v.id, null)
    await responder(v, v.telefono, { texto: habilitado.texto })
    return
  }
  const paso: Paso = siguientePaso(capturaId, b, ctx)
  const notas = [...notasPrevias, ...paso.notas]
  const to = v.telefono
  if (confirmaSeleccion && paso.k==='proponer' && b.tipo==='recorrida' && !b.sesionId) {
    await db.actualizarCaptura(capturaId,{estado:'propuesta',propuesta:paso.borrador,notas})
    await db.guardarPendiente(v.id,paso.pendiente)
    await confirmar(v,ctx,capturaId,paso.borrador,paso.pendiente)
    return
  }
  if (ctx.pilotoHabilitado && b.sesionId && !b.cerrarSesion) {
    const s=await pilotoStore.sesionActiva(v)
    if (!s || s.id!==b.sesionId) throw new EntradaIncompleta('La sesión cambió. Escribí «retomar recorrida» antes de seguir.')
    const borrador=paso.k==='proponer' ? fusionarRecorrida({...paso.borrador,observaciones:[]},paso.borrador) : paso.k==='preguntar' && paso.pendiente.tipo!=='ubicado' ? paso.pendiente.borrador : b
    if (borrador.observaciones?.some(o=>o.campoId && o.campoId!==s.campo_id)) throw new EntradaIncompleta('Ese potrero pertenece a otro campo. Conservé la sesión sin agregar este mensaje.')
    if (!await pilotoStore.guardarSesion(v,s,borrador,mensajeId)) { await responder(v,to,{texto:'Ese mensaje ya se sumó o la sesión cambió. No lo agregué otra vez.'}); return }
    if (paso.k==='proponer') {
      await db.guardarPendiente(v.id,null)
      await db.actualizarCaptura(capturaId,{estado:'respondida',propuesta:borrador})
      await responder(v,to,{texto:`El borrador reúne ${borrador.observaciones?.length ?? 0} observaciones del ${s.fecha}. Podés seguir con otro audio o «cerrar recorrida» para revisar y confirmar. Todavía no registré la recorrida.`})
      return
    }
  }
  switch (paso.k) {
    case 'preguntar':
      if (paso.pendiente.tipo === 'campo' && paso.pendiente.confirmaAlElegir) {
        // La pregunta ya es una propuesta: la elección será su confirmación.
        await db.actualizarCaptura(capturaId, { estado: 'propuesta', propuesta: paso.pendiente.borrador, notas })
      }
      await db.guardarPendiente(v.id, paso.pendiente)
      if (!(paso.pendiente.tipo === 'campo' && paso.pendiente.confirmaAlElegir))
        await db.actualizarCaptura(capturaId, { notas })
      if (paso.pendiente.tipo === 'ubicacion' && await mostrarMapa(v, ctx, paso.pendiente, {}, true)) return
      await responder(v, to, paso.mensaje)
      if (paso.pendiente.tipo === 'potrero') {
        if (!(await mostrarMapa(v, ctx, paso.pendiente, {}, true)))
          await responder(v, to, { texto: 'Para reconocer los potreros, podés pedirme «mapa». Tu audio se conserva.', botones: [{ id: 'ver_mapa', titulo: 'Ver mapa' }] })
      }
      return
    case 'proponer': {
      const revision = crypto.randomUUID()
      await db.actualizarCaptura(capturaId, { estado: 'propuesta', propuesta: paso.borrador, notas })
      await db.guardarPendiente(v.id, { ...paso.pendiente, revision })
      const reporte = paso.borrador.mortandad
      const aviso = reporte ? `\n\n${reporte.detalle ? reporte.detalle.replace(/[.]+$/g, '') + '. ' : ''}También me contaste que murieron *${resumenMortandad(reporte)}*. Revisamos la mortandad después de la lluvia.` : ''
      await responder(v, to, {
        ...paso.mensaje,
        texto: paso.mensaje.texto + aviso,
        botones: paso.mensaje.botones?.map(boton => ({ ...boton, id: boton.id + '=' + revision })),
      })
      return
    }
    case 'decir':
      await db.guardarPendiente(v.id, null)
      await db.actualizarCaptura(capturaId, { estado: 'descartada', notas })
      await responder(v, to, paso.mensaje)
      return
    case 'consultar': {
      await db.guardarPendiente(v.id, null)
      const texto = await consultar(v, ctx, paso.borrador)
      await db.actualizarCaptura(capturaId, { estado: 'respondida', propuesta: paso.borrador, notas })
      await responder(v, to, { texto })
      return
    }
  }
}

const mencionaLluvia = (texto: string) => /\b(?:lluvia|llovio|llovieron|llovido|pluviometro|milimetros?|mm)\b/.test(norm(texto))

const ACLARAR_CONSULTA_AUDIO = 'No me quedó clara la pregunta. ¿Me la repetís en otro audio o por texto?'

async function pausarRecorridaNegada(v: db.Vinculo, pendiente: Pendiente | null, texto: string): Promise<string> {
  if (pendiente?.tipo !== 'propuesta' || pendiente.borrador.tipo !== 'recorrida' || !niegaRecorrida(texto)) return ''
  await db.guardarPendiente(v.id, { ...pendiente, tipo: 'corregir' })
  return '\n\nDejé la recorrida pendiente de revisar. Escribí «retomar recorrida» si querés volver a verla.'
}

async function responderConsulta(v: db.Vinculo, ctx: Contexto, capturaId: string, consulta: ReturnType<typeof arrancar>): Promise<string> {
  if ('respuesta' in consulta) return consulta.respuesta
  const paso = siguientePaso(capturaId, consulta.borrador, ctx)
  if (paso.k === 'consultar') return await consultar(v, ctx, paso.borrador)
  if (paso.k === 'decir') return paso.mensaje.texto
  return 'Decime qué dato querés consultar y en qué campo.'
}

async function consultar(v: db.Vinculo, ctx: Contexto, b: Borrador, lecturas?: LecturasTurno): Promise<string> {
  // Toda consulta pasa por acá (sola, corregida o dentro de un mensaje con varios pedidos).
  const habilitado = permisoBorrador(ctx.niveles ?? null, b)
  if (!habilitado.ok) return habilitado.texto
  const campo = campoPorId(ctx.campos, b.campoId)
  const potrero = potreroPorId(ctx.campos, b.potreroId)
  const desde = b.periodo === 'anio' ? `${ctx.hoy.slice(0, 4)}-01-01` : b.periodo === 'semana' ? sumarDias(ctx.hoy, -6) : `${ctx.hoy.slice(0, 7)}-01`
  switch (b.tipo) {
    case 'consulta_recorrida':
      return R.resumenRecorrida(ctx.hoy, await db.resumenRecorrida(v, ctx.hoy, b.campoId ?? null))
    case 'consulta_observacion':
      return R.ultimaObservacion(await db.ultimaObservacion(v, b.potreroId!), potrero?.potrero.nombre ?? 'ese potrero', potrero?.campo.nombre ?? '')
    case 'consulta_novedades': {
      const inicio = b.periodo ? desde : sumarDias(ctx.hoy, -6)
      return R.novedades(inicio, ctx.hoy, await db.novedades(v, inicio, ctx.hoy, b.campoId ?? null))
    }
    case 'consulta_gastos':
      return R.resumenGastos(desde, ctx.hoy, await db.resumenGastos(v, desde, ctx.hoy, b.campoId ?? null, b.categoriaId ?? null))
    case 'consulta_cargas':
      return R.cargasRecientes(await db.cargasRecientes(v, b.campoId ?? null, ctx.niveles ?? null))
    case 'consulta_campos': {
      const nombres = ctx.campos.map(c => c.nombre)
      if (!nombres.length) return 'Todavía no veo campos registrados en esta cuenta.'
      return nombres.length === 1 ? 'Tenés registrado el campo ' + nombres[0] + '.' : 'Estos son tus campos:\n' + nombres.map(n => '• ' + n).join('\n')
    }
    case 'consulta_hacienda': {
      const filas = await (lecturas?.stockVerificado(b) ?? db.hacienda(v, b))
      if (!b.categoriaAnimal) return R.hacienda(filas, { campo: potrero?.campo.nombre ?? campo?.nombre, potrero: potrero?.potrero.nombre })
      const cantidad = filas.filter(f => f.categoria === b.categoriaAnimal).reduce((total, f) => total + f.cabezas, 0)
      const donde = potrero ? `en el ${potrero.potrero.nombre} de ${potrero.campo.nombre}` : campo ? `en ${campo.nombre}` : 'en tus campos'
      return `Hoy ${cantidad === 1 ? 'figura' : 'figuran'} *${cantidad} ${plural(b.categoriaAnimal, cantidad)}* ${donde}.`
    }
    case 'consulta_lluvia': {
      const dia = esFecha(b.fecha) ? b.fecha : null
      const referencia = ctx.fechaMensaje ?? ctx.hoy
      const lunes = inicioSemana(referencia)
      const semana = b.semanaPasada || b.periodo === 'semana'
      const desde = b.semanaPasada ? sumarDias(lunes, -7) : semana ? sumarDias(referencia, -6) : dia ?? `${referencia.slice(0, 7)}-01`
      const hasta = b.semanaPasada ? sumarDias(lunes, -1) : semana ? referencia : dia ?? referencia
      if (desde > hasta || hasta > ctx.hoy) return '¿Qué día pasado querés consultar?'
      const porFuente = await db.lluviaPeriodo(v, b.campoId ?? null, desde, hasta)
      const alcance = potrero ? `El ${potrero.potrero.nombre} está en ${potrero.campo.nombre}. La lluvia se registra por campo.\n\n` : ''
      if (semana) return alcance + R.lluviaPorPeriodo(desde, hasta, porFuente)
      const filas = await db.lluviaMes(v, b.campoId ?? null, dia ?? ctx.hoy, Boolean(dia))
      return alcance + R.lluviaConsulta(ctx.hoy, filas.map((f) => ({
        campo: f.campo, mesMm: f.mes_mediciones ? f.mes_mm : null, anteriorMm: dia ? null : f.ant_mm,
      })), dia) + R.estimacionesLluvia(porFuente)
    }
    case 'consulta_vencimientos': {
      const { hasta, filas } = await db.vencimientos(v, ctx.hoy, b.periodo === 'mes' ? 30 : 7)
      return R.vencimientos(ctx.hoy, hasta, filas)
    }
    case 'consulta_dias_potrero': {
      if (!potrero) return '¿De qué potrero?'
      const grupos = await db.diasEnPotrero(v, potrero.potrero.id)
      return R.diasEnPotrero(ctx.hoy, { campo: potrero.campo.nombre, potrero: potrero.potrero.nombre, grupos })
    }
    default:
      return QUE_PUEDO
  }
}

async function confirmar(
  v: db.Vinculo, ctx: Contexto, capturaId: string, b: Borrador, pendiente: Pendiente | null,
  compuesto?: { estado: PendienteTurno; siguiente: db.Vinculo['pendiente'] },
): Promise<EstadoCarga | null> {
  const to = v.telefono
  // Se revisa otra vez al guardar: el dueño pudo cambiar el permiso después de la propuesta.
  const habilitado = permisoBorrador(ctx.niveles ?? null, b)
  if (!habilitado.ok) { await responder(v, to, { texto: habilitado.texto }); return null }
  const siguiente: PendienteMortandad | null = b.tipo === 'lluvia' && b.mortandad
    ? { tipo: 'mortandad', capturaId: null, reporte: b.mortandad }
    : null
  // La toma comprueba la versión y conserva la mortandad como revisión independiente.
  if (!pendiente || !(await db.tomarPropuesta(v, capturaId, compuesto?.estado ?? pendiente, compuesto ? compuesto.siguiente : siguiente))) {
    const guardada = await db.verificarCargaDeCaptura(v, capturaId).catch(() => null)
    await responder(v, to, {
      texto: guardada === true
        ? 'Esa carga ya está guardada. No la cargué otra vez.'
        : 'Esa confirmación ya se está procesando o no está disponible. No volví a cargarla.',
    })
    return null
  }

  if (b.tipo === 'nota') {
    await responder(v, to, { texto: 'Guardé la nota. Podés pedirme «mis notas guardadas» para recuperarla.'
      + (b.seccionNota === 'hacienda' ? ' El pedido queda disponible para revisar su aplicación en Hacienda.' : '') })
      .catch(e => console.error('wa-webhook enviar confirmación de nota', e))
    return 'guardada'
  }
  if (b.tipo === 'recorrida') return await confirmarRecorrida(v, ctx, capturaId, b)
  if (b.tipo !== 'lluvia' && b.tipo !== 'gasto') return null
  // Registrar el campo elegido sólo después de ganar el bloqueo de confirmación.
  await db.actualizarCaptura(capturaId, { propuesta: b })
  // Se elige antes de escribir para comprobar incluso un commit cuya respuesta se perdió.
  const id = crypto.randomUUID()
  const tabla: db.TablaCarga = b.tipo === 'lluvia' ? 'lluvia' : 'movimiento_financiero'
  let url: string | null = null
  if (b.tipo === 'gasto' && b.fotoMediaId) {
    try {
      const f = await meta.descargarMedia(b.fotoMediaId)
      url = await db.subirComprobante(v.empresa_id, id, f.bytes, f.mime)
    } catch (e) {
      const detalle = e instanceof Error ? e.message : String(e)
      console.error('wa-webhook foto', detalle)
      await db.actualizarCaptura(capturaId, { notas: [`No se pudo guardar la foto: ${detalle.slice(0, 500)}`] })
    }
  }

  const fotoFalto = b.fotoMediaId && !url
    ? '\n\nNo pude guardar la foto del ticket; guardá el comprobante.'
    : ''
  const fecha = b.fecha ?? ctx.hoy
  const campo = campoPorId(ctx.campos, b.campoId!)?.nombre ?? 'el campo'
  const lluvia = b.tipo === 'lluvia' ? { campo, mm: b.mm!, fecha, hoy: ctx.hoy } : null
  const gasto = {
    monto: b.monto ?? 0, campo, fecha, hoy: ctx.hoy,
    categoria: ctx.categoriasGasto.find((c) => c.id === b.categoriaId)?.nombre ?? 'esa categoría',
  }
  // Lo que hay que pagar: se dice a dónde fue (la Agenda del dueño).
  const guardada = lluvia
    ? R.lluviaAnotada(lluvia)
    : `${b.pago === 'a_pagar' ? `Listo, anoté *${R.pesosTexto(gasto.monto)}* de ${gasto.categoria} en ${campo}: ${comoSePaga(b, ctx)}. Lo ve el dueño en su Agenda.` : R.gastoAnotado(gasto)}${fotoFalto}`
  const resultado = await confirmarConVerificacion({
    escribir: () => b.tipo === 'lluvia' ? db.escribirLluvia(v, b, id) : db.escribirGasto(v, b, url, id, ctx.nombre),
    verificar: () => db.verificarCarga(v, tabla, id),
    mensajeGuardada: guardada,
    resumir: async () => {
      // A quien no ve la sección (sólo manda) no se le muestran totales, ni a quien adelantó
      // el gasto (permisos, 13/11): la confirmación de lo suyo y nada más.
      if (!veSeccion(ctx.niveles ?? null, lluvia ? 'campos' : 'plata') || b.pago === 'a_pagar')
        return guardada
      if (lluvia) {
        // Un mes ya terminado se cuenta entero; el actual, hasta hoy.
        const hasta = fecha.slice(0, 7) < ctx.hoy.slice(0, 7) ? finDeMes(fecha) : ctx.hoy
        const [f] = await db.lluviaMes(v, b.campoId!, hasta)
        return R.trasLluvia({ ...lluvia, campo: f.campo, mesMm: f.mes_mm, anteriorMm: f.ant_mm })
      }
      const g = await db.gastoMes(v, b.categoriaId!, fecha)
      return R.trasGasto({
        ...gasto, total: g.total, cantidad: g.cantidad,
        fotoGuardada: b.fotoMediaId ? url !== null : null,
      })
    },
  })

  await db.actualizarCaptura(capturaId, {
    estado: resultado.estado === 'guardada' ? 'confirmada' : 'error',
    escritoTabla: tabla,
    escritoId: id,
    notas: resultado.error ? [`Verificación de carga: ${resultado.estado}. Error: ${resultado.error.slice(0, 500)}`] : [],
  }).catch((e) => console.error('wa-webhook registrar confirmación', e))
  let texto = resultado.texto
  if (siguiente) {
    if (resultado.estado === 'guardada' && lluvia) texto = R.lluviaAnotada(lluvia)
    const revision = await textoRevisionMortandad(v, ctx, siguiente.reporte).catch(e => {
      console.error('wa-webhook revisar mortandad', e)
      return 'La revisión de Hacienda quedó pendiente. Escribí «revisar mortandad» para reintentar.'
    })
    texto += `\n\n${revision}`
  }
  // Un fallo de registro técnico o de envío no cambia una escritura ya confirmada.
  await responder(v, to, { texto }).catch((e) => console.error('wa-webhook enviar confirmación', e))
  return resultado.estado
}

async function foto(
  v: db.Vinculo,
  ctx: Contexto & { categoriasOcr: { id: string; nombre: string; grupo: string | null; aplica_a: string | null }[] },
  capturaId: string,
  img: NonNullable<MensajeMeta['image']>,
  capturaAnterior?: string | null,
  compuesto?: { turno: PendienteTurno; io: IOCompuesto },
): Promise<void> {
  const to = v.telefono
  const f = await meta.descargarMedia(img.id)
  const c = await leerComprobante(f.bytes, f.mime, ctx.categoriasOcr)
  await db.actualizarCaptura(capturaId, { interpretacion: c, interpretadoPor: 'extraer-comprobante' })
  // Un invitado con una foto que no se lee: no se adivina; se le pregunta el monto y la foto
  // queda con el gasto, para que el dueño la revise (llega como «Nuevo») (permisos, 14/11).
  if (!c.monto && ctx.niveles && permiso(ctx.niveles, 'gasto').ok) {
    await db.actualizarCaptura(capturaId, { notas: ['La foto no se leyó: el monto lo dice quien la mandó.'] })
    await avanzar(v, ctx, capturaId, { tipo: 'gasto', monto: null, fecha: null, campoMencion: img.caption ?? null, fotoMediaId: img.id, descripcion: 'Comprobante sin leer: revisar la foto' }, [])
    return
  }
  if (!c.monto) {
    await db.actualizarCaptura(capturaId, { estado: 'error', notas: ['La foto no se leyó como comprobante.'] })
    await responder(v, to, { texto: 'No pude leer eso como un ticket o factura. ¿Me mandás otra foto, de frente y con luz?' })
    return
  }
  if (c.tipo === 'ingreso') {
    await db.actualizarCaptura(capturaId, { estado: 'descartada', notas: ['El comprobante parece un ingreso: por ahora sólo gastos.'] })
    await responder(v, to, { texto: 'Eso parece un cobro. Por ahora por acá anoto sólo gastos; los cobros cargalos en la app.' })
    return
  }
  const borrador: Borrador = {
    tipo: 'gasto',
    monto: c.monto,
    fecha: esFecha(c.fecha) ? c.fecha : null,
    contraparte: c.contraparte,
    cuit: c.cuit,
    comprobanteTipo: c.comprobante_tipo,
    descripcion: c.descripcion,
    ivaLineas: c.iva_lineas ?? [],
    categoriaId: ctx.categoriasGasto.some((x) => x.id === c.categoria_id) ? c.categoria_id : null,
    campoMencion: img.caption ?? null,
    fotoMediaId: img.id,
  }
  const notas = c.confianza === 'baja' ? ['Lectura de confianza baja: revisar.'] : []
  if (compuesto) {
    await incorporarTurno(v, ctx, compuesto.turno, [{ capturaId, borrador }], notas, compuesto.io)
    return
  }
  if (capturaAnterior) await abandonar(capturaAnterior)
  await avanzar(v, ctx, capturaId, borrador, notas)
}

/** La recorrida: todas las observaciones del mensaje en una transacción, con ids elegidos antes. */
async function confirmarRecorrida(v: db.Vinculo, ctx: Contexto, capturaId: string, b: Borrador): Promise<EstadoCarga> {
  await db.actualizarCaptura(capturaId, { propuesta: b })
  const obs: db.ObsEscrita[] = (b.observaciones ?? []).filter((o) => o.potreroId && o.campoId).map((o) => ({
    id: crypto.randomUUID(),
    potreroId: o.potreroId!,
    campoId: o.campoId!,
    agua: o.agua,
    pasto: o.pasto,
    electrico: o.electrico,
    conteo: o.conteo,
    novedad: o.novedad,
  }))
  let ids: string[] = []
  const fecha = b.fecha ?? ctx.hoy
  const resultado = await confirmarConVerificacion({
    escribir: async () => {
      ids = await db.escribirRecorrida(v, fecha, obs)
    },
    verificar: () => db.verificarRecorrida(v, fecha, obs),
    mensajeGuardada: R.recorridaAnotada(new Set(obs.map((o) => o.potreroId)).size, fecha, ctx.hoy),
    resumir: async () => {
      const campos = [...new Set(obs.map((o) => o.campoId))]
      return R.trasRecorrida(new Set(obs.map((o) => o.potreroId)).size, await db.avanceRecorrida(v, fecha, campos), fecha, ctx.hoy)
    },
  })
  await db.actualizarCaptura(capturaId, {
    estado: resultado.estado === 'guardada' ? 'confirmada' : 'error',
    escritoTabla: 'observacion_potrero',
    escritoId: ids[0] ?? obs[0]?.id,
    notas: [
      ...(ids.length > 1 ? [`Observaciones: ${ids.join(', ')}`] : []),
      ...(resultado.error ? [`Verificación de carga: ${resultado.estado}. Error: ${resultado.error.slice(0, 500)}`] : []),
    ],
  }).catch((e) => console.error('wa-webhook registrar recorrida', e))
  if (resultado.estado==='guardada' && b.sesionId && ctx.pilotoHabilitado) await pilotoStore.estadoSesion(v,b.sesionId,'cerrada').catch(e=>console.error('Cerrar sesión',e))
  await responder(v, v.telefono, { texto: resultado.texto }).catch((e) => console.error('wa-webhook enviar recorrida', e))
  return resultado.estado
}

/**
 * Compartió la ubicación. Si el bot la pidió para una recorrida, completa el
 * potrero de lo que dijo "acá"; si no, la guarda para el próximo mensaje.
 */
async function enviarImagenMapa(v: db.Vinculo, bytes: Uint8Array, caption: string, campoId: string, capturaId: string | null): Promise<void> {
  // El mismo dibujo ya subido a WhatsApp se reusa (Meta guarda el archivo 30 días): no se vuelve a subir (TASK-077).
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)))].map((b) => b.toString(16).padStart(2, '0')).join('')
  const texto = enLaCuenta({ texto: caption }, v.cuenta).texto
  const previo = await db.mediaMapaReciente(v, hash).catch(() => null)
  let r: Awaited<ReturnType<typeof meta.enviarImagen>> | null = null
  if (previo) r = await meta.enviarImagen(v.telefono, previo, texto).catch(() => null)
  if (!r) r = await meta.enviarImagen(v.telefono, await meta.subirImagen(bytes, bytes[0] === 255 ? 'troppero-mapa.jpg' : 'troppero-mapa.png'), texto)
  await db.guardarSaliente({ wamid: r.wamid, telefono: v.telefono, vinculo: v, cuerpo: { ...r.cuerpo, tropero_mapa: { campo_id: campoId, captura_id: capturaId, hash } } })
}

async function ubicacion(
  v: db.Vinculo, ctx: Contexto, pendiente: Pendiente | null, loc: { latitude: number; longitude: number },
  compuesto?: { turno: PendienteTurno; io: IOCompuesto },
): Promise<void> {
  const to = v.telefono
  if (compuesto && pendiente?.tipo !== 'ubicacion') {
    await responder(v, to, { texto: 'La carga abierta sigue pendiente. Si la ubicación corresponde a otro pendiente, escribí «siguiente pendiente» para mostrarlo.' })
    return
  }
  const dibujados = await db.potrerosDibujados(v)
  const p = potreroEnPunto(loc.latitude, loc.longitude, dibujados)
  if (pendiente?.tipo === 'ubicacion') {
    if (!p) {
      await responder(v, to, { texto: 'Esa ubicación no cae dentro de ningún potrero dibujado. Escribime el número del potrero.' })
      return
    }
    const u = { potreroId: p.id, campoId: p.campoId }
    const borrador = conUbicacion(pendiente.borrador, u, pendiente.obsIndex)
    if (compuesto) await actualizarPasoTurno(v, ctx, compuesto.turno, { capturaId: pendiente.capturaId, borrador }, compuesto.io)
    else await avanzar(v, ctx, pendiente.capturaId, borrador, [`Ubicación: ${p.nombre} de ${p.campo}.`])
    return
  }
  if (pendiente?.capturaId) await abandonar(pendiente.capturaId)
  const punto: [number, number] = [loc.latitude, loc.longitude]
  if (!p) {
    // Fuera de los potreros (el casco, la calle): igual se puede cargar algo ahí.
    const cerca = potreroCercano(punto, dibujados)
    if (cerca) {
      await db.guardarPendiente(v.id, { tipo: 'infra', capturaId: null, paso: 'tipo', punto, campoId: cerca.campoId })
      await responder(v, to, ofrecerCarga(`Esa ubicación no cae dentro de un potrero; está cerca del *${cerca.nombre}* de ${cerca.campo}. Si querés cargar algo que está ahí, elegí qué es o escribilo («tanque australiano»).`))
      return
    }
    await db.guardarPendiente(v.id, null)
    await responder(v, to, { texto: 'No estás dentro de ningún potrero dibujado. Contame qué viste y en qué potrero.' })
    return
  }
  await db.guardarPendiente(v.id, { tipo: 'ubicado', capturaId: null, ubicado: { potreroId: p.id, campoId: p.campoId, punto } })
  await responder(v, to, ofrecerCarga(`Estás en el *${p.nombre}* de ${p.campo}. Contame qué ves. Si querés cargar algo que está acá, elegí qué es o escribilo («tanque australiano»).`))
}

/** Cómo se nombra cada cosa que mandó sin decir la cuenta. */
function dichosDe(pc: PendienteCuenta): string[] {
  return pc.mensajes.map((x) => {
    const m = x.mensaje as MensajeMeta
    return deQueSeTrata({ tipo: m.type, texto: m.type === 'image' ? (m.image?.caption ?? null) : m.type === 'document' ? (m.document?.caption ?? null) : x.texto })
  })
}

const SOPORTE = 'Para hablar con el equipo, escribí a francisco@troppero.com. Contanos qué intentaste cargar y cuándo. Tu carga pendiente se conserva. También podés pedir una copia de tus datos o la desvinculación del número.'

/**
 * Le preguntamos de qué cuenta era lo que mandó (varias cuentas, 14/11). Si
 * contesta con el botón o con el nombre, sigue con todo lo que mandó en esa
 * cuenta. Si manda algo nuevo, se suma a la pregunta (nada se pierde ni se
 * carga sin cuenta). La ayuda, el soporte o un botón viejo no la cambian.
 */
async function atenderPreguntaDeCuenta(
  m: MensajeMeta, v: db.Vinculo, cuentas: Cuenta[],
): Promise<'listo' | { v: db.Vinculo; aviso: string; sumar: PendienteCuenta | null; previo?: Previo }> {
  const pc = v.pendiente as PendienteCuenta
  const sinCuenta = { ...v, cuenta: null }
  const dichos = dichosDe(pc)
  const repreguntar = (aviso: string) => responder(sinCuenta, m.from, preguntaCuenta(cuentas, dichos, pc.revision, aviso))
  // Lo de hace más de 12 horas ya no se espera (se avisa) y lo de ahora sigue su camino.
  if (v.pendiente_at && Date.now() - new Date(v.pendiente_at).getTime() > PENDIENTE_VENCE_MS) {
    const ids = !pc.anterior ? [] : pc.anterior.tipo === 'turno' ? [...pc.anterior.pasos.map((x) => x.pendiente.capturaId), pc.anterior.anterior?.capturaId] : [pc.anterior.capturaId]
    for (const id of ids) if (id) await db.actualizarCaptura(id, { estado: 'incompleta', notas: ['Quedó sin respuesta más de 12 horas.'] })
    await db.guardarPendiente(v.id, null)
    return { v: { ...v, pendiente: null }, aviso: `No cargué ${loQueMando(dichos)}: pasaron más de 12 horas sin que me dijeras de qué cuenta era. Si sigue haciendo falta, mandámelo de nuevo.`, sumar: null }
  }
  let elegida: Cuenta | null = null
  let texto: string | null = null
  let porAudio = false
  const botonId = m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id ?? m.button?.payload
  const boton = leerBotonCuenta(botonId)
  if (boton) {
    if (boton.revision !== pc.revision) {
      await responder(sinCuenta, m.from, { texto: 'Ese botón es de una pregunta anterior. Elegí la cuenta en la última que te mandé.' })
      return 'listo'
    }
    elegida = cuentas.find((c) => c.id === boton.empresaId) ?? null
    if (!elegida) {
      await repreguntar('Esa cuenta ya no está entre las tuyas. ')
      return 'listo'
    }
  } else if (botonId) {
    await repreguntar('Ese botón es de una conversación anterior. ')
    return 'listo'
  } else if (m.type === 'text' || m.type === 'audio') {
    texto = m.text?.body ?? ''
    if (m.type === 'audio' && m.audio && Deno.env.get('OPENAI_API_KEY')) {
      const a = await meta.descargarMedia(m.audio.id)
      // Puede ser el nombre de la cuenta o algo más para cargar: se escucha con los nombres de todo.
      const campos = await db.camposDeTodas(v.user_id).catch(() => [])
      texto = await transcribir(a.bytes, a.mime, `Cuentas: ${cuentas.map((c) => c.nombre).join(', ')}. ${pistaTranscripcion({ campos } as unknown as Contexto)}`)
      porAudio = true
    }
    const t = norm(texto).replace(/^[¿¡]+/, '').replace(/[¿?¡!.,]+/g, '').trim()
    if (/^(cancelar|cancela|cancelá|no|nada|ninguna|dejalo|deja|dejá)$/.test(t)) {
      await db.guardarPendiente(v.id, pc.anterior)
      await responder(sinCuenta, m.from, { texto: `Listo, no cargué ${loQueMando(dichos)}.` })
      return 'listo'
    }
    if (/^(hola|buenas|ayuda|que (podes|puedes) hacer)$/.test(t)) {
      await repreguntar(`${ayudaVariasCuentas(null, cuentas)}\n\n`)
      return 'listo'
    }
    if (t === 'soporte') {
      await responder(sinCuenta, m.from, { texto: SOPORTE })
      await repreguntar('')
      return 'listo'
    }
    // Un «sí» suelto no dice la cuenta.
    if (/^(si|sí|dale|ok|okey|listo|bueno|de una)$/.test(t)) {
      await repreguntar('Primero decime de qué cuenta. ')
      return 'listo'
    }
    elegida = cuentaPorTexto(texto, cuentas)
  }
  if (!elegida) {
    // Algo más para cargar: se suma a lo que espera la cuenta (el audio ya se escuchó).
    return {
      v: { ...v, pendiente: null }, aviso: '', sumar: pc,
      previo: porAudio && texto ? { texto, porAudio: true, elegida: false } : undefined,
    }
  }
  await seguirEnLaCuenta(v, pc, elegida, cuentas)
  return 'listo'
}

/**
 * Eligió la cuenta: todo lo que mandó sin decirla sigue en ésa, en orden. Los
 * textos y audios seguidos van juntos como un solo mensaje (el bot ya parte
 * varios pedidos de un mensaje y los propone de a uno); fotos y ubicaciones, de
 * a una. Lo que estaba abierto vuelve si es la misma cuenta; si es otra, queda
 * sin terminar y se le dice.
 */
async function seguirEnLaCuenta(v: db.Vinculo, pc: PendienteCuenta, elegida: Cuenta, cuentas: Cuenta[]): Promise<void> {
  const sinCuenta = { ...v, cuenta: null }
  const misma = elegida.id === v.empresa_id
  const antes = cuentas.find((c) => c.id === v.empresa_id)?.nombre ?? 'la otra cuenta'
  if (!(await db.pasarALaCuenta(v, elegida.id, pc.mensajes.map((x) => x.mensajeId), misma ? pc.anterior : null))) {
    await responder(sinCuenta, v.telefono, { texto: 'No pude pasar a esa cuenta: ya no está entre las tuyas. No cargué nada.' })
    return
  }
  if (!misma && pc.anterior) {
    const ids = pc.anterior.tipo === 'turno' ? [...pc.anterior.pasos.map((x) => x.pendiente.capturaId), pc.anterior.anterior?.capturaId] : [pc.anterior.capturaId]
    for (const id of ids) if (id) await abandonar(id)
    await responder(sinCuenta, v.telefono, { texto: `Dejé sin terminar lo que tenías abierto en ${antes}.` })
  }
  let actual: db.Vinculo = { ...v, empresa_id: elegida.id, pendiente: misma ? pc.anterior : null, cuenta: elegida.nombre }
  for (const [i, t] of tandas(pc.mensajes).entries()) {
    if (i > 0) {
      const fresco = await db.vinculoDe(v.telefono)
      if (!fresco || fresco.empresa_id !== elegida.id) {
        await responder(sinCuenta, v.telefono, { texto: 'No pude seguir con el resto de lo que mandaste: cambió tu cuenta. Mandámelo de nuevo.' })
        return
      }
      actual = { ...fresco, cuenta: elegida.nombre }
    }
    await procesar(t.m, t.mensajeId, actual, t.previo)
  }
}

type Tanda = { m: MensajeMeta; mensajeId: string; previo: Previo }

function tandas(mensajes: MensajeSinCuenta[]): Tanda[] {
  const lista: Tanda[] = []
  let textos: MensajeSinCuenta[] = []
  const cerrar = () => {
    if (textos.length === 1) {
      const x = textos[0]!
      lista.push({ m: x.mensaje as MensajeMeta, mensajeId: x.mensajeId, previo: { texto: x.texto, porAudio: x.porAudio, elegida: true } })
    } else if (textos.length > 1) {
      const texto = textos.map((x) => x.texto!.trim()).join('\n')
      const base = textos[0]!.mensaje as MensajeMeta
      lista.push({ m: { ...base, type: 'text', text: { body: texto }, audio: undefined }, mensajeId: textos[0]!.mensajeId, previo: { texto, porAudio: textos.some((x) => x.porAudio), elegida: true } })
    }
    textos = []
  }
  for (const x of mensajes) {
    const tipo = (x.mensaje as MensajeMeta).type
    if ((tipo === 'text' || tipo === 'audio') && x.texto?.trim()) {
      textos.push(x)
      continue
    }
    cerrar()
    lista.push({ m: x.mensaje as MensajeMeta, mensajeId: x.mensajeId, previo: { texto: x.texto, porAudio: x.porAudio, elegida: true } })
  }
  cerrar()
  return lista
}

const QUE_MANDA: Record<string, string> = { hacienda: 'la hacienda', campos: 'los campos', plata: 'la plata' }

/** Otro campo lo invitó «Sólo por WhatsApp» y ya usa el bot: se le ofrece, sin cortar lo que está haciendo. */
async function ofrecerInvitacion(telefono: string): Promise<void> {
  const v = await db.vinculoDe(telefono)
  if (!v || v.pendiente) return
  const inv = await db.invitacionParaOfrecer(v)
  if (!inv) return
  const secciones = Object.entries(inv.niveles ?? {}).filter(([, n]) => n === 'solo_manda').map(([s]) => QUE_MANDA[s]).filter(Boolean)
  const y = secciones.length > 1 ? `${secciones.slice(0, -1).join(', ')} y ${secciones.at(-1)}` : (secciones[0] ?? '')
  const queHace = y ? `Ahí vas a poder mandarme lo de ${y}.` : ''
  await db.invitacionOfrecida(inv.id)
  await responder(null, telefono, preguntaInvitacion(inv.empresa, inv.invita, inv.token, queHace))
}

/** La respuesta a «Abrir Troppero»: el botón a la app y algo útil para quien recién llega. */
function abrirTroppero(): Mensaje {
  return {
    texto: 'Acá tenés Troppero 👇\n\nTip: guardalo en la pantalla de inicio del celular y lo abrís de un toque, como cualquier app.\n\nLo que me mandes por acá (un audio de la recorrida, la lluvia, una foto de una factura) también queda en la app.',
    enlace: { titulo: 'Abrir Troppero', url: 'https://app.troppero.com' },
  }
}

/** Lo que dice el bot con la cuenta en pausa (COB-04): qué pasó, que no cargó nada y quién lo arregla. */
function cuentaPausada(cuenta: string | null, dueno: boolean): Mensaje {
  const que = `${cuenta ?? 'La cuenta'} está en pausa. No cargué lo que mandaste, y lo que ya estaba cargado sigue guardado.`
  if (!dueno) return { texto: `${que}\n\nAvisale al dueño: la reactiva desde Troppero, en su plan.` }
  return { texto: `${que}\n\nPagás tu plan y seguís donde la dejaste.`, enlace: { titulo: 'Volver a Troppero', url: 'https://app.troppero.com/configuracion?tab=plan' } }
}
