import { describe, expect, it } from 'vitest'
import { esAgradecimiento, esConfirmacionDeGuardar, esPedidoDeAyuda, esPedidoDeResumen, esSaludo, formatoWhatsApp, opcionesComoBotones, OPCIONES_INICIO, respuestaAyuda, respuestaSaludo, sinSegun } from './respuesta-whatsapp.ts'
import { hectareasDe, textoHa } from './mapa.ts'

// Casos tomados de la prueba desde el teléfono del 30/11 (TASK-077).
describe('formatoWhatsApp', () => {
  it('la negrita de Markdown pasa a la de WhatsApp (B1: «*8 vacas*» se veía con asteriscos)', () => {
    expect(formatoWhatsApp('En el 11B hay **8 vacas**.')).toBe('En el 11B hay *8 vacas*.')
  })
  it('las viñetas quedan como «•» y separadas del párrafo (B5: «todo muy junto»)', () => {
    const t = formatoWhatsApp('Tenés **186 cabezas** en total:\n- **La Porteña:** 138\n- **Toimil:** 32\nEn Don Gilberto no hay.')
    expect(t).toBe('Tenés *186 cabezas* en total:\n\n• *La Porteña:* 138\n• *Toimil:* 32\n\nEn Don Gilberto no hay.')
  })
  it('un título pasa a negrita y nunca quedan más de una línea en blanco', () => {
    expect(formatoWhatsApp('## Resumen\n\n\n\nTodo bien')).toBe('*Resumen*\n\nTodo bien')
  })
  it('no toca una negrita ya bien escrita ni números con asterisco', () => {
    expect(formatoWhatsApp('Hay *15* cabezas')).toBe('Hay *15* cabezas')
  })
})

describe('opcionesComoBotones', () => {
  it('las opciones del final pasan a botones y salen del texto', () => {
    const r = opcionesComoBotones('Quedaron 3 avisos sin guardar. ¿Los vemos ahora?\n[[Sí, verlos|Más tarde]]')
    expect(r.texto).toBe('Quedaron 3 avisos sin guardar. ¿Los vemos ahora?')
    expect(r.botones).toEqual([{ id: 'waop|Sí, verlos', titulo: 'Sí, verlos' }, { id: 'waop|Más tarde', titulo: 'Más tarde' }])
  })
  it('hasta 3 opciones, botones de hasta 20 letras; con 4, una lista con todas (ronda 3, C3)', () => {
    const tres = opcionesComoBotones('¿Cuál?\n[[1A de Don Gilberto|1B de La Porteña|1C de Toimil]]')
    expect(tres.botones).toHaveLength(3)
    expect(tres.botones!.every(b => [...b.titulo].length <= 20)).toBe(true)
    expect(tres.botones![1].id).toBe('waop|1B de La Porteña')
    const cuatro = opcionesComoBotones('¿Cuál?\n[[1A de Don Gilberto|1B de La Porteña|1C de Toimil|1D de Los Pampas]]')
    expect(cuatro.botones).toBeUndefined()
    expect(cuatro.lista!.filas).toHaveLength(4)
    expect(cuatro.lista!.filas.every(f => [...f.titulo].length <= 24)).toBe(true)
  })
  it('sin opciones, el texto queda igual', () => {
    expect(opcionesComoBotones('Hay 186 cabezas.')).toEqual({ texto: 'Hay 186 cabezas.' })
  })
})

describe('respuestas al instante', () => {
  it('reconoce saludos solos', () => {
    for (const s of ['Hola', 'hola!', 'Buen día', 'buenas tardes troppero', 'Holaa']) expect(esSaludo(s), s).toBe(true)
  })
  it('un saludo con pedido va al asistente (A2: «buen día, cómo viene todo?» quiere el resumen)', () => {
    for (const s of ['buen día, cómo viene todo?', 'hola, llovieron 20 mm', 'hola cuántas vacas hay']) expect(esSaludo(s), s).toBe(false)
  })
  it('reconoce el pedido de ayuda (A3)', () => {
    for (const s of ['qué podés hacer?', 'Que podes hacer', 'ayuda', 'para qué servís?']) expect(esPedidoDeAyuda(s), s).toBe(true)
    expect(esPedidoDeAyuda('qué podés hacer con la factura que te mandé?')).toBe(false)
  })
  it('las opciones de inicio entran en un botón de WhatsApp', () => {
    expect(OPCIONES_INICIO.every(b => [...b.titulo].length <= 20)).toBe(true)
  })
})

