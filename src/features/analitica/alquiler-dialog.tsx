import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { BotonPrincipal } from '@/components/tropero/boton'
import { useAccion } from '@/components/tropero/use-accion'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import { Grupo, Opciones, PanelLateral } from '@/components/tropero/panel-lateral'
import { CampoFecha } from '@/components/ui/campo-fecha'
import { fechasDePago, finEnAnios, mismaDuracion, vencimientosPosibles } from '@/features/analitica/alquiler'
import { crearAlquilerDeCampo, type Frecuencia } from '@/features/analitica/api'
import { useInvalidarMovimientos, useVencimientos } from '@/features/agenda/hooks'
import { conInicio } from '@/features/agenda/tropero/agenda'
import { useCampos } from '@/features/campos/hooks'
import { formatearNumero, numeroDeFormateado } from '@/features/onboarding/numeros'
import { useCampoElegido } from '@/features/campos/campo-elegido'
import { MarcaCampo } from '@/features/campos/opciones-campo'
import { cn } from '@/lib/utils'

/**
 * El alquiler de un campo como está pactado, en el panel lateral, una pregunta
 * por pantalla (Figma página 35, «Alquiler» en 4 pasos; Lau, 03/11). Vive en Analítica (es un gasto) y la guía lo empuja para
 * los campos alquilados una vez terminado el onboarding — cuando tiene el
 * contrato a mano, no mientras arma su campo.
 *
 * Cuatro pantallas: ¿de qué campo? → ¿en qué está pactado? → ¿cuánto y hasta
 * cuándo? → así queda. Los pesos no se estiman nunca (Lau, 21/12: «no nos la
 * podemos jugar a poner un monto nosotros»): lo pactado en kilos, quintales o
 * dólares se guarda sin monto y los pesos se anotan al pagar.
 */

type Unidad = 'kg_novillo' | 'qq_soja' | 'qq_maiz' | 'dolares' | 'pesos'

const UNIDADES: { valor: Unidad; titulo: string; detalle: string; nombre: string }[] = [
  { valor: 'kg_novillo', titulo: 'En kilos de novillo', detalle: 'Lo más común en ganadería', nombre: 'kg de novillo' },
  { valor: 'qq_soja', titulo: 'En quintales de soja', detalle: 'Lo más común en agricultura', nombre: 'qq de soja' },
  { valor: 'qq_maiz', titulo: 'En quintales de maíz', detalle: '', nombre: 'qq de maíz' },
  { valor: 'dolares', titulo: 'En dólares', detalle: '', nombre: 'US$' },
  { valor: 'pesos', titulo: 'En pesos', detalle: 'Un monto fijo', nombre: '$' },
]
const FRECUENCIAS: Frecuencia[] = ['mensual', 'bimestral', 'trimestral', 'semestral', 'anual']
/** «120 kg por…»: el contrato puede decir la cantidad por mes, por semestre o por año (Lau, 21/12). */
const PERIODO: Record<Frecuencia, string> = { mensual: 'mes', bimestral: 'bimestre', trimestral: 'trimestre', semestral: 'semestre', anual: 'año' }
/** En cuántas veces se paga lo pactado por año. */
const PAGOS_POR_ANIO: { valor: Frecuencia; texto: string }[] = [
  { valor: 'anual', texto: '1' },
  { valor: 'semestral', texto: '2' },
  { valor: 'trimestral', texto: '4' },
  { valor: 'bimestral', texto: '6' },
  { valor: 'mensual', texto: '12' },
]
/** Más que esto es una fecha mal puesta. */
const MAX_ANIOS = 30
/** Las filas que entran en el resumen antes de decir «y N más». */
const A_LA_VISTA = 8
const MESES: Record<Frecuencia, number> = { mensual: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12 }

type Sub = 'campo' | 'unidad' | 'cantidad' | 'resumen'

