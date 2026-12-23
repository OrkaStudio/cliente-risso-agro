import { Select } from '@base-ui/react/select'

import { cn } from '@/lib/utils'

import { Icono } from './icono'

/**
 * Elegir uno de una lista, con el look de la app. Reemplaza a los `<select>`, que abren el menú
 * del sistema: gris, con otra letra y la flecha pegada al borde (Lau, 22/12).
 * `campo` es la caja de los formularios (igual que `CampoTexto`); `pastilla`, la de los filtros.
 */
export function Lista<T extends string>({
  etiqueta,
  valor,
  opciones,
  onCambio,
  vacio = 'Elegí',
  forma = 'campo',
  icono,
  className,
}: {
  /** Qué se elige, para lectores de pantalla (el título a la vista va aparte). */
  etiqueta: string
  valor: T | ''
  opciones: { valor: T; texto: string }[]
  onCambio: (v: T) => void
  /** Lo que dice mientras no hay nada elegido. No es una opción. */
  vacio?: string
  forma?: 'campo' | 'pastilla'
  icono?: React.ReactNode
  className?: string
}) {
  const elegida = opciones.find((o) => o.valor === valor)
  return (
    <Select.Root value={elegida ? elegida.valor : null} onValueChange={(v) => v !== null && onCambio(v as T)}>
      <Select.Trigger
        aria-label={etiqueta}
        className={cn(
          'group flex min-w-0 cursor-pointer items-center gap-2 border-[1.5px] border-borde bg-superficie text-left text-texto outline-none transition-colors hover:border-principal focus-visible:border-principal data-popup-open:border-principal',
          forma === 'campo' ? 'w-full rounded-2xl py-[11px] pr-3 pl-[18px] text-[16px]' : 'h-10 rounded-full pr-3 pl-4 text-[14.5px] font-semibold',
          className,
        )}
      >
        {icono}
        <span className={cn('min-w-0 flex-1 truncate', !elegida && 'font-normal text-texto-suave')}>{elegida?.texto ?? vacio}</span>
        <span className={cn('grid shrink-0 place-items-center text-principal', forma === 'campo' && 'size-8 rounded-full bg-principal-suave')}>
          <Icono nombre="Desplegar" tamano={16} className="transition-transform duration-200 group-data-popup-open:rotate-180" />
        </span>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={false} sideOffset={8} collisionPadding={12} className="z-[90] outline-none">
          <Select.Popup className="relative flex max-h-[min(380px,var(--available-height))] flex-col overflow-hidden max-w-[var(--available-width)] min-w-[var(--anchor-width)] origin-[var(--transform-origin)] rounded-[20px] border border-borde bg-superficie shadow-[0_18px_44px_rgba(19,27,22,0.18)] transition-[opacity,scale] duration-150 outline-none data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0 motion-reduce:transition-none">
            <Select.List className="min-h-0 overflow-y-auto overscroll-contain p-1.5">
            {opciones.map((o) => (
              <Select.Item
                key={o.valor}
                value={o.valor}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] px-3 py-2 text-[15.5px] text-texto outline-none select-none data-highlighted:bg-superficie-hundida data-selected:bg-principal-suave data-selected:font-semibold"
              >
                <Select.ItemText className="min-w-0 flex-1">{o.texto}</Select.ItemText>
                <Select.ItemIndicator className="text-principal">
                  <Icono nombre="Guardar" tamano={16} />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
            </Select.List>
            {/* Sólo si hay más abajo: sin esto la lista cortada parece terminada. */}
            <Select.ScrollDownArrow className="absolute inset-x-0 bottom-0 z-10 flex h-11 items-end justify-center bg-gradient-to-t from-superficie from-45% to-transparent pb-1.5 text-principal">
              <Icono nombre="Desplegar" tamano={16} />
            </Select.ScrollDownArrow>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}
