import { useLocation, useNavigate } from 'react-router-dom'
import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { MENSAJE_CAMBIAR, MENSAJE_INVITACION } from '../../../supabase/functions/_shared/acceso/confirmar'
import { AccesoLayout, Preguntas } from './acceso-layout'
import { WHATSAPP_TROPERO } from './reglas'

/**
 * Me olvidé la contraseña (o la cuenta es de antes y nunca tuvo), con el canal del botón: escribe la persona. Meta no
 * nos deja iniciar ese chat sin una plantilla de autenticación; contestarle, sí. El mensaje llega firmado desde su
 * número y el link para elegir la contraseña vuelve a ese mismo chat (Lau, 28/12). Después de tocar el botón no
 * hay otra pantalla: sigue todo en WhatsApp.
 */
export function RecuperarPorWhatsapp() {
  const navigate = useNavigate()
  const llega = useLocation().state as { celular?: string; invitacion?: string } | null
  // A quien viene de una invitación y nunca tuvo contraseña no se le habla de cambiarla.
  const t = llega?.invitacion
    ? { mensaje: MENSAJE_INVITACION, titulo: 'Elegí tu contraseña', boton: 'Elegir contraseña' }
    : { mensaje: MENSAJE_CAMBIAR, titulo: 'Cambiá tu contraseña', boton: 'Cambiar contraseña' }
  const abrir = () => {
    window.open(`https://wa.me/${WHATSAPP_TROPERO}?text=${encodeURIComponent(t.mensaje)}`, '_blank', 'noopener')
  }
  const cambieDeNumero = {
    texto: '¿Cambiaste de número?',
    boton: (
      <BotonChico type="button" onClick={() => navigate('/cambie-de-numero')}>
        Te ayudamos
      </BotonChico>
    ),
  }

  return (
    <AccesoLayout tituloCelu="Tu contraseña." encabezado={{ titulo: t.titulo, bajada: 'Tocá el botón para continuar: validamos tu número por WhatsApp.' }}>
      <BotonPrincipal type="button" icono="Celular" logo={<LogoWhatsapp className="size-6" />} onClick={abrir}>
        {t.boton}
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
          cambieDeNumero,
        ]}
      />
    </AccesoLayout>
  )
}
