/** El aviso del plan arriba del Inicio (Lau, 23/12). Cuándo aparece y qué dice, en `franja-regla.ts`. */
import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Icono } from '@/components/tropero/icono'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { CURVA } from '@/lib/animacion'
import { cn } from '@/lib/utils'
import { useEstadoCuenta, useMiPlan, useUltimaTransferencia } from '../api'
import { claveDeCierre, franjaDelInvitado, franjaDelPlan, vaEnTodasLasPantallas, type Franja } from './franja-regla'
import { Casillas } from './piezas'
import { useCuentaAtras } from './use-cuenta-atras'

const CERRADA = 'troppero.franja-plan'
const leerCerrada = () => {
  try {
    return localStorage.getItem(CERRADA)
  } catch {
    return null
  }
}

export function FranjaDelPlan({ celular = false, className }: { celular?: boolean; className?: string }) {
  const navigate = useNavigate()
  const { data: membresia } = useEmpresa()
  const { data: plan } = useMiPlan()
  const { data: estado } = useEstadoCuenta()
  const { data: transferencia } = useUltimaTransferencia()
  const [cerrada, setCerrada] = useState(leerCerrada)
  // En el Plan mismo la pantalla ya lo dice, y el botón no llevaría a ningún lado.
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const enElPlan = pathname.endsWith('/configuracion') && (params.get('tab') ?? 'plan') === 'plan'
  if (!membresia || enElPlan) return null

  const f = membresia.rol === 'dueno' ? plan && franjaDelPlan(plan, new Date(), transferencia) : franjaDelInvitado(estado)
  if (!f) return null
  const enElInicio = pathname === '/' || celular
  if (!enElInicio && !vaEnTodasLasPantallas(f)) return null
  const clave = claveDeCierre(f, membresia.empresa_id)
  if (f.cierra && cerrada === clave) return null

  const cerrar = f.cierra
    ? () => {
        setCerrada(clave)
        try {
          localStorage.setItem(CERRADA, clave)
        } catch {
          /* sin almacenamiento: vuelve a aparecer al abrir la app */
        }
      }
    : undefined
  const ir = () => navigate(`${celular ? '/campo' : ''}/configuracion?tab=plan${f.abre ? '&transferencia=ver' : ''}`)
  return <Banner f={f} celular={celular} ir={ir} cerrar={cerrar} className={className} />
}

const FONDO: Record<Franja['forma'], string> = {
  renueva: 'bg-[linear-gradient(100deg,#f1f5df,#d5e0ab)] text-[#26341c] shadow-[inset_0_0_0_1px_rgb(90_111_55/.25)]',
  revision: 'bg-[linear-gradient(100deg,#fdf5e0,#f5dc9f)] text-[#3b270c] shadow-[inset_0_0_0_1px_rgb(200_145_44/.3)]',
  invitacion: 'bg-[linear-gradient(100deg,#fdf1e2,#f6d3b3)] text-[#2a140a] shadow-[inset_0_0_0_1px_rgb(201_103_58/.25)]',
  pausa: 'bg-[#2a140a] text-[#fff3e6]',
  problema: 'bg-[linear-gradient(100deg,#fbe9e4,#f3c9bf)] text-[#6b1c15] shadow-[inset_0_0_0_1px_rgb(168_50_42/.25)]',
}
const CHIP: Record<Franja['forma'], string> = {
  renueva: 'bg-[#5a6f37] text-white',
  revision: 'bg-[#c8912c] text-white',
  invitacion: 'bg-principal text-principal-texto',
  pausa: 'bg-[#ecc46a] text-[#2a140a]',
  problema: 'bg-[#a8322a] text-white',
}

