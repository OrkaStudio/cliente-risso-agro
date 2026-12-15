import { Autor } from '@/components/tropero/autor'
import { useVencimiento } from '@/features/agenda/hooks'
import { datosDe } from '@/features/agenda/tropero/agenda'
import { useNombres } from '@/features/empresa/use-nombres'
import { cn } from '@/lib/utils'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «14 de mayo» (y el año si no es este). La fecha llega como «2026-05-14»: se lee tal cual, sin pasar por zona horaria. */
function fecha(iso: string, hoy: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} de ${MESES[(m ?? 1) - 1]}${a !== Number(hoy.slice(0, 4)) ? ` de ${a}` : ''}`
}

/** Días entre dos fechas «aaaa-mm-dd» (b − a). */
function entre(a: string, b: string): number {
  return Math.round((Date.parse(`${b.slice(0, 10)}T12:00:00Z`) - Date.parse(`${a.slice(0, 10)}T12:00:00Z`)) / 86_400_000)
}

function cuandoVence(v: { fechaVencimiento: string | null; fechaCobroPago: string | null; estado: string; tipo: string | null }, hoy: string): [string, string] | null {
  const cobro = v.tipo === 'ingreso'
  if (v.estado === 'liquidado' && v.fechaCobroPago) return [cobro ? 'Se cobró' : 'Se pagó', fecha(v.fechaCobroPago, hoy)]
  if (!v.fechaVencimiento) return null
  const d = entre(hoy, v.fechaVencimiento)
  const cuanto = d < 0 ? `hace ${-d === 1 ? 'un día' : `${-d} días`}` : d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`
  return [d < 0 ? 'Venció' : 'Vence', `${fecha(v.fechaVencimiento, hoy)} · ${cuanto}`]
}

/**
 * Lo que se ve al abrir una fila de plata en el Inicio y en Hoy (Lau, 15/12: «lo siento muy pobre, no hay ningún
 * tipo de información»): cuándo vence, en qué, de qué campo, a quién, la cuota, cómo se paga, quién lo cargó y por
 * dónde, y si tiene comprobante. Se trae recién al abrir.
 */
export function FichaPlata({ id, className, conAutor = true }: { id: string; className?: string; /** false donde la fila ya lleva el sello de quién lo cargó. */ conAutor?: boolean }) {
  const q = useVencimiento(id)
  const { autor } = useNombres()
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
  if (q.isLoading)
    return (
      <div className={cn('flex w-full flex-col gap-2', className)} aria-busy>
        {[0, 1, 2].map((i) => <span key={i} className="h-4 w-2/3 animate-pulse rounded bg-superficie-hundida" />)}
      </div>
    )
  const v = q.data
  if (!v) return null
  const a = autor(v.createdBy, v.canal, v.createdAt)
  const vence = cuandoVence(v, hoy)
  const filas: [string, React.ReactNode][] = [
    ...(vence ? [vence] : []),
    // Sin repetir la palabra («Cuota · 1 de 4») ni la cuota adentro de lo pactado.
    ...datosDe(v).map(([k, val]): [string, string] => [k, k === 'Cuota' ? val.replace(/^cuota\s+/i, '') : k === 'Pactado' ? val.replace(/\s*\(cuota [^)]*\)/i, '') : val]),
    ...(a && conAutor ? [['Lo cargó', <Autor key="a" {...a} />] as [string, React.ReactNode]] : []),
    ['Comprobante', v.conComprobante ? 'Con foto' : 'Sin foto todavía'],
  ]
  return (
    <dl data-testid="ficha-plata" className={cn('grid w-full grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-[12px] bg-superficie-hundida/60 px-3.5 py-3 text-[14px]', className)}>
      {filas.map(([k, val]) => (
        <div key={k} className="contents">
          <dt className="text-texto-suave">{k}</dt>
          <dd className="min-w-0 font-semibold text-texto">{val}</dd>
        </div>
      ))}
    </dl>
  )
}
