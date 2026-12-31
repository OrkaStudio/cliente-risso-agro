import { LogoWhatsapp } from '@/components/tropero/aviso-partes'
import { Logo } from '@/components/tropero/logo'
import { useAuth } from '@/features/auth/auth-context'
import { ListaCambiarCuenta } from '@/features/empresa/elegir-cuenta'
import { useCuentas, useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'
import { useNombreDelDueno, useSinSubir } from './api'
import { Aurora, BotonBlanco, PANEL, RELIEVE } from './plan/piezas'
import { SuCampo } from './plan/su-campo'
import { textoSinSubirPausada } from './reglas'

/**
 * La cuenta está en pausa, para un invitado (COB-03, TRO-96). No se le dice que falta pagar: eso es del dueño
 * (Lau, 30/12). Sabe que está en pausa, que lo suyo está guardado y quién la reactiva; si está en otras
 * cuentas, cambia. El dueño va a su Plan (require-cuenta-activa).
 */
export function CuentaPausada() {
  const { signOut } = useAuth()
  const { data: membresia } = useEmpresa()
  const { data: cuentas } = useCuentas()
  const sinSubir = textoSinSubirPausada(useSinSubir())
  const duenio = useNombreDelDueno()
  const empresa = membresia?.empresa?.nombre ?? 'este campo'
  const varias = (cuentas?.cuentas.length ?? 0) > 1
  const pila = duenio?.split(' ')[0]
  // Sin número: WhatsApp le deja elegir a quién mandárselo.
  const avisar = `https://wa.me/?text=${encodeURIComponent(`Hola${pila ? ` ${pila}` : ''}, quise entrar a Troppero y la cuenta de ${empresa} está en pausa. ¿La podés reactivar, así sigo cargando?`)}`
  return (
    <main className="flex min-h-[100dvh] flex-col items-center gap-6 bg-fondo px-4 pt-7 pb-[max(24px,env(safe-area-inset-bottom))] md:px-8 md:pt-9">
      <Logo alto={26} />
      <div className="my-auto flex w-full max-w-[560px] flex-col gap-3">
        <section role="status" aria-label="Cuenta en pausa" className="relative isolate flex flex-col overflow-hidden rounded-[24px] bg-[#f3d9c2] px-4 pt-7 pb-4 text-center text-[#2a140a] md:px-7 md:pt-8 md:pb-7">
          <Aurora />
          <h1 className="titulo-display text-[32px] !leading-[1.04] text-balance max-[375px]:text-[28px] md:text-[40px]">La cuenta <span className="inline-block">de {empresa}</span> está en pausa</h1>
          <p className="mx-auto mt-2 max-w-[400px] text-[16.500px] leading-snug font-medium text-balance">Todo lo que cargaste está guardado</p>
          <SuCampo enPausa dice="nombre" foto="min-h-[170px] md:min-h-[200px]" className="mt-5" />
          {/* El que atiende varios campos sigue trabajando en los otros (Lau, 31/12). */}
          {varias && <div className={cn(PANEL, 'mt-3 overflow-hidden rounded-[20px] text-left')}><ListaCambiarCuenta otras /></div>}
          <p className={cn(PANEL, 'mt-3 rounded-[20px] px-5 py-4 text-[16.5px] leading-snug font-medium text-balance')}>
            Cuando <b className="font-extrabold">{duenio ?? 'el dueño'}</b> reactive la cuenta, vas a poder seguir desde donde dejaste.
          </p>
          <div className="mt-4 flex flex-col gap-2.5 md:flex-row-reverse">
            <a href={avisar} target="_blank" rel="noopener noreferrer" className={cn(RELIEVE, 'flex h-14 items-center justify-center gap-2.5 rounded-full px-6 text-[16.500px] font-bold text-white transition-[filter,transform] hover:brightness-105 active:scale-[0.98] md:flex-[1.600]')}>
              <LogoWhatsapp className="size-[21px]" />
              Avisarle {pila ? `a ${pila}` : 'al dueño'}
            </a>
            <BotonBlanco className="h-14 md:flex-1" onClick={() => void signOut()}>Salir</BotonBlanco>
          </div>
        </section>
        {sinSubir && <p className="rounded-[18px] bg-estado-atencion-suave px-4 py-3 text-[15px] leading-snug text-texto">{sinSubir}</p>}
      </div>
    </main>
  )
}
