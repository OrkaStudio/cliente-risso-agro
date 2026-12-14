import { useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { MapPin } from 'lucide-react'
import { useTiempo } from '@/features/cotizaciones/hooks'
import type { DiaPronostico } from '@/features/cotizaciones/api'
import { cn } from '@/lib/utils'
import { nombreDeZona, pueblo, rango, semanasDe, zonasDe, type Lugar, type Zona } from './lluvia'

const ROTA_CADA = 6
const CURVA = [0.22, 1, 0.36, 1] as const
const mm = (n: number) => Math.round(n).toLocaleString('es-AR')

/**
 * La lluvia por semana (Lau, 14/12, muestra B, segunda vuelta):
 * - arriba, de qué zona y qué campos habla, y una barrita por zona que se llena antes de pasar a la otra;
 * - lo que llovió y lo que viene, separados (gris y azul);
 * - las 4 semanas que pasaron y la que viene, cada una con su rango de días;
 * - mide siempre lo mismo: al cambiar de zona la pantalla no salta.
 * Con el mouse o el dedo encima se frena; tocar una barrita va a esa zona y se queda.
 */
export function TarjetaLluvia({ lugares, hoy, registradas }: { lugares: Lugar[]; hoy: string; registradas: Map<string, number> | null }) {
  const zonas = useMemo(() => zonasDe(lugares), [lugares])
  const reducir = useReducedMotion()
  const [indice, setIndice] = useState(0)
  const [encima, setEncima] = useState(false)
  const [elegida, setElegida] = useState(false)
  const varias = zonas.length > 1
  const i = indice % Math.max(1, zonas.length)
  const activa = zonas[i]
  const rota = varias && !reducir && !elegida

  if (!activa) return null
  return (
    <section
      id="hoy-lluvia"
      aria-labelledby="hoy-lluvia-titulo"
      className="overflow-hidden rounded-[20px] border border-borde bg-superficie"
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setEncima(true) }}
      onPointerLeave={() => setEncima(false)}
      onPointerDown={(e) => { if (e.pointerType !== 'mouse') setEncima(true) }}
      onPointerUp={(e) => { if (e.pointerType !== 'mouse') setEncima(false) }}
      onPointerCancel={() => setEncima(false)}
    >
      <div className="px-4 pt-4">
        <h2 id="hoy-lluvia-titulo" className="text-[12px] font-bold uppercase tracking-[0.08em] text-texto-suave">
          Lluvia{varias && <span className="font-semibold"> · zona {i + 1} de {zonas.length}</span>}
        </h2>
        {/* Una barrita por zona: la activa se llena y, al llenarse, pasa a la siguiente. */}
        {varias && (
          <div role="group" aria-label="Zonas" className="mt-1 flex gap-1.5">
            {zonas.map((z, k) => (
              <button
                key={z.clave}
                type="button"
                onClick={() => { setIndice(k); setElegida(true) }}
                aria-label={`Ver la lluvia de ${pueblo(z) ?? nombreDeZona(z)}`}
                aria-current={k === i}
                className="flex h-6 flex-1 items-center"
              >
                <span className="relative block h-[3px] w-full overflow-hidden rounded-full bg-texto/12">
                  {k === i && (
                    <span
                      key={`${z.clave}-${indice}`}
                      className="absolute inset-y-0 left-0 rounded-full bg-texto"
                      style={rota ? { animation: `lluvia-llenar ${ROTA_CADA}s linear forwards`, animationPlayState: encima ? 'paused' : 'running' } : { width: '100%' }}
                      onAnimationEnd={() => setIndice((n) => (n + 1) % zonas.length)}
                    />
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      {/* Alto fijo: al cambiar de zona nada salta. */}
      <div className="relative h-[294px]">
        <AnimatePresence initial={false}>
          <motion.div
            key={activa.clave}
            className="absolute inset-0 px-4 pb-4"
            initial={reducir ? false : { opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducir ? { opacity: 0 } : { opacity: 0, x: -32 }}
            transition={{ duration: 0.45, ease: CURVA }}
          >
            <DeLaZona zona={activa} hoy={hoy} registradas={varias ? null : registradas} animar={!reducir} />
          </motion.div>
        </AnimatePresence>
      </div>
      {/* Las otras zonas cargan de antemano: el cambio es instantáneo. */}
      {zonas.map((z) => (z === activa ? null : <Precargar key={z.clave} zona={z} />))}
    </section>
  )
}

function Precargar({ zona }: { zona: Zona }) {
  useTiempo(zona.ubicacion, (t) => t.dias.length)
  return null
}

function DeLaZona({ zona, hoy, registradas, animar }: { zona: Zona; hoy: string; registradas: Map<string, number> | null; animar: boolean }) {
  const tiempo = useTiempo(zona.ubicacion, (t) => t)
  const t = tiempo.data
  const lugar = pueblo(zona)
  return (
    <div className="flex h-full flex-col">
      {/* De dónde: el pueblo (si está cargado) y sus campos; sin pueblo, los campos son el título. */}
      <div className="mt-1 min-w-0">
        <p className="flex min-w-0 items-center gap-1.5 text-texto">
          <MapPin aria-hidden className="size-4 shrink-0 text-sky" />
          <span className="titulo-display truncate text-[19px] leading-tight">{lugar ?? nombreDeZona(zona)}</span>
        </p>
        <p className="mt-0.5 truncate pl-[22px] text-[13px] text-texto-suave">
          {lugar ? nombreDeZona(zona) : zona.campos.length === 1 ? 'Tu campo' : `Tus ${zona.campos.length} campos de esta zona`}
        </p>
      </div>
      {t ? <Semanas pasado={t.pasado} dias={t.dias} hoy={hoy} registradas={registradas} animar={animar} /> : <div className="mt-3 flex-1 animate-pulse rounded-2xl bg-fondo" />}
    </div>
  )
}

function Semanas({ pasado, dias, hoy, registradas, animar }: { pasado: { fecha: string; mm: number }[]; dias: DiaPronostico[]; hoy: string; registradas: Map<string, number> | null; animar: boolean }) {
  const semanas = semanasDe(pasado, dias, hoy)
  const max = Math.max(10, ...semanas.map((s) => s.mm))
  const llovio = semanas.filter((s) => !s.pronostico).reduce((s, x) => s + x.mm, 0)
  const viene = semanas.at(-1)!
  const pluviometro = registradas && registradas.size > 0 ? [...registradas.values()].reduce((s, x) => s + x, 0) : null
  const proxima = dias.slice(1, 7).find((d) => d.lluviaMm >= 5)
  const cuando = proxima ? (proxima === dias[1] ? 'mañana' : `el ${new Date(`${proxima.fecha}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long' })}`) : null
  const ALTO = 64
  return (
    <>
      {/* Lo que llovió y lo que viene, lado a lado y de distinto color. */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="min-w-0 rounded-2xl bg-fondo px-3 py-2.5">
          <p className="text-[22px] font-bold leading-none tabular-nums text-texto">
            {mm(llovio)}
            <span className="ml-1 text-[13px] font-semibold text-texto-suave">mm</span>
          </p>
          <p className="mt-1 truncate text-[12.5px] text-texto-suave">últimas 4 semanas</p>
          <p className="h-[18px] truncate text-[12.5px] font-semibold text-texto">{pluviometro != null ? `Tu pluviómetro: ${mm(pluviometro)} mm` : ''}</p>
        </div>
        <div className="min-w-0 rounded-2xl bg-sky-soft px-3 py-2.5">
          <p className="text-[22px] font-bold leading-none tabular-nums text-sky">
            {mm(viene.mm)}
            <span className="ml-1 text-[13px] font-semibold opacity-70">mm</span>
          </p>
          <p className="mt-1 truncate text-[12.5px] text-sky">próximos 7 días</p>
          <p className="h-[18px] truncate text-[12.5px] font-semibold text-sky">{cuando ? `${cuando.charAt(0).toUpperCase()}${cuando.slice(1)}: ${mm(proxima!.lluviaMm)} mm` : ''}</p>
        </div>
      </div>
      {/* Las semanas: cada columna, su rango de días. La de hoy en adelante, después de la raya y rayada. */}
      <div className="mt-auto flex items-end gap-1.5" role="img" aria-label={semanas.map((s) => `${rango(s.desde, s.hasta).dias} ${rango(s.desde, s.hasta).mes}: ${mm(s.mm)} mm${s.pronostico ? ', pronóstico' : ''}`).join('; ')}>
        {semanas.map((s, k) => {
          const r = rango(s.desde, s.hasta)
          return (
            <div key={s.desde} className="contents">
              {s.pronostico && (
                <div className="flex flex-col items-center self-stretch" aria-hidden>
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-sky">hoy</span>
                  <span className="mt-1 w-0 flex-1 border-l border-dashed border-sky/60" />
                  <span className="h-[36px]" />
                </div>
              )}
              <div className="flex min-w-0 flex-1 flex-col items-center">
                <span className={cn('text-[12.5px] font-bold tabular-nums', s.pronostico ? 'text-sky' : 'text-texto')}>{mm(s.mm)}</span>
                <div className="mt-1 flex w-full items-end justify-center" style={{ height: ALTO }}>
                  <motion.div
                    className={cn('w-full max-w-9 origin-bottom rounded-t-md', s.pronostico ? 'border border-b-0 border-sky' : 'bg-sky')}
                    style={{ height: Math.max(3, (s.mm / max) * ALTO), ...(s.pronostico ? { background: 'repeating-linear-gradient(135deg, var(--sky-soft) 0 4px, color-mix(in srgb, var(--sky) 25%, transparent) 4px 6px)' } : {}) }}
                    initial={animar ? { scaleY: 0 } : false}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.5, delay: 0.15 + k * 0.05, ease: CURVA }}
                  />
                </div>
                <div className={cn('h-px w-full', s.pronostico ? 'bg-sky' : 'bg-texto/25')} />
                <span className={cn('mt-1.5 whitespace-nowrap text-[11.5px] font-semibold tabular-nums', s.pronostico ? 'text-sky' : 'text-texto')}>{r.dias}</span>
                <span className={cn('whitespace-nowrap text-[11px]', s.pronostico ? 'text-sky' : 'text-texto-suave')}>{r.mes}</span>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
