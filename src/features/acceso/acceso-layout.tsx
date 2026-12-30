import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { linkSoporte } from '@/features/guia/whatsapp'
import { useEffect, useRef } from 'react'
import { TEXTOS_CANAL } from './canal'
import { ConTrazo } from './escena-acceso'

// Marco de cada pantalla de Acceso (Lau, 30/11): el título con el trazo de la landing,
// la bajada y el formulario. En la compu va en una card clara centrada; en el celular,
// directo sobre el fondo. El fondo y la barra los pone <FondoAcceso>.

export function AccesoLayout({
  tituloCelu,
  encabezado,
  pie,
  children,
}: {
  /** Ya no se muestra (el panel de la derecha se sacó el 30/11); queda por compatibilidad. */
  tituloCompu?: string
  /** El título cuando no hay encabezado (cambia según el estado). */
  tituloCelu: string
  /** Título y bajada del formulario. */
  encabezado?: { titulo: string; bajada?: React.ReactNode }
  /** Lo que va al pie del formulario (los links legales del login). */
  pie?: React.ReactNode
  children: React.ReactNode
}) {
  const raiz = useRef<HTMLDivElement>(null)
  // Con el teclado abierto, el botón principal queda a la vista (QA 10/11, A2).
  useEffect(() => {
    const el = raiz.current
    if (!el) return
    const alEnfocar = (e: FocusEvent) => {
      if (!(e.target instanceof HTMLInputElement) || window.innerWidth >= 768) return
      setTimeout(() => el.querySelector<HTMLElement>('button[type="submit"]')?.scrollIntoView({ block: 'end', behavior: 'smooth' }), 320)
    }
    // Cuando el teclado cambia el alto visible, se vuelve a acomodar.
    const alCambiar = () => {
      const activo = document.activeElement
      if (activo instanceof HTMLInputElement && el.contains(activo) && window.innerWidth < 768) el.querySelector<HTMLElement>('button[type="submit"]')?.scrollIntoView({ block: 'end' })
    }
    el.addEventListener('focusin', alEnfocar)
    window.visualViewport?.addEventListener('resize', alCambiar)
    return () => {
      el.removeEventListener('focusin', alEnfocar)
      window.visualViewport?.removeEventListener('resize', alCambiar)
    }
  }, [])
    const t = encabezado ? encabezado.titulo : tituloCelu
    return (
      // Acá todo va centrado, también el texto del botón (Lau, 28/12): a la izquierda le queda el mismo aire que ocupa el círculo.
      <div ref={raiz} className="card-acceso flex w-full max-w-[420px] flex-col gap-4 md:max-w-[520px] md:gap-5 md:rounded-[32px] md:bg-[#fffaf3]/90 md:px-12 md:py-10 md:shadow-[0_40px_100px_-40px_rgb(120_60_10/.45),inset_0_0_0_1px_rgb(255_255_255/.9)] md:backdrop-blur-md [@media(max-height:860px)]:gap-3.5 [@media(max-height:860px)]:md:py-8 [@media(max-height:860px)_label]:text-[13.5px] [@media(max-height:860px)_input]:h-12 [&_[data-principal]]:pl-14 [&_[data-principal]>span:first-child]:text-center">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <h1 className="text-[clamp(30px,8vw,36px)] leading-[1.06] font-semibold tracking-[-0.035em] text-balance text-[#33261a] md:text-[clamp(36px,3.4vw,50px)] [@media(max-height:860px)]:text-[34px]">
            <ConTrazo texto={t} />
          </h1>
          {encabezado?.bajada && <p className="text-[16.5px] leading-[1.45] text-balance text-[#6b5d50] md:text-[17.5px]">{encabezado.bajada}</p>}
        </div>
        {children}
        {pie}
      </div>
    )
}

