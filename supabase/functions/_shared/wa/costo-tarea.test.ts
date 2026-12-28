// Lau, 28/12: una sola pregunta al terminar una tarea, y las respuestas a medias cubiertas.
import { describe, expect, it } from 'vitest'
import { botonDudoso, categoriaDeTarea, esperaDe, esTareaDePagar, leerPasoCosto, montoDudoso, pasoEscrito, PEDIDO_COSTO, pedidoFalta, PREGUNTA_COSTO, preguntaIgual } from './costo-tarea'
import { opcionesComoBotones } from './respuesta-whatsapp'

const ID = '11111111-1111-4111-8111-111111111111'
describe('lo que costó una tarea', () => {
  it('sí y no escritos valen como el botón', () => {
    expect(['sí', 'Dale!', 'no', 'No me acuerdo'].map((t) => pasoEscrito(t))).toEqual(['costo', 'costo', 'sinprecio', 'sinprecio'])
    for (const t of ['no costó nada', 'nada', 'gratis', 'no tuvo costo']) expect(pasoEscrito(t), t).toBe('nocosto')
    for (const t of ['45 mil, la hizo Juan', 'no, la hizo Juan', 'qué tengo que pagar', '45000', 'sí, 45 mil']) expect(pasoEscrito(t), t).toBeNull()
  })
  it('un número suelto se pregunta; con su unidad, no', () => {
    for (const [t, m] of [['350', 350], ['salió 350', 350000], ['$350 a Juan', 350]] as const) expect(montoDudoso(t, m), t).toEqual([350000, 350])
    for (const [t, m] of [['350 mil', 350000], ['350 pesos', 350], ['45 lucas', 45000], ['350.000', 350000], ['45000', 45000], ['el 12/12 pagué 80000', 80000], ['trescientos', 300]] as const) expect(montoDudoso(t, m), t).toBeNull()
    expect([...botonDudoso(999000)].length).toBeLessThanOrEqual(20)
  })
  it('la categoría sale de la tarea; sin pista, labores', () => {
    const cats = ['Medicamentos / veterinario', 'Combustible', 'Maquinaria / labores', 'Infraestructura / eléctrico'].map((nombre, i) => ({ id: String(i), nombre }))
    expect(['Visita del vete', 'Vacunar la recría', 'Arreglar el alambrado', 'Fumigar', 'Comprar gasoil'].map((t) => categoriaDeTarea(t, cats)))
      .toEqual(['Medicamentos / veterinario', 'Medicamentos / veterinario', 'Infraestructura / eléctrico', 'Maquinaria / labores', 'Combustible'])
    expect(categoriaDeTarea('Fumigar', [])).toBeNull()
  })
  it('lo que falta va en una sola pregunta, y «no» lo pide', () => {
    expect(preguntaIgual(['fecha', 'quien'])).toBe('¿La guardo con fecha de hoy y sin el nombre de quien la hizo?')
    expect(preguntaIgual(['pago', 'quien', 'fecha'])).toBe('¿La guardo para pagar, con fecha de hoy y sin el nombre de quien la hizo?')
    expect(preguntaIgual(['precio', 'quien'])).toBe('¿La guardo sin precio ni el nombre de quien la hizo?'); expect(preguntaIgual(['fecha'])).toBe('¿La guardo con fecha de hoy?')
    expect(pedidoFalta(['fecha', 'quien', 'precio'])).toBe('Dale, pasame lo que falta: cuánto salió, quién la hizo y cuándo fue.')
    expect([esperaDe(preguntaIgual(['precio', 'fecha'])), esperaDe(pedidoFalta(['quien']))]).toEqual(['igual', 'falta'])
  })
  it('botones y preguntas', () => {
    expect(leerPasoCosto(`watarea|sinprecio|${ID}`)).toEqual({ paso: 'sinprecio', id: ID }); expect(leerPasoCosto(`watarea|hecha|${ID}`)).toBeNull(); expect(leerPasoCosto('watarea|costo|x')).toBeNull()
    expect([esperaDe(`x\n${PREGUNTA_COSTO}`), esperaDe(PEDIDO_COSTO), esperaDe('Hola')]).toEqual(['costo', 'pedido', null])
    expect([esTareaDePagar('Pagar Alquiler Toimil'), esTareaDePagar('Fumigar')]).toEqual([true, false])
  })
  it('dos opciones largas quedan a la vista como botones', () => {
    const r = opcionesComoBotones('¿Qué hacemos?\n[[Cargar el alquiler de Toimil|Anotar un pago del alquiler]]')
    expect(r.lista).toBeUndefined(); expect(r.botones).toHaveLength(2); for (const b of r.botones!) expect([...b.titulo].length).toBeLessThanOrEqual(20)
  })
})
