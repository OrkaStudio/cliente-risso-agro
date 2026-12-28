import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { MENSAJE_CAMBIAR, MENSAJE_INVITACION, mensajeDelToque } from '../../../supabase/functions/_shared/acceso/confirmar'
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
  // A quien viene de una invitación y nunca tuvo contraseña no se le habla de cambiarla.
  const t = llega?.invitacion
    ? { mensaje: MENSAJE_INVITACION, titulo: 'Elegí tu contraseña', boton: 'Elegir contraseña' }
    : { mensaje: MENSAJE_CAMBIAR, titulo: 'Cambiá tu contraseña', boton: 'Cambiar contraseña' }
  const respuesta = mensajeDelToque({ tipo: 'link', url: '', app: '', cambio: !llega?.invitacion })
  const abrir = () => {
    window.open(`https://wa.me/${WHATSAPP_TROPERO}?text=${encodeURIComponent(t.mensaje)}`, '_blank', 'noopener')
    setAbierto(true)
  }
  const cambieDeNumero = {
    texto: '¿Cambiaste de número?',
    boton: (
      <BotonChico type="button" onClick={() => navigate('/cambie-de-numero')}>
        Te ayudamos
      </BotonChico>
    ),
  }

  if (abierto)
    return (
      <AccesoLayout tituloCelu="Tu contraseña." encabezado={{ titulo: 'Ahora tocá este botón', bajada: 'Te llega a WhatsApp apenas mandás el mensaje.' }}>
        {/* Es un dibujo de lo que le llega, no un botón: va oculto a los lectores y no responde. */}
        <div aria-hidden className="mx-auto w-full max-w-[300px] rounded-[20px] bg-white p-1.5 shadow-[0_18px_40px_-22px_rgb(120_60_10/.55),inset_0_0_0_1px_rgb(51_38_26/.08)]">
          <img src={respuesta.imagen} alt="" width={1200} height={628} className="h-auto w-full rounded-[15px]" />
          <p className="px-3 py-2.5 text-[14px] leading-snug whitespace-pre-line text-texto-suave">{respuesta.texto}</p>
          <p className="rounded-[14px] py-3 text-center text-[16.5px] font-bold text-principal ring-2 ring-principal ring-inset">{respuesta.enlace?.titulo}</p>
        </div>
        <Preguntas
          filas={[
            {
              texto: '¿No te llegó?',
              boton: (
                <BotonChico type="button" onClick={abrir}>
                  Mandalo de nuevo
                </BotonChico>
              ),
            },
            cambieDeNumero,
          ]}
        />
      </AccesoLayout>
    )

  return (
    <AccesoLayout tituloCelu="Tu contraseña." encabezado={{ titulo: t.titulo, bajada: 'Primero validamos que el número es tuyo: mandanos el WhatsApp que ya está escrito.' }}>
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
