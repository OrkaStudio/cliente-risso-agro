import { Droplets, HeartPulse, ListChecks, Sprout, StickyNote, Wheat, Zap } from 'lucide-react'
import { categoriaNombre } from '@/features/hacienda/labels'
import type { Database } from '@/lib/supabase/types'
import { faltantesDelConteo, urgenciaDeNovedad } from '../../../supabase/functions/_shared/wa/senales'

// Qué avisos salen de la última recorrida de un potrero. Puro: `para-atender-api` trae los datos.

/* Las novedades son notas de diario y caducan antes que el resto. */
const NOVEDAD_VIGENTE_DIAS = 14

/* Urgencia EXPLÍCITA por señal: el número ORDENA, el nivel PINTA. Más chico se
 * atiende antes. Es una tabla de criterios de campo —editable como los umbrales
 * de arriba—, no un puntaje calculado: el productor tiene que poder leer por qué
 * una fila está arriba de otra. La escala son horas → días → semanas.
 *
 * 1-2  se resuelve HOY (los animales están en riesgo ahora)
 * 3-5  esta semana
 * 6-9  seguimiento */
const URGENCIA = {
  sinAgua: 1, // animales sin agua: horas, no días
  electrico: 1, // se salen del potrero (ruta, campo del vecino)
  faltan: 2, // el conteo no cierra: pueden faltar animales
  sinPasto: 3, // sin comida: hay que mover o suplementar
  aguaBaja: 4,
  pastoJusto: 5,
  tratamiento: 5,
  cultivoMal: 6, // el cultivo se juega en semanas, no en horas
  cultivoRegular: 7,
  novedad: 9, // nota de diario, no pendiente
} as const

/* Un potrero sin animales no genera urgencias de hacienda: una aguada seca ahí
 * hay que arreglarla ANTES de mandar animales, pero no es "andá ahora". Las
 * señales que dependen del rodeo se corren detrás de todo lo que sí lo tiene. */
const PENALIDAD_SIN_ANIMALES = 10

/* El NIVEL (el color y la etiqueta del chip) se DERIVA de la urgencia, no se
 * asigna a mano: si se asignan por separado se contradicen —una fila "Atender"
 * termina debajo de una "Prevenir" y el panel deja de leerse. Una sola fuente
 * de verdad: la tabla de arriba. */
export const HASTA_ATENDER = 3 // 1-3: hoy o mañana
const HASTA_PREVENIR = 7 // 4-7: esta semana
export const nivelDe = (u: number): Nivel =>
  u <= HASTA_ATENDER ? 'atender' : u <= HASTA_PREVENIR ? 'prevenir' : 'nota'

export type Nivel = 'atender' | 'prevenir' | 'nota'

/** Una señal suelta de la última recorrida de un potrero. */
export type TipoSenal = Database['public']['Enums']['tipo_senal']

export type Aviso = {
  key: string
  /** Cuál de las siete señales es. Es lo que se marca como resuelta. */
  tipo: TipoSenal
  nivel: Nivel
  urgencia: number
  icon: typeof Droplets
  /** Qué pasa, en consecuencia y no en etiqueta: "Sin agua", no "Aguada: seca". */
  titulo: string
  /** Texto de apoyo (la novedad anotada, el detalle del conteo). */
  detalle?: string
  /** Depende de que haya animales en el potrero. */
  deRodeo?: boolean
  /** Días desde que el productor la marcó "sigue igual" (fue, miró, continúa). */
  revisadoHace?: number
}

/** Lo que hace falta de una observación para saber qué avisar. */
export type ObservacionVigente = Pick<
  Database['public']['Tables']['observacion_potrero']['Row'],
  'agua' | 'pasto' | 'electrico' | 'cultivo' | 'en_tratamiento' | 'conteo' | 'conteo_de' | 'conteo_categoria' | 'novedad'
>

const LARGO_TITULO = 48
const corto = (t: string) => {
  const m = t.charAt(0).toLocaleUpperCase('es') + t.slice(1)
  return m.length <= LARGO_TITULO ? m : `${m.slice(0, LARGO_TITULO - 1).replace(/\s+\S*$/, '')}…`
}

