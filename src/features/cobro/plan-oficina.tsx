// Configuración → Plan en la compu (Lau, 19/12): simple, grande y directo. Ya conocen
// Troppero, así que no se explica el producto: el estado en una frase, las dos opciones
// y un botón. Sin ilustración ni listas.
// Muestra: el estado, el dólar y los lugares de fundador son de ejemplo y se cambian con
// la barrita de abajo a la izquierda (sólo en desarrollo).
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'

import { Icono } from '@/components/tropero/icono'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { useDolarBlue } from '@/features/cotizaciones/hooks'
import { CURVA } from '@/lib/animacion'
import { cn } from '@/lib/utils'

type Periodo = 'mensual' | 'anual'
type Estado = 'prueba' | 'aldia' | 'anual' | 'pendiente' | 'pausada' | 'baja'
type Panel = null | 'mp' | 'transf' | 'pagos' | 'dejar' | 'baja'

const USD = { lista: { mensual: 20, anual: 200 }, fundador: { mensual: 15, anual: 150 } }
const LIBRES = 37
const pesos = (usd: number, blue: number) => Math.round((usd * blue) / 100) * 100
const fmt = (n: number) => '$' + (Math.round(n / 100) * 100).toLocaleString('es-AR')

const ESTADOS: { id: Estado; nombre: string }[] = [
  { id: 'prueba', nombre: 'Prueba' },
  { id: 'aldia', nombre: 'Al día' },
  { id: 'anual', nombre: 'Año por vencer' },
  { id: 'pendiente', nombre: 'No se cobró' },
  { id: 'pausada', nombre: 'Pausada' },
  { id: 'baja', nombre: 'Baja' },
]

// Lo que dice arriba, en una frase grande y una chica. Rojo sólo cuando urge.
const FRASE: Record<Estado, { titulo: string; bajada: string; urge?: boolean }> = {
  prueba: { titulo: 'Tu prueba termina el martes', bajada: 'Elegí cómo seguir y no se corta nada.' },
  aldia: { titulo: 'Estás al día', bajada: 'El próximo cobro es el 15 de enero.' },
  anual: { titulo: 'Tu año vence el 2 de enero', bajada: 'Renová y seguís con el mismo precio.' },
  pendiente: { titulo: 'No pudimos cobrar', bajada: 'Si no se paga, la cuenta se pausa el lunes 22.', urge: true },
  pausada: { titulo: 'La cuenta está en pausa', bajada: 'Todo lo cargado sigue guardado. Pagás y seguís donde estabas.', urge: true },
  baja: { titulo: 'Pediste la baja', bajada: 'Los datos se borran el 17 de enero.', urge: true },
}

