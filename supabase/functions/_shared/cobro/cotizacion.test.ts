import { describe, expect, it, vi } from 'vitest'
import { asegurarCotizacion, leerBlue } from './cotizacion'

describe('cotización del cobro', () => {
  it('lee la venta y descarta lo que no sirve', () => {
    expect(leerBlue({ compra: 1670, venta: 1690 })).toBe(1690)
    for (const x of [null, {}, { venta: '1690' }, { venta: 0 }, { venta: NaN }]) expect(leerBlue(x)).toBeNull()
  })

  const base = (reciente: boolean) => vi.fn((...a: [TemplateStringsArray, ...unknown[]]) => Promise.resolve(a[0][0].includes('exists') ? [{ reciente }] : []))

  it('con una de la última hora no vuelve a pedir', async () => {
    const pedir = vi.fn()
    await asegurarCotizacion(base(true), pedir as unknown as typeof fetch)
    expect(pedir).not.toHaveBeenCalled()
  })

  it('guarda la nueva', async () => {
    const sql = base(false)
    await asegurarCotizacion(sql, (async () => new Response(JSON.stringify({ venta: 1700 }))) as typeof fetch)
    expect(sql).toHaveBeenCalledTimes(2)
    expect(sql.mock.calls[1][1]).toBe(1700)
  })

  it('si dolarapi se cae, no guarda ni rompe', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const sql = base(false)
    await asegurarCotizacion(sql, (async () => { throw new Error('caída') }) as typeof fetch)
    expect(sql).toHaveBeenCalledTimes(1)
  })
})
