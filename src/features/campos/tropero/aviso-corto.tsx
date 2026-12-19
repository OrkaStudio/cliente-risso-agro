import { cn } from '@/lib/utils'

/**
 * Un aviso de una línea (Lau, 14/12: «son muy largos, no parece un aviso»): lo importante en negrita,
 * un dato al lado y, si hace falta, el botón que lo resuelve. Verde si está bien, ámbar si hay que mirarlo.
 */
export function AvisoCorto({
  tono,
  fuerte,
  detalle,
  accion,
  testId,
}: {
  tono: 'bien' | 'aviso'
  fuerte: React.ReactNode
  detalle?: React.ReactNode
  accion?: { texto: string; onClick: () => void } | null
  testId?: string
}) {
  return (
    <div
      data-testid={testId}
      role="status"
      className={cn(
        'flex min-h-11 items-center gap-2.5 rounded-[12px] py-1.5 pr-1.5 pl-3 text-[14px] leading-snug',
        // «Para mirar» va en ámbar (atención), no en gris: el gris se perdía contra el fondo y no parecía un aviso.
        tono === 'bien' ? 'bg-estado-bien-suave text-estado-bien-texto' : 'bg-estado-atencion-suave text-estado-atencion-texto',
        !accion && 'pr-3',
      )}
    >
      <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', tono === 'bien' ? 'bg-estado-bien' : 'bg-estado-atencion')} />
      <span className="min-w-0 flex-1">
        <b className="font-bold">{fuerte}</b>
        {detalle && <span className="opacity-85"> · {detalle}</span>}
      </span>
      {accion && (
        <button
          type="button"
          onClick={accion.onClick}
          className="min-h-9 shrink-0 rounded-full bg-superficie px-3.5 text-[13.5px] font-bold text-texto ring-1 ring-borde transition-colors hover:ring-principal"
        >
          {accion.texto}
        </button>
      )}
    </div>
  )
}
