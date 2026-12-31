import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import './index.css'
import { queryClient } from '@/lib/query-client'
import { AuthProvider } from '@/features/auth/auth-context'
import { router } from '@/app/router'
import { Toaster } from '@/components/ui/sonner'
import { instalarHundir } from '@/lib/hundir'
import { escucharInstalacion } from '@/lib/instalar'
import { escucharErrores } from '@/lib/errores'

// Commit del build, invisible: se lee con `document.documentElement.dataset.build`
// (DevTools) para saber qué versión tiene un teléfono con la PWA cacheada.
document.documentElement.dataset.build = __BUILD_SHA__

// Lo que se rompa sin que nadie lo ataje le llega al equipo.
escucharErrores()

// Todo botón se hunde al apretarlo y rebota al soltarlo (también los escritos a mano).
instalarHundir()

// Chrome avisa una sola vez, al cargar, que se puede instalar: se guarda para el botón de Configuración.
escucharInstalacion()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        {/* reducedMotion="user": si el teléfono tiene "reducir movimiento"
            activado, framer no anima (UI instantánea) — accesibilidad + menos
            trabajo en equipos lentos. */}
        <MotionConfig reducedMotion="user">
          <RouterProvider router={router} />
          <Toaster />
        </MotionConfig>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)

// El color de espera de index.html (sin el blanco al recargar) sale apenas
// React pintó el primer cuadro: desde ahí manda la escena de verdad.
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('pre-auth')))
