import { describe, expect, it } from 'vitest'
import { conectores, corta, frasesDelDia, partirRenglones } from './frase-del-dia'
import type { Cosa } from './dia'
import type { Cargado } from '../lo-cargado'

const cosa = (x: Partial<Cosa>): Cosa => ({ key: 'p-1', tono: 'problema', titulo: '', detalle: '', accion: { texto: 'Ver', to: '/' }, icono: 'Plata', lugar: '3D', que: 'Eléctrico cortado', datos: [], ...x })
const carga = (x: Partial<Cargado>): Cargado => ({ key: crypto.randomUUID(), cuando: '2026-12-09T13:00:00Z', icono: 'Vaca', tono: 'hacienda', titulo: 'x', monto: null, detalle: null, createdBy: 'fran', canal: 'whatsapp', campoId: 'A', destino: { a: 'clima' }, ...x })
const campos = [{ id: 'A', nombre: 'Los Pampas', letra: 'A', color: '#e9a400' }, { id: 'B', nombre: 'La Porteña', letra: 'B', color: '#2f6fe0' }]
const nombreDe = (id: string) => (id === 'fran' ? 'Francisco Risso' : 'Juan')

describe('frasesDelDia', () => {
  it('un renglón por campo con lo suyo, y la plata aparte', () => {
    const r = frasesDelDia({
      cosas: [
        cosa({ key: 'p-1', campoId: 'A', que: 'Eléctrico cortado', lugar: '3D' }),
        cosa({ key: 'p-2', campoId: 'B', tono: 'atencion', que: 'Agua baja', lugar: '9B' }),
        cosa({ key: 'v-1', plata: { cobro: false, monto: 8_900_000, vencido: true } }),
        cosa({ key: 'v-2', plata: { cobro: false, monto: 7_800_000, vencido: true } }),
        cosa({ key: 'v-3', tono: 'atencion', plata: { cobro: false, monto: 80_000, vencido: false } }),
      ],
      cargas: [carga({}), carga({}), carga({ campoId: null, tono: 'plata' })],
      campos, nombreDe,
    })
    expect(r.map((x) => [x.titulo, x.partes.map((p) => p.texto)])).toEqual([
      ['Los Pampas', ['eléctrico cortado en el 3D', 'Francisco cargó 2 cosas']],
      ['La Porteña', ['agua baja en el 9B']],
      ['La plata', ['2 pagos vencidos por $16,7 millones', 'uno que vence en estos días', 'Francisco cargó una cosa']],
    ])
    expect(r[0]!.partes[0]!.tono).toBe('urgente')
    expect(r[1]!.partes[0]!.tono).toBe('aviso')
  })

  it('un campo tranquilo no aparece, y sin nada no hay renglones', () => {
    expect(frasesDelDia({ cosas: [cosa({ campoId: 'B' })], cargas: [], campos, nombreDe }).map((x) => x.titulo)).toEqual(['La Porteña'])
    expect(frasesDelDia({ cosas: [], cargas: [], campos, nombreDe })).toEqual([])
  })

  it('el campo con algo urgente va primero', () => {
    const r = frasesDelDia({ cosas: [cosa({ key: 'p-1', campoId: 'A', tono: 'atencion' }), cosa({ key: 'p-2', campoId: 'B', tono: 'problema' })], cargas: [], campos, nombreDe })
    expect(r.map((x) => x.titulo)).toEqual(['La Porteña', 'Los Pampas'])
  })

  it('los conectores arman la oración', () => {
    expect(conectores(1)).toEqual([''])
    expect(conectores(3)).toEqual(['', ', ', ' y '])
  })

  it('con más de tres campos, el resto va aparte y la plata siempre a la vista', () => {
    const rs = ['A', 'B', 'C', 'D'].map((id) => ({ key: id, campoId: id, titulo: id, partes: [], urgente: false }))
    const { vista, resto } = partirRenglones([...rs, { key: 'plata', campoId: null, titulo: 'La plata', partes: [], urgente: false }])
    expect(vista.map((x) => x.key)).toEqual(['A', 'B', 'C', 'plata'])
    expect(resto.map((x) => x.key)).toEqual(['D'])
  })
})

describe('dos personas con el mismo nombre', () => {
  it('no repite «Tito cargó» en la frase', async () => {
    const { frasesDelDia } = await import('./frase-del-dia')
    const carga = (id: string, por: string) => ({ key: id, cuando: '2026-12-10T12:00:00Z', createdBy: por, campoId: null, tono: 'plata' }) as never
    const r = frasesDelDia({ cosas: [], cargas: [carga('1', 'a'), carga('2', 'b')], campos: [], nombreDe: () => 'Tito Manda' })
    expect(r[0]!.partes.map((p) => p.texto)).toEqual(['Tito cargó 2 cosas'])
  })
})

describe('la novedad en la frase (AGE-05)', () => {
  it('dice qué anotó la recorrida, entre comillas', () => {
    const r = frasesDelDia({ cosas: [cosa({ key: 'p-1', campoId: 'B', que: 'Novedad', lugar: '8B', nota: 'eléctrico cortado' })], cargas: [], campos, nombreDe })
    expect(r[0]!.partes[0]!.texto).toBe('novedad en el 8B («eléctrico cortado»)')
  })

  it('una nota larga se acorta entre palabras; la entera está en la fila de abajo', () => {
    const larga = 'se cayó el alambrado del fondo cerca del molino y hay que avisarle al vecino antes del viernes'
    const t = corta(larga)
    expect(t.length).toBeLessThanOrEqual(61)
    expect(t).toBe('se cayó el alambrado del fondo cerca del molino y hay que…')
    expect(corta('  corta   ')).toBe('corta')
  })
})
