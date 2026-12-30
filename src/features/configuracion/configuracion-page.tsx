import { useState } from 'react'
import { useEnPausa } from '@/features/cobro/en-pausa'
import { PantallaPlan } from '@/features/cobro/plan/pantalla-plan'
import { ResultadoCopia } from '@/features/cobro/pedir-copia'
import { usePedirCopia } from '@/features/cobro/use-pedir-copia'
import { BajaPedida, DarDeBaja } from './baja'
import { Boton } from '@/components/tropero/boton'
import { useAccion } from '@/components/tropero/use-accion'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { CampoTexto } from '@/components/tropero/campo-texto'
import { Icono } from '@/components/tropero/icono'
import { Logo } from '@/components/tropero/logo'
import type { NombreIcono } from '@/components/tropero/iconos-svg'
import { useAuth } from '@/features/auth/auth-context'
import { ROLES, esDueno, nombreRol, resumenNiveles, type Rol } from '@/features/empresa/secciones'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { nombreDe } from '@/features/guia/nombre-usuario'
import { useMapaPendiente } from '@/features/mapa/bloqueo'
import { cn } from '@/lib/utils'
import { celularLindo, useCambiarNombre, useMiAlta, usePersonas, whatsappInvitacion, type Persona } from './api'
import { fechaLarga } from './fecha-alta'
import { nombrePropio } from '@/lib/texto'
import { whatsappCambioDeNumero } from '@/features/acceso/cambio-de-numero'
import { eligioContrasena } from '@/features/acceso/reglas'
import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { ListaAccesos } from './accesos'
import { PESTANAS, type Pestana } from './pestanas'
import { Avisos } from './avisos'
import { EditarPanel, InvitarPanel } from './personas-paneles'

const meta = (partes: (string | null | false | undefined)[]) => partes.filter(Boolean).join(' · ')
const BOTON_CHICO = 'inline-flex h-10 items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-superficie px-4 text-[14.5px] font-bold text-texto transition-colors hover:border-principal hover:text-principal'

/**
 * Configuración (Lau, 05/11), en pestañas, cada una armada para lo suyo:
 * Personas es una tabla de quién ve qué; Tu cuenta, tu ficha; Plan, el estado
 * y el uso. Quien no es dueño ve sólo su cuenta.
 */
