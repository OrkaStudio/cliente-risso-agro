import { describe, expect, it } from 'vitest'
import { conVistaPrevia, loQuePuede, textoInvitacion } from './invitacion-textos'

describe('la invitación en palabras (05/12)', () => {
  it('lo que puede hacer, sin jerga y con lo que sólo avisa al final', () => {
    expect(loQuePuede({ plata: 'solo_manda', campos: 've', hacienda: 've' }).map((x) => [x.texto, x.aclara ?? null])).toEqual([
      ['Ver la hacienda', null],
      ['Ver los campos y el mapa', null],
      ['Mandar gastos por WhatsApp', 'La plata de la cuenta no la ves'],
    ])
    expect(loQuePuede({ hacienda: 'no', campos: 'carga' }).map((x) => x.texto)).toEqual(['Ver los campos y mandar lo nuevo por WhatsApp'])
  })
  it('el mensaje: nombre de pila, campo en negrita y el link una sola vez', () => {
    const t = textoInvitacion({ nombre: 'Susana Bartalomey', empresa: 'Orka Pruebas', link: 'https://app.troppero.com/invitacion/abc' })
    expect(t).toBe('Hola Susana 👋 Te sumé a *Orka Pruebas* en Troppero. Tocá el link para entrar con tu celular, sin contraseña.\n\nhttps://app.troppero.com/invitacion/abc')
    expect(t.match(/https:/g)).toHaveLength(1)
  })
  it('la vista previa de esta invitación reemplaza la genérica, escapando el texto', () => {
    const pagina = '<title>Troppero</title>\n<meta property="og:title" content="Troppero · Tu campo, donde estés" />\n<meta property="og:description" content="Genérica" />\n<meta property="og:url" content="https://app.troppero.com" />'
    const r = conVistaPrevia(pagina, { invita: 'Lautaro', empresa: 'Orka <Pruebas>' }, 'https://app.troppero.com/invitacion/abc')
    expect(r).toContain('<meta property="og:title" content="Lautaro te sumó a Orka &lt;Pruebas&gt;" />')
    expect(r).toContain('<title>Lautaro te sumó a Orka &lt;Pruebas&gt;</title>')
    expect(r).toContain('content="Entrá con tu celular, sin contraseña."')
    expect(r).toContain('content="https://app.troppero.com/invitacion/abc"')
    expect(conVistaPrevia(pagina, null, 'x')).toBe(pagina)
  })
})
