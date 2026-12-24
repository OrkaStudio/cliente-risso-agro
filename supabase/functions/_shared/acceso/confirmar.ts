// Confirmar el celular con el botón de WhatsApp: las reglas, sin red ni base (se prueban solas en confirmar.test.ts).
// Las usan la función confirmar-celular (manda la plantilla y guarda la contraseña) y el bot (recibe el toque).
import type { Mensaje } from '../wa/tipos.ts'

export type Motivo = 'alta' | 'invitacion' | 'recuperar'

/** El botón y el link para elegir la contraseña valen lo mismo. */
export const VALE_MINUTOS = 15
/** Topes: el número del bot manda a cualquiera que escriban en la app; sin freno sería una forma de molestar a otro. */
export const TOPES = {
  /** Entre un pedido y otro al mismo número. */
  esperaSegundos: 60,
  /** Por número, en 24 h. */
  porNumero: 5,
  /** Por conexión, en una hora. */
  porOrigen: 10,
  /** Entre todos, en 24 h: Meta deja iniciar 250 conversaciones por día y el resumen y los avisos usan de ahí. */
  porDia: 150,
  /** Después de «No fui yo», ese número no recibe otro por una hora. */
  trasNoMinutos: 60,
} as const

export type Uso = {
  segundosDelUltimo: number | null
  numero24h: number
  origen1h: number
  total24h: number
  minutosDesdeNo: number | null
}

/** ¿Se puede mandar? null = sí. */
export function freno(u: Uso): { estado: 'esperar'; segundos: number } | { estado: 'limite' } | null {
  if (u.minutosDesdeNo !== null && u.minutosDesdeNo < TOPES.trasNoMinutos) return { estado: 'limite' }
  if (u.segundosDelUltimo !== null && u.segundosDelUltimo < TOPES.esperaSegundos)
    return { estado: 'esperar', segundos: Math.max(1, Math.ceil(TOPES.esperaSegundos - u.segundosDelUltimo)) }
  if (u.numero24h >= TOPES.porNumero || u.origen1h >= TOPES.porOrigen || u.total24h >= TOPES.porDia) return { estado: 'limite' }
  return null
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
export const esUuid = (s: unknown): s is string => typeof s === 'string' && new RegExp(`^${UUID}$`, 'i').test(s)

export const payloadBoton = (que: 'si' | 'no', id: string) => `confcel|${que}|${id}`
/** El toque en la plantilla: qué contestó y a qué pedido. null si es otro botón. */
export function leerBotonConfirmar(payload: string | undefined | null): { si: boolean; id: string } | null {
  const m = new RegExp(`^confcel\\|(si|no)\\|(${UUID})$`, 'i').exec(payload ?? '')
  return m ? { si: m[1]!.toLowerCase() === 'si', id: m[2]!.toLowerCase() } : null
}

/**
 * El nombre viaja en un mensaje que sale del número de Troppero hacia un celular que escribió cualquiera: sólo letras,
 * para que nadie lo use para mandar un link o un texto propio.
 */
export function nombreSeguro(s: unknown): string {
  return typeof s === 'string' ? s.normalize('NFC').replace(/[^\p{L}\p{M}' -]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim() : ''
}

type Componente = { type: string; format?: string; text?: string; buttons?: { type?: string; text?: string }[] }
export type PlantillaMeta = { name: string; status: string; language: string; category?: string; components?: Componente[] }
export type FormaConfirmar = { idioma: string; conNombre: boolean; orden: ('si' | 'no')[] }

const variables = (t = '') => new Set(t.match(/\{\{\s*[\w]+\s*\}\}/g)?.map((x) => x.replace(/\s/g, '')) ?? []).size

/**
 * Cómo mandar la plantilla según lo que aprobó Meta: su idioma, si nombra a la persona y en qué orden van los botones.
 * null si no está aprobada o no tiene la forma esperada (un «sí» y un «no», a lo sumo una variable): no se manda nada.
 */
export function formaDe(plantillas: PlantillaMeta[], nombre: string): FormaConfirmar | null {
  const candidatas = plantillas.filter((t) => t.name === nombre && t.status === 'APPROVED' && /^es(_|$)/.test(t.language))
  const t = candidatas.find((x) => x.language === 'es_AR') ?? candidatas[0]
  if (!t) return null
  const de = (tipo: string) => t.components?.find((c) => c.type === tipo)
  if (de('HEADER')?.format && de('HEADER')!.format !== 'TEXT') return null
  if (variables(de('HEADER')?.text) > 0 || variables(de('BODY')?.text) > 1) return null
  const botones = de('BUTTONS')?.buttons ?? []
  if (botones.length !== 2 || botones.some((b) => b.type && b.type !== 'QUICK_REPLY')) return null
  const orden = botones.map((b) => (/^\s*s[ií](?!\p{L})/iu.test(b.text ?? '') ? 'si' as const : /^\s*no(?!\p{L})/iu.test(b.text ?? '') ? 'no' as const : null))
  if (!orden.includes('si') || !orden.includes('no')) return null
  return { idioma: t.language, conNombre: variables(de('BODY')?.text) === 1, orden: orden as ('si' | 'no')[] }
}

export function payloadConfirmar(to: string, plantilla: string, f: FormaConfirmar, id: string, nombre: string): Record<string, unknown> {
  return {
    messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'template',
    template: {
      name: plantilla, language: { code: f.idioma },
      components: [
        ...(f.conNombre ? [{ type: 'body', parameters: [{ type: 'text', text: nombre || 'vos' }] }] : []),
        ...f.orden.map((que, i) => ({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload: payloadBoton(que, id) }] })),
      ],
    },
  }
}

export type EstadoPedido = 'esperando' | 'tocado' | 'listo' | 'rechazado' | 'vencido'
/** Lo que ve la pantalla que espera. */
export function estadoPedido(p: { usada: boolean; no: boolean; si: boolean; claveVencida: boolean; vencido: boolean }): EstadoPedido {
  if (p.usada) return 'listo'
  if (p.no) return 'rechazado'
  if (p.si) return p.claveVencida ? 'vencido' : 'tocado'
  return p.vencido ? 'vencido' : 'esperando'
}

/** Lo que contesta el bot al toque. */
export type Respuesta = { tipo: 'link'; url: string } | { tipo: 'no' } | { tipo: 'vencido' } | { tipo: 'usado'; app: string } | { tipo: 'ajeno' }
export function mensajeDelToque(r: Respuesta): Mensaje {
  switch (r.tipo) {
    case 'link':
      // El título del botón admite 20 letras: éste las usa todas.
      return {
        texto: `Gracias. Ahora elegí tu contraseña: con ella y este número entrás a Troppero.\n\nEl botón vale ${VALE_MINUTOS} minutos y es sólo para vos. No se lo reenvíes a nadie.`,
        enlace: { titulo: 'Elegir mi contraseña', url: r.url },
      }
    case 'no':
      return { texto: 'Listo, no hicimos nada: nadie entró a ninguna cuenta con tu número.\n\nSi eras vos y tocaste sin querer, pedilo de nuevo en una hora.' }
    case 'usado':
      return { texto: 'Eso ya lo confirmaste. Entrá con tu celular y tu contraseña.', enlace: { titulo: 'Abrir Troppero', url: r.app } }
    case 'vencido':
    case 'ajeno':
      return { texto: 'Ese pedido ya venció. Volvé a Troppero y pedilo de nuevo.' }
  }
}

export async function sha256(s: string): Promise<string> {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
}
/** 32 bytes al azar en hexadecimal. */
export const tokenNuevo = () => [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join('')
export const esToken = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s)
