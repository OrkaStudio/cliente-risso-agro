import { useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { Icono } from '@/components/tropero/icono'
import { cn } from '@/lib/utils'
import { MENSAJE_INVITACION, MENSAJE_VOLVER } from '../../../supabase/functions/_shared/acceso/confirmar'
import { AccesoLayout, Preguntas } from './acceso-layout'
import { WHATSAPP_TROPERO } from './reglas'

/**
 * Me olvidé la contraseña (o la cuenta es de antes y nunca tuvo), con el canal del botón: escribe la persona. Meta no
 * nos deja iniciar ese chat sin una plantilla de autenticación; contestarle, sí. El mensaje llega firmado desde su
 * número y el link para elegir la contraseña vuelve a ese mismo chat (Lau, 28/12). Los pasos son los de su borrador del 21/12.
 */
export function RecuperarPorWhatsapp() {
  const navigate = useNavigate()
  const llega = useLocation().state as { celular?: string; invitacion?: string } | null
  const [abierto, setAbierto] = useState(false)
  const link = `https://wa.me/${WHATSAPP_TROPERO}?text=${encodeURIComponent(llega?.invitacion ? MENSAJE_INVITACION : MENSAJE_VOLVER)}`
  return (
    <AccesoLayout tituloCelu="Tu contraseña." encabezado={{ titulo: 'Elegí tu contraseña', bajada: 'Escribinos desde el WhatsApp de tu cuenta y te mandamos el botón.' }}>
      <ol className="flex flex-col pt-2">
        <Paso n={1} estado={abierto ? 'hecho' : 'ahora'}>
          <BotonPrincipal type="button" icono="Celular" onClick={() => (window.open(link, '_blank', 'noopener'), setAbierto(true))}>
            {abierto ? 'Abrir de nuevo' : 'Abrir WhatsApp'}
          </BotonPrincipal>
        </Paso>
        <Paso n={2} estado={abierto ? 'ahora' : 'despues'} detalle="Ya está escrito">
          Tocá enviar
        </Paso>
        <Paso n={3} estado={abierto ? 'ahora' : 'despues'} detalle="Te llega en el mismo chat" ultimo>
          Tocá «Elegir mi contraseña»
        </Paso>
      </ol>
      <Preguntas
        filas={[
          {
            texto: '¿Te acordaste?',
            boton: (
              <BotonChico type="button" onClick={() => navigate('/login', { state: llega })}>
                Entrá
              </BotonChico>
            ),
          },
          {
            texto: '¿Cambiaste de número?',
            boton: (
              <BotonChico type="button" onClick={() => navigate('/cambie-de-numero')}>
                Te ayudamos
              </BotonChico>
            ),
          },
        ]}
      />
    </AccesoLayout>
  )
}

/** Un paso, unido al que sigue por una línea. El de ahora va lleno; el hecho, con tilde. */
function Paso({ n, estado, detalle, ultimo = false, children }: { n: number; estado: 'ahora' | 'despues' | 'hecho'; detalle?: string; ultimo?: boolean; children: ReactNode }) {
  const alto = detalle ? 'min-h-11' : 'min-h-16'
  return (
    <li className={cn('relative flex gap-4', !ultimo && 'pb-6')}>
      {!ultimo && <span aria-hidden className={cn('absolute top-0 bottom-0 left-[21px] w-0.5 translate-y-8', estado === 'hecho' ? 'bg-principal' : 'bg-borde')} />}
      <span className={cn('flex shrink-0 items-center', alto)}>
        <span aria-hidden className={cn('relative grid size-11 place-items-center rounded-full font-heading text-[18px] font-extrabold transition-colors', estado === 'despues' ? 'border-2 border-borde bg-superficie text-texto-suave' : 'bg-principal text-principal-texto')}>
          {estado === 'hecho' ? <Icono nombre="Guardar" tamano={16} /> : n}
        </span>
      </span>
      <div className={cn('flex min-w-0 flex-1 flex-col justify-center', alto)}>
        {detalle ? (
          <>
            <span className="text-[18px] leading-tight font-bold text-texto">{children}</span>
            <span className="text-[15px] text-texto-suave">{detalle}</span>
          </>
        ) : (
          children
        )}
      </div>
    </li>
  )
}
