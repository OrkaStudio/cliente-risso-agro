import { describe, expect, it } from 'vitest'
import { SECCIONES, accesoDeNiveles, mandaPorWhatsapp, nivelDe, primeraRuta, puedeCargar, puedeVer, resumenNiveles, seccionDeRuta, veePlata, type Niveles } from './secciones'
import type { Membresia } from './use-empresa'

const m = (rol: string, niveles: Niveles | null): Membresia => ({ empresa_id: 'e', rol, niveles, empresa: null })

describe('qué ve y qué carga cada uno (permisos, 13/11)', () => {
  it('el dueño ve y carga todo', () => {
    expect(puedeVer(m('dueno', null), 'plata')).toBe(true)
    expect(puedeCargar(m('dueno', null), 'hacienda')).toBe(true)
    expect(veePlata(m('dueno', null))).toBe(true)
  })
  it('cada nivel: no ve, mira, mira y manda, manda', () => {
    const p = m('peon', { hacienda: 'carga', campos: 've', plata: 'solo_manda' })
    // Los invitados cargan sólo por WhatsApp (Lau, 15/12): en la app miran, aunque manden.
    expect(puedeVer(p, 'hacienda')).toBe(true)
    expect(puedeCargar(p, 'hacienda')).toBe(false)
    expect(mandaPorWhatsapp(p, 'hacienda')).toBe(true)
    expect(mandaPorWhatsapp(p, 'campos')).toBe(false)
    expect(puedeVer(p, 'campos')).toBe(true)
    expect(puedeCargar(p, 'campos')).toBe(false)
    // «Solo manda» carga por WhatsApp: en la app no ve ni carga.
    expect(puedeVer(p, 'plata')).toBe(false)
    expect(puedeCargar(p, 'plata')).toBe(false)
    expect(nivelDe(p, 'plata')).toBe('solo_manda')
  })
  it('la Agenda va con la Plata', () => {
    expect(puedeVer(m('contador', { plata: 've' }), 'agenda')).toBe(true)
    expect(puedeVer(m('peon', { plata: 'no' }), 'agenda')).toBe(false)
  })
  it('el dueño carga desde la app', () => {
    expect(puedeCargar({ empresa_id: 'e', rol: 'dueno', empresa: null, niveles: null } as never, 'plata')).toBe(true)
  })
  it('una sección sin nivel elegido es «no ve»', () => {
    expect(puedeVer(m('vet', { hacienda: 'carga' }), 'campos')).toBe(false)
  })
  it('una membresía vieja sin niveles no esconde nada (la base igual niega lo que no corresponde)', () => {
    expect(puedeVer({ empresa_id: 'e', rol: 'peon', empresa: null }, 'campos')).toBe(true)
  })
  it('el Inicio lo tienen todos, así que es la primera sección de cualquiera', () => {
    expect(puedeVer(m('vet', { hacienda: 've' }), 'inicio')).toBe(true)
    expect(primeraRuta(m('vet', { hacienda: 've' }))).toBe('/')
  })
  it('lo que va a poder hacer, en una frase', () => {
    expect(resumenNiveles({ hacienda: 'carga', campos: 've', plata: 'no' })).toBe('Mira la Hacienda y los Campos. Te manda por WhatsApp la Hacienda.')
    expect(resumenNiveles({ hacienda: 'no', campos: 'solo_manda', plata: 'solo_manda' })).toBe('Te manda por WhatsApp los Campos y la Plata y la Agenda.')
    expect(resumenNiveles({ hacienda: 'no' })).toBe('Todavía no ve ni manda nada.')
  })
  it('cada ruta es de su sección; Configuración no es de ninguna', () => {
    expect(seccionDeRuta('/')).toBe('inicio')
    expect(seccionDeRuta('/analitica/movimientos')).toBe('plata')
    expect(seccionDeRuta('/hacienda/123')).toBe('hacienda')
    expect(seccionDeRuta('/campo/plata')).toBe('plata')
    expect(seccionDeRuta('/configuracion')).toBeNull()
    expect(seccionDeRuta('/campo/manga')).toBeNull()
  })
})

describe('accesoDeNiveles (un solo ingreso, 25/11): igual que public.acceso_de_niveles', () => {
  const N = ['no', 've', 'carga', 'solo_manda'] as const
  it('recorre las 64 combinaciones: app si mira o anota algo; si no, WhatsApp', () => {
    let app = 0
    let wa = 0
    for (const hacienda of N) for (const campos of N) for (const plata of N) {
      const r = accesoDeNiveles({ hacienda, campos, plata })
      const esperado = [hacienda, campos, plata].some((v) => v === 've' || v === 'carga') ? 'app' : 'whatsapp'
      expect(r).toBe(esperado)
      if (r === 'app') app++
      else wa++
    }
    expect([app, wa]).toEqual([56, 8])
  })
  it('el dueño (sin niveles) usa la app', () => {
    expect(accesoDeNiveles(null)).toBe('app')
  })
})

describe('el Plan, «Qué incluye» (auditoría del 7/12, MOV-08)', () => {
  it('la Agenda dice dónde está en el celular, que no tiene Agenda propia', () => {
    const agenda = SECCIONES.find((s) => s.id === 'agenda')!
    expect(agenda.queVe).toContain('Los pagos y cobros que vencen')
    expect(agenda.queVe).toBe('Los pagos y cobros que vencen.')
  })
})
