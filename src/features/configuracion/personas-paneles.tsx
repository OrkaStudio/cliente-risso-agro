import { useState } from 'react'
import { toast } from 'sonner'
import { Boton, BotonPrincipal } from '@/components/tropero/boton'
import { useAccion } from '@/components/tropero/use-accion'
import { CampoTexto } from '@/components/tropero/campo-texto'
import { Icono } from '@/components/tropero/icono'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { CampoCelular } from '@/features/acceso/campo-celular'
import { ROLES, SECCIONES_CON_PERMISO, accesoDeNiveles, nombreRol, resumenNiveles, veNivel, mandaNivel, type Niveles, type Rol, type RolConocido } from '@/features/empresa/secciones'
import { normalizarCelularAR } from '@/lib/telefono'
import { nombrePropio, primeraMayuscula } from '@/lib/texto'
import { cn } from '@/lib/utils'
import { celularLindo, mensajeInvitacion, useCambiarNiveles, useInvitar, whatsappInvitacionBot, useQuitarPersona, whatsappInvitacion, type Persona } from './api'
import { WHATSAPP_TROPERO } from '@/features/acceso/reglas'
import { ComoEntraEtiqueta, TablaPermisos } from './tabla-permisos'
import { cambiado, propuestoDe, vacios } from './permisos-propuestos'

const TODO: Niveles = { hacienda: 'carga', campos: 'carga', plata: 'carga' }
const SIN_NADA = 'Marcá al menos una cosa: si no ve ni manda nada, no tiene sentido invitarlo.'

/** Todo quedó sin marcar. */
const faltaElegir = (n: Niveles): string | null => (vacios(n) ? SIN_NADA : null)

/** Un paso del formulario: su número y qué se elige. */
function Paso({ n, titulo, extra, children }: { n: number; titulo: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <p className="mb-2.5 flex items-center gap-2 text-[14.5px] font-bold text-texto">
        <span className="grid size-6 place-items-center rounded-full bg-trigo-100 text-[12.5px] font-bold text-trigo-800">{n}</span>
        {titulo}
        {extra && <span className="ml-auto">{extra}</span>}
      </p>
      {children}
    </section>
  )
}

