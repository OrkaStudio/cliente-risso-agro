import { useEffect, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Beef, Pause, Play } from 'lucide-react'
import { toast } from 'sonner'
import { GORDO_FUENTE } from '@/features/cotizaciones/api'
import { useCargarGordo, useGordoActual, useMercadoCanuelas } from '@/features/cotizaciones/hooks'
import { BotonPrincipal } from '@/components/tropero/boton'
import { useAccion } from '@/components/tropero/use-accion'
import { CampoTexto } from '@/components/tropero/campo-texto'
import { Icono } from '@/components/tropero/icono'
import { Grupo, PanelLateral } from '@/components/tropero/panel-lateral'
import { CampoFecha } from '@/components/ui/campo-fecha'
import { hoyLocal } from '@/lib/fecha'
import { cn } from '@/lib/utils'
import { ICONO_PILDORA, PILDORA } from './pildora'
import { preciosHacienda } from './precios-hacienda'

const hoy = hoyLocal

function fmtFecha(f: string) {
  const [y, m, d] = f.split('-')
  return `${d}/${m}/${y.slice(2)}`
}

const pesosKg = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 })

function cambioTexto(variacion: number) {
  const n = Math.round(variacion * 10) / 10
  return n === 0 ? '0 %' : `${n > 0 ? '▲' : '▼'} ${Math.abs(n).toLocaleString('es-AR')} %`
}

