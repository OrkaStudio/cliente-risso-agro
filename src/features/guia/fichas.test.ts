import { describe, expect, it } from 'vitest'
import { FICHAS, fichasDelCelular } from './fichas'
import { responderLocal } from './conversacion'

// MOV-02 (auditoría del 7/12): en el celular el asistente mandaba a «+ Nuevo animal» y
// «Cargar animales», que en el celular no existen.
describe('las fichas en el celular', () => {
  const celu = fichasDelCelular(FICHAS)

  it('no llevan botón: los botones son de pantallas de la compu', () => {
    expect(celu.every((f) => f.accion === undefined)).toBe(true)
  })

  it('usan la respuesta del celular cuando la hay', () => {
    for (const f of FICHAS) {
      const c = celu.find((x) => x.id === f.id)!
      expect(c.respuesta).toBe(f.celular ?? f.respuesta)
    }
  })

  it('no nombran botones que el celular no tiene', () => {
    const deLaCompu = ['+ Nuevo animal', 'Cargar animales', '+ Cargar', 'Ubicar en un potrero', 'Abrir el formulario', 'Desde tu celular, en Manga']
    for (const f of celu) for (const b of deLaCompu) expect(f.respuesta, f.id).not.toContain(b)
  })

  it('«¿Cómo cargo animales?» en el celular ofrece WhatsApp, sin botón', () => {
    const r = responderLocal('¿Cómo cargo animales?', celu)
    expect(r.texto).toMatch(/WhatsApp/)
    expect(r.accion).toBeUndefined()
  })

  it('en la compu sigue con su botón, a «Entraron»', () => {
    const r = responderLocal('¿Cómo cargo animales?', FICHAS)
    expect(r.texto).toContain('«Entraron»')
    expect(r.accion).toMatchObject({ ruta: '/hacienda', ancla: 'hacienda-entraron' })
  })
})