/** «31 de diciembre de 2028» */
function fechaLarga(f: string): string {
  const [y, m, d] = f.split('-').map(Number) as [number, number, number]
  return new Date(y, m - 1, d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })
}
function hoyISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function AlquilerDialog({
  empresaId,
  campoId: campoInicial,
  open,
  onOpenChange,
}: {
  empresaId: string
  /** El campo que se estaba mirando: viene marcado, pero igual se pregunta (Lau, 24/11). */
  campoId?: string
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const { campos: identidadCampos } = useCampoElegido()
  const campos = useCampos()
  const invalidar = useInvalidarMovimientos()
  const vencimientos = useVencimientos()

  // Siempre primero de qué campo es (Lau, 24/11: «falta elegir el campo antes»), aunque
  // haya uno elegido en la barra o uno solo: viene marcado y se confirma con un toque.
  // Todos sus campos, los marcados como alquilados primero.
  const alquilados = [...(campos.data ?? [])].sort((a, b) => Number(b.tipo === 'alquilado') - Number(a.tipo === 'alquilado'))
  const [campoId, setCampoId] = useState<string | null>(campoInicial ?? null)
  const campo = (campos.data ?? []).find((c) => c.id === campoId) ?? null

  const [sub, setSub] = useState<Sub>('campo')
  const [unidad, setUnidad] = useState<Unidad | null>(null)
  const [cantidad, setCantidad] = useState('')
  const [base, setBase] = useState<'ha' | 'total'>('ha')
  const [periodo, setPeriodo] = useState<Frecuencia>('anual')
  // Null = todavía no lo dijo: lo pactado por año se suele pagar en partes, y no se adivina en cuántas.
  const [frecuencia, setFrecuencia] = useState<Frecuencia | null>(null)
  const [primerPago, setPrimerPago] = useState(hoyISO())
  const [vence, setVence] = useState('')
  // Opcional (Grancar, 22/12): si el contrato ya venía andando, los años se cuentan desde acá y no desde el próximo pago.
  const [inicio, setInicio] = useState('')
  const [guardado, setGuardado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Cada paso arranca arriba: «Así queda» se abría a mitad de la lista, con el resumen tapado.
  const formulario = useRef<HTMLFormElement>(null)
  // Con llaves: en Chrome nuevo `scrollTo` devuelve una promesa, y React la tomaría por la limpieza del efecto.
  useEffect(() => {
    formulario.current?.parentElement?.scrollTo(0, 0)
  }, [sub])

  const u = UNIDADES.find((x) => x.valor === unidad) ?? null
  const esMoneda = unidad === 'pesos' || unidad === 'dolares'
  const cant = numeroDeFormateado(cantidad)
  const hectareas = campo?.hectareas ?? null
  const nombrePeriodo = PERIODO[periodo]
  // Lo que suma todo el campo en el período pactado, y de ahí lo que toca en cada pago.
  const unidadesPeriodo = cant !== null ? cant * (base === 'ha' ? (hectareas ?? 0) : 1) : null
  const fechas = frecuencia && vence ? fechasDePago(primerPago, MESES[frecuencia], vence) : []
  const atrasados = fechas.filter((f) => f < hoyISO()).length
  const unidadesCuota = unidadesPeriodo !== null && frecuencia ? (unidadesPeriodo * MESES[frecuencia]) / MESES[periodo] : null

  // Cargarlo dos veces duplica todos los pagos: se avisa antes de guardar, sin frenar una renovación.
  const yaCargados = (vencimientos.data ?? []).filter((v) => v.campoId === campoId && v.estado === 'pendiente' && v.categoria === 'Alquiler de campo' && !!v.fechaVencimiento)
  const yaHasta = yaCargados.map((v) => v.fechaVencimiento!).sort().at(-1) ?? null

  const ORDEN: Sub[] = ['campo', 'unidad', 'cantidad', 'resumen']
  const indice = ORDEN.indexOf(sub)
  const anterior = ORDEN[indice - 1] ?? null

  function elegirUnidad(v: Unidad) {
    if (v !== unidad) setCantidad('')
    setUnidad(v)
    setBase(v === 'pesos' || v === 'dolares' ? 'total' : 'ha')
    elegirPeriodo(v === 'pesos' ? 'mensual' : 'anual')
    setError(null)
    setSub('cantidad')
  }
  /** «Por semestre» se paga por semestre, salvo que diga otra cosa en el paso que sigue. */
  function elegirPeriodo(v: Frecuencia) {
    setPeriodo(v)
    setFrecuencia(v === 'anual' ? null : v)
  }
  const numero = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 })
  /** Lo que toca en cada pago, como se pactó: «4.200 kg de novillo», «US$ 5.000», «$ 600.000». */
  const porPago = !u || unidadesCuota === null ? '' : esMoneda ? `${u.nombre} ${numero(unidadesCuota)}` : `${numero(unidadesCuota)} ${u.nombre}`

  function confirmarCantidad() {
    if (cant === null || cant <= 0) return setError('Cuánto, según el contrato')
    if (base === 'ha' && !hectareas) return setError('Este campo no tiene hectáreas cargadas. Ponelas en Campos, o elegí «Por todo el campo».')
    if (!frecuencia) return setError('Elegí en cuántos pagos por año')
    if (!vence) return setError('Elegí cuándo vence el contrato')
    if (inicio && inicio >= vence) return setError('El contrato empieza después de que vence. Revisá las fechas.')
    if (inicio && vence > finEnAnios(inicio, MAX_ANIOS)) return setError(`Son más de ${MAX_ANIOS} años. Revisá cuándo empezó.`)
    if (vence < primerPago) return setError('El contrato vence antes del próximo pago. Revisá las fechas.')
    if (vence > finEnAnios(primerPago, MAX_ANIOS)) return setError(`Son más de ${MAX_ANIOS} años. Revisá cuándo vence.`)
    setError(null)
    setSub('resumen')
  }

  async function guardar() {
    if (!campo || !u || unidadesCuota === null || cant === null || !frecuencia || !fechas.length) return 'falta'
    {
      // «Alquiler La Loma · 4.200 kg de novillo (60/ha por semestre) · hasta 31/12/2028»: la Agenda lee
      // de acá lo que toca en cada pago y cuándo vence el contrato.
      const contrato = base === 'ha' || periodo !== frecuencia ? ` (${cantidad}${base === 'ha' ? '/ha' : ''} por ${nombrePeriodo})` : ''
      await crearAlquilerDeCampo({
        empresaId,
        campoId: campo.id,
        montoCuota: unidad === 'pesos' ? Math.round(unidadesCuota) : 0,
        frecuencia,
        fechas,
        descripcion: conInicio(`Alquiler ${campo.nombre.replace(/\s*·\s*/g, ' ')} · ${porPago}${contrato} · hasta ${vence.split('-').reverse().join('/')}`, inicio || null),
      })
      // Antes de refrescar: si no, el aviso de «ya tiene un alquiler» salta por el que se acaba de guardar (Lau, 22/12).
      setGuardado(true)
      invalidar()
      const nombre = campo.nombre
      const cuantos = fechas.length
      return () => toast.success(`Listo: anotamos el alquiler de ${nombre}`, { description: `${cuantos} ${cuantos === 1 ? 'pago' : 'pagos'} en la Agenda, hasta ${fechaLarga(vence)}.` })
    }
  }
  // El botón dice «Listo» (o el motivo si no sale); después el aviso y se cierra.
  const alquilar = useAccion(guardar, { alTerminar: () => onOpenChange(false) })

  /** «120 kg», «US$ 5.000». */
  const cantidadCon = (n: string) => (!u ? n : esMoneda ? `${u.nombre} ${n}` : `${n} ${u.nombre.split(' ')[0]}`)
  const labelCantidad = !u
    ? ''
    : esMoneda
      ? `¿Cuánto por ${nombrePeriodo}${base === 'ha' ? ', por hectárea' : ''}?`
      : `¿Cuántos ${u.nombre} por ${base === 'ha' ? 'hectárea por ' : ''}${nombrePeriodo}?`

  const TITULO: Record<Sub, string> = {
    campo: '¿De qué campo?',
    unidad: '¿En qué está pactado?',
    cantidad: esMoneda ? '¿Cuánto?' : u ? `¿Cuántos ${u.nombre.split(' ')[0]}?` : '¿Cuánto?',
    resumen: 'Así queda',
  }
  function confirmarCampo() {
    if (!campoId) return setError('Tocá de qué campo es el alquiler.')
    setError(null)
    setSub('unidad')
  }
  const confirmar = sub === 'campo' ? confirmarCampo : sub === 'cantidad' ? confirmarCantidad : null
  // En años enteros, para no ir mes por mes en el calendario.
  const anios = vencimientosPosibles(inicio || primerPago, primerPago).map((x) => ({ valor: x.vence, texto: x.anios === 1 ? '1 año' : `${x.anios} años` }))
  function cambiarFechas(x: { inicio?: string; primerPago?: string }) {
    const i = x.inicio ?? inicio
    const p = x.primerPago ?? primerPago
    setVence(mismaDuracion(vence, { desde: inicio || primerPago, proximoPago: primerPago }, { desde: i || p, proximoPago: p }))
    setInicio(i)
    setPrimerPago(p)
    setError(null)
  }

  return (
    <PanelLateral
      abierto={open}
      onCerrar={() => onOpenChange(false)}
      onVolver={anterior ? () => (setError(null), setSub(anterior)) : undefined}
      titulo={TITULO[sub]}
      bajada={
        <span className="flex items-center gap-3">
          {campo ? `El alquiler de ${campo.nombre}` : 'El alquiler'}, paso {indice + 1} de {ORDEN.length}
          <span aria-hidden className="flex gap-1">
            {ORDEN.map((x, i) => (
              <span key={x} className={cn('h-1.5 w-6 rounded-full', i <= indice ? 'bg-principal' : 'bg-borde')} />
            ))}
          </span>
        </span>
      }
      pie={
        sub === 'resumen' ? (
          <>
            {error && <p role="alert" className="mb-3 rounded-[14px] bg-estado-problema-suave px-4 py-2.5 text-[14px] font-semibold text-estado-problema-texto">{error}</p>}
            <BotonPrincipal icono="Siguiente" accion={alquilar} disabled={alquilar.estado === 'reposo' && unidadesCuota === null}>
              Guardar el alquiler
            </BotonPrincipal>
          </>
        ) : confirmar ? (
          <>
            {error && <p role="alert" className="mb-3 rounded-[14px] bg-estado-problema-suave px-4 py-2.5 text-[14px] font-semibold text-estado-problema-texto">{error}</p>}
            <BotonPrincipal icono="Siguiente" onClick={confirmar}>
              Seguir
            </BotonPrincipal>
          </>
        ) : undefined
      }
    >
      <form
        ref={formulario}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (confirmar) confirmar()
          else if (sub === 'resumen') void alquilar.correr()
        }}
      >
        {sub === 'campo' && (
          <div className="flex flex-col gap-3">
            {alquilados.map((c) => (
              <OpcionGrande key={c.id} activa={campoId === c.id} icono="Campos" marca={(() => { const id = identidadCampos.find((x) => x.id === c.id); return id ? <MarcaCampo letra={id.letra} color={id.color} className="size-12 text-[18px] ring-2 ring-superficie" /> : undefined })()} titulo={c.nombre} detalle={[c.tipo === 'alquilado' ? 'Alquilado' : null, c.hectareas ? `${c.hectareas.toLocaleString('es-AR')} ha` : null].filter(Boolean).join(' · ')} onClick={() => (setCampoId(c.id), setError(null), setSub('unidad'))} />
            ))}
          </div>
        )}

        {sub === 'unidad' && (
          <div className="flex flex-col gap-3">
            <p className="mb-1 text-[15px] text-texto-suave">Como dice el contrato. Si no es en pesos, el monto lo ponés vos cuando pagás.</p>
            {UNIDADES.map((x) => (
              <OpcionGrande key={x.valor} activa={unidad === x.valor} icono={x.valor === 'kg_novillo' ? 'Vaca' : x.valor === 'pesos' || x.valor === 'dolares' ? 'Plata' : 'Campos'} titulo={x.titulo} detalle={x.detalle} onClick={() => elegirUnidad(x.valor)} />
            ))}
          </div>
        )}

        {sub === 'cantidad' && u && (
          <>
            <label className="flex items-baseline gap-2">
              {esMoneda && <span className="titulo-display shrink-0 text-[40px] text-texto-suave">{u.nombre}</span>}
              <input
                inputMode="decimal"
                aria-label={labelCantidad}
                value={cantidad}
                placeholder={esMoneda ? '5.000.000' : '120'}
                onChange={(e) => (setCantidad(formatearNumero(e.target.value)), setError(null))}
                autoFocus
                className="titulo-display cifra min-w-[2ch] max-w-full bg-transparent text-[64px] [field-sizing:content] leading-tight tracking-[-0.03em] text-texto outline-none placeholder:text-texto/25"
              />
              {!esMoneda && <span className="shrink-0 text-[22px] font-bold text-texto">{u.nombre.split(' ')[0]}</span>}
            </label>
            {!esMoneda && <p className="text-[16px] font-semibold text-texto-suave">{u.nombre.split(' ').slice(1).join(' ')}</p>}
            <Grupo titulo="Por" className="mt-6">
              <Opciones etiqueta="Por" opciones={FRECUENCIAS.map((f) => ({ valor: f, texto: PERIODO[f].charAt(0).toUpperCase() + PERIODO[f].slice(1) }))} elegidas={[periodo]} onTocar={elegirPeriodo} />
            </Grupo>
            {/* Lo pactado por mes o por semestre se paga así; por año se suele partir, y eso no se adivina. */}
            {periodo === 'anual' && (
              <Grupo titulo="¿En cuántos pagos por año?">
                <Opciones etiqueta="En cuántos pagos por año" opciones={PAGOS_POR_ANIO} elegidas={frecuencia ? [frecuencia] : []} onTocar={(v) => (setFrecuencia(v), setError(null))} />
              </Grupo>
            )}
            <Grupo titulo={esMoneda ? '¿Ese monto es por hectárea o por todo el campo?' : `¿Esos ${u.nombre.split(' ')[0]} son por hectárea o por todo el campo?`}>
              <Opciones etiqueta="Por hectárea o por todo el campo" opciones={[{ valor: 'ha', texto: 'Por hectárea' }, { valor: 'total', texto: 'Por todo el campo' }]} elegidas={[base]} onTocar={(v) => (setBase(v), setError(null))} />
            </Grupo>
            {unidadesPeriodo !== null && unidadesPeriodo > 0 && base === 'ha' && (
              <p role="status" className="mt-3 text-[15px] text-texto-suave">
                {cantidadCon(cantidad)} × {(hectareas ?? 0).toLocaleString('es-AR')} ha = <b className="text-texto">{cantidadCon(numero(unidadesPeriodo))} por {nombrePeriodo}</b>
              </p>
            )}
            <Grupo titulo="El próximo pago">
              <CampoFecha value={primerPago} onChange={(v) => cambiarFechas({ primerPago: v })} ariaLabel="El próximo pago" />
            </Grupo>
            <Grupo titulo="¿Cuándo empezó el contrato? (opcional)">
              <CampoFecha value={inicio} onChange={(v) => cambiarFechas({ inicio: v })} ariaLabel="Cuándo empezó el contrato" conBorrar haciaAtras />
              <p className="mt-2.5 text-[14px] text-texto-suave">
                {/* Vacío dice para qué sirve; con una fecha pasada, qué se carga y qué no (Lau, 23/12). */}
                {inicio && inicio < primerPago
                  ? `Se cargan los pagos desde el ${fechaLarga(primerPago)}. Los que ya hiciste, no.`
                  : 'Si ya venía de antes, poné la fecha y te calculamos cuándo vence.'}
              </p>
            </Grupo>
            <Grupo titulo="¿Cuándo vence el contrato?">
              {anios.length > 0 && <p className="mb-2.5 text-[14px] text-texto-suave">{inicio ? 'Tocá cuánto dura' : 'Tocá cuánto falta'} o elegí la fecha.</p>}
              <Opciones etiqueta={inicio ? 'Cuánto dura' : 'Cuánto falta'} opciones={anios} elegidas={[vence]} onTocar={(v) => (setVence(v), setError(null))} />
              <CampoFecha className="mt-2.5" value={vence} min={primerPago} onChange={(v) => (setVence(v), setError(null))} ariaLabel="Cuándo vence el contrato" />
            </Grupo>
          </>
        )}

        {sub === 'resumen' && u && (
          <>
            {yaHasta && campo && !guardado && (
              <p role="status" className="mb-4 rounded-[14px] bg-estado-atencion-suave px-4 py-3 text-[15px] text-texto">
                <b>{campo.nombre} ya tiene un alquiler cargado</b>, con pagos hasta el {fechaLarga(yaHasta)}. Si es el mismo, no lo guardes de nuevo.
              </p>
            )}
            <p className="text-[16px] text-texto">
              <b>{porPago}</b> en cada pago. {fechas.length === 1 ? 'Es 1 pago' : `Son ${fechas.length} pagos`}, hasta que vence el contrato el {fechaLarga(vence)}.
            </p>
            {inicio && (
              <p className="mt-2 text-[15px] text-texto-suave">
                El contrato {inicio > hoyISO() ? 'empieza' : 'empezó'} el {fechaLarga(inicio)}.{inicio < primerPago ? ` Se cargan los pagos desde el ${fechaLarga(primerPago)}; los anteriores no.` : ''}
              </p>
            )}
            {/* Un próximo pago en el pasado carga deuda vieja al valor de hoy: se dice antes de guardar. */}
            {atrasados > 0 && !guardado && (
              <p role="status" className="mt-4 rounded-[14px] bg-estado-atencion-suave px-4 py-3 text-[15px] text-texto">
                <b>{atrasados === 1 ? 'Hay 1 pago con fecha anterior a hoy' : `Hay ${atrasados} pagos con fecha anterior a hoy`}</b>. {atrasados === 1 ? 'Queda vencido' : 'Quedan vencidos'} en la Agenda{unidad === 'pesos' ? ', con este mismo monto' : ''}. Si ya {atrasados === 1 ? 'lo pagaste' : 'los pagaste'}, volvé y poné la fecha del próximo.
              </p>
            )}
            <ul aria-label="Los pagos" className="mt-5 border-t border-borde">
              {fechas.slice(0, A_LA_VISTA).map((f) => (
                <li key={f} className="flex items-baseline justify-between gap-4 border-b border-borde py-3 text-[15px]">
                  <b className="text-texto">{fechaLarga(f)}</b>
                  <span className="shrink-0 text-texto-suave">{porPago}</span>
                </li>
              ))}
              {fechas.length > A_LA_VISTA && (
                <li className="border-b border-borde py-3 text-[15px] text-texto-suave">
                  y {fechas.length - A_LA_VISTA} más; el último, el {fechaLarga(fechas[fechas.length - 1]!)}
                </li>
              )}
            </ul>
            <p className="mt-4 text-[14px] text-texto-suave">Quedan en la Agenda.{unidad === 'pesos' ? '' : ' Los pesos los ponés cuando pagás.'}</p>
          </>
        )}
        <button type="submit" hidden />
      </form>
    </PanelLateral>
  )
}

/** Una opción grande del panel: se toca y avanza. */
function OpcionGrande({ activa, onClick, titulo, detalle, icono, marca }: { activa: boolean; onClick: () => void; titulo: string; detalle?: string; icono: NombreIcono; marca?: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex w-full items-center gap-4 rounded-[20px] px-5 py-4 text-left transition-colors', activa ? 'bg-principal text-principal-texto' : 'bg-superficie text-texto hover:bg-superficie-hundida')}>
      {marca ?? (
        <span className={cn('grid size-12 shrink-0 place-items-center rounded-full', activa ? 'bg-acento text-acento-texto' : 'bg-superficie-hundida text-texto')}>
          <Icono nombre={icono} />
        </span>
      )}
      <span className="min-w-0">
        <span className="block font-heading text-[18px] font-extrabold">{titulo}</span>
        {detalle ? <span className={cn('block text-[14px]', activa ? 'text-principal-texto/85' : 'text-texto-suave')}>{detalle}</span> : null}
      </span>
    </button>
  )
}