export function PlanOficina({ empresa }: { empresa: string }) {
  const [estado, setEstado] = useState<Estado>('prueba')
  const [fundador, setFundador] = useState(true)
  const [periodo, setPeriodo] = useState<Periodo>('anual')
  const [panel, setPanel] = useState<Panel>(null)
  const [verOferta, setVerOferta] = useState(false)
  const dolar = useDolarBlue()
  const blue = dolar.data?.venta ?? 1690
  const reducir = useReducedMotion()
  const entra = (i: number) => (reducir ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, delay: i * 0.08, ease: CURVA } })
  const f = FRASE[estado]
  const tabla = fundador ? 'fundador' : 'lista'
  const verbo = estado === 'anual' ? 'Renovar' : 'Pagar'

  return (
    <div key={estado + String(fundador)} className="flex flex-col gap-6">
      <motion.div {...entra(0)} className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className={cn('font-display text-[34px] leading-tight', f.urge ? 'text-estado-problema-texto' : 'text-texto')}>{f.titulo}</h2>
          <p className="mt-1 text-[18px] text-texto-suave">{f.bajada}</p>
        </div>
        {fundador && estado !== 'baja' && (
          <span className="relative inline-flex h-11 items-center gap-2.5 overflow-hidden rounded-full bg-trigo-100 pl-2 pr-4 text-[16px] text-texto">
            <span className="grid size-7 place-items-center rounded-full bg-trigo-400 text-white"><Estrella className="size-4" /></span>
            {estado === 'aldia' ? <span><b className="font-semibold">Fundador n.º 63</b> · USD 15 para siempre</span> : <span><b className="font-semibold">Precio de fundador</b> · quedan {LIBRES} de 100</span>}
            {!reducir && <motion.span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-[linear-gradient(100deg,transparent,rgb(255_255_255/.7),transparent)]" initial={{ x: '-120%' }} animate={{ x: '420%' }} transition={{ duration: 1.4, ease: 'easeInOut', repeat: Infinity, repeatDelay: 3.5, delay: 0.8 }} />}
          </span>
        )}
      </motion.div>

      <motion.div {...entra(1)}>
        {estado === 'baja' ? (
          <Baja fundador={fundador} />
        ) : estado === 'aldia' && !verOferta ? (
          <AlDia usd={USD[tabla].mensual} blue={blue} ahorro={pesos(USD[tabla].mensual, blue) * 12 - pesos(USD[tabla].anual, blue)} onAnual={() => { setPeriodo('anual'); setVerOferta(true) }} abrir={setPanel} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Opcion si={periodo === 'anual'} onClick={() => setPeriodo('anual')} nombre="Anual" etiqueta="2 meses gratis"
              precio={pesos(USD[tabla].anual, blue) / 12} lista={fundador ? pesos(USD.lista.anual, blue) / 12 : null} cargado={!!dolar.data}
              pie={`Un pago de ${fmt(pesos(USD[tabla].anual, blue))} por el año`} />
            <Opcion si={periodo === 'mensual'} onClick={() => setPeriodo('mensual')} nombre="Mensual" etiqueta={null}
              precio={pesos(USD[tabla].mensual, blue)} lista={fundador ? pesos(USD.lista.mensual, blue) : null} cargado={!!dolar.data}
              pie="Se cobra solo cada mes" />
          </div>
        )}
      </motion.div>

      {estado !== 'baja' && !(estado === 'aldia' && !verOferta) && (
        <motion.div {...entra(2)} className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <BotonPagar className="h-16 max-w-[420px] text-[19px]" texto={`${verbo} ${fmt(pesos(USD[tabla][periodo], blue))}`} onPagar={() => setPanel('mp')} />
          <span className="flex items-center gap-2 text-[16px] text-texto-suave">
            <Icono nombre="Candado" tamano={16} />Con Mercado Pago
            {periodo === 'anual' && <> o <button onClick={() => setPanel('transf')} className="font-semibold text-texto underline decoration-borde underline-offset-4 hover:decoration-texto">por transferencia</button></>}
          </span>
        </motion.div>
      )}

      <motion.div {...entra(3)} className="flex gap-6 text-[15px] font-semibold">
        <button onClick={() => setPanel('pagos')} className="text-texto-suave hover:text-texto">Mis pagos</button>
        {estado !== 'baja' && <button onClick={() => setPanel('baja')} className="text-texto-suave hover:text-estado-problema-texto">Darme de baja</button>}
      </motion.div>

      <Paneles panel={panel} cerrar={() => setPanel(null)} periodo={periodo} fundador={fundador} blue={blue} empresa={empresa} />
      {import.meta.env.DEV && (
        <div className="fixed bottom-4 left-4 z-50 flex flex-wrap items-center gap-1 rounded-full bg-tinta/90 p-1 text-[12px] text-hueso shadow-lg backdrop-blur">
          {ESTADOS.map((e) => (
            <button key={e.id} onClick={() => { setEstado(e.id); setVerOferta(false); setPeriodo('anual') }} className={cn('h-7 rounded-full px-2.5', estado === e.id ? 'bg-hueso text-tinta' : 'hover:bg-white/10')}>{e.nombre}</button>
          ))}
          <label className="flex h-7 items-center gap-1.5 px-2"><input type="checkbox" checked={fundador} onChange={(e) => setFundador(e.target.checked)} className="size-3.5" />Fundador</label>
        </div>
      )}
    </div>
  )
}

