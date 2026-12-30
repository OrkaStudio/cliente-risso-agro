import { Icono } from '@/components/tropero/icono'
import { formatearCelularAR } from '@/lib/telefono'

/** El número con el que entra, separado del texto para que se vea de una (Lau, 28/12). */
export function ConTuCelular({ celular }: { celular: string }) {
  return (
    <div className="flex items-center gap-3.5 rounded-2xl bg-principal-suave px-4 py-3">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-principal text-principal-texto">
        <Icono nombre="Celular" tamano={24} />
      </span>
      <p className="flex min-w-0 flex-col text-[14px] leading-snug text-texto-suave">
        Tu celular para entrar
        <span className="text-[19px] leading-tight font-bold tracking-[-0.01em] whitespace-nowrap text-texto tabular-nums">{formatearCelularAR(celular)}</span>
      </p>
    </div>
  )
}