/** Avisa sin ganarle al saludo, que es lo primero del Inicio. Título arriba y qué hacer abajo, a todo el ancho (Lau, 23/12). */
function Banner({ f, celular, ir, cerrar, className }: { f: Franja; celular: boolean; ir: () => void; cerrar?: () => void; className?: string }) {
  const quieto = useReducedMotion()
  const reloj = f.forma === 'pausa' && f.iso && <Reloj hasta={f.iso} />
  const boton = f.boton && (
    <button
      type="button"
      onClick={ir}
      className={cn(
        'h-11 shrink-0 rounded-full px-5 text-[15px] font-bold whitespace-nowrap transition-[filter,transform] hover:brightness-95 active:scale-[0.97]',
        celular && 'flex-1 px-3',
        f.forma === 'renueva' ? 'bg-[#3a4f2a] text-white' : 'bg-principal text-principal-texto',
      )}
    >
      {f.boton}
    </button>
  )
  const x = cerrar && (
    <button
      type="button"
      onClick={cerrar}
      aria-label={f.cierra === 'hasta-manana' ? 'Ahora no, recordámelo mañana' : 'Cerrar el aviso'}
      title={f.cierra === 'hasta-manana' ? 'Ahora no' : 'Cerrar'}
      className={cn('grid shrink-0 place-items-center rounded-full opacity-60 hover:bg-black/5 hover:opacity-100', celular ? 'absolute top-0.5 right-0.5 size-11' : '-ml-2 size-10')}
    >
      <Icono nombre="Cerrar" tamano={16} />
    </button>
  )
  const dice = (
    <div role="status" className={cn('min-w-0', !celular && 'flex-1')}>
      <p className={cn('text-[16.5px] leading-tight font-bold text-pretty', celular && cerrar && 'pr-8')}>{f.titulo}</p>
      <p className={cn('mt-1 text-[14.5px] leading-snug text-pretty opacity-90', celular && 'text-balance')}>{f.texto}</p>
    </div>
  )
  return (
    <motion.section
      aria-label="Tu plan"
      initial={quieto ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: CURVA }}
      className={cn('relative w-full rounded-[20px]', celular ? 'p-4' : 'mx-auto flex min-h-[68px] ancho-pagina items-center gap-4 py-2.5 pr-3 pl-3.5', FONDO[f.forma], className)}
    >
      {celular ? (
        <>
          {dice}
          {f.forma === 'revision' && <Avance className="mt-3.5" />}
          {boton && <div className="mt-3 flex items-center gap-3">{reloj}{boton}</div>}
        </>
      ) : (
        <>
          <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', CHIP[f.forma])}>
            {f.forma === 'pausa' ? <DosBarras /> : f.forma === 'renueva' ? <Tarjeta /> : <Icono nombre={f.forma === 'invitacion' ? 'Agenda' : 'Comprobante'} tamano={16} />}
          </span>
          {dice}
          {f.forma === 'revision' && <Avance className="w-[330px] shrink-0" />}
          {reloj}
          {boton}
        </>
      )}
      {x}
    </motion.section>
  )
}

const DosBarras = () => (
  <svg aria-hidden viewBox="0 0 16 16" className="size-5"><path d="M5.5 3.5v9M10.5 3.5v9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
)
const Tarjeta = () => (
  <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="2.5" y="4.5" width="15" height="11" rx="2.5" /><path d="M2.5 8.500h15M6 12.500h3" /></svg>
)

/** Por dónde va la transferencia: enviada, en revisión, confirmada. */
function Avance({ className }: { className?: string }) {
  const quieto = useReducedMotion()
  return (
    <ol aria-label="Cómo va tu transferencia" className={cn('grid grid-cols-3 text-center text-[13px] font-semibold', className)}>
      {['Enviado', 'En revisión', 'Confirmado'].map((t, i) => (
        <li key={t} aria-current={i === 1 ? 'step' : undefined} className={cn('relative', i === 2 && 'opacity-70')}>
          {i > 0 && <span aria-hidden className={cn('absolute top-[8px] right-[calc(50%+13px)] left-[calc(-50%+13px)] h-[2px] rounded-full', i === 1 ? 'bg-[#9d7024]' : 'bg-[#9d7024]/30')} />}
          <span aria-hidden className={cn('relative mx-auto mb-1 grid size-[18px] place-items-center rounded-full', i === 0 ? 'bg-[#9d7024] text-white' : 'shadow-[inset_0_0_0_2px_#9d7024]')}>
            {i === 0 && <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m3.500 8.500 3 3 6-7" /></svg>}
            {i === 1 && <motion.span className="size-2 rounded-full bg-[#9d7024]" animate={quieto ? undefined : { scale: [1, 0.6, 1] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }} />}
          </span>
          {t}
        </li>
      ))}
    </ol>
  )
}

/** El mismo reloj del Plan, en chico (Lau, 29/12: había dos distintos). */
function Reloj({ hasta }: { hasta: string }) {
  const falta = useCuentaAtras(hasta)
  return falta && <Casillas chica falta={falta} />
}
