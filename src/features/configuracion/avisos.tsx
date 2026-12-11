import { useId } from 'react'
import { FileText, HandCoins, ListChecks, TriangleAlert, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import { useAuth } from '@/features/auth/auth-context'
import { esDueno, veePlata } from '@/features/empresa/secciones'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'
import { celularLindo } from './api'
import { useAvisosHabilitados, useGuardarAvisos, usePreferenciasAvisos, type Preferencia, type TipoAviso } from './avisos-api'

/**
 * Avisos por WhatsApp, dentro de «Tu cuenta» (Lau, 10/12): una lista de ajustes como la del teléfono. Un renglón por
 * aviso, con cuándo llega y un ejemplo corto, y el interruptor a la derecha; sin colores ni tarjetas grandes (Lau:
 * «quilombo de colores y botones tan grandes»). La hora va aparte, debajo, porque no es un aviso más: dice en palabras
 * a qué hora de la mañana llegan los del día. Cada uno ve sólo los avisos de lo que tiene habilitado y, por ahora,
 * sólo quienes están en el piloto.
 */
const AVISOS: { tipo: TipoAviso; titulo: string; icono: NombreIcono | LucideIcon; cuando: string; ejemplo: string; delDia: boolean }[] = [
  { tipo: 'pagos', titulo: 'Pagos', icono: 'Plata', cuando: 'El día antes', ejemplo: 'Mañana se paga: Urea, $8,9 millones', delDia: true },
  { tipo: 'cobros', titulo: 'Cobros', icono: HandCoins, cuando: 'El día antes', ejemplo: 'Mañana se cobra: venta de vacas', delDia: true },
  { tipo: 'tareas', titulo: 'Tareas', icono: ListChecks, cuando: 'El día que vence', ejemplo: 'Hoy te toca: vacunar la recría del 7B', delDia: true },
  { tipo: 'urgente', titulo: 'Lo urgente', icono: TriangleAlert, cuando: 'En el momento', ejemplo: 'Fran cargó: murió una vaca en el 3D', delDia: false },
  { tipo: 'resumen', titulo: 'Resumen de la semana', icono: FileText, cuando: 'Los lunes', ejemplo: 'Lo que entró, salió y se cargó', delDia: false },
]
const HORAS = [7, 8, 9, 10]
const horaEnPalabras = (h: number) => `${h} de la mañana`
const ERROR = 'No se pudo guardar. Revisá la conexión y probá de nuevo.'

export function Avisos({ celular = false }: { celular?: boolean }) {
  const habilitados = useAvisosHabilitados()
  if (!habilitados.data) return null
  return <AvisosElegir celular={celular} />
}

function AvisosElegir({ celular }: { celular: boolean }) {
  const { user } = useAuth()
  const { data: membresia } = useEmpresa()
  const empresaId = membresia?.empresa_id ?? ''
  const prefs = usePreferenciasAvisos(empresaId)
  const guardar = useGuardarAvisos(empresaId)
  const idHora = useId()
  const dueno = esDueno(membresia)
  const plata = veePlata(membresia)
  const visibles = AVISOS.filter((a) =>
    // Las tareas le llegan a quien las tiene a cargo, vea lo que vea.
    a.tipo === 'pagos' || a.tipo === 'cobros' ? plata : a.tipo === 'urgente' ? dueno : a.tipo === 'resumen' ? dueno || plata : true,
  )
  const delDia = visibles.filter((a) => a.delDia)
  const de = (t: TipoAviso): Preferencia | undefined => prefs.data?.find((p) => p.tipo === t)
  const hora = de(delDia[0]?.tipo ?? 'pagos')?.hora ?? 9
  const telefono = user?.phone ? celularLindo(user.phone)?.replace(/^\+54 9 /, '') : null

  const cambiar = (cambios: Preferencia[], listo: string) => guardar.mutate(cambios, { onError: () => toast.error(ERROR), onSuccess: () => toast.success(listo) })

  const caja = celular ? 'rounded-[18px] shadow-[inset_0_0_0_1px_var(--borde)]' : 'rounded-[24px] border border-borde'
  const pad = celular ? 'px-3.5' : 'px-6'

  if (prefs.isLoading) return <div className={cn('h-72 animate-pulse bg-superficie-hundida', celular ? 'rounded-[18px]' : 'rounded-[24px]')} aria-busy />
  if (prefs.error) return <p className="px-1 text-[14.5px] text-texto-suave">No pudimos traer tus avisos. Revisá la conexión y probá de nuevo.</p>

  return (
    <section aria-labelledby="avisos-titulo" className={cn('overflow-hidden bg-superficie', caja)}>
      <header className={cn('flex items-center gap-3 border-b border-borde/70', celular ? 'px-3.5 py-3' : 'px-6 py-4')}>
        <span className={cn('grid shrink-0 place-items-center rounded-full bg-[#25d366]/15 text-[#1a9e4d]', celular ? 'size-9' : 'size-11')}>
          <LogoWhatsapp className={celular ? 'size-5' : 'size-6'} />
        </span>
        <div className="min-w-0">
          <h2 id="avisos-titulo" className={cn('font-bold text-texto', celular ? 'text-[16px]' : 'text-[17px]')}>
            Avisos por WhatsApp
          </h2>
          {telefono && <p className={cn('text-texto-suave', celular ? 'text-[13px]' : 'text-[14.5px]')}>Te llegan al {telefono}</p>}
        </div>
      </header>

      <ul className="divide-y divide-borde/70">
        {visibles.map((a) => {
          const p = de(a.tipo)
          const on = p?.activo ?? false
          const idBajada = `aviso-${a.tipo}-bajada`
          return (
            <li key={a.tipo}>
              {/* Todo el renglón prende o apaga: se toca fácil, y el interruptor muestra cómo quedó. */}
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={a.titulo}
                aria-describedby={idBajada}
                onClick={() => cambiar([{ tipo: a.tipo, activo: !on, hora: p?.hora ?? hora }], on ? `${a.titulo}: ya no te llega` : `${a.titulo}: te va a llegar`)}
                className={cn(
                  'flex w-full items-center text-left transition-colors hover:bg-superficie-hundida/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-principal active:bg-superficie-hundida/60',
                  celular ? 'min-h-[60px] gap-3 py-2.5' : 'min-h-[68px] gap-4 py-3.5',
                  pad,
                )}
              >
                <span className={cn('grid shrink-0 place-items-center rounded-full bg-superficie-hundida text-texto', celular ? 'size-8' : 'size-10')}>
                  {typeof a.icono === 'string' ? <Icono nombre={a.icono} tamano={16} /> : <a.icono className="size-4" strokeWidth={2.2} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block font-bold text-texto', celular ? 'text-[15px]' : 'text-[16px]')}>{a.titulo}</span>
                  <span id={idBajada} className={cn('block leading-snug text-texto-suave', celular ? 'text-[13px]' : 'text-[14px]')}>
                    {a.cuando} · «{a.ejemplo}»
                  </span>
                </span>
                <span aria-hidden className={cn('relative h-7 w-[46px] shrink-0 rounded-full transition-colors motion-reduce:transition-none', on ? 'bg-estado-bien' : 'bg-neutro-300')}>
                  <span className={cn('absolute top-[3px] left-[3px] size-[22px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.25)] transition-transform motion-reduce:transition-none', on && 'translate-x-[18px]')} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {/* La hora no es un aviso: va aparte, en su bloque, y dice en palabras que es a la mañana (Lau, 10/12). */}
      {delDia.length > 0 && (
        <div className={cn('border-t border-borde bg-superficie-hundida/60', pad, celular ? 'py-3' : 'py-4')}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <label htmlFor={idHora} className={cn('font-bold text-texto', celular ? 'text-[15px]' : 'text-[16px]')}>
              Los avisos del día te llegan a las
            </label>
            {/* Un desplegable común, con su flecha: se ve que se puede cambiar. */}
            <span className="relative inline-flex">
              <select
                id={idHora}
                value={hora}
                onChange={(e) => {
                  const h = Number(e.target.value)
                  cambiar(
                    AVISOS.filter((a) => a.delDia).map((a) => ({ tipo: a.tipo, activo: de(a.tipo)?.activo ?? true, hora: h })),
                    `Te llegan a las ${horaEnPalabras(h)}`,
                  )
                }}
                className={cn(
                  'h-11 cursor-pointer rounded-full border-[1.5px] border-neutro-300 bg-superficie pr-10 pl-4 font-bold text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-principal',
                  'appearance-none',
                  celular ? 'text-[15px]' : 'text-[15.5px]',
                )}
              >
                {HORAS.map((h) => (
                  <option key={h} value={h}>
                    {horaEnPalabras(h)}
                  </option>
                ))}
              </select>
              <Icono nombre="Desplegar" tamano={16} className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-texto-suave" />
            </span>
          </div>
          <p className={cn('mt-1 text-texto-suave', celular ? 'text-[13px]' : 'text-[14px]')}>Vale para {lista(delDia.map((a) => a.titulo.toLowerCase()))}.</p>
        </div>
      )}
    </section>
  )
}

/** «pagos, cobros y tareas». */
function lista(xs: string[]) {
  return xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`
}
