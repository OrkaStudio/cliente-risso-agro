/**
 * Cómo está la cuenta, arriba de todo y en todos los momentos (Lau, 28/12): la etiqueta chica
 * dentro de la tarjeta no se veía, y una barra grande y plena era demasiado. El color dice la urgencia: verde anda, trigo hay algo por
 * hacer, rojo la cuenta está en pausa o por pausarse.
 */
import { Check, CircleAlert, Clock, Pause, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { mostrar } from './mostrar'
import { estadoDeCuenta, type EstadoDeCuenta, type MiPlan } from './momento'

const TONO: Record<EstadoDeCuenta['tono'], { caja: string; circulo: string }> = {
  bien: { caja: 'bg-estado-bien-suave text-estado-bien-texto shadow-[inset_0_0_0_1px_rgb(78_122_74/.18)]', circulo: 'bg-estado-bien' },
  atencion: { caja: 'bg-[#f9e9bf] text-[#5c3d0d] shadow-[inset_0_0_0_1px_rgb(201_138_28/.28)]', circulo: 'bg-[#a86e10]' },
  problema: { caja: 'bg-[#f8d9d2] text-[#7d2519] shadow-[inset_0_0_0_1px_rgb(178_58_42/.3)]', circulo: 'bg-estado-problema' },
}
const DIBUJO: Record<EstadoDeCuenta['dibujo'], LucideIcon> = { anda: Check, espera: Clock, alerta: CircleAlert, pausa: Pause, cancelada: X }

export function BannerEstado({ plan, cerrada, aviso, corto, titulo }: { /** Con más precisión que la del estado: «rechazó tu tarjeta». */ titulo?: string; /** En lugar del texto, cuando la fecha ya está abajo. */ corto?: string; /** Lo que acaba de pasar: toma el lugar del estado, no suma otro cartel (Lau, 28/12). */ aviso?: EstadoDeCuenta | null; plan: MiPlan; /** La sección con candado que tocó, en pausa. */ cerrada?: string }) {
  const e = aviso ?? estadoDeCuenta(plan)
  const t = TONO[e.tono]
  const caja = useRef<HTMLElement>(null)
  // Lo que acaba de pasar tiene que verse: tocó un botón de abajo y el cartel está arriba.
  const nuevo = aviso?.titulo
  useEffect(() => {
    if (nuevo && caja.current) mostrar(caja.current, 240)
  }, [nuevo])
  const Dibujo = DIBUJO[e.dibujo]
  return (
    <section ref={caja} role="status" aria-label="Estado de tu cuenta" className={cn('flex items-center justify-center gap-2.5 rounded-[16px] px-4 py-2', t.caja)}>
      <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-white', t.circulo)}>
        <Dibujo aria-hidden className="size-[15px]" strokeWidth={2.6} fill={e.dibujo === 'pausa' ? 'currentColor' : 'none'} />
      </span>
      <p className="min-w-0 text-[14.5px] leading-[1.3] font-medium md:text-[15px]">
        <b className="font-extrabold max-md:block md:mr-2">{(!aviso && titulo) || e.titulo}</b>
        {cerrada && e.dibujo === 'pausa' ? `Pagá y se abre ${cerrada}` : ((!aviso && corto) || e.texto)}
      </p>
    </section>
  )
}
