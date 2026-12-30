// Archivo de composición de rutas (define componentes lazy + exporta el router).
// No es un módulo de componentes para Fast Refresh → desactivamos la regla acá.
/* eslint-disable react-refresh/only-export-components */
import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate, useParams } from 'react-router-dom'
import { ErrorNuevaVersion } from '@/app/error-nueva-version'
import { NoEncontrada } from '@/app/pantalla-aviso'
import { SeccionPermitida } from '@/app/seccion-permitida'
import { CodigoPage } from '@/features/acceso/codigo-page'
import { ContrasenaPage } from '@/features/acceso/contrasena-page'
import { CrearCuentaPage } from '@/features/acceso/crear-cuenta-page'
import { CambieDeNumeroPage } from '@/features/acceso/cambie-de-numero-page'
import { PedidoConsumidorPage } from '@/features/acceso/pedido-consumidor-page'
import { EntrarPage } from '@/features/acceso/entrar-page'
import { ElegirPage } from '@/features/acceso/elegir-page'
import { EsperarWhatsappPage } from '@/features/acceso/esperar-whatsapp-page'
import { FondoAcceso } from '@/features/acceso/fondo-acceso'
import { RecuperarPage } from '@/features/acceso/recuperar-page'
import { TeInvitaronPage } from '@/features/acceso/te-invitaron-page'
import { componenteOnboarding, onboardingListo, precargarOnboarding } from '@/features/onboarding/precarga'
import { ProtectedRoute } from '@/features/auth/protected-route'
import { RequireEmpresa } from '@/features/auth/require-empresa'
import { RequireMapa } from '@/features/mapa/require-mapa'
import { RequireCuentaActiva } from '@/features/cobro/require-cuenta-activa'
import { ResponsiveShell } from '@/app/responsive-shell'

// Los shells también se cargan al entrar: el login, el registro y el
// onboarding no necesitan la barra de Oficina ni el Modo Campo (manga, RFID,
// base offline), y antes bajaban todo eso de entrada. Offline no cambia nada:
// el service worker precachea todos los chunks.
const AppShell = lazy(() => import('@/app/app-shell').then((m) => ({ default: m.AppShell })))
const CampoShell = lazy(() => import('@/app/campo-shell').then((m) => ({ default: m.CampoShell })))

// Code-splitting por ruta: el código de cada sección se carga al entrar, no en
// el bundle inicial (login). El AppShell envuelve el <Outlet> en <Suspense>.
const InicioPage = lazy(() =>
  import('@/features/inicio/inicio-page').then((m) => ({
    default: m.InicioPage,
  })),
)
const AnimalesPage = lazy(() =>
  import('@/features/hacienda/tropero/rodeo-page').then((m) => ({
    default: m.RodeoPage,
  })),
)
const FichaAnimalPage = lazy(() =>
  import('@/features/hacienda/tropero/ficha-page').then((m) => ({
    default: m.FichaPage,
  })),
)
const CamposPage = lazy(() =>
  import('@/features/campos/tropero/campos-page').then((m) => ({ default: m.CamposPage })),
)
// Las páginas viejas del campo y del potrero se borraron (03/11): sus direcciones
// llevan a Campos, con ese campo elegido o la tarjeta de ese potrero abierta.
function CampoViejo() {
  const { id } = useParams()
  return <Navigate to={`/campos?campo=${id}`} replace />
}
function PotreroViejo() {
  const { id } = useParams()
  return <Navigate to={`/campos?potrero=${id}`} replace />
}
// Plata (rediseño, Figma página 35): la plata y los movimientos.
const AnaliticaPage = lazy(() => import('@/features/analitica/tropero/plata-page').then((m) => ({ default: m.PlataPage })))
const MovimientosPage = lazy(() => import('@/features/analitica/tropero/movimientos-page').then((m) => ({ default: m.MovimientosPage })))
const ConfiguracionPage = lazy(() => import('@/features/configuracion/configuracion-page').then((m) => ({ default: m.ConfiguracionPage })))
const AgendaPage = lazy(() =>
  import('@/features/agenda/tropero/agenda-page').then((m) => ({
    default: m.AgendaPage,
  })),
)
const CampoInicioPage = lazy(() =>
  import('@/features/campo/inicio-page').then((m) => ({
    default: m.CampoInicioPage,
  })),
)
const CamposCelu = lazy(() => import('@/features/campo/campos-celu').then((m) => ({ default: m.CamposCelu })))
const ConfiguracionCelu = lazy(() => import('@/features/campo/configuracion-celu').then((m) => ({ default: m.ConfiguracionCelu })))
const AnimalCelu = lazy(() => import('@/features/campo/animal-celu').then((m) => ({ default: m.AnimalCelu })))
const HaciendaCelu = lazy(() => import('@/features/campo/hacienda-celu').then((m) => ({ default: m.HaciendaCelu })))
const PlataPage = lazy(() =>
  import('@/features/campo/plata-celu').then((m) => ({
    default: m.PlataCelu,
  })),
)
const OnboardingPage = lazy(() =>
  precargarOnboarding().then(() => ({ default: componenteOnboarding() })),
)