/** Invitar: quién es, qué hace (sólo lo nombra) y qué puede hacer en cada sección (lo elige el dueño). */
export function InvitarPanel({ abierto, empresa, rolInicial, soloDueno = false, onCerrar }: { abierto: boolean; empresa: string; rolInicial?: Rol; /** Sin el mapa terminado sólo se suma otro dueño, que lo puede hacer él (Lau, 11/12). */ soloDueno?: boolean; onCerrar: () => void }) {
  const invitar = useInvitar()
  const [nombre, setNombre] = useState('')
  const [celular, setCelular] = useState('')
  // Qué hace: uno de los conocidos u «Otro», que escribe el dueño («Contador»).
  const [tipoRol, setTipoRol] = useState<RolConocido | 'dueno' | 'otro' | ''>((rolInicial as RolConocido | undefined) ?? '')
  const [otroRol, setOtroRol] = useState('')
  const rol: Rol | '' = tipoRol === 'otro' ? otroRol.trim() : tipoRol
  // Otro dueño (Lau, 10/12): hace todo lo que hace el dueño. No se eligen niveles: ve y carga todo, por la app.
  const dueno = tipoRol === 'dueno'
  const [elegidos, setNiveles] = useState<Niveles>({})
  const niveles: Niveles = dueno ? TODO : elegidos
  // Un solo ingreso (Lau, 25/11): cómo entra sale de los niveles que elige el dueño.
  const acceso = dueno ? 'app' : accesoDeNiveles(niveles)
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function enviar() {
    setError(null)
    if (!nombre.trim()) { setError('Escribí cómo se llama.'); return 'falta' }
    if (!cel) { setError('Ese número no parece un celular argentino: característica y número, sin el 0 ni el 15.'); return 'falta' }
    if (!tipoRol) { setError('Tocá qué hace en el campo.'); return 'falta' }
    if (tipoRol === 'otro' && otroRol.trim().length < 2) { setError('Escribí qué hace en el campo.'); return 'falta' }
    const falta = dueno ? null : faltaElegir(niveles)
    if (falta) { setError(falta); return 'falta' }
    setToken(await invitar.mutateAsync({ nombre: nombre.trim(), celular: cel, rol, niveles, acceso }))
  }

  const cel = normalizarCelularAR(celular)?.slice(1) ?? null
  // Invitar pasa a la pantalla con el link para mandarle: eso confirma (sin «Listo»).
  const invitarAccion = useAccion(enviar, { sinListo: true })

  if (token && cel)
    return (
      <PanelLateral
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={`Listo: invitaste a ${nombre.trim().split(' ')[0]}`}
        bajada={
          acceso === 'whatsapp'
            ? 'Mandale el número de Troppero: con su primer mensaje queda adentro, sin bajarse nada. Vence en 7 días.'
            : 'Mandale el link por WhatsApp: confirma su celular con un código y elige su contraseña. Vence en 7 días.'
        }
        chico
        pie={
          <div className="flex flex-col gap-2.5">
            <a href={acceso === 'whatsapp' ? whatsappInvitacionBot({ celular: cel, nombre, empresa, bot: WHATSAPP_TROPERO }) : whatsappInvitacion({ celular: cel, nombre, empresa, token })} target="_blank" rel="noreferrer" className="inline-flex h-14 w-full items-center justify-between rounded-full bg-principal py-2 pr-2 pl-[26px] text-[16.5px] font-bold text-principal-texto hover:bg-terracota-600">
              Mandárselo por WhatsApp
              <span className="grid size-12 place-items-center rounded-full bg-acento text-acento-texto">
                <Icono nombre="Celular" tamano={16} />
              </span>
            </a>
            {acceso !== 'whatsapp' && <button type="button" onClick={() => void navigator.clipboard.writeText(mensajeInvitacion({ nombre, empresa, token })).then(() => toast.success('Listo: copiaste el mensaje', { description: 'Pegalo en el chat: va con el saludo y el link.' }))} className="h-12 rounded-full border-[1.5px] border-borde bg-superficie text-[15.5px] font-bold text-texto hover:border-principal hover:text-principal">
              Copiar el mensaje
            </button>}
          </div>
        }
      >
        <TarjetaPersona nombre={nombre.trim()} rol={rol} celular={cel} niveles={niveles} />
      </PanelLateral>
    )

  return (
    <PanelLateral
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Invitar a alguien"
      bajada="Le llega por WhatsApp. Lo podés cambiar cuando quieras."
      ancho
      pie={
        <>
          {error && <p role="alert" className="mb-3 rounded-[14px] bg-estado-problema-suave px-4 py-2.5 text-[14px] font-semibold text-estado-problema-texto">{error}</p>}
          <BotonPrincipal icono="Siguiente" accion={invitarAccion}>
            {nombre.trim() ? `Invitar a ${nombre.trim().split(' ')[0]}` : 'Invitar'}
          </BotonPrincipal>
        </>
      }
    >
      {/* 1. Quién es: uno abajo del otro en el celular, lado a lado en la compu. */}
      <p className="mb-2.5 flex items-center gap-2 text-[14.5px] font-bold text-texto">
        <span className="grid size-6 place-items-center rounded-full bg-trigo-100 text-[12.5px] font-bold text-trigo-800">1</span>
        Quién es
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoTexto etiqueta="Nombre" placeholder="Juan Pérez" autoCapitalize="words" value={nombre} onChange={(e) => setNombre(nombrePropio(e.target.value))} autoFocus />
        <CampoCelular etiqueta="Celular con WhatsApp" valor={celular} onCambio={setCelular} />
      </div>

      {/* 2. Qué hace: sólo lo nombra, no trae permisos armados (Lau, 13/11). */}
      <Paso n={2} titulo="Qué hace en el campo" extra={!dueno && tipoRol && cambiado(tipoRol, elegidos) ? <span className="rounded-full bg-superficie-hundida px-2.5 py-0.5 text-[12.5px] font-semibold text-texto-suave">Cambiaste lo de {nombreRol(tipoRol).toLowerCase()}</span> : null}>
        <div role="radiogroup" aria-label="Qué hace" className="flex flex-wrap gap-1.5">
          {(soloDueno ? [{ valor: 'dueno' as const, texto: 'Otro dueño' }] : [{ valor: 'dueno' as const, texto: 'Otro dueño' }, ...ROLES, { valor: 'otro' as const, texto: 'Otro' }]).map((r) => {
            const si = tipoRol === r.valor
            return (
              <button
                key={r.valor}
                type="button"
                role="radio"
                aria-checked={si}
                onClick={() => {
                  setTipoRol(r.valor)
                  // Cada rol trae propuesto lo que suele hacer (Lau, 15/12); el dueño lo cambia en la tabla.
                  if (r.valor !== 'dueno' && r.valor !== 'otro') setNiveles(propuestoDe(r.valor))
                }}
                className={cn('h-9 rounded-full px-3.5 text-[14px] font-semibold transition-colors duration-300', si ? 'bg-principal text-principal-texto' : 'bg-superficie text-texto shadow-[inset_0_0_0_1px_var(--borde)] hover:shadow-[inset_0_0_0_1px_var(--color-neutro-300)]')}
              >
                {r.texto}
              </button>
            )
          })}
        </div>
        {tipoRol === 'otro' && (
          <CampoTexto className="mt-3" etiqueta="Qué hace" placeholder="Ingeniero agrónomo, tractorista…" value={otroRol} onChange={(e) => setOtroRol(primeraMayuscula(e.target.value))} autoFocus maxLength={40} />
        )}
      </Paso>

      {/* 3. Un dueño no elige: se dice qué significa, antes de invitar (qué hace, por qué, qué pasa). */}
      {dueno ? (
        <Paso n={3} titulo="Qué puede hacer">
          {/* Breve (Lau, 10/12): qué puede y la única advertencia. */}
          <ul className="flex flex-col gap-2.5 text-[15px] text-texto">
            <li className="flex items-center gap-2.5">
              <Icono nombre="Guardar" tamano={16} className="shrink-0 text-estado-bien-texto" />
              Lo mismo que vos: ve y carga todo, en la app y por WhatsApp, e invita gente.
            </li>
            <li className="flex items-center gap-2.5 text-estado-atencion-texto">
              <Icono nombre="Candado" tamano={16} className="shrink-0" />
              Un dueño no se puede sacar.
            </li>
          </ul>
        </Paso>
      ) : (
      <Paso n={3} titulo="Qué puede hacer" extra={<ComoEntraEtiqueta niveles={niveles} />}>
        <TablaPermisos niveles={niveles} onCambiar={setNiveles} nombre={nombre.trim().split(' ')[0] || undefined} />
      </Paso>
      )}
    </PanelLateral>
  )
}

