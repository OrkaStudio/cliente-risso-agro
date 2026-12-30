import { describe, expect, it } from 'vitest'
import { avisoSlack, sinDetalle } from './aviso-slack'

describe('aviso de una falla en Slack', () => {
  it('dice qué pasó y qué mensaje mirar, y le suena al canal', () => {
    const t = avisoSlack({ hora: '20:55', motivo: 'la respuesta falló (interno)', mensajeId: 'abc-1' })
    expect(t).toContain('<!channel>')
    expect(t).toContain('20:55')
    expect(t).toContain('La respuesta falló (interno)')
    expect(t).toContain('`abc-1`')
  })
  it('sin número de mensaje no deja un renglón vacío', () => {
    expect(avisoSlack({ hora: '20:55', motivo: 'algo' })).not.toMatch(/Mensaje|undefined/)
  })
  it('el detalle técnico no viaja: puede citar lo que escribió el productor', () => {
    expect(sinDetalle('la respuesta falló (Unexpected token «vendí 20 vacas a Juan» in JSON)')).toBe('la respuesta falló')
    expect(sinDetalle('no se pudo procesar un mensaje (duplicate key (caravana)=(48) already exists)')).toBe('no se pudo procesar un mensaje')
    expect(sinDetalle('no se pudo procesar un mensaje (cortado (a la mitad')).toBe('no se pudo procesar un mensaje')
  })
  it('conserva los códigos propios del bot, que no citan nada', () => {
    expect(sinDetalle('la respuesta falló (respuesta_invalida)')).toBe('la respuesta falló (respuesta_invalida)')
    expect(sinDetalle('mensaje abc-1 quedó en revisión (El vínculo cambió)')).toBe('mensaje abc-1 quedó en revisión')
    expect(sinDetalle('una respuesta está tardando más de 25 segundos')).toBe('una respuesta está tardando más de 25 segundos')
  })
  it('un motivo raro no puede armar menciones ni links', () => {
    expect(avisoSlack({ hora: '1', motivo: 'x <!here> <https://malo|acá> & y' })).toContain('X &lt;!here&gt; &lt;https://malo|acá&gt; &amp; y')
  })
})
