import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { Icono } from '@/components/tropero/icono'
import { SECCIONES_CON_PERMISO } from '@/features/empresa/secciones'
import { cn } from '@/lib/utils'
import { recordarQueAcepto } from '@/features/legales/aceptacion'
import { useAuth } from '@/features/auth/auth-context'
import { separarNombre, WHATSAPP_TROPERO } from './reglas'
import { AccesoLayout, Legales, Preguntas, TarjetaWhatsApp } from './acceso-layout'
import { TEXTOS_CANAL } from './canal'
import { aceptarInvitacion, empezarConfirmacion, leerInvitacion, type Invitacion } from './envio'
import { loQuePuede } from './invitacion-textos'

type Carga = { tipo: 'cargando' } | { tipo: 'sin-senal' } | { tipo: 'no-existe' } | { tipo: 'lista'; inv: Invitacion }

/** A4 · Te invitaron: el link que manda el dueño desde Personas. */
export function TeInvitaronPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { session } = useAuth()
  const cache = useQueryClient()
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' })
  const [mandando, setMandando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    void leerInvitacion(token).then((r) => {
      if (!vivo) return
      if (r === 'sin-senal') setCarga({ tipo: 'sin-senal' })
      else if (!r) setCarga({ tipo: 'no-existe' })
      else setCarga({ tipo: 'lista', inv: r })
    })
    return () => {
      vivo = false
    }
  }, [token])

  if (carga.tipo === 'cargando') {
    return (
      <AccesoLayout tituloCompu="Te esperan en el campo." tituloCelu="Te esperan en el campo.">
        <p className="text-[14.5px] text-texto-suave" role="status">
          Buscando la invitación…
        </p>
      </AccesoLayout>
    )
  }

  if (carga.tipo !== 'lista' || carga.inv.vencida || carga.inv.usada) {
    const inv = carga.tipo === 'lista' ? carga.inv : null
    // Un solo mensaje, según lo que pasó (QA 10/11, A10).
    const caso =
      carga.tipo === 'sin-senal'
        ? { titulo: 'No pudimos abrir la invitación', texto: 'Hace falta señal. Probá de nuevo cuando tengas.' }
        : inv?.usada
          ? { titulo: 'Esta invitación ya se usó', texto: 'Si sos vos, entrá con tu celular.' }
          : { titulo: 'Esta invitación ya no sirve', texto: 'Pedile al dueño que te mande una nueva.' }
    return (
      // Con título y bajada, como las otras pantallas de entrada (relevamiento 15/11).
      <AccesoLayout tituloCompu="Te esperan en el campo." tituloCelu="Te esperan en el campo." encabezado={{ titulo: caso.titulo, bajada: caso.texto }}>
        {carga.tipo === 'sin-senal' ? (
          <BotonPrincipal icono="Reintentar" onClick={() => window.location.reload()}>
            Probar de nuevo
          </BotonPrincipal>
        ) : (
          <BotonChico type="button" className="self-center" onClick={() => navigate('/login')}>
            Entrar con mi celular
          </BotonChico>
        )}
      </AccesoLayout>
    )
  }

  const inv = carga.inv
  // Una invitación «Sólo por WhatsApp» no entra a la app: lleva al bot (permisos, 14/11).
  if (inv.acceso === 'whatsapp')
    return (
      <AccesoLayout tituloCompu="Te esperan en el campo." tituloCelu="Te esperan en el campo." encabezado={{ titulo: `${inv.invita} te sumó a ${inv.empresa}`, bajada: 'Lo tuyo va por WhatsApp: no hace falta bajarse nada.' }}>
        <BotonPrincipal icono="Celular" onClick={() => window.open(`https://wa.me/${WHATSAPP_TROPERO}?text=${encodeURIComponent('Hola, me sumaron a Troppero.')}`, '_blank', 'noopener')}>
          Escribirle a Troppero
        </BotonPrincipal>
        <p className="text-center text-[14px] text-texto-suave">Con tu primer mensaje quedás adentro.</p>
      </AccesoLayout>
    )
  // Lo que le habilitó el dueño, en palabras y con el ícono de cada sección (Lau, 05/12: muestra A).
  // Invitado como dueño (Lau, 10/12): lo mismo que quien lo invita, también sumar gente.
  const comoDueno = inv.rol === 'dueno'
  const puede = [...loQuePuede(inv.niveles), ...(comoDueno ? [{ seccion: 'personas', nivel: 'carga', texto: 'Invitar gente y elegir qué ve cada uno', aclara: undefined as string | undefined }] : [])]
  const icono = (s: string) => SECCIONES_CON_PERMISO.find((x) => x.id === s)?.icono ?? 'Usuario'

  const yaAdentro = !!session?.user.phone && `+${session.user.phone}` === inv.celular

  async function entrar() {
    setMandando(true)
    setFallo(null)
    recordarQueAcepto('invitacion')
    // Ya está adentro con ese número (un veterinario que atiende varios campos): se suma y listo.
    if (yaAdentro) {
      const a = await aceptarInvitacion(token)
      if (a.ok) {
        await cache.invalidateQueries()
        navigate('/', { replace: true })
        return
      }
      setMandando(false)
      setFallo(a.mensaje)
      return
    }
    const { nombre, apellido } = separarNombre(inv.nombre)
    // Crea la cuenta del invitado si no existe; si ya tiene, sólo confirma que es él.
    const r = await empezarConfirmacion({ motivo: 'invitacion', celular: inv.celular, nombre: nombre || inv.nombre, apellido, invitacion: token })
    setMandando(false)
    if (r.ok) {
      navigate(TEXTOS_CANAL.ruta)
      return
    }
    // Ya tiene cuenta (de antes, sin contraseña, o se la olvidó): nos escribe y vuelve con el link.
    if (r.error.tipo === 'ya-tiene-cuenta') {
      navigate('/login/recuperar', { state: { celular: inv.celular, invitacion: token } })
      return
    }
    setFallo(
      r.error.tipo === 'sin-senal'
        ? 'Sin señal. Para entrar la primera vez hace falta conexión.'
        : r.error.tipo === 'otro'
          ? r.error.mensaje
          : TEXTOS_CANAL.noSalio,
    )
  }

  return (
    <AccesoLayout
      tituloCompu="Te esperan en el campo."
      tituloCelu="Te esperan en el campo."
      encabezado={{
        // Lo personal va en el título del formulario: se ve también en el celular (27/11).
        titulo: comoDueno ? `${inv.invita} te sumó como dueño de ${inv.empresa}.` : `${inv.invita} te sumó a ${inv.empresa}.`,
        // Confirmar el celular prueba que es la persona invitada: el link solo no alcanza.
        bajada: yaAdentro ? 'Ya estás en Troppero con este número.' : TEXTOS_CANAL.invitacion,
      }}
    >
      {puede.length > 0 && (
        <section aria-label="Lo que vas a poder hacer" className="flex flex-col gap-3.5 rounded-[20px] border border-[#33261a]/10 bg-white/75 p-5 backdrop-blur-sm">
          <h2 className="text-[13.5px] font-semibold text-[#6b5d50]">Vas a poder</h2>
          <ul className="flex flex-col gap-3">
            {puede.map((x) => (
              <li key={x.seccion} className="flex items-center gap-3">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-[10px]', x.nivel === 'solo_manda' ? 'bg-superficie-hundida text-texto-suave' : 'bg-principal-suave text-principal')}>
                  <Icono nombre={icono(x.seccion)} tamano={16} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-[16px] leading-snug font-semibold text-texto">{x.texto}</span>
                  {x.aclara && <span className="text-[13.5px] text-texto-suave">{x.aclara}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {fallo && <TarjetaWhatsApp tipo="error" pie={fallo} />}
      <BotonPrincipal icono="Celular" cargando={mandando} disabled={mandando} onClick={() => void entrar()}>
        {yaAdentro ? (mandando ? 'Sumándote…' : `Sumarme a ${inv.empresa}`) : mandando ? TEXTOS_CANAL.pidiendo : 'Entrar con mi celular'}
      </BotonPrincipal>
      <Legales aceptas />
      {!yaAdentro && (
        <Preguntas
          filas={[
            {
              texto: '¿Ya tenés contraseña?',
              boton: (
                <BotonChico
                  type="button"
                  onClick={() => {
                    recordarQueAcepto('invitacion')
                    navigate('/login', { state: { celular: inv.celular, invitacion: token } })
                  }}
                >
                  Entrá con ella
                </BotonChico>
              ),
            },
          ]}
        />
      )}
    </AccesoLayout>
  )
}
