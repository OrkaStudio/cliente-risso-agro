import { describe, expect, it } from 'vitest'
import { deQueTipo, OPCIONES_SIN_MODELO, respuestaDeFalla } from './respuesta-falla.ts'
import { esPedidoDeLluvia, esPedidoDeResumen } from './respuesta-whatsapp.ts'
import { controlDiseno } from './diseno-respuesta.ts'

// TRO-123 (Lau, 17/12): «Probá de nuevo en un rato» «deja al usuario sin ayuda». Caso real: 17/12, 09:35 y 09:42,
// Orka Pruebas, con la clave del modelo caída.
describe('respuestaDeFalla', () => {
  it('con el modelo caído: dice qué no hizo, que el equipo sabe y ofrece lo que anda sin el modelo', () => {
    const r = respuestaDeFalla({ de: 'mensaje', motivo: 'modelo', equipoAvisado: true, veCampos: true })
    expect(r.texto).toBe('Me llegó tu mensaje, pero ahora no lo pude entender, así que no anoté nada. Ya le avisé al equipo de Troppero.'
      + '\n\nSi era para anotar algo, mandámelo de nuevo más tarde o cargalo en la app. Mientras tanto, esto te lo contesto igual 👇')
    expect(r.botones).toEqual(OPCIONES_SIN_MODELO)
  })
  it('nunca «Probá de nuevo en un rato» ni «No hice cambios en los datos del campo»', () => {
    for (const de of ['mensaje', 'audio', 'foto', 'archivo'] as const) {
      for (const motivo of ['modelo', 'interno', 'audio_ilegible'] as const) {
        const t = respuestaDeFalla({ de, motivo, veCampos: true }).texto
        expect(t).not.toMatch(/prob[aá] de nuevo en un rato|no hice cambios en los datos/i)
      }
    }
  })
  it('cada botón cae en un atajo del servidor, sin el modelo, y entra en un botón de WhatsApp', () => {
    const [campo, lluvia, mapa] = OPCIONES_SIN_MODELO.map((b) => b.id.slice('waop|'.length))
    expect(esPedidoDeResumen(campo)).toBe(true)
    expect(esPedidoDeLluvia(lluvia)).toBe(true)
    expect(mapa).toBe('Mandame el mapa') // el mismo texto exacto que atiende el asistente sin el modelo
    for (const b of OPCIONES_SIN_MODELO) expect([...b.titulo].length).toBeLessThanOrEqual(20)
  })
  it('avisa lo que se conserva: la carga sin terminar y el audio', () => {
    const r = respuestaDeFalla({ de: 'audio', motivo: 'modelo', originalArchivado: true, borradorPendiente: true, veCampos: true })
    expect(r.texto).toContain('Me llegó el audio, pero ahora no lo pude entender, así que no anoté nada. El audio quedó guardado. Tu carga sin terminar sigue como estaba.')
    expect(respuestaDeFalla({ de: 'audio', motivo: 'modelo', originalArchivado: false }).texto).toContain('El audio queda para guardar apenas se pueda.')
  })
  it('sin alerta al equipo no dice que avisó', () => {
    expect(respuestaDeFalla({ de: 'mensaje', motivo: 'interno', veCampos: true }).texto).not.toContain('equipo')
  })
  it('con cargas ya preparadas no pone botones: la tarjeta que sigue trae los suyos', () => {
    const r = respuestaDeFalla({ de: 'mensaje', motivo: 'modelo', propuestasPreparadas: true, veCampos: true })
    expect(r.botones).toBeUndefined()
    expect(r.texto).toContain('Lo que alcancé a preparar está abajo para que lo revises.')
  })
  it('quien no ve los campos no recibe atajos que no puede usar: se le dice dónde cargarlo', () => {
    const r = respuestaDeFalla({ de: 'foto', motivo: 'modelo', veCampos: false })
    expect(r.botones).toBeUndefined()
    expect(r.texto).toBe('Me llegó la foto, pero ahora no la pude leer, así que no anoté nada.\n\nSi era para anotar algo, mandame la foto de nuevo más tarde o cargalo en la app.')
  })
  it('un audio que no se entiende: qué hacer para que salga, sin atajos', () => {
    const r = respuestaDeFalla({ de: 'audio', motivo: 'audio_ilegible', originalArchivado: true })
    expect(r.texto).toBe('Me llegó el audio, pero no se entiende lo que dice, así que no anoté nada. El audio quedó guardado.'
      + '\n\nMandámelo de nuevo desde un lugar con menos ruido, o escribime lo mismo en un mensaje corto.')
    expect(r.botones).toBeUndefined()
  })
  it('con el resumen semanal activo, lo nombra', () => {
    expect(respuestaDeFalla({ de: 'mensaje', motivo: 'modelo', veCampos: true, semanal: true }).texto).toContain('(también el «resumen semanal»)')
  })
  it('pasa el control de diseño sin correcciones', () => {
    for (const de of ['mensaje', 'audio', 'foto', 'archivo'] as const) {
      const t = respuestaDeFalla({ de, motivo: 'modelo', equipoAvisado: true, borradorPendiente: true, veCampos: true, semanal: true }).texto
      expect(controlDiseno(t).correcciones).toEqual([])
      expect(t.length).toBeLessThanOrEqual(1024) // cuerpo de un mensaje con botones
    }
  })
  it('el tipo de WhatsApp se traduce a lo que mandó', () => {
    expect(['text', 'audio', 'image', 'document', 'video'].map(deQueTipo)).toEqual(['mensaje', 'audio', 'foto', 'archivo', 'mensaje'])
  })
})
