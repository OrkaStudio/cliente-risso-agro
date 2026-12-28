import { AnimatePresence, motion } from 'framer-motion'
import { useLocation, useOutlet } from 'react-router-dom'
import { BarraAcceso, FondoLanding } from './marco-acceso'

/**
 * El marco de las pantallas de acceso: el fondo de la landing y la barra con el logo no
 * se mueven al navegar (Lau, 13/11); sólo cambia el formulario, con un fundido corto.
 */
export function FondoAcceso() {
  const { pathname } = useLocation()
  const outlet = useOutlet()
    // Una sola columna (Lau, 30/11): la barra arriba y el formulario centrado sobre el fondo de la landing.
    return (
      <>
        <div className="relative isolate flex h-full flex-col overflow-y-auto px-5 pt-[max(14px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] [font-family:Geist,Inter,sans-serif] md:px-[clamp(32px,4vw,56px)] md:pt-7 md:pb-7 [@media(max-height:820px)]:md:pt-4 [@media(max-height:820px)]:md:pb-3">
          <FondoLanding />
          <BarraAcceso conSalida={!pathname.startsWith('/invitacion/') && pathname !== '/login/contrasena'} />
          <div className="flex flex-1 items-center justify-center py-6 md:py-6 [@media(max-height:820px)]:py-3 [@media(max-height:760px)]:py-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={pathname}
                className="flex w-full justify-center"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
                exit={{ opacity: 0, y: -6, transition: { duration: 0.14, ease: 'easeOut' } }}
              >
                {outlet}
              </motion.div>
            </AnimatePresence>
          </div>
          {/* El mismo alto que la barra, abajo: así el formulario queda en el centro óptico de la pantalla. */}
          <div aria-hidden className="h-11 shrink-0 [@media(max-height:1000px)]:hidden" />
        </div>
      </>
    )
}
