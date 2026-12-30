import { AlertCircle } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { CampoTexto } from '@/components/tropero/campo-texto'
import { useAuth } from '@/features/auth/auth-context'
import { formatearMientrasEscribe, normalizarCelularAR, queFaltaCelular } from '@/lib/telefono'
import { recordarQueAcepto } from '@/features/legales/aceptacion'
import { AccesoLayout, Legales, Preguntas, TarjetaWhatsApp } from './acceso-layout'
import { CampoCelular } from './campo-celular'
import { CANAL, TEXTOS_CANAL } from './canal'
import { celularTieneCuenta, empezarConfirmacion } from './envio'
import { nombrePropio } from '@/lib/texto'
import { mailValido } from './reglas'

/** A3 · Crear cuenta: nombre, celular y mail si quiere. La contraseña se elige después de confirmar el celular. */
export function CrearCuentaPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const inicial = (location.state as { celular?: string } | null)?.celular ?? ''

  const [nombre, setNombre] = useState('')
  const [apellido, setApellido] = useState('')
  const [celular, setCelular] = useState(() => (inicial ? formatearMientrasEscribe(inicial) : ''))
  const [mail, setMail] = useState('')
  const [intento, setIntento] = useState(false)
  // Los campos que la persona ya dejó atrás (Lau, 30/11: no avisar del celular mientras escribe el nombre).
  const [vistos, setVistos] = useState<Set<'nombre' | 'celular' | 'mail'>>(new Set())
  const [yaTiene, setYaTiene] = useState(false)
  const [mandando, setMandando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)

  if (!loading && session) return <Navigate to="/" replace />

  const e164 = normalizarCelularAR(celular)
  // Los mismos campos en el celular y en la compu (QA 10/11, B4).
  const datosNombre = { nombre: nombre.trim(), apellido: apellido.trim() }
  const errores = {
    nombre: !datosNombre.nombre ? 'Falta tu nombre.' : null,
    celular: !e164 ? (queFaltaCelular(celular) ?? 'Escribí el número con la característica.') : null,
    mail: !mailValido(mail) ? 'Ese mail no parece completo. Revisalo o dejalo vacío.' : null,
  }
  const valido = !errores.nombre && !errores.celular && !errores.mail
  // Si el botón está apagado, se dice qué falta (A5), pero sólo de un campo que ya dejó:
  // el que está escribiendo ahora, o los que todavía no tocó, no se reclaman.
  const falta = (['nombre', 'celular', 'mail'] as const).map((k) => (vistos.has(k) ? errores[k] : null)).find(Boolean) ?? null

  async function seguir() {
    setIntento(true)
    setFallo(null)
    if (!valido || !e164) return
    setMandando(true)
    // Con el botón, si ya tiene cuenta lo dice el servidor al pedir.
    if (CANAL === 'codigo' && (await celularTieneCuenta(e164))) {
      setYaTiene(true)
      setMandando(false)
      return
    }
    recordarQueAcepto('registro')
    const r = await empezarConfirmacion({ motivo: 'alta', celular: e164, ...datosNombre, mail: mail.trim() })
    setMandando(false)
    if (r.ok) {
      navigate(TEXTOS_CANAL.ruta)
      return
    }
    if (r.error.tipo === 'ya-tiene-cuenta') {
      setYaTiene(true)
      return
    }
    setFallo(
      r.error.tipo === 'sin-senal'
        ? 'Sin señal. Para crear la cuenta hace falta conexión.'
        : r.error.tipo === 'otro'
          ? r.error.mensaje
          : TEXTOS_CANAL.noSalio,
    )
  }

  const errorDe = (k: keyof typeof errores) => (intento ? (errores[k] ?? undefined) : undefined)

  return (
    <AccesoLayout
      tituloCompu="En un minuto arrancás."
      tituloCelu="En un minuto arrancás."
      encabezado={{
        titulo: 'Armemos tu campo',
        bajada: TEXTOS_CANAL.alta,
      }}
    >
      <form
        className="contents"
        noValidate
        onBlurCapture={(ev) => {
          const ac = ev.target instanceof HTMLInputElement ? ev.target.getAttribute("autocomplete") : null
          const k = ac === 'given-name' ? 'nombre' : ac === 'tel-national' ? 'celular' : ac === 'email' ? 'mail' : null
          if (k && !vistos.has(k)) setVistos((v) => new Set(v).add(k))
        }}
        onSubmit={(ev) => {
          ev.preventDefault()
          void seguir()
        }}
      >
        {/* Nombre y Apellido: apilados en el celular, al lado en la compu. */}
        <div className="grid grid-cols-2 gap-3">
          <CampoTexto
            etiqueta="Nombre"
            autoComplete="given-name"
            value={nombre}
            onChange={(e) => setNombre(nombrePropio(e.target.value))}
            error={errorDe('nombre')}
            autoFocus
          />
          <CampoTexto
            etiqueta="Apellido"
            autoComplete="family-name"
            value={apellido}
            onChange={(e) => setApellido(nombrePropio(e.target.value))}
          />
        </div>
        <CampoCelular
          etiqueta="Tu celular, el que tiene WhatsApp"
          valor={celular}
          onCambio={(v) => {
            setCelular(v)
            setYaTiene(false)
          }}
          ayuda={TEXTOS_CANAL.ayudaCelular}
          falta={celular && !e164 ? (queFaltaCelular(celular) ?? undefined) : undefined}
          error={yaTiene ? 'Ese número ya tiene cuenta.' : errorDe('celular')}
        >
          {/* Las cuentas de antes no tienen contraseña: que no tengan que pasar por Entrar para enterarse. */}
          {yaTiene && (
            <span className="flex flex-wrap gap-x-4 self-start">
              <BotonChico type="button" onClick={() => navigate('/login', { state: { celular: e164 } })}>
                Entrar con este número
              </BotonChico>
              <BotonChico type="button" onClick={() => navigate('/login/recuperar', { state: { celular: e164 } })}>
                No tengo contraseña
              </BotonChico>
            </span>
          )}
        </CampoCelular>
        <CampoTexto
          etiqueta="Tu mail, si querés"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={mail}
          onChange={(e) => setMail(e.target.value)}
          ayuda="Para las facturas del plan."
          error={errorDe('mail')}
        />
        {fallo && <TarjetaWhatsApp tipo="error" pie={fallo} />}
        {/* Lo que falta, como guía y no como reto: aparece recién cuando empezó a completar (30/11). */}
        {!valido && !mandando && falta && (
          <p role="status" className="-mb-1 flex items-center gap-2.5 rounded-[12px] border border-[#e9b598] bg-[#fdeee4] px-3.5 py-2.5 text-[14px] font-medium text-[#9a3d17]">
            <AlertCircle aria-hidden className="size-[18px] shrink-0" strokeWidth={2.2} />
            {falta}
          </p>
        )}
        <BotonPrincipal type="submit" icono="Celular" cargando={mandando} disabled={mandando || !valido}>
          {mandando ? TEXTOS_CANAL.pidiendo : TEXTOS_CANAL.pedir}
        </BotonPrincipal>
        <Legales aceptas />
      </form>
      <Preguntas
        filas={[
          {
            texto: '¿Ya tenés cuenta?',
            boton: (
              <BotonChico type="button" onClick={() => navigate('/login', { state: { celular: e164 ?? undefined } })}>
                Entrá
              </BotonChico>
            ),
          },
        ]}
      />
    </AccesoLayout>
  )
}
