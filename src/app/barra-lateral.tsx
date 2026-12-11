import { useEffect, useRef, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import { Logo } from '@/components/tropero/logo'
import { useAuth } from '@/features/auth/auth-context'
import { useCampoElegido, useCampoEnLaUrl } from '@/features/campos/campo-elegido'
import { colorDeCampo } from '@/features/campos/use-campo-mapa'
import { nombreRol, puedeCargar, puedeVer, type Seccion } from '@/features/empresa/secciones'
import { queEsEnLaCuenta } from '@/features/empresa/cuentas'
import { ListaCambiarCuenta } from '@/features/empresa/elegir-cuenta'
import { useCuentas, useEmpresa } from '@/features/empresa/use-empresa'
import { useMapa } from '@/features/mapa/api'
import { abiertoSinMapa, primerPendiente, seccionBloqueada, useMapaPendiente } from '@/features/mapa/bloqueo'
import { prefetch, CHUNKS_OFICINA } from '@/lib/prefetch'
import { formatearCelularAR } from '@/lib/telefono'
import { cn } from '@/lib/utils'
import { useQuienMira } from '@/features/empresa/use-quien-mira'
import { nombreDe } from '@/features/guia/nombre-usuario'
import { useNuevosPlata } from '@/features/analitica/hooks'

/** Las secciones de la Oficina (página 35, «Barra lateral · Oficina»). */
const SECCIONES: { to: string; texto: string; icono: NombreIcono; end: boolean; seccion: Seccion }[] = [
  { to: '/', texto: 'Inicio', icono: 'Inicio', end: true, seccion: 'inicio' },
  { to: '/hacienda', texto: 'Hacienda', icono: 'Hacienda', end: false, seccion: 'hacienda' },
  { to: '/campos', texto: 'Campos', icono: 'Campos', end: false, seccion: 'campos' },
  { to: '/analitica', texto: 'Plata', icono: 'Plata', end: false, seccion: 'plata' },
  { to: '/agenda', texto: 'Agenda', icono: 'Agenda', end: false, seccion: 'agenda' },
]

/**
 * La barra lateral de la Oficina: las secciones y tus campos con sus cabezas.
 * «Tus campos» es el único selector de campo de la app: lo elegido filtra todas
 * las pantallas y se queda en la que estás (Lau, 29/10).
 * El asistente vive abajo a la derecha (asistente-panel). El Modo Campo no se abre desde la compu: es del celular, en
 * el potrero (ver `ResponsiveShell`). Hasta terminar el mapa, lo que no se
 * abrió va en gris con candado y lleva al tutorial, que dice por qué.
 */
export function BarraLateral({ hoy }: { hoy: number }) {
  const { user, signOut } = useAuth()
  const { data: membresia } = useEmpresa()
  const varias = (useCuentas().data?.cuentas.length ?? 0) > 1
  const quien = useQuienMira()
  const nuevosPlata = useNuevosPlata(puedeCargar(membresia, 'plata'))
  // Sin Hacienda no se cuentan cabezas (permisos, 13/11).
  const veHacienda = puedeVer(membresia, 'hacienda')
  const pendiente = useMapaPendiente()
  const { data: campos } = useMapa(membresia?.empresa_id)
  const { elegido, elegir } = useCampoElegido()
  // El campo elegido viaja en la dirección: recargar no lo pierde (TRA-02).
  useCampoEnLaUrl()
  const navigate = useNavigate()
  // El celular con formato (+54 9 2240 00-0004), no los dígitos sueltos.
  const contacto = user?.phone ? formatearCelularAR(`+${user.phone.replace(/\D/g, '')}`) : user?.email || ''
  // El dueño ve su empresa y su número; un invitado, su nombre y qué es en ese campo (permisos, 13/11).
  const pie = quien.dueno
    ? { titulo: membresia?.empresa?.nombre ?? null, bajada: contacto }
    : { titulo: [nombreDe(user?.user_metadata), user?.user_metadata?.apellido].filter(Boolean).join(' ') || contacto, bajada: `${nombreRol(membresia?.rol ?? '')} de ${membresia?.empresa?.nombre ?? 'el campo'}` }

  return (
    // En ventanas angostas (de 768 a 1023 px) la barra se achica a una columna de íconos y letras:
    // el contenido gana el ancho y no se cortan los títulos (auditoría del 7/12, TRA-03).
    <aside className="hidden h-full w-[76px] shrink-0 flex-col border-r border-borde bg-fondo md:flex lg:w-[256px]">
      <div className={cn('flex justify-center pt-6 lg:justify-start lg:px-6', varias ? 'pb-4' : 'pb-7')}>
        <Logo alto={30} className="hidden lg:block" />
        <Logo alto={28} soloIsotipo className="lg:hidden" />
      </div>
      {/* Con varias cuentas (un veterinario que atiende varios campos), siempre a la vista en cuál está. */}
      {varias && <SelectorDeCuenta nombre={membresia?.empresa?.nombre ?? ''} detalle={membresia ? queEsEnLaCuenta(membresia) : ''} />}

      <nav aria-label="Oficina" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3">
        <p className="shrink-0 px-3 pb-2 text-[12px] font-semibold tracking-[0.04em] text-texto-suave max-lg:sr-only">Oficina</p>
        {SECCIONES.filter((s) => puedeVer(membresia, s.seccion)).map((s) => {
          const bloqueada = pendiente && !abiertoSinMapa(s.to)
          return (
            <NavLink
              key={s.to}
              to={bloqueada ? '/campos' : s.to}
              aria-description={s.seccion === 'plata' && (nuevosPlata.data ?? 0) > 0 ? `${nuevosPlata.data} cargados por otros, sin mirar` : undefined}
              state={bloqueada ? { bloqueada: seccionBloqueada(s.to) } : undefined}
              end={s.end}
              title={s.texto}
              onMouseEnter={() => {
                const t = CHUNKS_OFICINA[s.to]
                if (t) prefetch(t)
              }}
              className={({ isActive }) =>
                cn(
                  'relative flex h-11 shrink-0 items-center gap-3 rounded-[12px] px-3 text-[15px] transition-colors max-lg:justify-center max-lg:px-0',
                  // La sección en la que estás: fondo terracota suave, texto e ícono terracota (Lau, 08/11).
                  isActive && !bloqueada
                    ? 'bg-principal-suave font-bold text-acento-texto shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--principal)_22%,transparent)]'
                    : bloqueada
                      ? 'text-texto-suave/60 hover:bg-superficie-hundida/60'
                      : 'font-medium text-texto hover:bg-superficie-hundida/70',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && !bloqueada && <span aria-hidden className="absolute inset-y-1.5 -left-3 w-[4px] rounded-r-full bg-principal" />}
                  <span className={cn(isActive && !bloqueada ? 'text-principal' : bloqueada ? 'opacity-60' : 'text-texto')}>
                    <Icono nombre={s.icono} />
                  </span>
                  <span className="max-lg:sr-only">{s.texto}</span>
                  {bloqueada && (
                    <span className="ml-auto opacity-60 max-lg:absolute max-lg:top-0.5 max-lg:right-1" aria-label="Se abre al terminar el mapa">
                      <Icono nombre="Candado" tamano={16} />
                    </span>
                  )}
                  {/* Lo que cargaron otros y el dueño todavía no miró (permisos, entrega 4). */}
                  {s.seccion === 'plata' && !bloqueada && (nuevosPlata.data ?? 0) > 0 && (
                    <span aria-hidden data-nuevos className="ml-auto grid h-[22px] min-w-[22px] place-items-center max-lg:absolute max-lg:top-0.5 max-lg:right-0.5 max-lg:h-[18px] max-lg:min-w-[18px] max-lg:text-[11px] rounded-full bg-principal px-1.5 text-[12px] font-bold text-principal-texto">
                      {nuevosPlata.data}
                    </span>
                  )}
                  {s.to === '/' && hoy > 0 && (
                    <span aria-label={`${hoy} para hoy`} className="ml-auto grid size-[22px] place-items-center max-lg:absolute max-lg:top-0.5 max-lg:right-0.5 max-lg:size-[18px] max-lg:text-[11px] rounded-full bg-principal text-[12px] font-bold text-principal-texto">
                      {hoy}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          )
        })}

        {!!campos?.length && (
          <>
            <p className="shrink-0 px-3 pt-7 pb-2 text-[12px] font-semibold tracking-[0.04em] text-texto-suave max-lg:sr-only">
              {quien.losCampos}
            </p>
            {/* El único lugar donde se elige el campo: filtra toda la app y te quedás donde estás. */}
            <div role="radiogroup" aria-label="Qué campo estás viendo" className="-mx-1 flex shrink-0 flex-col gap-0.5 max-lg:mx-0 max-lg:mt-5 max-lg:border-t max-lg:border-borde max-lg:pt-3">
              {campos.length > 1 && (
                <OpcionCampo
                  activo={!elegido}
                  onClick={() => elegir(null)}
                  marca={
                    <span className="grid size-[22px] shrink-0 place-items-center rounded-[6px] bg-superficie-hundida text-texto">
                      <Icono nombre="Campos" tamano={16} />
                    </span>
                  }
                  nombre={quien.todosLosCampos}
                  cabezas={veHacienda ? campos.reduce((n, c) => n + c.potreros.reduce((s, p) => s + p.cabezas, 0), 0) : null}
                />
              )}
              {campos.map((c) => {
                const color = colorDeCampo(c.colorIdx ?? 0)
                return (
                  <OpcionCampo
                    key={c.id}
                    activo={elegido?.id === c.id}
                    onClick={() => {
                      elegir(c.id)
                      // Sin el mapa, el campo se arma en Campos: lleva a su tutorial.
                      if (pendiente) navigate('/campos')
                    }}
                    marca={
                      <span className="grid size-[22px] shrink-0 place-items-center rounded-[6px] text-[11px] font-extrabold text-white" style={{ background: color.hex }}>
                        {color.letra}
                      </span>
                    }
                    nombre={c.nombre}
                    cabezas={veHacienda ? c.potreros.reduce((s, p) => s + p.cabezas, 0) : null}
                    falta={primerPendiente([c]) !== null}
                  />
                )
              })}
            </div>
          </>
        )}
      </nav>

      {/* Configuración, sola y abajo, pegada a tu cuenta (Lau, 05/11). */}
      <div className="mx-3 mt-3 border-t border-borde pt-3">
      <NavLink
        to="/configuracion"
        title="Configuración"
        className={({ isActive }) =>
          cn('relative flex h-11 shrink-0 items-center gap-3 rounded-[12px] px-3 text-[15px] transition-colors max-lg:justify-center max-lg:px-0', isActive ? 'bg-principal-suave font-bold text-acento-texto shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--principal)_22%,transparent)]' : 'font-medium text-texto hover:bg-superficie-hundida/70')
        }
      >
        {({ isActive }) => (
          <>
            {isActive && <span aria-hidden className="absolute inset-y-1.5 -left-3 w-[4px] rounded-r-full bg-principal" />}
            <span className={cn(isActive ? 'text-principal' : 'text-texto')}>
              <Icono nombre="Configuración" />
            </span>
            <span className="max-lg:sr-only">Configuración</span>
          </>
        )}
      </NavLink>
      </div>
      <div className="mx-3 flex items-center gap-1 pt-1 pb-3 max-lg:flex-col">
        <button type="button" onClick={() => navigate('/configuracion')} aria-label="Tu cuenta y la configuración" title={pie.titulo ?? undefined} className="flex min-w-0 flex-1 items-center gap-3 rounded-[12px] px-2 py-1.5 text-left hover:bg-superficie-hundida/70 max-lg:flex-none max-lg:justify-center">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-principal font-heading text-[14px] font-extrabold text-principal-texto">
            {(pie.titulo ?? 'T').charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 leading-tight max-lg:sr-only">
            <span className="block truncate text-[14px] font-bold text-texto">{pie.titulo ?? '—'}</span>
            {pie.bajada && <span className="block truncate text-[12px] text-texto-suave">{pie.bajada}</span>}
          </span>
        </button>
        <button type="button" onClick={() => void signOut()} aria-label="Salir" title="Salir" className="grid size-9 place-items-center rounded-full text-texto-suave hover:bg-superficie-hundida">
          <Icono nombre="Salir" />
        </button>
      </div>
    </aside>
  )
}

/** Una fila de «Tus campos»: el elegido se ve claro, con fondo oscuro. */
function OpcionCampo({ activo, onClick, marca, nombre, cabezas, falta = false }: { activo: boolean; onClick: () => void; marca: React.ReactNode; nombre: string; cabezas: number | null; falta?: boolean }) {
  const dueno = useQuienMira().dueno
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activo}
      onClick={onClick}
      title={nombre}
      className={cn(
        'relative flex min-h-10 shrink-0 items-center gap-2.5 rounded-[12px] px-2.5 py-1 text-left text-[15px] transition-colors max-lg:justify-center max-lg:px-0',
        activo ? 'bg-tinta font-bold text-white' : 'text-texto hover:bg-superficie-hundida/70',
      )}
    >
      {marca}
      <span className="min-w-0 flex-1 max-lg:sr-only">
        <span className="block truncate">{nombre}</span>
        {/* Al dueño le dice qué le falta hacer; a un invitado, sólo cómo está (no lo arma él). */}
        {falta && <span className={cn('block text-[12px] font-bold', activo ? 'text-white/75' : dueno ? 'text-principal' : 'text-texto-suave')}>{dueno ? 'Falta el mapa' : 'Sin mapa todavía'}</span>}
      </span>
      {/* En la columna angosta, el campo sin mapa lleva un punto (el texto queda para el lector de pantalla). */}
      {falta && <span aria-hidden className="absolute top-1 right-2 size-2 rounded-full bg-principal lg:hidden" />}
      {cabezas !== null && <span className={cn('t-cifra-mini shrink-0 max-lg:hidden', activo ? 'text-white/70' : 'text-texto-suave')}>{cabezas} cab</span>}
    </button>
  )
}

/**
 * La cuenta en la que estás, arriba de todo, y el cambio a otra (varias
 * cuentas, 14/11). Lo que muestra la Oficina es siempre de ésta.
 */
function SelectorDeCuenta({ nombre, detalle }: { nombre: string; detalle: string }) {
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false)
    }
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false)
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', escape)
    }
  }, [abierto])
  return (
    <div ref={caja} className="relative mx-3 mb-5 max-lg:mx-2">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        aria-label={`Estás en ${nombre}. Cambiar de cuenta`}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-[14px] border-[1.5px] bg-superficie px-3 py-2 text-left transition-colors max-lg:justify-center max-lg:px-1',
          abierto ? 'border-principal' : 'border-borde hover:border-principal/60',
        )}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-principal-suave font-heading text-[13px] font-extrabold text-acento-texto">
          {nombre.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 leading-tight max-lg:sr-only">
          <span className="block text-[11.5px] font-semibold tracking-[0.03em] text-texto-suave">Estás en</span>
          <span className="block truncate text-[15px] font-bold text-texto">{nombre}</span>
          <span className="sr-only">{detalle}</span>
        </span>
        <span className={cn('text-texto-suave transition-transform duration-200 max-lg:hidden', abierto && 'rotate-180')}>
          <Icono nombre="Desplegar" tamano={16} />
        </span>
      </button>
      {abierto && (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-30 overflow-hidden max-lg:right-auto max-lg:w-[260px] rounded-[16px] border border-borde bg-superficie shadow-[0_16px_40px_rgba(19,27,22,0.16)]">
          <ListaCambiarCuenta onElegido={() => setAbierto(false)} />
        </div>
      )}
    </div>
  )
}
