/**
 * Sin lugares de fundador, el lado de la tarjeta dice por qué seguir (Lau, 23/12): lo que ya cargó,
 * con sus números de verdad, y lo que no va a poder hacer con la cuenta en pausa. Todo es cierto:
 * en pausa no se ve ni se carga nada, el bot no contesta y los datos quedan guardados.
 */
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { useMapa } from '@/features/mapa/api'
import { cn } from '@/lib/utils'
import { Aurora } from './piezas'

const SIN_PLAN: { icono: NombreIcono; texto: string }[] = [
  { icono: 'Hacienda', texto: 'No ves tu hacienda ni tus campos' },
  { icono: 'Plata', texto: 'No ves tu plata ni tu agenda' },
  { icono: 'Celular', texto: 'No cargás por WhatsApp' },
]

export function LoQueTenes({ pie, grande = false }: { pie?: React.ReactNode; /** Al lado del pago, en la compu: ocupa todo el alto. */ grande?: boolean }) {
  const { data: membresia } = useEmpresa()
  // Los mismos números que ve en la barra de la izquierda.
  const { data: campos } = useMapa(membresia?.empresa_id)
  const potreros = campos?.flatMap((c) => c.potreros) ?? []
  const cuentas = [
    { n: potreros.reduce((s, p) => s + p.cabezas, 0), uno: 'cabeza', varios: 'cabezas' },
    { n: potreros.length, uno: 'potrero', varios: 'potreros' },
    { n: campos?.length ?? 0, uno: 'campo', varios: 'campos' },
  ].filter((x) => x.n > 0)
  return (
    <section aria-label="Por qué seguir" className={cn('relative isolate flex flex-col overflow-hidden rounded-[20px] bg-[#f3d9c2] px-[18px] pt-[18px] pb-4 text-[#2a140a] md:rounded-[24px] md:px-[26px] md:pt-6 md:pb-5', grande && 'h-full')}>
      <Aurora />
      <h2 className="titulo-display text-[28px] leading-[1.04] text-balance max-[375px]:text-[25px] md:text-[34px]">Tu campo ya está en Troppero</h2>
      {cuentas.length > 0 && (
        <dl className="mt-4 flex rounded-[18px] bg-[#fffaf2]/75 py-3 shadow-[inset_0_0_0_1px_rgb(255_250_242/.9)] md:py-3.5">
          {cuentas.map((x) => (
            <div key={x.varios} className="flex min-w-0 flex-1 flex-col-reverse items-center gap-1 border-[#5a2410]/15 not-first:border-l">
              <dt className="text-[14px] leading-none font-medium text-[#4a2411] xl:text-[15px]">{x.n === 1 ? x.uno : x.varios}</dt>
              <dd className="titulo-display text-[26px] !leading-none whitespace-nowrap text-principal max-[340px]:text-[22px] xl:text-[32px]">{x.n.toLocaleString('es-AR')}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className={cn('mt-4', grande && 'my-auto py-3')}>
        <p className="text-[16px] font-bold md:text-[17px]">Si se pausa:</p>
        <ul className="mt-2.5 flex flex-col gap-2 md:gap-2.5">
          {SIN_PLAN.map((x) => (
            <li key={x.texto} className="flex items-center gap-2.5 text-[15.5px] leading-tight font-medium text-[#3a1a0d] md:text-[16px]">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#fffaf2] text-[#8f3d14]"><Icono nombre={x.icono} tamano={16} className="[grid-area:1/1]" />
                {/* Tachado: el «no» se entiende sin leer. */}
                <svg aria-hidden viewBox="0 0 32 32" className="size-8 [grid-area:1/1]"><path d="M8 24 24 8" stroke="#fffaf2" strokeWidth="5" strokeLinecap="round" /><path d="M8 24 24 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </span>
              {x.texto}
            </li>
          ))}
        </ul>
      </div>
      {pie}
    </section>
  )
}
