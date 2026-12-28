import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { MENSAJE_INVITACION, MENSAJE_VOLVER } from '../../../supabase/functions/_shared/acceso/confirmar'
import { AccesoLayout, Preguntas } from './acceso-layout'
import { WHATSAPP_TROPERO } from './reglas'

/**
 * Me olvidé la contraseña (o la cuenta es de antes y nunca tuvo), con el canal del botón: escribe la persona. Meta no
 * nos deja iniciar ese chat sin una plantilla de autenticación; contestarle, sí. El mensaje llega firmado desde su
 * número y el link para elegir la contraseña vuelve a ese mismo chat (Lau, 28/12). Una cosa por vez: primero
 * mandar el mensaje, después tocar el botón que vuelve.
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
          ? { titulo: 'Tocá este botón en WhatsApp', bajada: 'Te lo mandamos al mismo chat.' }
          : { titulo: 'Elegí una contraseña nueva', bajada: 'Mandanos el WhatsApp que ya está escrito.' }
      }
    >
      {abierto && (
        // Es un dibujo de lo que le llega, no un botón: va oculto a los lectores y no responde.
        <div aria-hidden className="mx-auto flex w-full max-w-[290px] flex-col overflow-hidden rounded-[20px] rounded-bl-[6px] bg-white shadow-[0_14px_34px_-20px_rgb(120_60_10/.5),inset_0_0_0_1px_rgb(51_38_26/.1)]">
          <span className="px-4 py-3 text-[14.5px] text-texto-suave">Tocá el botón y elegila.</span>
          <span className="border-t border-[#33261a]/10 py-3.5 text-center text-[17px] font-bold text-principal">Elegir mi contraseña</span>
        </div>
      )}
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