// Una opción para tocar: el precio por mes grande y una sola línea abajo.
function Opcion({ si, onClick, nombre, etiqueta, precio, lista, cargado, pie }: { si: boolean; onClick: () => void; nombre: string; etiqueta: string | null; precio: number; lista: number | null; cargado: boolean; pie: string }) {
  return (
    <button type="button" aria-pressed={si} onClick={onClick}
      className={cn('relative flex flex-col rounded-[24px] bg-superficie px-8 py-7 text-left transition-[box-shadow,background-color] duration-300',
        si ? 'shadow-[inset_0_0_0_2.5px_var(--principal),0_18px_40px_-24px_rgb(184_92_46/.55)]' : 'shadow-[inset_0_0_0_1px_var(--borde)] hover:shadow-[inset_0_0_0_1.5px_var(--texto-suave)]')}>
      <span className="flex items-center gap-3">
        <span className={cn('grid size-7 place-items-center rounded-full border-2 transition-colors', si ? 'border-principal bg-principal text-principal-texto' : 'border-borde')}>
          {si && <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5 9-10" /></svg>}
        </span>
        <span className="text-[22px] font-bold text-texto">{nombre}</span>
        {etiqueta && <span className="rounded-full bg-estado-bien-suave px-3 py-1 text-[15px] font-bold text-estado-bien-texto">{etiqueta}</span>}
      </span>
      <span className="mt-4 flex items-baseline gap-x-2 whitespace-nowrap">
        <span className="font-display text-[56px] leading-none text-texto">{cargado ? <Rueda valor={precio} /> : <span className="animate-pulse text-borde">$—</span>}</span>
        <span className="text-[18px] text-texto-suave">/mes</span>
        {lista && <s className="ml-1 text-[18px] text-texto-suave/80">{fmt(lista)}</s>}
      </span>
      <span className="mt-3 text-[17px] text-texto-suave">{pie}</span>
    </button>
  )
}

function AlDia({ usd, blue, ahorro, onAnual, abrir }: { usd: number; blue: number; ahorro: number; onAnual: () => void; abrir: (p: Panel) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col rounded-[24px] bg-superficie px-8 py-7 shadow-[inset_0_0_0_1px_var(--borde)]">
        <span className="text-[22px] font-bold text-texto">Mensual</span>
        <span className="mt-5 flex items-baseline gap-3">
          <span className="font-display text-[56px] leading-none text-texto"><Rueda valor={pesos(usd, blue)} /></span>
          <span className="text-[18px] text-texto-suave">por mes</span>
        </span>
        <span className="mt-4 text-[17px] text-texto-suave">Con Visa ••4021 · <button onClick={() => abrir('dejar')} className="font-semibold text-texto-suave underline decoration-borde underline-offset-4 hover:text-texto">Dejar de pagar</button></span>
      </div>
      <div className="flex flex-col justify-between gap-5 rounded-[24px] bg-trigo-50 px-8 py-7 shadow-[inset_0_0_0_1px_var(--trigo-200)]">
        <span>
          <span className="block text-[22px] font-bold text-texto">Pasá al anual</span>
          <span className="mt-2 block text-[18px] text-texto-suave">2 meses gratis: ahorrás {fmt(ahorro)} por año.</span>
        </span>
        <BotonPagar className="h-14 text-[18px]" texto="Pasar al anual" onPagar={onAnual} />
      </div>
    </div>
  )
}

function Baja({ fundador }: { fundador: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[24px] bg-superficie px-8 py-7 shadow-[inset_0_0_0_1px_var(--borde)]">
      <span className="flex-1">
        <span className="block text-[22px] font-bold text-texto">Tenés 29 días para arrepentirte</span>
        <span className="mt-2 block text-[18px] text-texto-suave">{fundador ? 'Si la deshacés, seguís con tu precio de fundador.' : 'Si la deshacés, todo sigue como estaba.'}</span>
      </span>
      <BotonPagar className="h-16 max-w-[360px] text-[19px]" texto="Deshacer la baja" onPagar={() => {}} />
    </div>
  )
}

// ─── Piezas ─────────────────────────────────────────────────────────────────

// Cada dígito gira y se frena en su número: el precio se calcula a la vista.
function Rueda({ valor }: { valor: number }) {
  const texto = fmt(valor)
  const [listo, setListo] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setListo(true)))
    return () => cancelAnimationFrame(id)
  }, [])
  const chars = texto.split('')
  return (
    <span className="inline-flex items-start leading-none tabular-nums" aria-label={texto}>
      {chars.map((ch, i) => {
        const d = Number(ch)
        if (Number.isNaN(d)) return <span key={`s${i}`} aria-hidden className="inline-block h-[1em] leading-none">{ch}</span>
        return (
          <span key={`d${chars.length - i}`} aria-hidden className="relative inline-block h-[1em] overflow-hidden">
            <span className="flex flex-col transition-transform duration-[1100ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none"
              style={{ transform: `translateY(-${(listo ? d + 10 : 0) * 5}%)`, transitionDelay: `${250 + i * 70}ms` }}>
              {'01234567890123456789'.split('').map((n, k) => <span key={k} className="h-[1em] leading-none">{n}</span>)}
            </span>
          </span>
        )
      })}
    </span>
  )
}

