// Lo que contesta el bot cuando algo falla (TRO-123). Lau, 17/12: «Probá de nuevo en un rato» «no puede responder eso,
// deja al usuario sin ayuda, no tiene sentido». La respuesta dice qué no se pudo hacer, qué quedó guardado y qué se
// puede hacer ya mismo sin el modelo: «Cómo viene el campo», «Cuánto llovió» y «Ver un mapa» los arma el servidor.
// Módulo puro: lo usan la Edge Function y vitest.
import type { Boton, Mensaje } from './tipos.ts'

/** Qué mandó la persona. */
export type FallaDe = 'mensaje' | 'audio' | 'foto' | 'archivo'

/**
 * Por qué falló:
 * - `modelo`: el modelo no contesta (caído, sin crédito, sin clave) o no armó una respuesta usable.
 * - `interno`: otro error del servidor.
 * - `audio_ilegible`: el audio llegó, pero no se pudo pasar a texto.
 */
export type MotivoFalla = 'modelo' | 'interno' | 'audio_ilegible'

/** Lo que el servidor contesta sin el modelo: cada botón vuelve como si la persona lo hubiera escrito. */
export const OPCIONES_SIN_MODELO: Boton[] = [
  { id: 'waop|¿Cómo viene el campo?', titulo: 'Cómo viene el campo' },
  { id: 'waop|¿Cuánto llovió esta semana?', titulo: 'Cuánto llovió' },
  { id: 'waop|Mandame el mapa', titulo: 'Ver un mapa' },
]

export function deQueTipo(tipo: string): FallaDe {
  return tipo === 'audio' ? 'audio' : tipo === 'image' ? 'foto' : tipo === 'document' ? 'archivo' : 'mensaje'
}

const LLEGO: Record<FallaDe, string> = {
  mensaje: 'Me llegó tu mensaje, pero ahora no lo pude entender',
  audio: 'Me llegó el audio, pero ahora no lo pude entender',
  foto: 'Me llegó la foto, pero ahora no la pude leer',
  archivo: 'Me llegó el archivo, pero ahora no lo pude leer',
}

export function respuestaDeFalla(d: {
  de: FallaDe
  motivo: MotivoFalla
  /** Sólo para audios: true si el original quedó archivado, false si todavía no. */
  originalArchivado?: boolean
  /** Había una carga sin terminar de antes y sigue como estaba. */
  borradorPendiente?: boolean
  /** El asistente alcanzó a preparar cargas: van en la tarjeta que sigue, para revisar. */
  propuestasPreparadas?: boolean
  /** Se mandó (o ya estaba mandada) la alerta al equipo. */
  equipoAvisado?: boolean
  /** Ve los campos: puede usar el resumen, la lluvia y el mapa sin el modelo. */
  veCampos?: boolean
  /** El resumen semanal está activo en este piloto. */
  semanal?: boolean
}): Mensaje {
  const primera = d.motivo === 'audio_ilegible'
    ? 'Me llegó el audio, pero no se entiende lo que dice, así que no anoté nada.'
    : `${LLEGO[d.de]}, así que no anoté nada.`
  const guardado = [
    d.de === 'audio' && d.originalArchivado !== undefined
      ? d.originalArchivado ? 'El audio quedó guardado.' : 'El audio queda para guardar apenas se pueda.' : '',
    d.borradorPendiente ? 'Tu carga sin terminar sigue como estaba.' : '',
    d.propuestasPreparadas ? 'Lo que alcancé a preparar está abajo para que lo revises.' : '',
    d.equipoAvisado ? 'Ya le avisé al equipo de Troppero.' : '',
  ].filter(Boolean)
  const bloques = [[primera, ...guardado].join(' ')]
  if (d.motivo === 'audio_ilegible') {
    bloques.push('Mandámelo de nuevo desde un lugar con menos ruido, o escribime lo mismo en un mensaje corto.')
    return { texto: bloques.join('\n\n') }
  }
  const anotar = d.de === 'mensaje' || d.de === 'audio'
    ? 'Si era para anotar algo, mandámelo de nuevo más tarde o cargalo en la app.'
    : `Si era para anotar algo, mandame ${d.de === 'foto' ? 'la foto' : 'el archivo'} de nuevo más tarde o cargalo en la app.`
  if (d.propuestasPreparadas || !d.veCampos) {
    bloques.push(anotar)
    return { texto: bloques.join('\n\n') }
  }
  bloques.push(`${anotar} Mientras tanto, esto te lo contesto igual${d.semanal ? ' (también el «resumen semanal»)' : ''} 👇`)
  return { texto: bloques.join('\n\n'), botones: OPCIONES_SIN_MODELO }
}
