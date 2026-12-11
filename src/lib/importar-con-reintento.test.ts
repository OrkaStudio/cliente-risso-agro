import { describe, expect, it, vi } from 'vitest'
import { esErrorDeCarga, importarConReintento } from './importar-con-reintento'

describe('importarConReintento', () => {
  it('devuelve el módulo si sale a la primera', async () => {
    const importar = vi.fn().mockResolvedValue({ default: 'editor' })
    await expect(importarConReintento(importar, [0, 0])).resolves.toEqual({ default: 'editor' })
    expect(importar).toHaveBeenCalledTimes(1)
  })

  it('reintenta cuando el pedido se corta y después anda', async () => {
    const importar = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
      .mockResolvedValue({ default: 'editor' })
    await expect(importarConReintento(importar, [0, 0])).resolves.toEqual({ default: 'editor' })
    expect(importar).toHaveBeenCalledTimes(2)
  })

  it('se rinde después de los reintentos y deja pasar el error', async () => {
    const error = new TypeError('Failed to fetch dynamically imported module')
    const importar = vi.fn().mockRejectedValue(error)
    await expect(importarConReintento(importar, [0, 0])).rejects.toBe(error)
    expect(importar).toHaveBeenCalledTimes(3)
  })
})

describe('esErrorDeCarga', () => {
  it('reconoce los errores de bajar un pedazo en Chrome, Safari y Firefox', () => {
    expect(esErrorDeCarga(new TypeError('Failed to fetch dynamically imported module: https://x/assets/editor-campo-abc.js'))).toBe(true)
    expect(esErrorDeCarga(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(esErrorDeCarga(new TypeError('error loading dynamically imported module'))).toBe(true)
  })

  it('no confunde un error del mapa con uno de carga', () => {
    expect(esErrorDeCarga(new Error("Cannot read properties of undefined (reading 'lat')"))).toBe(false)
  })
})
