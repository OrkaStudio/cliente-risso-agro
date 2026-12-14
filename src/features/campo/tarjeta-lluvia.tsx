import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { MapPin } from 'lucide-react'
import { useTiempo } from '@/features/cotizaciones/hooks'
import type { DiaPronostico } from '@/features/cotizaciones/api'
import { IconoDia } from '@/features/inicio/tropero/el-dia'
import { cn } from '@/lib/utils'
import { nombreDeZona, rango, semanasDe, zonasDe, type Lugar, type Zona } from './lluvia'

const DIA_CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const ROTA_CADA = 5000

/**
 * La lluvia por semana (Lau, 14/12, muestra B): las 4 semanas que pasaron y la
 * que viene, cada una con su rango de días. Si los campos están en zonas
 * distintas, la tarjeta pasa sola de una a otra, como los precios de la barra
 * de arriba; se frena con el dedo o el mouse encima.
 */
export function TarjetaLluvia({ lugares, hoy, registradas }: { lugares: Lugar[]; hoy: string; registradas: Map<string, number> | null }) {
  const zonas = useMemo(() => zonasDe(lugares), [lugares])
  const reducir = useReducedMotion()
  const [indice, setIndice] = useState(0)
  const [quieta, setQuieta] = useState(false)
  const activa = zonas[indice % Math.max(1, zonas.length)]

  useEffect(() => {
    if (zonas.length < 2 || reducir || quieta) return
    const id = window.setInterval(() => setIndice((i) => (i + 1) % zonas.length), ROTA_CADA)
    return () => window.clearInterval(id)
  }, [zonas.length, reducir, quieta])

  if (!activa) return null
  return (
    <section
      id="hoy-lluvia"
      aria-labelledby="hoy-lluvia-titulo"
      className="rounded-[20px] border border-borde bg-superficie p-4"
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setQuieta(true) }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setQuieta(false) }}
      onFocus={() => setQuieta(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setQuieta(false) }}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="hoy-lluvia-titulo" className="titulo-display text-[20px] leading-tight text-texto">Lluvia</h2>
        {zonas.length > 1 && (
          <div role="group" aria-label="Zona" className="-mr-1.5 -mt-1 flex">
            {zonas.map((z, i) => (
              <button
                key={z.clave}
                type="button"
                onClick={() => { setIndice(i); setQuieta(true) }}
                aria-label={nombreDeZona(z)}
                aria-pressed={i === indice % zonas.length}
                className="grid size-8 place-items-center"
              >
                <span className={cn('block h-1.5 rounded-full transition-all', i === indice % zonas.length ? 'w-4 bg-texto' : 'w-1.5 bg-texto-suave/35')} />
              </button>
            ))}
          </div>
        )}
      </div>
      {/* Todas cargan de una (así el cambio es instantáneo); se ve la activa. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={activa.clave} initial={reducir ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reducir ? undefined : { opacity: 0 }} transition={{ duration: 0.25 }} aria-live="polite">
          <DeLaZona zona={activa} hoy={hoy} registradas={zonas.length === 1 ? registradas : null} />
        </motion.div>
      </AnimatePresence>
      {zonas.map((z) => (z === activa ? null : <Precargar key={z.clave} zona={z} />))}
    </section>
  )
}

function Precargar({ zona }: { zona: Zona }) {
  useTiempo(zona.ubicacion, (t) => t.dias.length)
  return null
}

function DeLaZona({ zona, hoy, registradas }: { zona: Zona; hoy: string; registradas: Map<string, number> | null }) {
  const tiempo = useTiempo(zona.ubicacion, (t) => t)
  const t = tiempo.data
  return (
    <>
      <p className="mt-0.5 flex items-center gap-1 text-[13.5px] text-texto-suave">
        <MapPin aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate">{nombreDeZona(zona)}</span>
      </p>
      {t ? <Semanas pasado={t.pasado} dias={t.dias} hoy={hoy} registradas={registradas} /> : <div className="mt-3 h-[178px] animate-pulse rounded-xl bg-fondo" />}
    </>
  )
}

function Semanas({ pasado, dias, hoy, registradas }: { pasado: { fecha: string; mm: number }[]; dias: DiaPronostico[]; hoy: string; registradas: Map<string, number> | null }) {
  const semanas = semanasDe(pasado, dias, hoy)
  const max = Math.max(10, ...semanas.map((s) => s.mm))
  const total = semanas.filter((s) => !s.pronostico).reduce((s, x) => s + x.mm, 0)
  const pluviometro = registradas && registradas.size > 0 ? [...registradas.values()].reduce((s, x) => s + x, 0) : null
  const proxima = dias.slice(1, 7).find((d) => d.lluviaMm >= 5)
  return (
    <>
      <div className="mt-4 grid grid-cols-5 gap-2" role="img" aria-label={semanas.map((s) => `${rango(s.desde, s.hasta).dias} ${rango(s.desde, s.hasta).mes}: ${Math.round(s.mm)} mm${s.pronostico ? ' (pronóstico)' : ''}`).join('; ')}>
        {semanas.map((s) => {
          const r = rango(s.desde, s.hasta)
          return (
            <div key={s.desde} className="flex min-w-0 flex-col items-center">
              <span className={cn('h-4 text-[11px] font-semibold uppercase tracking-[0.06em]', s.pronostico ? 'text-sky' : 'text-transparent')}>{s.pronostico ? 'Viene' : '·'}</span>
              <div className="flex h-[104px] w-full flex-col items-center justify-end gap-1">
                <span className={cn('text-[15px] font-bold leading-none tabular-nums', s.pronostico ? 'text-sky' : 'text-texto')}>
                  {Math.round(s.mm)}
                  <span className="ml-0.5 text-[11px] font-medium text-texto-suave">mm</span>
                </span>
                <div
                  className={cn('w-7 rounded-t-[5px]', s.pronostico ? 'border border-b-0 border-dashed border-sky bg-sky-soft' : 'bg-sky')}
                  style={{ height: `${Math.max(3, (s.mm / max) * 78)}px` }}
                />
              </div>
              {/* El rango de días, con una llave que abarca la semana. */}
              <div className="mt-1.5 h-1.5 w-full border-x border-b border-texto-suave/35" aria-hidden />
              <span className="mt-1.5 text-[12.5px] font-semibold tabular-nums text-texto">{r.dias}</span>
              <span className="text-[11.5px] text-texto-suave">{r.mes}</span>
            </div>
          )
        })}
      </div>
      <p className="mt-3 border-t border-borde pt-3 text-[13.5px] text-texto-suave">
        <b className="text-[15px] font-bold tabular-nums text-texto">{Math.round(total)} mm</b> en 4 semanas
        {pluviometro != null && (
          <>
            {' · '}
            <b className="text-[15px] font-bold tabular-nums text-texto">{Math.round(pluviometro)} mm</b> en tu pluviómetro
          </>
        )}
        {proxima && (
          <>
            {' · '}
            {proxima === dias[1] ? 'mañana' : `el ${new Date(`${proxima.fecha}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long' })}`} vienen{' '}
            <b className="whitespace-nowrap text-[15px] font-bold tabular-nums text-sky">{proxima.lluviaMm.toLocaleString('es-AR', { maximumFractionDigits: 1 })} mm</b>
          </>
        )}
      </p>
      <ul className="mt-3 grid grid-cols-5 border-t border-borde pt-3 text-center">
        {dias.slice(1, 6).map((d) => (
          <li key={d.fecha} className="flex flex-col items-center gap-0.5">
            <span className="text-[13px] font-semibold text-texto-suave">{DIA_CORTO[new Date(`${d.fecha}T12:00:00`).getDay()]}</span>
            <IconoDia d={d} />
            <span className="text-[15px] font-bold tabular-nums text-texto">{d.max}°</span>
            <span className={cn('text-[13px]', d.lluviaProb >= 40 ? 'font-bold text-sky' : 'text-texto-suave')}>{d.lluviaProb} %</span>
          </li>
        ))}
      </ul>
    </>
  )
}