export function EditarPanel({ persona, empresa, onCerrar }: { persona: Persona | null; empresa: string; onCerrar: () => void }) {
  // La última abierta queda mientras el panel sale.
  const [ultima, setUltima] = useState(persona)
  if (persona && persona !== ultima) setUltima(persona)
  // Cada vez que se abre arranca de lo guardado: lo tocado sin guardar no queda.
  const [abierta, setAbierta] = useState(!!persona)
  const [vez, setVez] = useState(0)
  if (!!persona !== abierta) {
    setAbierta(!!persona)
    if (persona) setVez((v) => v + 1)
  }
  const p = persona ?? ultima
  if (!p) return null
  return <Editar key={`${p.userId ?? p.invitacionId}-${vez}`} p={p} empresa={empresa} abierto={!!persona} onCerrar={onCerrar} />
}

function Editar({ p, empresa, abierto, onCerrar }: { p: Persona; empresa: string; abierto: boolean; onCerrar: () => void }) {
  const cambiar = useCambiarNiveles()
  const quitar = useQuitarPersona()
  const [niveles, setNiveles] = useState<Niveles>(p.niveles ?? {})
  const [seguro, setSeguro] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pendiente = !!p.invitacionId
  const vencida = pendiente && !!p.venceAt && new Date(p.venceAt) < new Date()
  const venceEl = p.venceAt ? new Date(p.venceAt).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : ''
  // «Dra. Paula Ríos» → «Paula»: el título no saluda al tratamiento.
  const nombre = (p.nombre.split(' ').find((x) => !/^(Dra?|Ing|Sr|Sra)\.?$/i.test(x)) ?? p.nombre).trim()
  // Qué cambió, dicho en palabras: «Ahora ve la Plata y la Agenda · Ya no te manda los Campos».
  const art: Record<string, string> = { hacienda: 'la Hacienda', campos: 'los Campos', plata: 'la Plata y la Agenda' }
  const antes = p.niveles ?? {}
  const cambios = SECCIONES_CON_PERMISO.flatMap((s) => {
    const a = antes[s.id] ?? 'no'
    const d = niveles[s.id] ?? 'no'
    return [
      veNivel(a) !== veNivel(d) ? `${veNivel(d) ? 'Ahora ve' : 'Ya no ve'} ${art[s.id]}` : null,
      mandaNivel(a) !== mandaNivel(d) ? `${mandaNivel(d) ? 'Ahora te manda' : 'Ya no te manda'} ${art[s.id]}` : null,
    ].filter((x): x is string => !!x)
  })

  async function guardar() {
    setError(null)
    const falta = faltaElegir(niveles)
    if (falta) { setError('Si no ve ni manda nada, sacale el acceso.'); return 'falta' }
    {
      await cambiar.mutateAsync({ userId: p.userId!, niveles })
      return () => toast.success(`Listo: cambiaste lo que puede hacer ${nombre}`, { description: `${resumenNiveles(niveles)} Le llega al instante.` })
    }
  }
  async function sacar() {
    {
      await quitar.mutateAsync(p)
      return () => toast.success(pendiente ? `Listo: cancelaste la invitación de ${nombre}` : `Listo: ${nombre} ya no entra a tu campo`, { description: pendiente ? 'El link ya no sirve.' : 'Para que vuelva, invitalo de nuevo.' })
    }
  }
  // Guardar dice «Listo» y cierra. Sacar no se puede deshacer: ya preguntó, y lo que confirma
  // es que la persona deja de estar (sin «Listo»). Si algo no sale, el motivo va en el botón.
  const guardarAccion = useAccion(guardar, { alTerminar: onCerrar })
  const sacarAccion = useAccion(sacar, { sinListo: true, alTerminar: onCerrar })


  return (
    <PanelLateral
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={pendiente ? `La invitación de ${nombre}` : `Qué puede hacer ${nombre}`}
      bajada={pendiente ? (p.rechazada ? 'No aceptó la invitación. Si fue un error, cancelala e invitalo de nuevo.' : vencida ? 'El link venció. Cancelala e invitalo de nuevo.' : `Todavía no entró. El link vence el ${venceEl}.`) : [nombreRol(p.rol), celularLindo(p.celular)].filter(Boolean).join(' · ')}
      ancho={!pendiente}
      chico={pendiente}
      pie={
        <>
          {error && <p role="alert" className="mb-3 rounded-[14px] bg-estado-problema-suave px-4 py-2.5 text-[14px] font-semibold text-estado-problema-texto">{error}</p>}
          {pendiente && p.token && !vencida && !p.rechazada && !seguro && (
            <a href={whatsappInvitacion({ celular: p.celular, nombre: p.nombre, empresa, token: p.token })} target="_blank" rel="noreferrer" className="inline-flex h-14 w-full items-center justify-between rounded-full bg-principal py-2 pr-2 pl-[26px] text-[16.5px] font-bold text-principal-texto hover:bg-terracota-600">
              Mandárselo de nuevo por WhatsApp
              <span className="grid size-12 place-items-center rounded-full bg-acento text-acento-texto">
                <Icono nombre="Celular" tamano={16} />
              </span>
            </a>
          )}
          {!pendiente && (
            <BotonPrincipal icono="Siguiente" accion={guardarAccion} disabled={!cambios.length}>
              {cambios.length > 1 ? `Guardar los ${cambios.length} cambios` : cambios.length ? 'Guardar el cambio' : 'Guardar'}
            </BotonPrincipal>
          )}
          {seguro ? (
            <div className="mt-3 flex flex-col gap-2 rounded-[16px] bg-estado-problema-suave p-4">
              <p className="text-[14.5px] font-semibold text-estado-problema-texto">{pendiente ? `¿Cancelás la invitación? El link ya no va a servir.` : `¿Le sacás el acceso a ${nombre}? Deja de entrar a tu campo; lo que cargó queda.`}</p>
              <div className="flex gap-2">
                <Boton accion={sacarAccion} className="h-11 flex-1 rounded-full bg-estado-problema text-[15px] font-bold text-superficie hover:bg-estado-problema">
                  {pendiente ? 'Sí, cancelarla' : 'Sí, sacarle el acceso'}
                </Boton>
                <button type="button" onClick={() => setSeguro(false)} className="h-11 flex-1 rounded-full border-[1.5px] border-borde bg-superficie text-[15px] font-bold text-texto">
                  No
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setSeguro(true)} className="mt-3 h-12 w-full rounded-full border-[1.5px] border-borde bg-superficie text-[15.5px] font-bold text-estado-problema-texto hover:border-estado-problema">
              {pendiente ? 'Cancelar la invitación' : 'Sacarle el acceso'}
            </button>
          )}
        </>
      }
    >
      {pendiente ? (
        <>
          <TarjetaPersona nombre={p.nombre} rol={p.rol} celular={p.celular} niveles={p.niveles ?? {}} pendiente />
          <p className="mt-3 text-[14px] text-texto-suave">Cuando entre, le cambiás lo que puede hacer desde la tabla.</p>
        </>
      ) : (
        <>
          <p className="mb-2.5 flex items-center gap-2 text-[14.5px] font-bold text-texto">
            Qué puede hacer
            <span className="ml-auto"><ComoEntraEtiqueta niveles={niveles} /></span>
          </p>
          <TablaPermisos niveles={niveles} onCambiar={setNiveles} nombre={nombre} />
          {cambios.length > 0 && <p className="mt-3 text-[14px] font-semibold text-texto">{cambios.join(' · ')}.</p>}
        </>
      )}
    </PanelLateral>
  )
}

