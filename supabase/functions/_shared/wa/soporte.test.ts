import { describe, expect, it } from 'vitest'
import { mensajeSoporte, pideSoporte, TEXTOS_SOPORTE } from './soporte'

describe('hablar con soporte', () => {
  it('abre el chat con lo que había escrito', () => {
    const m = mensajeSoporte('+54 9 11 0000-0000', TEXTOS_SOPORTE.falla, '¿cuántas  vacas\ntengo?')
    expect(m.enlace!.titulo.length).toBeLessThanOrEqual(20)
    const url = new URL(m.enlace!.url)
    expect(url.origin + url.pathname).toBe('https://wa.me/5491100000000')
    expect(url.searchParams.get('text')).toBe('Hola, le escribí al bot de Troppero «¿cuántas vacas tengo?» y necesito ayuda.')
  })
  it('un mensaje larguísimo se corta sin partir un emoji', () => {
    const t = new URL(mensajeSoporte('5491100000000', 'x', '🐄'.repeat(500)).enlace!.url).searchParams.get('text')!
    expect(t).toContain(`${'🐄'.repeat(199)}…»`)
  })
  it('sin número cargado no pone un botón que no abre', () => {
    const m = mensajeSoporte(undefined, TEXTOS_SOPORTE.falla)
    expect(m.enlace).toBeUndefined()
    expect(m.texto).toContain('francisco@troppero.com')
  })
  it('entiende cómo se pide, y no se confunde con una carga', () => {
    for (const s of ['soporte', 'Soporte!', 'quiero hablar con soporte', 'Hablar con una persona', 'necesito hablar con alguien del equipo', 'Quiero hablar con un humano, por favor'])
      expect(pideSoporte(s), s).toBe(true)
    for (const s of ['persona', 'una persona arregló el molino', 'necesito 10 vacas', 'gasté 5 mil en soporte de alambre', 'hola', ''])
      expect(pideSoporte(s), s).toBe(false)
  })
})
