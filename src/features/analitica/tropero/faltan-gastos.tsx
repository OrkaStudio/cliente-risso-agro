import { useState } from 'react'
import { Icono } from '@/components/tropero/icono'
import type { Vencimiento } from '@/features/agenda/api'
import { useVencimientos } from '@/features/agenda/hooks'
import { enLoPactado, gastosSinPesos, nombreMes, tituloDe } from '@/features/agenda/tropero/agenda'
import { PagarPanel } from '@/features/agenda/tropero/pagar-panel'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { puedeCargar } from '@/features/empresa/secciones'
import { hoyLocal } from '@/lib/fecha'
import { cn } from '@/lib/utils'

const A_LA_VISTA = 3
const fecha = (f: string) => `${Number(f.slice(8, 10))} de ${nombreMes(f.slice(0, 7))}`

/**
 * El alquiler que venció y no está en los gastos (Lau, 21/12). La app no le pone un monto, así que si nadie carga los
 * pesos, el campo parece ganar más de lo que gana: se dice acá, donde se mira el resultado, y se completa sin salir.
 */
export function FaltanGastos({ campoId, className }: { campoId: string | null; className?: string }) {
  const venc = useVencimientos()
  const { data: membresia } = useEmpresa()
  const carga = puedeCargar(membresia, 'plata')
  const [item, setItem] = useState<Vencimiento | null>(null)
  const faltan = gastosSinPesos(venc.data ?? [], hoyLocal(), campoId)
  return (
    <>
      {faltan.length > 0 && (
        <section aria-labelledby="faltan-gastos" className={cn('rounded-[20px] border border-estado-atencion/40 bg-estado-atencion-suave/60 p-4 md:px-5', className)}>
          <h2 id="faltan-gastos" className="flex items-center gap-2 text-[16px] leading-snug font-bold text-texto">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-estado-atencion" />
            {faltan.length === 1 ? 'Falta un pago en tus gastos' : `Faltan ${faltan.length} pagos en tus gastos`}
          </h2>
          <ul className="mt-1 divide-y divide-borde">
            {faltan.slice(0, A_LA_VISTA).map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 py-3 last:pb-0">
                <span className="min-w-[180px] flex-1">
                  <span className="block text-[15px] font-semibold text-texto">{[tituloDe(v), enLoPactado(v)].filter(Boolean).join(' · ')}</span>
                  <span className="block text-[13.5px] text-texto-suave">Venció el {fecha(v.fechaVencimiento!)}</span>
                </span>
                {carga && (
                  <button type="button" onClick={() => setItem(v)} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-principal px-4 text-[14.5px] font-bold text-principal-texto hover:bg-terracota-600">
                    Poner cuánto fue
                    <Icono nombre="Siguiente" tamano={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {faltan.length > A_LA_VISTA && <p className="mt-3 text-[13.5px] text-texto-suave">Y {faltan.length - A_LA_VISTA} más.</p>}
        </section>
      )}
      {membresia?.empresa_id && <PagarPanel item={item} empresaId={membresia.empresa_id} onCerrar={() => setItem(null)} />}
    </>
  )
}
