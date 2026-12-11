import { Icono } from '@/components/tropero/icono'
import { cn } from '@/lib/utils'
import { lista, partirRenglones, type CampoDeLaFrase, type Parte, type Renglon, type TonoParte } from './frase-del-dia'

const PUNTO: Record<TonoParte, string> = {
  urgente: 'bg-estado-problema',
  aviso: 'bg-estado-atencion',
  nuevo: 'bg-principal',
}

/**
 * La bienvenida del Inicio (Lau, 10/12, opción B; 11/12: «seccionarlo mejor y que no quede un texto gigante»): un
 * renglón por campo y uno para la plata. En la compu el nombre va en su columna y al lado los ítems cortos, cada uno
 * con su punto de color (rojo urgente, ocre para mirar, terracota lo nuevo). En el celular, el nombre arriba y los ítems
 * debajo. Se lee, no se toca: para actuar están los paneles de abajo.
 */
export function FraseDeBienvenida({ renglones, campos, celu = false }: { renglones: Renglon[]; campos: CampoDeLaFrase[]; celu?: boolean }) {
  if (!renglones.length)
    return (
      <p className={cn('flex items-center gap-2.5 font-medium text-estado-bien-texto', celu ? 'text-[16px]' : 'text-[17px]')}>
        <span className="size-2 rounded-full bg-estado-bien" />
        Todo en orden hoy.
      </p>
    )
  const { vista, resto } = partirRenglones(renglones)
  return (
    <div>
      <ul className={cn(celu ? 'flex flex-col gap-3' : 'grid grid-cols-[20px_max-content_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2.5')}>
        {vista.map((r) => {
          const campo = campos.find((c) => c.id === r.campoId)
          const marca = campo ? (
            <span className="grid size-5 shrink-0 translate-y-[3px] place-items-center rounded-[6px] text-[11px] font-extrabold text-white" style={{ background: campo.color }}>
              {campo.letra}
            </span>
          ) : (
            <span className="grid size-5 shrink-0 translate-y-[3px] place-items-center rounded-[6px] bg-estado-bien-suave text-estado-bien-texto">
              <Icono nombre="Plata" tamano={16} className="size-3" />
            </span>
          )
          const titulo = <b className="text-[16px] font-bold text-texto">{r.titulo}</b>
          const items = (
            <span className="flex flex-wrap gap-x-5 gap-y-1">
              {r.partes.map((p) => <Item key={p.key} p={p} />)}
            </span>
          )
          return celu ? (
            <li key={r.key} className="flex flex-col gap-1">
              <span className="flex items-baseline gap-2.5">{marca}{titulo}</span>
              <span className="pl-[30px]">{items}</span>
            </li>
          ) : (
            <li key={r.key} className="contents">
              {marca}
              {titulo}
              {items}
            </li>
          )
        })}
      </ul>
      {resto.length > 0 && <p className={cn('mt-2.5 text-[14px] text-texto-suave', celu ? 'pl-[30px]' : 'pl-8')}>También hay novedades en {lista(resto.map((r) => r.titulo))}.</p>}
    </div>
  )
}

function Item({ p }: { p: Parte }) {
  return (
    <span className="inline-flex items-baseline gap-1.5 text-[15px] leading-snug">
      <span aria-hidden className={cn('size-[7px] shrink-0 -translate-y-px rounded-full', PUNTO[p.tono])} />
      <span className="font-medium text-texto">{p.texto}</span>
      {p.dato && <span className="text-texto-suave">· {p.dato}</span>}
    </span>
  )
}
