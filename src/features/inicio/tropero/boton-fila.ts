import { cn } from '@/lib/utils'

/** Los botones de una fila de «Para hoy», todos iguales (Lau, 10/12): el principal lleno, los otros con borde. */
export function botonFila(lleno = false) {
  return cn(
    'inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[14.5px] font-bold whitespace-nowrap transition-colors disabled:opacity-60',
    lleno ? 'bg-principal text-principal-texto hover:brightness-95' : 'border-[1.5px] border-neutro-300 bg-superficie text-texto hover:border-neutro-500 hover:bg-superficie-hundida',
  )
}
