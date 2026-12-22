import { describe, expect, it } from 'vitest'
import { armarRespuesta, controlDiseno } from './diseno-respuesta'
import { esPedidoDeLluvia, formatoWhatsApp } from './respuesta-whatsapp'

const todo = (t: string) => controlDiseno(formatoWhatsApp(armarRespuesta(t)))

describe('capa 1: el servidor arma las piezas del modelo', () => {
  it('dato con emoji del tipo, lo que hay que atender, el detalle, el cierre y las opciones', () => {
    const t = todo('# hacienda: Tenés *207 vacunos* en 5 campos.\n- La Porteña: 141\n- Toimil: 34\n! En el 2D de Los Pampas murió un toro el 04/12.\n¿Querés ver alguno?\n[[La Porteña|Toimil]]')
    expect(t.texto).toBe('🐄 Tenés *207 vacunos* en 5 campos.\n\n⚠️ En el 2D de Los Pampas murió un toro el 04/12.\n\n• La Porteña: 141\n• Toimil: 34\n\n¿Querés ver alguno?\n\n[[La Porteña|Toimil]]')
    expect(t.correcciones).toEqual([])
  })
  it('sin negrita, la pone en el primer número con su unidad', () => {
    expect(armarRespuesta('# plata: Este mes entraron $3.250.000.')).toBe('💵 Este mes entraron *$3.250.000*.')
    expect(armarRespuesta('# lluvia: Llovieron 45 mm en la zona.')).toBe('🌧️ Llovieron *45 mm* en la zona.')
  })
  it('un solo detalle va como renglón, sin viñeta; un tipo desconocido no lleva emoji', () => {
    expect(armarRespuesta('# otro: Todo en orden.\n- La última recorrida fue el 04/12.')).toBe('Todo en orden.\n\n- La última recorrida fue el 04/12.'.replace('- ', ''))
  })
  it('sin marcas, el texto queda como vino', () => {
    expect(armarRespuesta('Dale, no pasa nada.')).toBe('Dale, no pasa nada.')
  })
})

describe('capa 2: control antes de mandar', () => {
  it('ronda 9: ni <br> ni referencias internas', () => {
    expect(controlDiseno('Falta pagar la vacuna (pago:19).<br>Vence el 27/12.')).toEqual({ texto: 'Falta pagar la vacuna.\nVence el 27/12.', correcciones: ['saltos', 'codigos'] })
    expect(controlDiseno('• pago:3: Gasoil, $80.000').texto).toBe('• Gasoil, $80.000')
    expect(controlDiseno('El pago: 80 mil.').texto).toBe('El pago: 80 mil.')
  })
  it('el caso del 17/12: empezaba por lo que falta y pegaba las cargas sin terminar', () => {
    const r = controlDiseno('No hay novedades cargadas para hoy.\n\nEn la zona llovieron *45 mm* esta semana.\n\nSí quedan *3 cargas de venta sin terminar* (La Porteña).')
    expect(r.texto).toBe('En la zona llovieron *45 mm* esta semana.\n\nNo hay novedades cargadas para hoy.')
    expect(r.correcciones).toEqual(['pendientes_mezclados', 'empieza_por_lo_que_falta'])
  })
  it('la pregunta del final sigue al final', () => {
    expect(controlDiseno('No tenés lluvias cargadas.\n\nLa zona: *45 mm*.\n\nTambién está el pronóstico.\n\n¿Querés cargarla?').texto)
      .toBe('La zona: *45 mm*.\n\nTambién está el pronóstico.\n\nNo tenés lluvias cargadas.\n\n¿Querés cargarla?')
  })
  it('plata como en la app, nunca «$ ?», sin puntos medios', () => {
    const r = controlDiseno('• $ 20.000.000 a cobrar · La Porteña\n• $ ? a cobrar · La Porteña')
    expect(r.texto).toBe('• $20.000.000 a cobrar, La Porteña\n• sin monto a cobrar, La Porteña')
    expect(r.correcciones).toEqual(['plata', 'monto_faltante', 'separadores'])
  })
  it('como mucho 2 emojis', () => {
    expect(controlDiseno('🌧️ Llovió.\n\n🐄 Hacienda.\n\n⚡ Eléctrico.\n💧 Agua.').texto).toBe('🌧️ Llovió.\n\n🐄 Hacienda.\n\nEléctrico.\nAgua.')
  })
  it('una respuesta corta que sólo dice lo que no hay queda igual', () => {
    expect(controlDiseno('No hay tareas abiertas.').texto).toBe('No hay tareas abiertas.')
  })
})

describe('lluvia de la semana', () => {
  it('qué preguntas van al atajo', () => {
    for (const s of ['¿cuánto llovió esta semana?', 'cuanto llovio', 'llovió?', 'va a llover?', 'buen día, cuánto llovió en la zona?', 'lluvia'])
      expect(esPedidoDeLluvia(s), s).toBe(true)
    for (const s of ['llovió en La Porteña?', 'cuánto llovió ayer', 'llovieron 12 mm en Toimil', 'cargar la lluvia'])
      expect(esPedidoDeLluvia(s), s).toBe(false)
  })
})