export function ConfiguracionPage() {
  const { data: membresia } = useEmpresa()
  const dueno = esDueno(membresia)
  const [params, setParams] = useSearchParams()
  const pedida = params.get('tab') as Pestana | null
  // En pausa, Personas también se cierra. Tu cuenta no: ahí están la copia de los datos y la baja, que tienen que estar siempre.
  const enPausa = useEnPausa()
  const tab: Pestana = !dueno ? 'cuenta' : pedida && PESTANAS.some((p) => p.id === pedida) && !(enPausa && pedida === 'personas') ? pedida : 'plan'
  const elegir = (t: Pestana, cerrada?: string) => setParams({ tab: cerrada ? 'plan' : t }, { replace: true, state: cerrada ? { cerrada } : undefined })

  return (
    <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-8">
      {/* Una sola línea: el título y las pestañas al costado (Lau, 19/12: que el Plan entre sin scrollear). */}
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <h1 className="t-pagina text-texto">Configuración</h1>
        {dueno && (
          <div role="tablist" aria-label="Configuración" className="flex gap-1 rounded-full bg-superficie p-1 shadow-[inset_0_0_0_1px_var(--borde)]">
            {PESTANAS.map((p) => {
              const si = tab === p.id
              const cerrada = enPausa && p.id === 'personas'
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={si}
                  title={p.para}
                  onClick={() => elegir(p.id, cerrada ? p.texto : undefined)}
                  className={cn('inline-flex h-11 items-center gap-2 rounded-full px-5 text-[16px] font-semibold transition-colors', si ? 'bg-principal text-principal-texto' : cerrada ? 'text-texto-suave/60' : 'text-texto-suave hover:text-texto')}
                >
                  <Icono nombre={p.icono} tamano={16} />
                  {p.texto}
                  {cerrada && <span aria-label="Se abre al pagar el plan" className="opacity-60"><Icono nombre="Candado" tamano={16} /></span>}
                </button>
              )
            })}
          </div>
        )}
      </header>

      <div role={dueno ? 'tabpanel' : undefined} aria-label={PESTANAS.find((p) => p.id === tab)!.texto}>
        {tab === 'personas' && <Personas empresa={membresia?.empresa?.nombre ?? ''} />}
        {tab === 'cuenta' && <TuCuenta empresa={membresia?.empresa?.nombre ?? ''} rol={membresia?.rol ?? ''} />}
        {tab === 'plan' && <PantallaPlan compu />}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Personas: quién ve qué, de un vistazo

export function Personas({ empresa }: { empresa: string }) {
  const personas = usePersonas(true)
  const [invitar, setInvitar] = useState<{ vez: number; rol?: Rol; soloDueno?: boolean } | null>(null)
  const [vez, setVez] = useState(0)
  const [editar, setEditar] = useState<Persona | null>(null)
  const lista = personas.data ?? []
  const adentro = lista.filter((p) => p.userId)
  const invitados = lista.filter((p) => p.invitacionId)
  // Primero el mapa (Lau, 16/11): sin el campo y sus potreros dibujados no se suma gente; se va a terminarlo.
  const sinMapa = useMapaPendiente()
  const irAlMapa = useNavigate()
  const abrir = (rol?: Rol) => (sinMapa ? irAlMapa('/campos') : (setVez((v) => v + 1), setInvitar({ vez: vez + 1, rol })))

  if (personas.isLoading) return <div className="h-64 animate-pulse rounded-[24px] bg-superficie-hundida" aria-busy />
  if (personas.error) return <p className="text-texto-suave">No pudimos cargar las personas. Revisá la conexión y probá de nuevo.</p>

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="flex items-center justify-between gap-3 sm:gap-4">
        {/* Quiénes son, de un vistazo: sus iniciales y cuántos entran por dónde (Lau, 25/11). */}
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <span className="hidden -space-x-2.5 sm:flex">
            {adentro.slice(0, 5).map((p) => (
              <span key={p.userId} className={cn('grid size-10 place-items-center rounded-full font-heading text-[15px] font-extrabold ring-[3px] ring-fondo', p.rol === 'dueno' ? 'bg-principal text-principal-texto' : 'bg-acento text-acento-texto')}>
                {p.nombre.charAt(0).toUpperCase()}
              </span>
            ))}
          </span>
          <div className="min-w-0">
            <p className="text-[16px] leading-tight font-bold text-texto sm:text-[19px]">
              {adentro.length} {adentro.length === 1 ? 'persona entra' : 'personas entran'}<span className="hidden sm:inline"> a {empresa || 'tu campo'}</span>
            </p>
            <p className="text-[13.5px] text-texto-suave sm:text-[14.5px]">
              {meta([
                `${adentro.filter((p) => p.acceso !== 'whatsapp').length} en la app`,
                adentro.some((p) => p.acceso === 'whatsapp') ? `${adentro.filter((p) => p.acceso === 'whatsapp').length} por WhatsApp` : null,
                invitados.length > 0 ? `${invitados.length} ${invitados.length === 1 ? 'invitación esperando' : 'invitaciones esperando'}` : null,
              ])}
            </p>
          </div>
        </div>
        {/* En el celular, al lado del título y corto: no ocupa un renglón entero (Lau, 25/11). */}
        <button type="button" onClick={() => abrir()} aria-label={sinMapa ? 'Terminar el mapa' : 'Invitar a alguien'} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-principal py-1 pr-1 pl-4 text-[14.5px] font-bold text-principal-texto hover:bg-terracota-600 sm:h-12 sm:gap-3 sm:pl-5 sm:text-[15.5px]">
          <span className="sm:hidden">{sinMapa ? 'El mapa' : 'Invitar'}</span>
          <span className="hidden sm:inline">{sinMapa ? 'Terminar el mapa' : 'Invitar a alguien'}</span>
          <span className="grid size-9 place-items-center rounded-full bg-acento text-acento-texto sm:size-10">
            <Icono nombre={sinMapa ? 'Campos' : 'Agregar'} tamano={16} />
          </span>
        </button>
      </div>
      {sinMapa && (
        // Otro dueño no espera al mapa: lo puede hacer él (Lau, 11/12).
        <div className="-mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[16px] bg-estado-atencion-suave px-4 py-3">
          <p className="min-w-0 flex-1 text-[15px] text-texto">Para sumar a tu gente, primero terminá el mapa. Si lo hace otro dueño, invitalo ya.</p>
          <button type="button" onClick={() => (setVez((v) => v + 1), setInvitar({ vez: vez + 1, rol: 'dueno', soloDueno: true }))} className={BOTON_CHICO}>
            Invitar a otro dueño
          </button>
        </div>
      )}

      {/* Quién ve qué: tocar a alguien abre su ficha y ahí se cambia (Lau, 19/11, opción A). */}
      <ListaAccesos personas={adentro} onEditar={setEditar} />

      {invitados.length > 0 && (
        <section aria-label="Invitaciones esperando" className="rounded-[20px] border border-dashed border-borde bg-superficie/60 px-3 py-1 sm:rounded-[24px] sm:px-5 sm:py-2">
          <p className="pt-2.5 pb-1 text-[12px] font-bold tracking-[0.04em] text-texto-suave uppercase sm:text-[13px]">Invitaciones esperando</p>
          <ul className="divide-y divide-borde/70">
            {invitados.map((p) => {
              const vencida = !!p.venceAt && new Date(p.venceAt) < new Date()
              return (
                <li key={p.invitacionId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 sm:gap-4 sm:py-3.5">
                  <span className="grid size-8 shrink-0 sm:size-10 place-items-center rounded-full border-[1.5px] border-dashed border-borde font-heading text-[15px] font-extrabold text-texto-suave">{p.nombre.charAt(0).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-semibold text-texto sm:text-[16px]">{p.nombre}</p>
                    <p className="truncate text-[12.5px] text-texto-suave sm:text-[14px]">
                      {nombreRol(p.rol)}{p.acceso === 'whatsapp' ? ' · por WhatsApp' : ''} · {resumenNiveles(p.niveles ?? {})}
                    </p>
                    <p className={cn('text-[12.5px] font-semibold sm:text-[14px]', vencida ? 'text-estado-problema-texto' : 'text-estado-atencion-texto')}>
                      {p.rechazada ? 'No aceptó la invitación' : vencida ? 'El link venció: cancelala e invitalo de nuevo' : `Invitado, todavía no entró${p.venceAt && fechaLarga(p.venceAt) ? ` · el link vence el ${fechaLarga(p.venceAt)}` : ''}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2 max-sm:w-full max-sm:pl-11">
                    {p.token && !vencida && (
                      <a href={whatsappInvitacion({ celular: p.celular, nombre: p.nombre, empresa, token: p.token })} target="_blank" rel="noreferrer" className={BOTON_CHICO}>
                        Mandar por WhatsApp
                      </a>
                    )}
                    <button type="button" onClick={() => setEditar(p)} className={BOTON_CHICO}>
                      Cancelar invitación
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* Sin nadie más: a quién se suele sumar, con lo que vería, para invitar de un toque. */}
      {adentro.length === 1 && invitados.length === 0 && (
        <section aria-label="A quién sumar">
          <p className="mb-3 text-[15px] text-texto-suave">Todavía estás solo. ¿A quién sumás?</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {ROLES.map((r) => (
              <button key={r.valor} type="button" onClick={() => abrir(r.valor)} className="group flex flex-col items-start gap-2 rounded-[20px] border-[1.5px] border-borde bg-superficie p-5 text-left transition-colors hover:border-principal">
                <span className="text-[17px] font-bold text-texto group-hover:text-principal">Al {r.texto.toLowerCase()}</span>
                <span className="text-[14px] text-texto-suave">Elegís vos qué ve y qué carga en cada sección.</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {invitar && <InvitarPanel key={invitar.vez} abierto empresa={empresa} rolInicial={invitar.rol} soloDueno={invitar.soloDueno} onCerrar={() => setInvitar(null)} />}
      <EditarPanel persona={editar} empresa={empresa} onCerrar={() => setEditar(null)} />
    </div>
  )
}

// ---------------------------------------------------------------- Tu cuenta: tu ficha

/**
 * `celular`: la misma pantalla en el teléfono (Lau, 19/11), con «Salir en este celular».
 * `antesDeSalir`: lo que el celular suma antes de salir (cambiar de cuenta).
 */
export function TuCuenta({ empresa, rol, celular: enCelular = false, antesDeSalir }: { empresa: string; rol: string; celular?: boolean; antesDeSalir?: React.ReactNode }) {
  const irA = useNavigate()
  const { user, signOut } = useAuth()
  const cambiar = useCambiarNombre()
  const actual = nombreDe(user?.user_metadata) ?? ''
  const [nombre, setNombre] = useState(actual)
  const [guardado, setGuardado] = useState(actual)
  const celular = user?.phone ? celularLindo(user.phone) : null
  const cambioDeNumero = whatsappCambioDeNumero({ nombre: guardado || null, empresa, actual: celular })
  // Las cuentas de antes entraban sólo con código: todavía no eligieron contraseña.
  const tieneContrasena = eligioContrasena(user?.user_metadata)

  async function guardar() {
    if (!nombre.trim()) return 'falta'
    await cambiar.mutateAsync(nombre)
    setGuardado(nombre.trim())
    return () => toast.success('Listo: guardamos tu nombre', { description: 'Así te saluda el asistente.' })
  }
  const guardarNombre = useAccion(guardar)

  // Desde cuándo está en esta cuenta, como en Personas (CFG-02), no el alta del usuario.
  const { data: membresia } = useEmpresa()
  const dueno = esDueno(membresia)
  const copia = usePedirCopia('Configuración, Tu cuenta')
  const alta = useMiAlta(user?.id, membresia?.empresa_id)
  const desde = alta.data ? fechaLarga(alta.data) : null
  const inicial = (guardado || empresa || 'T').charAt(0).toUpperCase()

  return (
    <div className="flex flex-col gap-5">
      {dueno && <BajaPedida />}
      {/* La ficha: quién sos para Troppero y con qué entrás (Lau, 25/11: más detalle). */}
      <section aria-label="Tu ficha" className="relative flex flex-wrap items-center gap-x-8 gap-y-5 overflow-hidden rounded-[24px] border border-principal/25 bg-gradient-to-br from-terracota-50 via-trigo-50 to-trigo-100 p-6 text-texto sm:p-7">
        <Logo soloIsotipo tono="hueso" alto={180} className="pointer-events-none absolute -right-6 -bottom-10 opacity-40" />
        <span className="relative grid size-20 shrink-0 place-items-center rounded-full bg-principal font-heading text-[34px] font-extrabold text-principal-texto shadow-[0_10px_24px_-12px_rgba(168,80,16,0.7)]">{inicial}</span>
        <div className="relative min-w-0 flex-1">
          <p className="t-seccion">{guardado || 'Sin nombre'}</p>
          <p className="mt-1 text-[15.5px] text-texto-suave">
            {nombreRol(rol)} de <b className="font-semibold text-texto">{empresa}</b>
            {desde && <> · desde el {desde}</>}
          </p>
        </div>
        {celular && (
          <div className="relative rounded-[18px] bg-superficie/85 px-5 py-3.5 shadow-[inset_0_0_0_1px_var(--borde)] backdrop-blur-sm">
            <p className="text-[12.5px] font-bold tracking-[0.04em] text-texto-suave uppercase">Entrás con</p>
            <p className="t-cifra mt-0.5 text-[20px] text-texto">{celular}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-texto-suave">
              <Icono nombre="Candado" tamano={16} />
              {tieneContrasena ? 'Y tu contraseña' : 'Todavía sin contraseña'}
            </p>
          </div>
        )}
      </section>

      {/* Tus datos: una fila por cosa, la acción siempre a la derecha. */}
      <section aria-label="Tu cuenta" className="divide-y divide-borde/70 overflow-hidden rounded-[24px] border border-borde bg-superficie">
        <Ajuste icono="Usuario" titulo="Tu nombre" bajada="Con este te saluda el asistente y te ven las personas que invitás.">
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <CampoTexto className="min-w-[200px] flex-1 sm:w-[260px] sm:flex-none" etiqueta={<span className="sr-only">Cómo te llamás</span>} placeholder="Daniel" autoCapitalize="words" value={nombre} onChange={(e) => setNombre(nombrePropio(e.target.value))} />
            <Boton accion={guardarNombre} disabled={guardarNombre.estado === 'reposo' && (!nombre.trim() || nombre.trim() === guardado)} className="h-[52px] rounded-full px-6 text-[15px] font-bold disabled:opacity-40">
              Guardar
            </Boton>
          </div>
        </Ajuste>
        <Ajuste icono="Celular" titulo="¿Cambiaste de número?" bajada="Escribinos y lo cambiamos.">
          {cambioDeNumero && (
            <a href={cambioDeNumero} target="_blank" rel="noreferrer" className={BOTON_CHICO}>
              <LogoWhatsapp className="size-4 text-[#1fae55]" />
              Escribinos
            </a>
          )}
        </Ajuste>
        <Ajuste
          icono="Candado"
          titulo="Tu contraseña"
          bajada={tieneContrasena ? 'Con tu celular y la contraseña entrás desde cualquier lado.' : 'Todavía no tenés. Creala y, cuando salgas, entrás con tu celular y la contraseña.'}
        >
          <button type="button" onClick={() => irA('/login/contrasena', { state: { motivo: tieneContrasena ? 'cambiar' : 'crear' } })} className={BOTON_CHICO}>
            <Icono nombre={tieneContrasena ? 'Editar' : 'Candado'} tamano={16} />
            {tieneContrasena ? 'Cambiarla' : 'Crearla'}
          </button>
        </Ajuste>
        {antesDeSalir}
        {dueno && (
          <Ajuste icono="Descargar" titulo="Pedinos tu copia en Excel" bajada="Todo lo que cargaste, en una planilla.">
            <button type="button" onClick={copia.pedir} disabled={copia.yendo} className={BOTON_CHICO}>
              {copia.yendo ? 'Pidiendo…' : 'Pedir la copia'}
            </button>
            <ResultadoCopia tramite={copia.tramite} motivo={copia.motivo} className="w-full sm:pl-16" />
          </Ajuste>
        )}
        <Ajuste icono="Salir" titulo={enCelular ? 'Salir en este celular' : 'Salir en esta compu'} bajada="Para volver a entrar, usá tu celular y tu contraseña.">
          <button type="button" onClick={() => void signOut()} className={BOTON_CHICO}>
            <Icono nombre="Salir" tamano={16} />
            Salir de Troppero
          </button>
        </Ajuste>
      </section>

      {/* Qué te llega por WhatsApp (Lau, 10/12: dentro de Tu cuenta; por ahora, sólo el piloto). */}
      {!enCelular && <Avisos />}
      {dueno && <DarDeBaja seccion="Configuración, Tu cuenta" />}
    </div>
  )
}

/** Una fila de ajustes: su ícono, qué es y para qué, y la acción a la derecha. */
function Ajuste({ icono, titulo, bajada, children }: { icono: NombreIcono; titulo: string; bajada: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-6 py-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-hundida text-texto">
        <Icono nombre={icono} />
      </span>
      <div className="min-w-[200px] flex-1">
        <h2 className="text-[17px] font-bold text-texto">{titulo}</h2>
        <p className="mt-0.5 text-[14.5px] text-texto-suave">{bajada}</p>
      </div>
      {children}
    </div>
  )
}
