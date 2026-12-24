import { Autor } from '@/components/tropero/autor'
import { useVencimiento } from '@/features/agenda/hooks'
import { datosDe } from '@/features/agenda/tropero/agenda'
import { useNombres } from '@/features/empresa/use-nombres'
import { cn } from '@/lib/utils'





const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

type Hito = { fecha: string; texto: string; tono?: 'problema'; hoy?: boolean }

/** La línea de tiempo corta (muestra C, Lau 15/12): cuándo se cargó, cuándo vence o venció o se pagó, y hoy, en orden. */
function hitos(v: { createdAt: string | null; fechaVencimiento: string | null; fechaCobroPago: string | null; estado: string; tipo: string | null }, hoy: string): Hito[] {
  const cobro = v.tipo === 'ingreso'
  const xs: Hito[] = []
  const cargado = v.createdAt ? new Date(v.createdAt).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }) : null
  if (cargado) xs.push({ fecha: cargado, texto: `Cargado ${ddmm(cargado)}` })
  if (v.estado === 'liquidado' && v.fechaCobroPago) xs.push({ fecha: v.fechaCobroPago.slice(0, 10), texto: `${cobro ? 'Se cobró' : 'Se pagó'} ${ddmm(v.fechaCobroPago)}` })
  else if (v.fechaVencimiento) {
    const f = v.fechaVencimiento.slice(0, 10)
    xs.push({ fecha: f, texto: `${f < hoy ? 'Venció' : 'Vence'} ${ddmm(f)}`, tono: f < hoy ? 'problema' : undefined })
  }
  if (!xs.some((x) => x.fecha === hoy)) xs.push({ fecha: hoy, texto: `Hoy ${ddmm(hoy)}`, hoy: true })
  return xs.sort((a, b) => a.fecha.localeCompare(b.fecha))
}

/**
 * Lo que se ve al abrir una fila de plata en el Inicio y en Hoy (Lau eligió la muestra C, 15/12): una línea de tiempo
 * corta y los datos en cajitas (en qué, de qué campo, a quién, la cuota, cómo se paga, quién lo cargó donde la fila no
 * lo dice, y si tiene comprobante). Se trae recién al abrir.
 */
export function FichaPlata({ id, className, conAutor = true }: { id: string; className?: string; /** false donde la fila ya lleva el sello de quién lo cargó. */ conAutor?: boolean }) {
  const q = useVencimiento(id)
  const { autor } = useNombres()
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
  if (q.isLoading)
    return (
      <div className={cn('flex w-full flex-col gap-2', className)} aria-busy>
        <span className="h-4 w-2/3 animate-pulse rounded bg-superficie-hundida" />
        <span className="h-14 w-full animate-pulse rounded-[12px] bg-superficie-hundida" />
      </div>
    )
  const v = q.data
  if (!v) return null
  const a = autor(v.createdBy, v.canal, v.createdAt)
  const marco = v.estado === 'liquidado' ? autor(v.liquidadoPor, v.liquidadoCanal, v.liquidadoAt) : null
  const datos: [string, React.ReactNode][] = [
    // Sin repetir la palabra («Cuota · 1 de 4») ni la cuota adentro de lo pactado.
    ...datosDe(v).map(([k, val]): [string, string] => [k, k === 'Cuota' ? val.replace(/^cuota\s+/i, '') : k === 'Pactado' ? val.replace(/\s*\(cuota [^)]*\)/i, '') : val]),
    ...(a && conAutor ? [['Lo cargó', <Autor key="a" {...a} />] as [string, React.ReactNode]] : []),
    ...(marco ? [['Lo marcó', <Autor key="m" {...marco} />] as [string, React.ReactNode]] : []),
    ['Comprobante', v.conComprobante ? 'Con foto' : 'Sin foto'],
  ]
  const linea = hitos(v, hoy)
  return (
    <div data-testid="ficha-plata" className={cn('flex w-full flex-col gap-2', className)}>
      <ol aria-label="Cuándo" className="flex items-center gap-2 text-[13px] text-texto-suave">
        {linea.map((h, i) => (
          // En el celular no entra: «Hoy» se saca (la fila ya dice «venció hace» o «vence en»).
          <li key={h.texto} className={cn('flex min-w-0 items-center gap-2', i > 0 && 'flex-1', h.hoy && 'max-sm:hidden')}>
            {i > 0 && <span aria-hidden className="h-[2px] min-w-4 flex-1 rounded bg-borde" />}
            <span aria-hidden className={cn('size-2 shrink-0 rounded-full', h.tono === 'problema' ? 'bg-estado-problema' : 'bg-neutro-300')} />
            <span className={cn('whitespace-nowrap', h.tono === 'problema' && 'font-semibold text-estado-problema-texto')}>{h.texto}</span>
          </li>
        ))}
      </ol>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {datos.map(([k, val]) => (
          <div key={k} className="min-w-0 rounded-[12px] bg-fondo px-3 py-2">
            <dt className="text-[12px] text-texto-suave">{k}</dt>
            <dd className="mt-0.5 truncate text-[14px] font-semibold text-texto">{val}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
