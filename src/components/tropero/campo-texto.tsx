import { useId } from "react"

import { cn } from "@/lib/utils"

// Campo de texto como en las pantallas de la 35: etiqueta Inter SemiBold 14,
// caja superficie con borde 1,5 y radio 16, texto Inter 16. Foco en terracota,
// error en el color de problema con la ayuda debajo.

export function CampoTexto({
  etiqueta,
  ayuda,
  error,
  unidad,
  multilinea = false,
  className,
  id,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  etiqueta: React.ReactNode
  ayuda?: React.ReactNode
  error?: React.ReactNode
  /** La plata va adelante («$ 20.000», «$ 5.100 /kg»); el resto, atrás («38 ha»). */
  unidad?: string
  /** Texto largo: baja de renglón y la caja crece, así se lee entero. */
  multilinea?: boolean
}) {
  const auto = useId()
  const campoId = id ?? auto
  const ayudaId = `${campoId}-ayuda`
  const mensaje = error ?? ayuda
  const conPeso = unidad?.startsWith("$")
  const atras = conPeso ? unidad!.slice(1) : unidad
  const comunes = {
    id: campoId,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": mensaje ? ayudaId : undefined,
  }
  return (
    <div className={cn("flex flex-col gap-[7px]", className)}>
      <label htmlFor={campoId} className="text-[14px] font-semibold text-texto">
        {etiqueta}
      </label>
      <div
        className={cn(
          "flex items-center rounded-2xl border-[1.5px] bg-superficie px-[18px] transition-colors focus-within:border-principal",
          error ? "border-estado-problema" : "border-borde",
          props.disabled && "opacity-60",
        )}
      >
        {conPeso && <span className="pr-2 text-[16px] text-texto-suave">$</span>}
        {multilinea ? (
          // El texto repetido, invisible, le da el alto a la caja: crece con lo que se escribe.
          <div className="grid min-w-0 flex-1 text-[16px] leading-[1.4]">
            <span aria-hidden className="invisible col-start-1 row-start-1 py-[13px] break-words whitespace-pre-wrap">{`${props.value || props.placeholder || ""} `}</span>
            <textarea
              {...comunes}
              rows={1}
              className="col-start-1 row-start-1 w-full resize-none overflow-hidden bg-transparent py-[13px] text-texto outline-none placeholder:text-texto-suave/70"
              {...(props as unknown as React.TextareaHTMLAttributes<HTMLTextAreaElement>)}
            />
          </div>
        ) : (
          <input
            {...comunes}
            className="min-w-0 flex-1 bg-transparent py-4 text-[16px] text-texto outline-none placeholder:text-texto-suave/70"
            {...props}
          />
        )}
        {atras && <span className="pl-2 text-[14px] text-texto-suave">{atras}</span>}
      </div>
      {mensaje && (
        <p
          id={ayudaId}
          className={cn("text-[12.5px]", error ? "text-estado-problema-texto" : "text-texto-suave")}
        >
          {mensaje}
        </p>
      )}
    </div>
  )
}
