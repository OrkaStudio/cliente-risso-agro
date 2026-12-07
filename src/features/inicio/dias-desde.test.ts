import { describe, expect, it } from 'vitest'
import { diasDesde } from './para-atender-api'

describe('diasDesde: días de calendario (contrato del bot, TASK-080)', () => {
  it('lo de hoy a la tarde sigue siendo hoy', () => expect(diasDesde('2026-12-07', new Date(2026, 11, 7, 18, 30))).toBe(0))
  it('lo de hoy a la mañana es hoy', () => expect(diasDesde('2026-12-07', new Date(2026, 11, 7, 8, 0))).toBe(0))
  it('lo de ayer a la noche es ayer', () => expect(diasDesde('2026-12-06', new Date(2026, 11, 7, 23, 59))).toBe(1))
  it('cruza el mes', () => expect(diasDesde('2026-11-30', new Date(2026, 11, 2, 12, 0))).toBe(2))
})