function BotonPagar({ texto, onPagar, className }: { texto: string; onPagar: () => void; className?: string }) {
  const [preparando, setPreparando] = useState(false)
  return (
    <button disabled={preparando} onClick={() => { setPreparando(true); setTimeout(() => { setPreparando(false); onPagar() }, 1100) }}
      className={cn('group relative inline-flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-principal text-[15.5px] font-bold text-principal-texto shadow-[0_10px_24px_-12px_rgb(184_92_46/.9)] transition-[transform,background-color] hover:bg-terracota-700 active:scale-[.98] disabled:cursor-wait', className)}>
      <span aria-hidden className="pointer-events-none absolute inset-0 -translate-x-full bg-[linear-gradient(105deg,transparent_35%,rgb(255_255_255/.3)_50%,transparent_65%)] transition-transform duration-700 group-hover:translate-x-full" />
      {preparando ? <>Preparando el pago<span className="animate-pulse">…</span></> : <>{texto}<span className="transition-transform group-hover:translate-x-0.5"><Icono nombre="Siguiente" tamano={16} /></span></>}
    </button>
  )
}

function Estrella({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden><path d="M12 2.5l2.8 6.1 6.7.7-5 4.5 1.4 6.6L12 17l-5.9 3.4 1.4-6.6-5-4.5 6.7-.7z" /></svg>
}

// ─── Paneles laterales ──────────────────────────────────────────────────────

function Paneles({ panel, cerrar, periodo, fundador, blue, empresa }: { panel: Panel; cerrar: () => void; periodo: Periodo; fundador: boolean; blue: number; empresa: string }) {
  const usd = USD[fundador ? 'fundador' : 'lista'][periodo]
  const fila = (k: string, v: React.ReactNode, copiar?: boolean) => (
    <div key={k} className="flex min-h-12 items-center justify-between gap-3 border-t border-borde text-[15px] first:border-t-0">
      <span className="text-texto-suave">{k}</span>
      <span className="flex items-center gap-3 font-semibold">{v}{copiar && <button className="text-[14px] font-bold text-principal">Copiar</button>}</span>
    </div>
  )
  const boton = (t: string, principal = true) => (
    <button onClick={cerrar} className={cn('inline-flex h-12 w-full items-center justify-center rounded-full text-[15.5px] font-bold', principal ? 'bg-principal text-principal-texto' : 'bg-superficie shadow-[inset_0_0_0_1px_var(--borde)]')}>{t}</button>
  )
  return (
    <>
      <PanelLateral abierto={panel === 'mp'} onCerrar={cerrar} titulo="Pagar con Mercado Pago" bajada={periodo === 'anual' ? 'Un pago por el año.' : 'Se cobra solo cada mes.'} pie={boton('Ir a Mercado Pago')}>
        <div className="rounded-[16px] bg-superficie-hundida px-4">
          {fila('Plan', periodo === 'anual' ? 'Anual' : 'Mensual')}
          {fila('Total', `${fmt(pesos(usd, blue))} · USD ${usd}`)}
          {fila(periodo === 'anual' ? 'Cubre' : 'Se cobra', periodo === 'anual' ? 'Del 23/12 al 23/12/2027' : 'Cada mes, al dólar de ese día')}
        </div>
      </PanelLateral>
      <PanelLateral abierto={panel === 'transf'} onCerrar={cerrar} titulo="Pagar por transferencia" bajada="El monto vale 48 horas." pie={boton('Subir el comprobante')}>
        <p className="t-numero">{fmt(pesos(usd, blue))}</p>
        <div className="mt-4 rounded-[16px] bg-superficie-hundida px-4">
          {fila('Alias', 'troppero.cobro', true)}
          {fila('CBU', '0000003100000000000000', true)}
          {fila('Titular', 'Orka Studio SAS')}
        </div>
        <p className="mt-2 text-[13px] text-texto-suave">Datos de ejemplo.</p>
        <p className="mt-4 text-[15px] text-texto-suave">Subí el comprobante o mandáselo al bot. Mientras lo revisamos, todo sigue andando.</p>
      </PanelLateral>
      <PanelLateral abierto={panel === 'pagos'} onCerrar={cerrar} titulo="Mis pagos" bajada="Cada pago, con el dólar que se usó.">
        {[['15/12/2026', fmt(pesos(15, 1690)), 'USD 15 a $1.690'], ['15/11/2026', fmt(pesos(15, 1660)), 'USD 15 a $1.660']].map((f) => (
          <div key={f[0]} className="flex justify-between gap-3 border-t border-borde py-3 text-[15px] first:border-t-0">
            <span><b className="font-semibold">{f[0]}</b><br /><span className="text-texto-suave">Mensual · Mercado Pago</span></span>
            <span className="text-right font-semibold">{f[1]}<br /><span className="text-[13.5px] font-normal text-texto-suave">{f[2]}</span></span>
          </div>
        ))}
      </PanelLateral>
      <PanelLateral abierto={panel === 'dejar'} onCerrar={cerrar} titulo="Dejar de pagar" bajada="No se cobra nada más." pie={<div className="flex flex-col gap-2">{boton('Seguir con mi plan')}{boton('Dejar de pagar', false)}</div>}>
        <p className="text-[15px]">Todo sigue andando hasta el 15 de enero. Después la cuenta se pausa y lo cargado queda guardado. {fundador && 'Si volvés, conservás tu precio de fundador.'}</p>
      </PanelLateral>
      <PanelLateral abierto={panel === 'baja'} onCerrar={cerrar} titulo="Darme de baja" bajada="No se cobra nada más. Tenés 30 días para arrepentirte." pie={<div className="flex flex-col gap-2">{boton('Mejor sigo')}<button onClick={cerrar} className="inline-flex h-12 w-full items-center justify-center rounded-full text-[15.5px] font-bold text-estado-problema-texto shadow-[inset_0_0_0_1.5px_var(--estado-problema)]">Dar de baja {empresa}</button></div>}>
        <p className="text-[15px]">El 17 de enero se borran los datos de {empresa}. Antes podés pedir una copia.</p>
        {fundador && (
          <div className="mt-4 rounded-[16px] bg-estado-problema-suave p-4 text-estado-problema-texto">
            <p className="font-bold">Vas a perder tu precio de fundador</p>
            <p className="mt-1 text-[14.5px]">Si volvés después del 17 de enero, pagás USD 20 por mes en vez de 15.</p>
          </div>
        )}
      </PanelLateral>
    </>
  )
}
