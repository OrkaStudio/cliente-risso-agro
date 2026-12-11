import { afterEach, describe, expect, it } from 'vitest'
import { hoyEnArgentina } from './api'
import { leerTiempoGuardado } from './hooks'

const u = { lat: -35.123456, lon: -60.5 }
const clave = 'troppero:tiempo:-35.123,-60.500'
const t = { ahora: { temp: 20 }, dias: [], pasado: [] }
const guardar = (v: unknown) => {
  const m = new Map<string, string>([[clave, JSON.stringify(v)]])
  ;(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, x: string) => void m.set(k, x) }
}

describe('el clima guardado en el equipo (INI-04)', () => {
  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage
  })
  it('sirve si es de hoy y de las últimas 3 horas', () => {
    const ahora = Date.now()
    guardar({ hoy: hoyEnArgentina(new Date(ahora)), en: ahora - 60 * 60_000, t })
    expect(leerTiempoGuardado(u, ahora)?.t).toEqual(t)
  })
  it('no sirve si es viejo, de otro día o está roto', () => {
    const ahora = Date.now()
    guardar({ hoy: hoyEnArgentina(new Date(ahora)), en: ahora - 4 * 60 * 60_000, t })
    expect(leerTiempoGuardado(u, ahora)).toBeUndefined()
    guardar({ hoy: '2000-01-01', en: ahora, t })
    expect(leerTiempoGuardado(u, ahora)).toBeUndefined()
    guardar('nada')
    expect(leerTiempoGuardado(u, ahora)).toBeUndefined()
  })
  it('sin ubicación o sin almacenamiento, nada', () => {
    expect(leerTiempoGuardado(u)).toBeUndefined()
    expect(leerTiempoGuardado(null)).toBeUndefined()
  })
})
