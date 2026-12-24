// Las cuentas de antes entraban sólo con código. Mientras tienen la sesión abierta se les
// pide crear la contraseña (Fran, 22/12): así, el día que salgan, entran sin depender del
// código. Va arriba de cada sección, como «Acá mirás», y se puede dejar para la semana próxima.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icono } from '@/components/tropero/icono'
import { useAuth } from '@/features/auth/auth-context'
import { accesoDeNiveles } from '@/features/empresa/secciones'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'
import { eligioContrasena, mostrarAvisoContrasena } from './reglas'

const POSPUESTO = 'troppero.aviso-contrasena.v1'

function leerPospuesto(userId: string): number | null {
  try {
    const v = JSON.parse(localStorage.getItem(POSPUESTO) ?? 'null') as { userId?: string; ms?: number } | null
    return v?.userId === userId && typeof v.ms === 'number' ? v.ms : null
  } catch {
    return null
  }
}

export function AvisoContrasena({ className }: { className?: string }) {
  const { user } = useAuth()
  const { data: m } = useEmpresa()
  const navigate = useNavigate()
  const [pospuestoMs, setPospuestoMs] = useState(() => (user ? leerPospuesto(user.id) : null))
  // La hora, una vez al montar: alcanza para saber si pasó la semana.
  const [ahoraMs] = useState(() => Date.now())

  if (!user || !m) return null
  const mostrar = mostrarAvisoContrasena({
    eligio: eligioContrasena(user.user_metadata),
    soloWhatsapp: accesoDeNiveles(m.niveles ?? null) === 'whatsapp',
    pospuestoMs,
    ahoraMs,
  })
  if (!mostrar) return null

  function posponer() {
    if (!user) return
    const ms = Date.now()
    try {
      localStorage.setItem(POSPUESTO, JSON.stringify({ userId: user.id, ms }))
    } catch {
      // Sin almacenamiento: se oculta igual hasta que recargue.
    }
    setPospuestoMs(ms)
  }

  return (
    <div role="note" aria-label="Creá tu contraseña" className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[16px] bg-superficie px-4 py-2.5 shadow-[inset_0_0_0_1px_var(--borde)]', className)}>
      <Icono nombre="Candado" tamano={16} className="shrink-0 text-texto-suave" />
      <p className="min-w-0 flex-1 basis-[220px] text-[14px] leading-snug text-texto">
        <b className="font-semibold">Creá tu contraseña.</b> <span className="text-texto-suave">Así, cuando salgas, entrás con tu celular y la contraseña.</span>
      </p>
      <span className="ml-auto flex shrink-0 items-center gap-1">
        <button type="button" onClick={posponer} className="inline-flex h-9 items-center rounded-full border-[1.5px] border-borde px-3 text-[13.5px] font-semibold text-texto-suave transition-colors duration-300 hover:bg-superficie-hundida">
          Ahora no
        </button>
        <button
          type="button"
          onClick={() => navigate('/login/contrasena', { state: { motivo: 'crear' } })}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-principal px-3.5 text-[13.5px] font-bold text-principal-texto transition-colors duration-300 hover:bg-principal/90"
        >
          Crearla
        </button>
      </span>
    </div>
  )
}
