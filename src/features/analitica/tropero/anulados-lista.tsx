import { descripcionAlDia } from '@/features/agenda/tropero/alquiler-monto'
// Movimientos › Anulados (auditoría del 7/12, PLA-05): el rastro que promete «Anular».
// Cada movimiento tachado, con quién y cuándo lo anuló. No suma en ningún lado.
import { enLugarDelMonto } from '@/features/agenda/tropero/agenda'
import type { MovimientoConDetalle } from '@/features/analitica/api'
import { formatARS } from '@/features/analitica/compute'
import { ordenarAnulados, rastroDeAnulado } from './anulados'
import { Grupo } from './revisar-movimientos'

export function AnuladosLista({
  anulados,
  nombreDe,
  sinCampo,
  onAbrir,
}: {
  anulados: MovimientoConDetalle[]
  nombreDe: (userId: string) => string
  /** Con un campo elegido en la barra, el campo de cada fila sobra. */
  sinCampo: boolean
  onAbrir: (m: MovimientoConDetalle) => void
}) {
  if (anulados.length === 0) {
    return (
      <div className="rounded-[24px] bg-superficie px-6 py-10 text-center shadow-[inset_0_0_0_1px_var(--borde)]">
        <p className="text-[15.5px] text-texto-suave">No anulaste ningún movimiento de este campo.</p>
      </div>
    )
  }
  return (
    <Grupo etiqueta="Anulados" titulo="Anulados" detalle="No cuentan en Plata ni en la Agenda">
      {ordenarAnulados(anulados).map((m) => {
        const ingreso = m.tipo === 'ingreso'
        const f = m.fecha_cobro_pago ?? m.fecha_devengo
        const rastro = rastroDeAnulado(m, nombreDe)
        const meta = [`${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}`, m.categoria?.nombre ?? 'Sin categoría', sinCampo ? null : (m.campo?.nombre ?? 'Sin campo')].filter(Boolean).join(' · ')
        return (
          <li key={m.id} className="flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-superficie-hundida/40">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-superficie-hundida text-[15px] font-bold text-texto-suave">
              {ingreso ? '+' : '−'}
            </span>
            <button type="button" onClick={() => onAbrir(m)} className="min-w-0 flex-1 text-left">
              {/* Sin «Anulado» repetido (Lau, 13/12): ya lo dicen el tachado y el título. Abajo, quién y cuándo, si se sabe. */}
              <span className="block truncate text-[15px] font-semibold text-texto-suave line-through">{descripcionAlDia(m.descripcion ?? '', m.monto) || m.categoria?.nombre || (ingreso ? 'Ingreso' : 'Gasto')}</span>
              <span className="mt-0.5 block truncate text-[13px] text-texto-suave">{meta}</span>
              {(rastro.quien || rastro.cuando) && <span className="mt-0.5 block truncate text-[13px] font-semibold text-estado-problema-texto">{rastro.texto}</span>}
            </button>
            <span className="t-cifra shrink-0 text-right text-[16px] text-texto-suave line-through">
              {Number(m.monto) > 0 ? `${ingreso ? '+' : '−'}${formatARS(Number(m.monto)).replace('-', '').replace(/\s/g, '')}` : enLugarDelMonto(0, m.descripcion)}
            </span>
          </li>
        )
      })}
    </Grupo>
  )
}