/**
 * El onboarding: si el registro ya lo bajó (lo normal), se dibuja directo, sin
 * pasar por Suspense — el pase del registro al onboarding no tiene cortes. Si
 * se entra por la URL sin haberlo bajado, `lazy` como siempre.
 */
function OnboardingRuta() {
  return (
    onboardingListo() ?? (
      <Suspense fallback={null}>
        <OnboardingPage />
      </Suspense>
    )
  )
}

const TutorialMapaPage = lazy(() =>
  import('@/features/mapa/tutorial-page').then((m) => ({ default: m.TutorialMapaPage })),
)
const AsistenteMuestra = lazy(() =>
  import('@/features/campos/tropero/asistente-muestra').then((m) => ({ default: m.AsistenteMuestra })),
)
const LegalesPage = lazy(() =>
  import('@/features/legales/legales-page').then((m) => ({ default: m.LegalesPage })),
)
const ListoMuestra = lazy(() =>
  import('@/components/tropero/listo-muestra').then((m) => ({ default: m.ListoMuestra })),
)
const AvisosMuestra = lazy(() =>
  import('@/components/tropero/avisos-muestra').then((m) => ({ default: m.AvisosMuestra })),
)
const BarraCeluMuestra = lazy(() =>
  import('@/components/tropero/barra-celu-muestra').then((m) => ({ default: m.BarraCeluMuestra })),
)
const AccesosMuestra = lazy(() => import('@/components/tropero/accesos-muestra').then((m) => ({ default: m.AccesosMuestra })))
const MuestraPage = lazy(() =>
  import('@/components/tropero/muestra-page').then((m) => ({ default: m.MuestraPage })),
)

