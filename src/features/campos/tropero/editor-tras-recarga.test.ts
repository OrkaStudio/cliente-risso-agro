import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { editorParaReabrir } from './editor-tras-recarga'

const AHORA = 1_800_000_000_000

function almacen() {
  const datos = new Map<string, string>()
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  }
}

beforeEach(() => vi.stubGlobal('sessionStorage', almacen()))
afterEach(() => vi.unstubAllGlobals())

const anotar = (campoId: string, ts: number) => sessionStorage.setItem('troppero:editor-abierto', JSON.stringify({ campoId, ts }))
const recargo = (ts: number) => sessionStorage.setItem('troppero:recarga-por-pedazo', String(ts))

describe('editorParaReabrir', () => {
  it('después de la recarga automática, devuelve el campo que se estaba abriendo', () => {
    anotar('campo-1', AHORA - 5_000)
    recargo(AHORA - 3_000)
    expect(editorParaReabrir(AHORA)).toBe('campo-1')
  })

  it('se lee una sola vez', () => {
    anotar('campo-1', AHORA - 5_000)
    recargo(AHORA - 3_000)
    editorParaReabrir(AHORA)
    expect(editorParaReabrir(AHORA)).toBeNull()
  })

  it('una recarga a mano no reabre el editor (sigue en «Todos tus campos»)', () => {
    anotar('campo-1', AHORA - 5_000)
    expect(editorParaReabrir(AHORA)).toBeNull()
  })

  it('no reabre lo anotado hace mucho', () => {
    anotar('campo-1', AHORA - 10 * 60_000)
    recargo(AHORA - 3_000)
    expect(editorParaReabrir(AHORA)).toBeNull()
  })

  it('sin nada anotado o con basura, no reabre', () => {
    recargo(AHORA - 3_000)
    expect(editorParaReabrir(AHORA)).toBeNull()
    sessionStorage.setItem('troppero:editor-abierto', '{roto')
    expect(editorParaReabrir(AHORA)).toBeNull()
  })
})