export function GordoSlot({ empresaId }: { empresaId: string }) {
  const manual = useGordoActual(empresaId)
  const mercado = useMercadoCanuelas()
  const { gordo, precios } = preciosHacienda(mercado.data, manual.data)
  const remate = mercado.data?.remate
  const rotan = precios.filter((precio) => precio.rubro !== 'MEJ')
  const reducir = useReducedMotion()
  const [indice, setIndice] = useState(0)
  const [pausaManual, setPausaManual] = useState<boolean | null>(null)
  const [mouseEncima, setMouseEncima] = useState(false)
  const [conFoco, setConFoco] = useState(false)
  const pausa = pausaManual ?? Boolean(reducir)
  const activo = rotan.length ? rotan[indice % rotan.length] : undefined
  const cargar = useCargarGordo()
  const [open, setOpen] = useState(false)
  const [valor, setValor] = useState('')
  const [fecha, setFecha] = useState(hoy())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (rotan.length < 2 || pausa || mouseEncima || conFoco || open) return
    const id = window.setInterval(() => setIndice((i) => (i + 1) % rotan.length), 3000)
    return () => window.clearInterval(id)
  }, [rotan.length, pausa, mouseEncima, conFoco, open])

  function abrir() {
    setValor(gordo ? String(gordo.valor) : '')
    setFecha(hoy())
    setError(null)
    setOpen(true)
  }

  async function guardar() {
    setError(null)
    const n = Number(valor)
    if (!valor || Number.isNaN(n) || n <= 0)
      { setError('Ingresá un valor válido'); return 'falta' }
    await cargar.mutateAsync({ empresaId, valor: n, fecha })
    return () => toast.success('Listo: guardamos el precio del gordo', { description: `$${n.toLocaleString('es-AR')} por kilo; lo ves arriba, en la barra.` })
  }
  const guardarPrecio = useAccion(guardar, { alTerminar: () => setOpen(false) })

  return (
    <>
      <div
        role="group"
        aria-label="Precios de Hacienda"
        className="flex shrink-0 items-center gap-1"
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') setMouseEncima(true) }}
        onPointerLeave={() => setMouseEncima(false)}
        onFocus={() => setConFoco(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setConFoco(false) }}
      >
        <button
          type="button"
          onClick={abrir}
          disabled={!empresaId}
          aria-haspopup="dialog"
          className={cn(PILDORA, 'shrink-0')}
        >
          <span className={cn(ICONO_PILDORA, 'bg-principal-suave text-principal')}><Beef /></span>
          {activo ? (
            <span className="grid min-w-[9.5rem] text-left leading-tight sm:min-w-[13.5rem]">
              <span className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-[13px] text-texto-suave">{activo.nombre}</span>
                <b className="t-cifra-chica font-bold tabular-nums text-texto">
                  ${pesosKg.format(activo.valor)}<span className="ml-0.5 text-[12px] font-medium text-texto-suave">/kg</span>
                </b>
                {activo.variacion !== null && (
                  <span className={cn('hidden whitespace-nowrap text-[12px] font-bold sm:inline', activo.variacion > 0 ? 'text-estado-bien-texto' : activo.variacion < 0 ? 'text-estado-problema-texto' : 'text-texto-suave')}>
                    {cambioTexto(activo.variacion)}
                  </span>
                )}
              </span>
              {remate && <span className="text-[11px] text-texto-suave">Remate Cañuelas · <time dateTime={remate.fecha}>{fmtFecha(remate.fecha)}</time></span>}
            </span>
          ) : <span className="text-[13px] font-semibold text-principal">Cargar el gordo</span>}
        </button>
        {rotan.length > 1 && (
          <button
            type="button"
            onClick={() => setPausaManual(!pausa)}
            aria-label={pausa ? 'Reanudar rotación de precios' : 'Pausar rotación de precios'}
            className="grid size-8 shrink-0 place-items-center rounded-full text-texto-suave hover:bg-superficie-hundida"
          >
            {pausa ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
          </button>
        )}
      </div>

      <PanelLateral chico
        abierto={open}
        onCerrar={() => setOpen(false)}
        titulo="Precios de Hacienda"
        bajada={remate ? <>Remate de Cañuelas del <time dateTime={remate.fecha}>{fmtFecha(remate.fecha)}</time>.</> : undefined}
        pie={
          <BotonPrincipal icono="Siguiente" accion={guardarPrecio} disabled={guardarPrecio.estado === 'reposo' && !empresaId}>
            Guardar
          </BotonPrincipal>
        }
      >
        {precios.length > 0 && (
          <table className="mb-5 w-full text-left text-[14px] text-texto">
            <caption className="sr-only">Cotizaciones de Hacienda</caption>
            <thead className="text-[13px] text-texto-suave">
              <tr className="border-b border-borde">
                <th scope="col" className="py-2 font-medium">Categoría</th>
                <th scope="col" className="py-2 text-right font-medium">Precio por kg</th>
                {mercado.data?.anterior && <th scope="col" className="py-2 pl-2 text-right font-medium">Variación</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {precios.map((precio) => (
                <tr key={precio.rubro}>
                  <th scope="row" className="py-2 pr-2 font-semibold">
                    {precio.nombre}
                    {(precio.fecha !== remate?.fecha || precio.fuente !== remate?.fuente) && (
                      <span className="block text-[12px] font-normal text-texto-suave">
                        {precio.fuente} · <time dateTime={precio.fecha}>{fmtFecha(precio.fecha)}</time>
                      </span>
                    )}
                  </th>
                  <td className="py-2 text-right tabular-nums">${pesosKg.format(precio.valor)}</td>
                  {mercado.data?.anterior && (
                    <td className="py-2 pl-2 text-right tabular-nums">
                      {precio.variacion === null ? '—' : cambioTexto(precio.variacion)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void guardar()
          }}
        >
          <CampoTexto
            etiqueta="Cargar el gordo a mano"
            type="number"
            inputMode="decimal"
            step="0.01"
            placeholder="0"
            unidad="$/kg"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            error={error ?? undefined}
            autoFocus
          />
          <a
            href={GORDO_FUENTE.url}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-principal px-3.5 py-[7px] text-[14.5px] font-bold text-principal hover:bg-principal-suave"
          >
            <Icono nombre="Siguiente" tamano={16} />
            Buscá el precio en {GORDO_FUENTE.nombre}
          </a>
          <Grupo titulo="Fecha" className="mt-7">
            <CampoFecha value={fecha} onChange={setFecha} ariaLabel="Fecha" max={hoy()} />
          </Grupo>
        </form>
      </PanelLateral>
    </>
  )
}