/** Quién es y qué va a ver, de un vistazo: para confirmar una invitación o revisarla. */
function TarjetaPersona({ nombre, rol, celular, niveles, pendiente = false }: { nombre: string; rol: string; celular: string | null; niveles: Niveles; pendiente?: boolean }) {
  return (
    <div className="overflow-hidden rounded-[22px] border border-principal/25 bg-gradient-to-br from-terracota-50 to-trigo-100">
      <div className="flex items-center gap-4 px-5 pt-5">
        <span className={cn('grid size-14 shrink-0 place-items-center rounded-full font-heading text-[22px] font-extrabold', pendiente ? 'border-2 border-dashed border-principal/60 bg-superficie text-principal' : 'bg-principal text-principal-texto')}>
          {nombre.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[19px] font-bold text-texto">{nombre}</p>
          <p className="truncate text-[14.5px] text-texto-suave">{nombreRol(rol)}</p>
          {celular && <p className="t-cifra text-texto">{celularLindo(celular)}</p>}
        </div>
      </div>
      <div className="mt-4 border-t border-principal/15 bg-superficie/70 px-5 py-4">
        <p className="text-[13px] font-bold tracking-[0.04em] text-texto-suave uppercase">Va a poder</p>
        <p className="mt-1.5 text-[15px] text-texto">{resumenNiveles(niveles)}</p>
      </div>
    </div>
  )
}
