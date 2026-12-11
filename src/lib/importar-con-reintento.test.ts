import { describe, expect, it, vi } from 'vitest'
import { esErrorDeCarga, importarConReintento, recargoHacePoco, urlDelError } from './importar-con-reintento'

const PEDAZO = 'https://app.troppero.com/assets/editor-campo-abc123.js'
const fallaChrome = () => new TypeError(`Failed to fetch dynamically imported module: ${PEDAZO}`)
const sinEsperas = { esperasMs: [0, 0] }

describe('importarConReintento', () => {
  it('devuelve el módulo si sale a la primera', async () => {
    const importar = vi.fn().mockResolvedValue({ default: 'editor' })
    const importarUrl = vi.fn()
    await expect(importarConReintento(importar, { ...sinEsperas, importarUrl })).resolves.toEqual({ default: 'editor' })
    expect(importar).toHaveBeenCalledTimes(1)
    expect(importarUrl).not.toHaveBeenCalled()
  })

  it('reintenta con una dirección nueva, porque el navegador guarda el fallo de la vieja', async () => {
    const importar = vi.fn().mockRejectedValue(fallaChrome())
    const importarUrl = vi.fn().mockResolvedValue({ default: 'editor' })
    await expect(importarConReintento(importar, { ...sinEsperas, importarUrl })).resolves.toEqual({ default: 'editor' })
    // No vuelve a llamar al import original: fallaría al instante sin pedir nada.
    expect(importar).toHaveBeenCalledTimes(1)
    const pedida = new URL(importarUrl.mock.calls[0][0] as string)
    expect(`${pedida.origin}${pedida.pathname}`).toBe(PEDAZO)
    expect(pedida.searchParams.get('reintento')).toBeTruthy()
  })

  it('cada reintento lleva una marca distinta', async () => {
    const importar = vi.fn().mockRejectedValue(fallaChrome())
    const importarUrl = vi.fn().mockRejectedValueOnce(fallaChrome()).mockResolvedValue({ default: 'editor' })
    await importarConReintento(importar, { ...sinEsperas, importarUrl })
    const [a, b] = importarUrl.mock.calls.map((c) => c[0] as string)
    expect(a).not.toBe(b)
  })

  it('si los reintentos fallan, recarga la página una vez y no muestra el error', async () => {
    const importar = vi.fn().mockRejectedValue(fallaChrome())
    const importarUrl = vi.fn().mockRejectedValue(fallaChrome())
    const recargarUnaVez = vi.fn().mockReturnValue(true)
    let resuelta = false
    void importarConReintento(importar, { ...sinEsperas, importarUrl, recargarUnaVez }).then(() => (resuelta = true), () => (resuelta = true))
    await new Promise((r) => setTimeout(r, 20))
    expect(importarUrl).toHaveBeenCalledTimes(2)
    expect(recargarUnaVez).toHaveBeenCalledTimes(1)
    expect(resuelta).toBe(false)
  })

  it('si ya recargó hace poco, deja pasar el error al recuadro del mapa', async () => {
    const error = fallaChrome()
    const importar = vi.fn().mockRejectedValue(error)
    const importarUrl = vi.fn().mockRejectedValue(error)
    await expect(importarConReintento(importar, { ...sinEsperas, importarUrl, recargarUnaVez: () => false })).rejects.toBe(error)
  })

  it('sin dirección en el mensaje (Safari) reintenta igual y después recarga', async () => {
    const importar = vi.fn().mockRejectedValue(new TypeError('Importing a module script failed.'))
    const importarUrl = vi.fn()
    const recargarUnaVez = vi.fn().mockReturnValue(false)
    await expect(importarConReintento(importar, { ...sinEsperas, importarUrl, recargarUnaVez })).rejects.toThrow('Importing a module script failed.')
    expect(importarUrl).not.toHaveBeenCalled()
    expect(recargarUnaVez).toHaveBeenCalledTimes(1)
  })

  it('cuando el pedazo baja bien, olvida la recarga automática (una recarga a mano no reabre nada)', async () => {
    const datos = new Map<string, string>([['troppero:recarga-por-pedazo', String(Date.now())]])
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v), removeItem: (k: string) => void datos.delete(k) })
    try {
      expect(recargoHacePoco()).toBe(true)
      await importarConReintento(vi.fn().mockResolvedValue({ default: 'editor' }), sinEsperas)
      expect(recargoHacePoco()).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('un error que no es de descarga no se reintenta ni recarga', async () => {
    const error = new Error("Cannot read properties of undefined (reading 'lat')")
    const importar = vi.fn().mockRejectedValue(error)
    const recargarUnaVez = vi.fn()
    await expect(importarConReintento(importar, { ...sinEsperas, recargarUnaVez })).rejects.toBe(error)
    expect(importar).toHaveBeenCalledTimes(1)
    expect(recargarUnaVez).not.toHaveBeenCalled()
  })
})

describe('urlDelError', () => {
  it('saca la dirección del pedazo en Chrome y Firefox', () => {
    expect(urlDelError(fallaChrome())).toBe(PEDAZO)
    expect(urlDelError(new TypeError(`error loading dynamically imported module: ${PEDAZO}`))).toBe(PEDAZO)
  })

  it('devuelve null cuando el navegador no la dice', () => {
    expect(urlDelError(new TypeError('Importing a module script failed.'))).toBeNull()
  })
})

describe('esErrorDeCarga', () => {
  it('reconoce los errores de bajar un pedazo en Chrome, Safari y Firefox', () => {
    expect(esErrorDeCarga(fallaChrome())).toBe(true)
    expect(esErrorDeCarga(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(esErrorDeCarga(new TypeError('error loading dynamically imported module'))).toBe(true)
  })

  it('no confunde un error del mapa con uno de carga', () => {
    expect(esErrorDeCarga(new Error("Cannot read properties of undefined (reading 'lat')"))).toBe(false)
  })
})
