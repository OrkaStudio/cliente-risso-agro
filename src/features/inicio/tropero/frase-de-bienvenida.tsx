import { Icono } from '@/components/tropero/icono'
import { cn } from '@/lib/utils'
import { conectores, partirRenglones, type CampoDeLaFrase, type Renglon } from './frase-del-dia'

/**
 * La bienvenida del Inicio (Lau, 10/12, opción B): lo que hay que saber de cada campo y de la plata, escrito como lo
 * contaría el encargado, un renglón por campo. Se lee, no se toca: para actuar están los paneles de abajo.
 */
export function FraseDeBienvenida({ renglones, campos, celu = false }: { renglones: Renglon[]; campos: CampoDeLaFrase[]; celu?: boolean }) {
  const texto = celu ? 'text-[16px]' : 'text-[17.5px]'
  if (!renglones.length)
    return (
      <p className={cn('flex items-center gap-2.5 font-medium text-estado-bien-texto', texto)}>
        <span className="size-2 rounded-full bg-estado-bien" />
        Todo en orden hoy.
      </p>
    )
  const { vista, resto } = partirRenglones(renglones)
  return (
    <ul className="flex flex-col gap-2">
      {vista.map((r) => {
        const campo = campos.find((c) => c.id === r.campoId)
        const sep = conectores(r.partes.length)
        return (
          <li key={r.key} className={cn('flex items-baseline gap-2.5 leading-snug text-texto', texto)}>
            {campo ? (
              <span className="grid size-5 shrink-0 translate-y-[3px] place-items-center rounded-[6px] text-[11px] font-extrabold text-white" style={{ background: campo.color }}>
                {campo.letra}
              </span>
            ) : (
              <span className="grid size-5 shrink-0 translate-y-[3px] place-items-center rounded-[6px] bg-estado-bien-suave text-estado-bien-texto">
                <Icono nombre="Plata" tamano={16} className="size-3" />
              </span>
            )}
            <span className="min-w-0 break-words">
              <b className="font-bold">{r.titulo}:</b> {r.partes.map((p, j) => sep[j] + p.texto).join('')}.
            </span>
          </li>
        )
      })}
      {resto.length > 0 && (
        <li className={cn('pl-[30px] text-texto-suave', celu ? 'text-[14.5px]' : 'text-[15px]')}>
          También hay novedades en {resto.map((r) => r.titulo).join(', ').replace(/, ([^,]*)$/, ' y $1')}.
        </li>
      )}
    </ul>
  )
}
