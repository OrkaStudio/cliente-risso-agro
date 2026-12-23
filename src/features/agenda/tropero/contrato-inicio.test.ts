import { describe, expect, it } from 'vitest'
import type { Vencimiento } from '@/features/agenda/api'
import { montoTexto } from '../../../../supabase/functions/_shared/wa/texto'
import { conInicio, contratoDesde, contratoHasta, enLoPactado, pactadoDe, sinContrato, tituloDe } from './agenda'
import { descripcionAlDia } from './alquiler-monto'

const KILOS = 'Alquiler La Loma · 4.200 kg de novillo (60/ha por semestre) · hasta 31/12/2028 (cuota 1/4)'
const PESOS = 'Alquiler Ferretti · $ 12.093.961,88 · hasta 31/07/2030 (cuota 2/15)'

describe('cuándo empezó el contrato', () => {
  it('se pone, se cambia y se saca, sin tocar el resto', () => {
    const con = conInicio(PESOS, '2025-08-01')
    expect(con).toBe('Alquiler Ferretti · $ 12.093.961,88 · desde 01/08/2025 · hasta 31/07/2030 (cuota 2/15)')
    expect(conInicio(con, '2025-09-15')).toContain(' · desde 15/09/2025 · hasta 31/07/2030')
    expect(conInicio(con, null)).toBe(PESOS)
    // Lo que no es un alquiler con contrato queda igual.
    expect(conInicio('Gasoil', '2025-08-01')).toBe('Gasoil')
  })
  it('la Agenda y el bot leen lo mismo que antes', () => {
    const v = { estado: 'pendiente', tipo: 'gasto', monto: 0, fechaVencimiento: '2027-01-01', descripcion: conInicio(KILOS, '2025-08-01') } as Vencimiento
    expect(contratoDesde(v)).toBe('01/08/2025')
    expect(contratoHasta(v)).toBe('31/12/2028')
    expect(tituloDe(v)).toBe('Alquiler La Loma')
    expect(enLoPactado(v)).toBe('4.200 kg')
    expect(pactadoDe(v)).toBe('4.200 kg de novillo (60/ha por semestre)')
    expect(sinContrato(v.descripcion!)).toBe('Alquiler La Loma (cuota 1/4)')
    expect(montoTexto({ monto: 0, descripcion: v.descripcion }, String)).toBe('4.200 kg de novillo')
    expect(contratoDesde({ descripcion: KILOS })).toBeNull()
  })
  it('con el monto ya actualizado, saca sólo el monto viejo', () => {
    expect(descripcionAlDia(conInicio(PESOS, '2025-08-01'), 14_500_000)).toBe('Alquiler Ferretti · desde 01/08/2025 · hasta 31/07/2030 (cuota 2/15)')
  })
})