/** Las salidas al pie («¿Primera vez? Creá tu cuenta →»): centradas, la acción en semibold con flecha, sin cajas (30/11). */
export function Preguntas({ filas }: { filas: { texto: string; boton: React.ReactNode }[] }) {
  return (
    <div className="flex flex-col items-center gap-1 border-t border-[#33261a]/10 pt-5 text-[15px] text-[#6b5d50] [&_button]:min-h-10 [&_button]:gap-1 [&_button]:border-0 [&_button]:bg-transparent [&_button]:px-1 [&_button]:font-semibold [&_button]:text-[#b8562b] [&_button]:after:transition-transform [&_button]:after:content-['→'] [&_button]:hover:bg-transparent [&_button]:hover:after:translate-x-0.5">
      {filas.map((f) => (
        <div key={f.texto} className="flex items-center justify-center gap-1 whitespace-nowrap">
          <span>{f.texto}</span>
          {f.boton}
        </div>
      ))}
    </div>
  )
}

/** Cómo llega el código (una línea) y las tarjetas de estado (sin cuenta, sin señal, error). */
export function TarjetaWhatsApp({
  tipo = 'asi-llega',
  pie,
  titulo,
}: {
  tipo?: 'asi-llega' | 'sin-cuenta' | 'sin-senal' | 'error'
  pie?: React.ReactNode
  /** El título del error, cuando no es que no salió el mensaje (A10). */
  titulo?: string
}) {
  if (tipo !== 'asi-llega') {
    const textos = {
      'sin-cuenta': {
        titulo: 'Ese número no tiene cuenta',
        cuerpo:
          'Si es tu primera vez, creá la cuenta. Si te invitaron, pedile a quien te invitó que revise el número en Personas.',
      },
      'sin-senal': {
        titulo: 'Sin señal',
        cuerpo:
          'Para entrar la primera vez en este celular hace falta señal. Si ya entraste antes, la app abre igual con lo último que tenías.',
      },
      error: { titulo: titulo ?? TEXTOS_CANAL.tituloNoSalio, cuerpo: pie },
    }[tipo]
    const soporte = tipo === 'sin-senal' ? null : linkSoporte(`Hola, no puedo entrar a Troppero. Me dice «${textos.titulo}».`)
    return (
      <div role="alert" className="flex flex-col gap-2 rounded-[18px] bg-estado-problema-suave px-[18px] py-4">
        <p className="text-[13px] font-bold text-estado-problema-texto">{textos.titulo}</p>
        <p className="text-[13px] text-estado-problema-texto">{textos.cuerpo}</p>
        {/* Nadie queda trabado en la puerta: una persona a un toque (Lau, 30/12). Sin señal no serviría. */}
        {soporte && (
          <a
            href={soporte}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-[14.5px] font-bold text-principal shadow-[inset_0_0_0_1.5px_var(--principal)] transition-colors hover:bg-principal-suave"
          >
            <LogoWhatsapp className="size-[18px]" />
            Hablar con soporte
          </a>
        )}
      </div>
    )
  }
  // Una sola línea, en celu y en compu (Lau 12/11: el ejemplo del mensaje era mucho texto).
  return <p className="text-[14px] text-texto-suave">{TEXTOS_CANAL.asiLlega}</p>
}

/** Términos y privacidad en letra chica (QA 10/11, A6). En registro e invitación, con «Al seguir aceptás…». */
export function Legales({ aceptas = false, sobreFoto = false }: { aceptas?: boolean; sobreFoto?: boolean }) {
  // Sobre la foto sólo en el celular; en la compu el pie va adentro del panel, con los colores de siempre.
  // Desde el 26/11 el fondo es la aurora clara: los mismos colores en celu y compu.
  void sobreFoto
  const link = 'underline decoration-borde underline-offset-2 hover:text-principal'
  return (
    <p className="text-center text-[12px] leading-snug text-texto-suave">
      {aceptas && 'Al seguir aceptás los '}
      <a href="/terminos" target="_blank" rel="noreferrer" className={link}>
        Términos
      </a>
      {aceptas ? ' y la ' : ' · '}
      <a href="/privacidad" target="_blank" rel="noreferrer" className={link}>
        Política de privacidad
      </a>
      {aceptas && '.'}
    </p>
  )
}
