import { describe, expect, it } from 'vitest'
import { FICHAS, fichasDelCelular, ofreceWhatsapp } from './fichas'
import { hrefWhatsapp } from './bot-whatsapp'
import { responderLocal } from './conversacion'

// MOV-02 (auditoría del 7/12): en el celular el asistente mandaba a «+ Nuevo animal» y
// «Cargar animales», que en el celular no existen.
describe('las fichas en el celular', () => {
  const celu = fichasDelCelular(FICHAS)

  it('no llevan botones de la compu: sólo el de WhatsApp', () => {
    for (const f of celu) if (f.accion) expect(hrefWhatsapp(f.accion.ruta), f.id).not.toBeNull()
  })

  it('usan la respuesta del celular cuando la hay (o la de WhatsApp)', () => {
    for (const f of FICHAS) {
      const c = celu.find((x) => x.id === f.id)!
      expect(c.respuesta).toBe(f.whatsapp ? f.whatsapp.respuesta : (f.celular ?? f.respuesta))
    }
  })

  it('no nombran botones que el celular no tiene', () => {
    const deLaCompu = ['+ Nuevo animal', 'Cargar animales', '+ Cargar', 'Ubicar en un potrero', 'Abrir el formulario', 'Desde tu celular, en Manga']
    for (const f of celu) for (const b of deLaCompu) expect(f.respuesta, f.id).not.toContain(b)
  })

  it('«¿Cómo cargo animales?» en el celular ofrece WhatsApp, con el botón que lo abre', () => {
    const r = responderLocal('¿Cómo cargo animales?', celu)
    expect(r.texto).toMatch(/WhatsApp/)
    expect(r.texto).toContain('«Entraron»')
    expect(r.accion).toEqual({ texto: 'Mandarlo por WhatsApp', ruta: 'whatsapp:Entraron ', ancla: null })
  })

  it('en la compu sigue con su botón, a «Entraron»', () => {
    const r = responderLocal('¿Cómo cargo animales?', FICHAS)
    expect(r.texto).toContain('«Entraron»')
    expect(r.accion).toMatchObject({ ruta: '/hacienda', ancla: 'hacienda-entraron' })
  })
})

// TRO-8 (Fran, 11/12): en el celular, lo que el bot de WhatsApp ya resuelve se ofrece por WhatsApp,
// además de la compu. Sólo lo que el bot carga de verdad (wa-webhook en main a58bba4).
describe('la vía de WhatsApp en el celular', () => {
  const id = (fs: ReturnType<typeof fichasDelCelular>, x: string) => fs.find((f) => f.id === x)!
  const todo = fichasDelCelular(FICHAS)

  it('se ofrece para lo que el bot carga: altas, salidas, mover, vacunas, recorrida, lluvia, plata y tareas', () => {
    const conWhatsapp = FICHAS.filter((f) => f.whatsapp).map((f) => f.id).sort()
    expect(conWhatsapp).toEqual(['cargar-animales', 'cargar-plata', 'lluvia', 'manga', 'mover-tropa', 'recorrida', 'salieron', 'tareas', 'vacunar'])
  })

  it('cada una dice qué mandar, con un ejemplo, y el botón abre el WhatsApp de Troppero con el mensaje empezado', () => {
    for (const f of FICHAS.filter((x) => x.whatsapp)) {
      const c = id(todo, f.id)
      expect(c.respuesta, f.id).toMatch(/WhatsApp/)
      expect(c.respuesta, f.id).toMatch(/«[^»]+»/)
      expect(c.accion?.label, f.id).toBe('Mandarlo por WhatsApp')
      expect(hrefWhatsapp(c.accion!.ruta), f.id).toBe(`https://wa.me/5492244472369?text=${encodeURIComponent(f.whatsapp!.empieza)}`)
    }
  })

  it('lo que también se hace en la compu lo sigue diciendo', () => {
    for (const x of ['cargar-animales', 'salieron', 'vacunar', 'mover-tropa', 'manga']) expect(id(todo, x).respuesta, x).toMatch(/compu/)
  })

  it('«Murieron 2 terneros en el 3B»: las salidas por WhatsApp', () => {
    const r = responderLocal('¿Cómo anoto los que murieron o se vendieron?', todo)
    expect(r.texto).toContain('«Murieron 2 terneros en el 3B»')
    expect(r.texto).toContain('«Salieron»')
    expect(r.accion?.ruta).toBe('whatsapp:Murieron ')
  })

  it('«¿cómo anoto la lluvia?» escrito a mano contesta la ficha, no los números', () => {
    const r = responderLocal('como anoto la lluvia', todo)
    expect(r.texto).toContain('«Llovieron 25 mm»')
    expect(r.persona).toBeUndefined()
    // Una pregunta por los números sigue yendo a WhatsApp con sus datos.
    expect(responderLocal('¿cuánto llovió este mes?', todo).persona).toBe(true)
  })

  it('sin el asistente nuevo del bot: sólo lo del bot anterior (recorrida, lluvia, gastos)', () => {
    const viejo = fichasDelCelular(FICHAS, { manda: () => true, asistenteNuevo: false })
    for (const x of ['cargar-animales', 'salieron', 'vacunar', 'mover-tropa', 'manga', 'tareas']) {
      expect(id(viejo, x).accion, x).toBeUndefined()
      expect(id(viejo, x).respuesta, x).toBe(FICHAS.find((f) => f.id === x)!.celular)
    }
    for (const x of ['recorrida', 'lluvia', 'cargar-plata']) expect(id(viejo, x).accion?.ruta, x).toMatch(/^whatsapp:/)
    // Gastos sí, cobros no: el bot anterior no anota ingresos.
    expect(id(viejo, 'cargar-plata').respuesta).not.toMatch(/Cobré/)
    expect(id(todo, 'cargar-plata').respuesta).toMatch(/Cobré/)
  })

  it('a quien no puede mandar cargas de esa sección no se lo ofrece', () => {
    const soloPlata = { manda: (s: string) => s === 'plata', asistenteNuevo: true }
    expect(ofreceWhatsapp(FICHAS.find((f) => f.id === 'cargar-animales')!, soloPlata)).toBe(false)
    const fs = fichasDelCelular(FICHAS, soloPlata)
    expect(id(fs, 'cargar-animales').accion).toBeUndefined()
    expect(id(fs, 'cargar-animales').respuesta).not.toMatch(/WhatsApp/)
    expect(id(fs, 'recorrida').respuesta).not.toMatch(/mandale a Troppero/)
    expect(id(fs, 'cargar-plata').accion?.ruta).toBe('whatsapp:Pagué ')
  })
})
