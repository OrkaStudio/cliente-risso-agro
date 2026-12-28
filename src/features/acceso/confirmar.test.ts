import { describe, expect, it, vi } from 'vitest'
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
import { resultadoDePedir } from './confirmar'

describe('lo que contesta el servidor al pedir el WhatsApp', () => {
  it('se traduce a lo que muestra la pantalla', () => {
    expect(resultadoDePedir({ estado: 'enviado', id: 'x', boton: 'Activar mi cuenta' })).toEqual({ ok: true, id: 'x', boton: 'Activar mi cuenta' })
    expect(resultadoDePedir('sin-senal')).toEqual({ ok: false, error: { tipo: 'sin-senal' } })
    expect(resultadoDePedir({ estado: 'sin-cuenta' })).toEqual({ ok: false, error: { tipo: 'sin-cuenta' } })
    expect(resultadoDePedir({ estado: 'ya-tiene-cuenta' })).toEqual({ ok: false, error: { tipo: 'ya-tiene-cuenta' } })
    expect(resultadoDePedir({ estado: 'esperar', segundos: 20 })).toEqual({ ok: false, error: { tipo: 'esperar', segundos: 20 } })
    for (const r of [null, { estado: 'sin-canal' }, { estado: 'no-salio' }, { estado: 'limite' }, { estado: 'invitacion-no-sirve' }]) expect(resultadoDePedir(r)).toMatchObject({ ok: false, error: { tipo: 'otro' } })
  })
})