describe('ronda 2 (30/11)', () => {
  it('reconoce el pedido de resumen, con o sin saludo (A2, opción «Cómo viene el campo»)', () => {
    for (const s of ['¿Cómo viene el campo?', 'buen día, cómo viene todo?', 'cómo está el campo', 'Hola, cómo vienen los campos?']) expect(esPedidoDeResumen(s), s).toBe(true)
    for (const s of ['que hay de nuevo hoy', '¿Qué hay de nuevo?', 'alguna novedad?', 'novedades', 'qué pasó hoy', 'buen día, qué novedades hay?', 'cómo está todo']) expect(esPedidoDeResumen(s), s).toBe(true)
    for (const s of ['cómo viene el 7B?', 'cómo está la vaca 48', 'cuántas cabezas hay', 'qué hay en el 9B', 'qué pasó con la vaca 48', 'hay novedades del 3D?']) expect(esPedidoDeResumen(s), s).toBe(false)
  })
  it('saca el «Según lo cargado,» del comienzo y no toca el resto', () => {
    expect(sinSegun('Según lo cargado, hoy no hay novedades.')).toBe('Hoy no hay novedades.')
    expect(sinSegun('Según Hacienda tenés 186 cabezas.')).toBe('Según Hacienda tenés 186 cabezas.'.replace(/^Según Hacienda /, 'Según Hacienda '))
    expect(sinSegun('Según Hacienda: tenés 186 cabezas.')).toBe('Tenés 186 cabezas.')
    expect(sinSegun('Tenés 186 cabezas.')).toBe('Tenés 186 cabezas.')
  })
})

describe('ronda 3 (30/11)', () => {
  it('saluda con 👋 y la ayuda son 3 ejemplos con un potrero de la cuenta (A1, A3)', () => {
    expect(respuestaSaludo('Lautaro Risso')).toBe('¡Hola, Lautaro! 👋 ¿En qué te doy una mano hoy?')
    const t = respuestaAyuda([{ nombre: 'La Porteña', potreros: [{ nombre: '1B' }, { nombre: '2B' }, { nombre: '3B' }] }])
    expect(t.split('\n').length).toBeLessThanOrEqual(5)
    expect(t).toContain('3B')
    expect(respuestaAyuda([])).toContain('¿Cuántos animales tengo?')
  })
  it('más de 3 opciones salen como lista; hasta 3, botones (C3)', () => {
    expect(opcionesComoBotones('¿Cuál?\n[[1A|1B|1C|1D]]').lista?.filas.map(f => f.titulo)).toEqual(['1A', '1B', '1C', '1D'])
    expect(opcionesComoBotones('¿Cuál?\n[[1A|1B]]').botones?.length).toBe(2)
  })
  it('un gracias se reconoce; un sí, ok o dale no (pueden ser una respuesta)', () => {
    for (const s of ['gracias', 'Muchas gracias!', 'gracias genio', 'joya', '👍', '🙏🏼']) expect(esAgradecimiento(s), s).toBe(true)
    for (const s of ['sí', 'ok', 'dale', 'gracias, y cuántas hay en el 9B?']) expect(esAgradecimiento(s), s).toBe(false)
  })
  it('reconoce guardar por escrito sólo cuando es eso (E3)', () => {
    for (const s of ['si', 'Sí', 'dale', 'confirmá todas', 'guardalas', 'guardá todo', 'sí, guardalas', 'confirmalas por favor']) expect(esConfirmacionDeGuardar(s), s).toBe(true)
    for (const s of ['no', 'si, pero eran 18', 'guardá la lluvia de ayer', 'deshacé lo último']) expect(esConfirmacionDeGuardar(s), s).toBe(false)
  })
  it('las hectáreas: sólo la cargada, como la app (ronda 4, B2)', () => {
    expect(hectareasDe({ hectareas: 12 })).toBe(12)
    expect(hectareasDe({ hectareas: null })).toBeNull()
    expect(textoHa(453)).toBe('453 ha')
    expect(textoHa(2.5)).toBe('2,5 ha')
  })
  it('negrita anidada y opciones largas (ronda 4, G3)', () => {
    expect(formatoWhatsApp('*Ya hay *35 mm* cargados (30/11)*, listo.')).toBe('*Ya hay 35 mm cargados (30/11)*, listo.')
    expect(formatoWhatsApp('*a* y *b*')).toBe('*a* y *b*')
    expect(opcionesComoBotones('¿Qué hago?\n[[Sumar 10 mm (45 total)|No cargar]]').lista?.filas[0].titulo).toBe('Sumar 10 mm (45 total)')
  })
})

describe('nunca arranca con «No puedo» (ronda 7, V3)', () => {
  it('saca el arranque y deja lo que sí sirve', () => {
    expect(sinSegun('No puedo cargar gastos desde tu cuenta: eso lo carga el dueño. Podés avisarle vos.')).toBe('Eso lo carga el dueño. Podés avisarle vos.')
    expect(sinSegun('Tenés 186 cabezas.')).toBe('Tenés 186 cabezas.')
  })
})
