// «¿Cuánto llovió esta semana?» armado por el servidor, sin modelo (Lau, 17/12: la respuesta del modelo empezaba por «No
// tenés lluvias cargadas» y sacaba los números de una respuesta vieja). Lo principal es el clima de la zona; el pronóstico
// le sigue (lluvia-pronostico-primero); lo cargado es «tu pluviómetro», en una línea al final. Módulo puro.
import { mmTexto, sumarDias } from './texto.ts'

export type LluviaCampo = {
  campo: string
  /** mm de los 7 días cerrados antes de hoy. */
  semana: number
  /** Hoy y los 6 días que siguen, pronosticados (hoy: lo que va y lo que se espera). */
  proximos: number[]
}
export type LluviaCargada = { campo: string; fecha: string; mm: number }

const DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const diaDe = (f: string, hoy: string) => f === hoy ? 'hoy' : f === sumarDias(hoy, 1) ? 'mañana' : `el ${DIA[new Date(f + 'T12:00:00Z').getUTCDay()]} ${Number(f.slice(8, 10))}`
const mm = (n: number) => `${mmTexto(Math.round(n))} mm`

/** Si los campos dan parecido, un solo número; si no, el rango y cada campo. */
export function textoLluvia(filas: LluviaCampo[], cargadas: LluviaCargada[], hoy: string): string {
  const bloques: string[] = []
  if (filas.length) {
    const vals = filas.map((f) => f.semana), min = Math.min(...vals), max = Math.max(...vals)
    const parecido = max - min <= 5
    if (max < 1) bloques.push('☀️ *No llovió* en la zona en los últimos 7 días.')
    else if (parecido) bloques.push(`🌧️ Llovieron *${mm(vals.reduce((a, x) => a + x, 0) / vals.length)}* en la zona en los últimos 7 días.`)
    else {
      bloques.push(`🌧️ Llovieron *entre ${mmTexto(Math.round(min))} y ${mm(max)}* en la zona en los últimos 7 días.`)
      const orden = [...filas].sort((a, b) => b.semana - a.semana)
      const vis = orden.length <= 6 ? orden : orden.slice(0, 5)
      bloques.push([...vis.map((f) => `• ${f.campo}: ${mm(f.semana)}`), ...(orden.length > vis.length ? [`• Y ${orden.length - vis.length} campos más, con menos.`] : [])].join('\n'))
    }
    // Pronóstico: el promedio de los campos, día por día.
    const dias = filas[0].proximos.map((_, i) => filas.reduce((a, f) => a + (f.proximos[i] ?? 0), 0) / filas.length)
    const total = dias.reduce((a, x) => a + x, 0)
    if (total < 1) bloques.push('Para los próximos 7 días no se espera lluvia.')
    else {
      const pico = dias.indexOf(Math.max(...dias)), cuando = diaDe(sumarDias(hoy, pico), hoy)
      bloques.push(`Para los próximos 7 días se esperan *${mm(total)}*${dias[pico] >= 5 && dias[pico] >= total * 0.4 ? `, la mayor parte ${cuando}` : ''}.`)
    }
  }
  if (cargadas.length) {
    const porCampo = new Map<string, LluviaCargada[]>()
    for (const c of cargadas) porCampo.set(c.campo, [...(porCampo.get(c.campo) ?? []), c])
    const partes = [...porCampo].map(([campo, xs]) => `${mm(xs.reduce((a, x) => a + x.mm, 0))} en ${campo}`)
    bloques.push(`Tu pluviómetro: ${partes.length === 1 ? partes[0] : partes.slice(0, -1).join(', ') + ' y ' + partes.at(-1)}.`)
  }
  return bloques.join('\n\n')
}
