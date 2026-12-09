// Tareas y recordatorios del asistente (09/12): «recordale a Juan vacunar el 7B el jueves», «el lunes revisar el
// eléctrico del 3D». Módulo puro (sin Deno): lo usan la herramienta del asistente y los tests de vitest.
// El servidor resuelve la fecha y la persona; el modelo sólo pasa lo que se dijo.

import { esFecha, norm, sumarDias } from './texto.ts'
import { diaConSemana } from './fechas-elegir.ts'

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
const CORTOS: Record<string, number> = { dom: 0, lun: 1, mar: 2, mie: 3, jue: 4, vie: 5, sab: 6 }

/**
 * Para cuándo es la tarea, en AAAA-MM-DD, desde `hoy`. Acepta la fecha ya armada, «hoy», «mañana», «pasado mañana»,
 * el día de la semana («el jueves»: el próximo; si hoy es jueves, el de la semana que viene), «en 3 días»,
 * «la semana que viene» y dd/mm (si ya pasó este año, el que viene). null si no se entiende.
 */
export function resolverVencimiento(dicho: string | null | undefined, hoy: string): string | null {
  if (!dicho) return null
  const crudo = dicho.trim()
  if (esFecha(crudo)) return crudo
  const t = norm(crudo).replace(/[.,;!¡?¿]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(para|antes del?|hasta el|el|este|esta|la|lo)\s+/, '').replace(/^(el|este|esta|la)\s+/, '')
    .replace(/\s+(que viene|proximo|proxima)$/, '').replace(/^(proximo|proxima)\s+/, '').trim()
  if (t === 'hoy') return hoy
  if (t === 'manana') return sumarDias(hoy, 1)
  if (t === 'pasado manana' || t === 'pasado') return sumarDias(hoy, 2)
  if (t === 'semana' || t === 'en una semana' || t === 'semana que viene') return sumarDias(hoy, 7)
  const enDias = t.match(/^en (\d{1,3}) dias?$/)
  if (enDias) return sumarDias(hoy, Number(enDias[1]))
  const dia = DIAS.indexOf(t) >= 0 ? DIAS.indexOf(t) : CORTOS[t] ?? -1
  if (dia >= 0) {
    const hoyDia = new Date(hoy + 'T12:00:00Z').getUTCDay()
    return sumarDias(hoy, (dia - hoyDia + 7) % 7 || 7)
  }
  const dm = t.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?$/)
  if (dm) {
    const anio = dm[3] ? (dm[3].length === 2 ? 2000 + Number(dm[3]) : Number(dm[3])) : Number(hoy.slice(0, 4))
    const f = `${anio}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`
    if (!esFecha(f)) return null
    if (!dm[3] && f < hoy) {
      const siguiente = `${anio + 1}${f.slice(4)}`
      return esFecha(siguiente) ? siguiente : null
    }
    return f
  }
  return null
}

export type Miembro = { id: string; nombre: string }
export type OpcionResponsable = Miembro & { propio: boolean }
export type Responsable =
  | { ok: Miembro & { propio: boolean } }
  | { opciones: OpcionResponsable[]; motivo: 'falta' | 'ambiguo' | 'no_encontrado' }

const PROPIO = /^(yo|mi|me|a mi|para mi|mi mismo|yo mismo|yo misma|el que escribe|la que escribe)$/

/**
 * Para quién es la tarea, entre la gente de la cuenta. «yo», «para mí» = quien escribe. Un nombre o el nombre de pila
 * vale si hay uno solo; con varios, o ninguno, devuelve las opciones para preguntar (nunca elige por su cuenta).
 */
export function resolverResponsable(dicho: string | null | undefined, miembros: Miembro[], yo: string): Responsable {
  const opciones = (lista: Miembro[]) => lista.map((m) => ({ ...m, propio: m.id === yo }))
    .sort((a, b) => Number(b.propio) - Number(a.propio))
  const uno = (m: Miembro) => ({ ok: { ...m, propio: m.id === yo } })
  if (!dicho || !dicho.trim()) return { opciones: opciones(miembros), motivo: 'falta' }
  const porId = miembros.find((m) => m.id === dicho.trim())
  if (porId) return uno(porId)
  const t = norm(dicho).replace(/[.,;!¡?¿]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(para|a|al)\s+/, '').trim()
  if (PROPIO.test(t)) {
    const propio = miembros.find((m) => m.id === yo)
    return propio ? uno(propio) : { opciones: opciones(miembros), motivo: 'no_encontrado' }
  }
  const exactos = miembros.filter((m) => norm(m.nombre) === t)
  if (exactos.length === 1) return uno(exactos[0])
  if (exactos.length > 1) return { opciones: opciones(exactos), motivo: 'ambiguo' }
  const palabras = t.split(' ').filter(Boolean)
  const partes = (m: Miembro) => norm(m.nombre).split(' ').filter(Boolean)
  const todas = miembros.filter((m) => palabras.every((p) => partes(m).includes(p)))
  if (todas.length === 1) return uno(todas[0])
  if (todas.length > 1) return { opciones: opciones(todas), motivo: 'ambiguo' }
  // «Fran» por Francisco: el comienzo de una palabra, de al menos 3 letras.
  const comienzo = miembros.filter((m) => palabras.every((p) => p.length >= 3 && partes(m).some((x) => x.startsWith(p))))
  if (comienzo.length === 1) return uno(comienzo[0])
  if (comienzo.length > 1) return { opciones: opciones(comienzo), motivo: 'ambiguo' }
  return { opciones: opciones(miembros), motivo: 'no_encontrado' }
}

/** La descripción en una línea para la tarjeta: sin el separador de la tarjeta, con mayúscula y corta. */
export function textoTarea(descripcion: string): string {
  const t = descripcion.replace(/\s*·\s*/g, ', ').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '')
  const corto = [...t].length > 90 ? [...t].slice(0, 89).join('') + '…' : t
  return corto.charAt(0).toUpperCase() + corto.slice(1)
}

/**
 * «Tarea · Vacunar la recría · para Juan · vence Jue 11/12 · 7B de La Porteña». Lo que falta no se nombra: lo pregunta
 * el servidor debajo de la tarjeta. `hecha`: «Tarea hecha · …» (cerrarla).
 */
export function resumenTarea(t: { descripcion: string; para?: string | null; vence?: string | null; lugar?: string | null; hecha?: boolean }): string {
  return [t.hecha ? 'Tarea hecha' : 'Tarea', textoTarea(t.descripcion), t.para ? `para ${t.para}` : '',
    t.vence ? `vence ${diaConSemana(t.vence)}` : '', t.lugar ?? ''].filter(Boolean).join(' · ')
}

/** Las partes de la tarjeta de una tarea: qué (con para quién y cuándo vence) y dónde. */
export function partesTarea(resumen: string): { que: string; donde: string; cuando: string } | null {
  const s = resumen.split(' · ')
  if (!/^Tarea( hecha)?$/.test(s[0]) || s.length < 2) return null
  const que = [s[0], s[1], ...s.slice(2).filter((x) => /^(para|vence) /.test(x))].join(' · ')
  return { que, donde: s.slice(2).find((x) => !/^(para|vence) /.test(x)) ?? '', cuando: '' }
}
