import { describe, expect, it } from 'vitest'
import { cuantosEntraron, terminanDeEntrar } from './entran'

describe('cuantosEntraron', () => {
  it('arranca vacío, nunca se pasa y termina en los que son de verdad', () => {
    for (const n of [0, 1, 37, 99, 100]) {
      expect(cuantosEntraron(n, 0)).toBe(0)
      expect(cuantosEntraron(n, 1)).toBeLessThanOrEqual(n)
      expect(cuantosEntraron(n, terminanDeEntrar(n))).toBeCloseTo(n)
      expect(cuantosEntraron(n, 60)).toBe(n)
    }
  })
})