export const router = createBrowserRouter([
  // Sólo en desarrollo: los componentes de Troppero juntos (/estilo).
  ...(import.meta.env.DEV
    ? [
        { path: '/estilo', element: <Suspense fallback={null}><MuestraPage /></Suspense> },
        { path: '/estilo/listo', element: <Suspense fallback={null}><ListoMuestra /></Suspense> },
        { path: '/estilo/asistente', element: <Suspense fallback={null}><AsistenteMuestra /></Suspense> },
        { path: '/estilo/barra-celu', element: <Suspense fallback={null}><BarraCeluMuestra /></Suspense> },
        { path: '/estilo/accesos', element: <Suspense fallback={null}><AccesosMuestra /></Suspense> },
        { path: '/estilo/avisos', element: <Suspense fallback={null}><AvisosMuestra /></Suspense> },
        // La muestra vieja del plan se reemplazó por la pantalla real (Lau, 19/12).
        { path: '/estilo/plan', element: <Navigate to="/configuracion?tab=plan" replace /> },
      ]
    : []),
  // Acceso (A1–A6): se entra con celular y contraseña; el código confirma el celular al crear
  // la cuenta, al aceptar una invitación y al recuperar la contraseña. Comparten la foto
  // y el sello (FondoAcceso), que no se recargan al pasar de una pantalla a otra.
  {
    element: <FondoAcceso />,
    errorElement: <ErrorNuevaVersion />,
    children: [
      { path: '/login', element: <EntrarPage /> },
      { path: '/login/codigo', element: <CodigoPage /> },
      // Con el botón de WhatsApp: esperar el toque, y el link que llega para elegir la contraseña.
      { path: '/login/whatsapp', element: <EsperarWhatsappPage /> },
      { path: '/login/elegir/:token', element: <ElegirPage /> },
      { path: '/login/recuperar', element: <RecuperarPage /> },
      // A6: elegir la contraseña, ya con la sesión abierta.
      { path: '/login/contrasena', element: <ContrasenaPage /> },
      { path: '/registro', element: <CrearCuentaPage /> },
      // A4: el link que manda el dueño desde Personas.
      { path: '/invitacion/:token', element: <TeInvitaronPage /> },
      // A5 (afuera): qué hacer si cambiaste de número.
      { path: '/cambie-de-numero', element: <CambieDeNumeroPage /> },
      // Botones de arrepentimiento y de baja (COB-12): sin sesión, por ley.
      { path: '/arrepentimiento', element: <PedidoConsumidorPage tipo="arrepentimiento" /> },
      { path: '/baja-de-servicio', element: <PedidoConsumidorPage tipo="baja" /> },
    ],
  },
  // Términos, privacidad y su resumen: abiertos, sin sesión.
  { path: '/legales', element: <Suspense fallback={null}><LegalesPage doc="resumen" /></Suspense> },
  { path: '/terminos', element: <Suspense fallback={null}><LegalesPage doc="terminos" /></Suspense> },
  { path: '/privacidad', element: <Suspense fallback={null}><LegalesPage doc="privacidad" /></Suspense> },
  // Los links viejos de recuperar van a la pantalla nueva.
  { path: '/recuperar', element: <Navigate to="/login/recuperar" replace /> },
  { path: '/restablecer', element: <Navigate to="/login/recuperar" replace /> },
  {
    element: <ProtectedRoute />,
    errorElement: <ErrorNuevaVersion />,
    children: [
      {
        // El número ya no se cambia desde adentro (Lau, 25/11): lo cambia el equipo.
        // Los links viejos van a Tu cuenta, donde está «Escribinos».
        path: '/mi-cuenta/numero',
        element: <Navigate to="/configuracion?tab=cuenta" replace />,
      },
      {
        // Recién registrado, sin empresa todavía: arma la suya acá.
        path: '/onboarding',
        element: (
          <OnboardingRuta />
        ),
      },
      {
        // Usuario sin membresía → onboarding; con empresa → la app.
        element: <RequireEmpresa />,
        children: [
          {
            // Módulo 3 · el tutorial para ubicar los campos y potreros en el mapa.
            path: 'mapa',
            element: (
              <Suspense fallback={null}>
                <TutorialMapaPage />
              </Suspense>
            ),
          },
          {
            path: 'mapa/:campoId',
            element: (
              <Suspense fallback={null}>
                <TutorialMapaPage />
              </Suspense>
            ),
          },
          {
            // Cuenta pausada (COB-03): todo lleva a pagar, salvo Configuración.
            element: <RequireCuentaActiva />,
            children: [
          {
            // Primero el campo: sin el mapa sólo andan el Inicio y Campos.
            element: <RequireMapa />,
            children: [
          {
            // Gate por dispositivo: misma web, distinta navegación según el equipo.
            // Un móvil cae al Modo Campo; escritorio ve el Modo Oficina completo.
            element: <ResponsiveShell />,
            children: [
          {
            // Modo Oficina (escritorio) — shell con sidebar.
            element: (
              <Suspense fallback={null}>
                <AppShell />
              </Suspense>
            ),
            children: [
              {
              // Cada uno ve lo que el dueño le habilitó (Configuración → Personas).
              element: <SeccionPermitida />,
              children: [
              { index: true, element: <InicioPage /> },
              { path: 'hacienda', element: <AnimalesPage /> },
              { path: 'hacienda/:id', element: <FichaAnimalPage /> },
              { path: 'campos', element: <CamposPage /> },
              { path: 'campos/:id', element: <CampoViejo /> },
              // Compat: la sección Potreros se unificó dentro de Campos.
              { path: 'potreros', element: <Navigate to="/campos" replace /> },
              { path: 'potrero/:id', element: <PotreroViejo /> },
              { path: 'analitica', element: <AnaliticaPage /> },
              { path: 'analitica/movimientos', element: <MovimientosPage /> },
              { path: 'agenda', element: <AgendaPage /> },
              // Compat: la sección Cheques se unificó en Agenda (cheque = filtro).
              { path: 'cheques', element: <Navigate to="/agenda" replace /> },
              { path: 'configuracion', element: <ConfiguracionPage /> },
              // Una dirección que no existe: se dice, dentro de la app, con el camino al Inicio.
              { path: '*', element: <NoEncontrada /> },
              ],
              },
            ],
          },
              {
                // Modo Campo (móvil) — shell con nav inferior.
                element: (
                  <Suspense fallback={null}>
                    <CampoShell />
                  </Suspense>
                ),
                children: [
                  {
                  element: <SeccionPermitida />,
                  children: [
                  { path: 'campo', element: <CampoInicioPage /> },
                  // La manga, el lector de caravanas y la recorrida salieron de la app (Lau, 18/11:
                  // se hacen por WhatsApp con el bot; el código está en archivo/). Un enlace viejo va a Hoy.
                  { path: 'campo/manga', element: <Navigate to="/campo" replace /> },
                  { path: 'campo/lector', element: <Navigate to="/campo" replace /> },
                  { path: 'campo/recorrida', element: <Navigate to="/campo" replace /> },
                  { path: 'campo/plata', element: <PlataPage /> },
                  // Para mirar (Lau, 17/11): los campos y sus potreros, y la hacienda con su buscador.
                  { path: 'campo/campos', element: <CamposCelu /> },
                  { path: 'campo/campos/:id', element: <CamposCelu /> },
                  { path: 'campo/hacienda', element: <HaciendaCelu /> },
                  { path: 'campo/hacienda/:id', element: <AnimalCelu /> },
                  // El Historial se reemplazó por «Lo que cargaste» en Hoy (Lau, 16/11).
                  { path: 'campo/historial', element: <Navigate to="/campo" replace /> },
                  // El celular no tiene Agenda propia (auditoría del 7/12, MOV-03): los pagos y cobros que
                  // vienen están en Plata, en «Lo que viene». La dirección lleva ahí, no a «No encontramos».
                  { path: 'campo/agenda', element: <Navigate to="/campo/plata#lo-que-viene" replace /> },
                  { path: 'campo/cheques', element: <Navigate to="/campo/plata#lo-que-viene" replace /> },
                  ],
                  },
                  // Configuración (el engranaje del encabezado): la tiene todo el que entra, sin permisos de sección.
                  { path: 'campo/configuracion', element: <ConfiguracionCelu /> },
                  // Una dirección del celular que no existe: se dice dentro del celular, no en el marco de la compu.
                  { path: 'campo/*', element: <NoEncontrada /> },
                ],
              },
            ],
          },
            ],
          },
            ],
          },
        ],
      },
    ],
  },
])
