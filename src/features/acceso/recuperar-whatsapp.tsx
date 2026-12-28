import { useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { cn } from '@/lib/utils'
import { MENSAJE_INVITACION, MENSAJE_VOLVER } from '../../../supabase/functions/_shared/acceso/confirmar'
import { AccesoLayout, Preguntas } from './acceso-layout'
import { WHATSAPP_TROPERO } from './reglas'

/**
 * Me olvidé la contraseña (o la cuenta es de antes y nunca tuvo), con el canal del botón: escribe la persona. Meta no
 * nos deja iniciar ese chat sin una plantilla de autenticación; contestarle, sí. El mensaje llega firmado desde su
 * número y el link para elegir la contraseña vuelve a ese mismo chat (Lau, 28/12). Se muestra lo que va a
 * ver en el chat: el mensaje que manda y el botón que tiene que tocar.
 */
export function RecuperarPorWhatsapp() {
  const navigate = useNavigate()
  const llega = useLocation().state as { celular?: string; invitacion?: string } | null
  const [abierto, setAbierto] = useState(false)
  const mensaje = llega?.invitacion ? MENSAJE_INVITACION : MENSAJE_VOLVER
  const link = `https://wa.me/${WHATSAPP_TROPERO}?text=${encodeURIComponent(mensaje)}`
  return (
    <AccesoLayout
      tituloCelu="Tu contraseña."
      encabezado={
        abierto
          ? { titulo: 'Seguí en WhatsApp', bajada: 'Mandá el mensaje y tocá el botón que te contestamos. Ahí elegís tu contraseña.' }
          : { titulo: 'Elegí una contraseña nueva', bajada: 'Escribinos desde tu número de Troppero: así sabemos que sos vos.' }
      }
    >
      <ol className="flex flex-col gap-4 rounded-[22px] bg-white/70 p-4 shadow-[inset_0_0_0_1px_rgb(51_38_26/.08)] md:p-5">
        <Paso n={1} titulo="Mandanos este mensaje" detalle="Ya está escrito: sólo tocá enviar.">
          <span className="ml-auto rounded-2xl rounded-br-[5px] bg-principal-suave px-3.5 py-2 text-[15px] text-texto">{mensaje}</span>
        </Paso>
        <Paso n={2} titulo="Tocá el botón de la respuesta" detalle="Te llega enseguida, al mismo chat.">
          {/* Es un dibujo de lo que le llega, no un botón: va oculto a los lectores y no responde. */}
          <span aria-hidden className="mr-auto flex w-[min(100%,250px)] flex-col overflow-hidden rounded-2xl rounded-bl-[5px] bg-superficie shadow-[inset_0_0_0_1px_rgb(51_38_26/.12)]">
            <span className="px-3.5 py-2 text-[14px] text-texto-suave">Tocá el botón de abajo 👇</span>
            <span className="flex items-center justify-center gap-2 border-t border-[#33261a]/10 bg-principal-suave py-2.5 text-[15px] font-bold text-principal">Elegir mi contraseña</span>
          </span>
        </Paso>
      </ol>
      <BotonPrincipal type="button" icono="Celular" onClick={() => (window.open(link, '_blank', 'noopener'), setAbierto(true))}>
        {abierto ? 'Abrir WhatsApp de nuevo' : 'Abrir WhatsApp'}
      </BotonPrincipal>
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

/** Un paso: qué hacer, una línea que lo aclara y, debajo, cómo se ve en el chat. */
function Paso({ n, titulo, detalle, children }: { n: number; titulo: string; detalle: string; children: ReactNode }) {
  return (
    <li className={cn('flex gap-3.5', n > 1 && 'border-t border-[#33261a]/10 pt-4')}>
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-principal text-[16px] font-bold text-principal-texto">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <p className="flex flex-col gap-0.5 pt-1">
          <span className="text-[17px] leading-tight font-bold text-texto">{titulo}</span>
          <span className="text-[14.5px] leading-snug text-texto-suave">{detalle}</span>
        </p>
        {children}
      </div>
    </li>
  )
}