/** Los avisos de un potrero, el más urgente primero. `marca`: lo que se declaró sobre cada señal de esta observación. */
export function avisosDeObservacion(
  o: ObservacionVigente,
  { cabezas, hace, clave, marca: marcaDe }: { cabezas: number; hace: number; clave: string; marca: (tipo: TipoSenal) => { estado: string; hace: number } | undefined },
): Aviso[] {
  const avisos: Aviso[] = []
  const add = (a: Omit<Aviso, 'key' | 'nivel' | 'revisadoHace'> & { k: string }) => {
    const marca = marcaDe(a.tipo)
    // Resuelta contra ESTA observación: el aviso no existe más (hasta que una
    // recorrida nueva lo vuelva a ver).
    if (marca?.estado === 'resuelto') return
    avisos.push({
      ...a,
      key: `${clave}-${a.k}`,
      nivel: nivelDe(a.urgencia),
      revisadoHace: marca?.estado === 'sigue' ? marca.hace : undefined,
    })
  }

  if (o.agua === 'seca')
    add({ k: 'agua', tipo: 'agua', urgencia: URGENCIA.sinAgua, icon: Droplets, titulo: 'Sin agua', deRodeo: true })
  else if (o.agua === 'baja')
    add({ k: 'agua', tipo: 'agua', urgencia: URGENCIA.aguaBaja, icon: Droplets, titulo: 'Aguada bajando', deRodeo: true })

  if (o.pasto === 'pelado')
    add({ k: 'pasto', tipo: 'pasto', urgencia: URGENCIA.sinPasto, icon: Sprout, titulo: 'Sin pasto', deRodeo: true })
  else if (o.pasto === 'escaso')
    add({ k: 'pasto', tipo: 'pasto', urgencia: URGENCIA.pastoJusto, icon: Sprout, titulo: 'Pasto justo', deRodeo: true })

  if (o.electrico === 'cortado')
    add({ k: 'elec', tipo: 'electrico', urgencia: URGENCIA.electrico, icon: Zap, titulo: 'Eléctrico cortado' })

  if (o.cultivo === 'mal')
    add({ k: 'cult', tipo: 'cultivo', urgencia: URGENCIA.cultivoMal, icon: Wheat, titulo: 'Cultivo en problemas' })
  else if (o.cultivo === 'regular')
    add({ k: 'cult', tipo: 'cultivo', urgencia: URGENCIA.cultivoRegular, icon: Wheat, titulo: 'Cultivo regular' })

  if (o.en_tratamiento)
    add({ k: 'trat', tipo: 'tratamiento', urgencia: URGENCIA.tratamiento, icon: HeartPulse, titulo: 'Animales en tratamiento', deRodeo: true })

  const falta = faltantesDelConteo({ ...o, cabezas, hace })
  if (falta)
    add({
      k: 'conteo',
      tipo: 'conteo',
      urgencia: URGENCIA.faltan,
      icon: ListChecks,
      // El productor no necesita hacer la resta: le importa cuántos no aparecieron.
      titulo: `Faltan ${falta.faltan}`,
      detalle: `contó ${o.conteo} de ${falta.de}${o.conteo_categoria ? ` ${categoriaNombre(o.conteo_categoria, falta.de).toLocaleLowerCase('es')}` : ''}`,
      deRodeo: true,
    })

  // Lo que alguien escribió. Si es grave se dice con sus palabras: «Novedad» no le sirve a nadie (30/12).
  const escrito = o.novedad?.trim()
  if (escrito && hace <= NOVEDAD_VIGENTE_DIAS) {
    const n = urgenciaDeNovedad(escrito, o)
    add({
      k: 'nov',
      tipo: 'novedad',
      urgencia: n.urgencia,
      icon: StickyNote,
      titulo: n.urgencia < URGENCIA.novedad ? corto(n.texto) : 'Novedad',
      detalle: escrito,
      // Un molino roto espera si no hay hacienda. Un animal caído, no: alguien lo vio ahí.
      deRodeo: n.urgencia < URGENCIA.novedad && !n.deAnimales,
    })
  }

  // Sin animales, lo que depende del rodeo deja de ser "andá ahora".
  if (cabezas === 0)
    for (const a of avisos)
      if (a.deRodeo) {
        a.urgencia += PENALIDAD_SIN_ANIMALES
        if (a.nivel === 'atender') a.nivel = 'prevenir'
      }

  avisos.sort((a, b) => a.urgencia - b.urgencia)
  return avisos
}
