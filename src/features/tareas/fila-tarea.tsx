import { Icono } from '@/components/tropero/icono'
import { useNavigate } from 'react-router-dom'
import { useMovimiento } from '@/components/tropero/boton-movimiento'
import { Giro, Texto, Tilde } from '@/components/tropero/boton-partes'
import { useNombres } from '@/features/empresa/use-nombres'
import { botonFila } from '@/features/inicio/tropero/boton-fila'
import { FilaPlegable } from '@/features/inicio/tropero/fila-plegable'
import { cn } from '@/lib/utils'
import { useListoTarea, usePuedeMarcar } from './hooks'
import { TONO_TAREA, abierta, cuandoTarea, metaTarea, vencida, type Tarea } from './tareas'

/** El ícono de tarea (una planilla con su tilde), al trazo de los íconos de Troppero. */
export function IconoTarea({ tamano = 20, className }: { tamano?: number; className?: string }) {
  // El ícono propio del set (nota con esquina doblada y tilde), al tamaño pedido.
  return <Icono nombre="Tarea" tamano={tamano > 18 ? 24 : 16} className={cn(tamano === 14 && 'size-3.5', tamano === 20 && 'size-5', className)} />
}

/** «Listo»: la marca hecha. Gira mientras guarda, pasa a pasto con el tilde y, si no sale, dice por qué. */
export function BotonListo({ t, lleno = true, className }: { t: Tarea; lleno?: boolean; className?: string }) {
  const accion = useListoTarea(t)
  const ref = useMovimiento(accion)
  const listo = accion.estado === 'listo'
  const k = accion.estado === 'motivo' ? `m${accion.sacudidas}` : accion.estado === 'fallo' ? 'f' : listo ? 'l' : 'r'
  const texto = accion.estado === 'motivo' ? accion.motivo : accion.estado === 'fallo' ? 'Probar de nuevo' : 'Listo'
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => void accion.correr()}
      disabled={accion.ocupado}
      aria-busy={accion.estado === 'cargando' || undefined}
      aria-label={accion.estado === 'reposo' ? `Listo: ${t.descripcion}` : undefined}
      className={cn(botonFila(lleno), listo && 'border-transparent bg-listo text-listo-texto hover:bg-listo hover:brightness-100', 'disabled:opacity-100', className)}
    >
      {accion.estado === 'cargando' ? <Giro className="size-3.5" /> : listo ? <Tilde tamano={16} /> : <IconoTarea tamano={16} />}
      <Texto k={k}>{texto}</Texto>
    </button>
  )
}

/**
 * Una tarea en «Para atender» del Inicio (compu y celular), con la misma fila que lo demás: dice qué hay que hacer,
 * cuándo, a quién le toca y dónde; al tocarla, «Listo» y, si tiene potrero, «Ver el potrero». A quien no le toca
 * marcarla y no tiene potrero, la fila sólo informa (no se abre).
 */
export function FilaTareaInicio({ t, hoy, celu = false }: { t: Tarea; hoy: string; celu?: boolean }) {
  const { nombreDe } = useNombres()
  const navigate = useNavigate()
  const marca = usePuedeMarcar(t)
  const verPotrero = t.potreroId ? () => navigate(celu ? `/campo/campos/${t.campoId}?potrero=${t.potreroId}` : `/campos?potrero=${t.potreroId}`) : null
  const atrasada = vencida(t, hoy)
  return (
    <li>
      <FilaPlegable
        celu={celu}
        icono={<IconoTarea tamano={celu ? 16 : 20} />}
        iconoClase={TONO_TAREA.icono}
        titulo={t.descripcion}
        meta={metaTarea(t, hoy, nombreDe)}
        metaClase={atrasada ? 'font-semibold text-estado-problema-texto' : undefined}
      >
        {marca || verPotrero ? (
          <>
            {marca && <BotonListo t={t} />}
            {verPotrero && (
              <button type="button" className={botonFila(!marca)} onClick={verPotrero}>
                Ver el potrero
              </button>
            )}
          </>
        ) : null}
      </FilaPlegable>
    </li>
  )
}

/**
 * Una tarea en la Agenda (la franja de la semana y el panel del día): qué hay que hacer; debajo, cuándo (si venció,
 * lo dice), dónde y a quién le toca; y «Listo» a la derecha, sólo si a quien mira le toca marcarla.
 */
export function FilaTareaAgenda({ t, hoy, compacto = false }: { t: Tarea; hoy: string; compacto?: boolean }) {
  const { nombreDe } = useNombres()
  const marca = usePuedeMarcar(t)
  const hecha = !abierta(t)
  const atrasada = vencida(t, hoy)
  const cuando = cuandoTarea(t, hoy)
  const resto = metaTarea(t, hoy, nombreDe).slice(cuando.length).replace(/^ · /, '')
  return (
    <li className={cn('flex items-center gap-3.5 py-3', compacto ? 'px-2' : 'px-5')}>
      <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-full', hecha ? TONO_TAREA.hecha : TONO_TAREA.icono)}>
        <IconoTarea tamano={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-[15px] font-semibold', hecha ? 'text-texto-suave line-through decoration-texto-suave/50' : 'text-texto')}>
          <span className="sr-only">Tarea: </span>
          {t.descripcion}
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-texto-suave">
          <span className={cn(atrasada ? 'font-semibold text-estado-problema-texto' : cuando === 'Hoy' && 'font-semibold text-principal')}>
            {atrasada ? cuando : cuando === 'Hoy' ? 'Vence hoy' : cuando}
          </span>
          {resto && ` · ${resto}`}
        </span>
      </span>
      {hecha ? (
        <span className="shrink-0 text-[13px] font-semibold text-texto-suave">Hecha</span>
      ) : marca ? (
        <BotonListo t={t} lleno={false} />
      ) : null}
    </li>
  )
}

