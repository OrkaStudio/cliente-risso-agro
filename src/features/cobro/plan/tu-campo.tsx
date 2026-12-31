/**
 * El campo del que paga visto de arriba, con sus potreros (Lau, 28/12: esas pantallas eran puro trámite).
 * Todo de su base. Va adentro de «Tu plan incluye».
 */
import { useEffect, useId, useRef, useState } from 'react'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { useMapa } from '@/features/mapa/api'
import { partesDe, type CampoMapa, type LatLng } from '@/features/mapa/reglas'
import { tileEsri } from '@/features/mapa/satelite'
import { cn } from '@/lib/utils'
import { EjemploDeArriba } from './ejemplo-de-arriba'
import { COLOR_DE_USO, encuadre, lugarParaEscribir } from './encuadre'
import { dibujados, elMasDibujado, seVe } from './lo-suyo'

/** Su campo con más potreros dibujados, con el nombre y, en la compu, para qué usa cada potrero. */
export function CampoGrande({ compu, className }: { compu: boolean; className?: string }) {
  const { data: membresia } = useEmpresa()
  const { data: campos } = useMapa(membresia?.empresa_id)
  const campo = elMasDibujado(campos)
  const suyo = !!campo && seVe(campo)
  // Todavía no dibujó nada: un ejemplo, dicho como ejemplo.
  const ejemplo = !!campos && !suyo
  return (
    <div className={cn('relative isolate overflow-hidden bg-[#3d4a2c] text-white', className)}>
      {campo && suyo && <DeArriba campo={campo} />}
      {ejemplo && <EjemploDeArriba compu={compu} />}
      <div aria-hidden className="absolute inset-0 -z-[5] bg-[linear-gradient(180deg,rgb(20_14_8/.6),transparent_38%)] md:bg-[linear-gradient(90deg,rgb(20_14_8/.72),transparent_46%)]" />
      <div className={cn('absolute inset-x-0 px-4 md:max-w-[40%] md:px-6', ejemplo ? 'inset-y-0 flex flex-col items-start justify-center' : 'top-0 pt-4 md:pt-5')}>
        <h2 className="titulo-display line-clamp-3 text-[24px] leading-[1.05] md:text-[34px]">{ejemplo ? 'Dibujá tu campo' : (campo?.nombre ?? '')}</h2>
        {campos && (ejemplo || campos.length > 1) && <p className="mt-1 text-[14.5px] leading-snug font-semibold opacity-90 md:mt-2 md:text-[16px]">{ejemplo ? 'Lo vas a ver así, con tus potreros y lo que hay en cada uno.' : `y ${campos.length - 1} ${campos.length === 2 ? 'campo' : 'campos'} más`}</p>}
        {ejemplo && <span className="mt-4 rounded-full bg-[#fffaf2] px-5 py-2.5 text-[15.500px] font-bold text-[#2a140a]">Empezar a dibujar</span>}
      </div>
      {ejemplo && <span className="absolute top-3 right-3 rounded-full bg-black/45 px-2.5 py-1 text-[13px] font-semibold">Ejemplo</span>}
      {compu && campo && suyo && <Referencias compu potreros={dibujados(campo)} />}
    </div>
  )
}

type Potrero = CampoMapa['potreros'][number] & { poligono: LatLng[] }
/** Para qué usa cada potrero, tenga o no animales hoy (Lau, 28/12). */
type Uso = 'ganadero' | 'agricola' | 'descanso'
const usoDe = (p: { tipo?: Potrero['tipo'] }): Uso => (p.tipo === 'sembrado' ? 'agricola' : p.tipo === 'descanso' ? 'descanso' : 'ganadero')
const COLOR: Record<Uso, string> = COLOR_DE_USO

/** Cuántos potreros hay de cada uso, con su color, y qué son los números del dibujo. Sólo lo que hay. */
function Referencias({ potreros, compu }: { potreros: Potrero[]; compu: boolean }) {
  const de = (u: Uso) => potreros.filter((p) => usoDe(p) === u)
  const cabezas = potreros.reduce((n, p) => n + p.cabezas, 0)
  const filas = [
    { u: 'ganadero' as const, uno: 'ganadero', varios: 'ganaderos', mas: cabezas > 0 ? `${cabezas.toLocaleString('es-AR')} ${cabezas === 1 ? 'cabeza' : 'cabezas'}` : '' },
    { u: 'agricola' as const, uno: 'agrícola', varios: 'agrícolas', mas: '' },
    { u: 'descanso' as const, uno: 'en descanso', varios: 'en descanso', mas: '' },
  ].map((f) => ({ ...f, n: de(f.u).length })).filter((f) => f.n > 0)
  return (
    <ul aria-label="Para qué usás cada potrero" className={compu ? 'absolute bottom-5 left-6 flex flex-col gap-2 text-[16px] leading-tight font-medium' : 'flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-b border-borde/70 px-3 py-3 text-[14px] leading-tight font-medium'}>
      {filas.map((f) => (
        <li key={f.u} className={cn('flex gap-2', compu ? 'items-start' : 'items-center')}>
          <i aria-hidden className={cn('size-3.5 shrink-0 rounded-[4px]', compu ? 'mt-[3px]' : 'shadow-[inset_0_0_0_1px_rgb(42_20_10/.25)]')} style={{ background: COLOR[f.u] }} />
          <span>
            <b className="font-extrabold">{f.n}</b> {(compu || filas.length === 1) && (f.n === 1 ? 'potrero ' : 'potreros ')}{f.n === 1 ? f.uno : f.varios}
            {compu && f.mas && <span className="block text-[14px] text-white/85">{f.mas}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Su campo desde arriba: lo de afuera se apaga, lo suyo queda encendido y cada potrero lleva su nombre. */
export function DeArriba({ campo, chico = false, suelto = false }: { campo: CampoMapa; /** Sin título encima: el campo va al centro. */ suelto?: boolean; /** En un recuadro: sin nombres de potreros y con lugar abajo para el texto. */ chico?: boolean }) {
  const caja = useRef<HTMLDivElement>(null)
  const id = useId()
  const [medida, setMedida] = useState<{ w: number; h: number } | null>(null)
  useEffect(() => {
    const el = caja.current
    if (!el) return
    const ro = new ResizeObserver(() => el.clientWidth > 0 && setMedida({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const potreros: Potrero[] = dibujados(campo)
  const bordes = partesDe(campo).filter((p) => p.length >= 3)
  const ancho = !!medida && medida.w > 430
  // El campo se acomoda en lo que deja el título: a la derecha si hay ancho; si no, abajo.
  const e = medida && encuadre([...bordes, ...potreros.map((p) => p.poligono)].flat(), medida, suelto ? { arriba: 14, izq: 16, der: 16, abajo: 16 } : chico ? { arriba: 36, izq: 12, der: 12, abajo: 76 } : ancho ? { arriba: 18, izq: Math.max(medida.w * 0.36, 215), der: 24, abajo: 20 } : { arriba: 72, izq: 16, der: 16, abajo: 18 })
  const camino = (p: LatLng[]) => p.map((q, i) => `${i ? 'L' : 'M'}${e!.xy(q).map((v) => v.toFixed(1)).join(' ')}`).join(' ') + 'Z'
  const todo = e ? [...bordes, ...potreros.map((p) => p.poligono)].map(camino) : []
  return (
    <div ref={caja} role="img" aria-label={`${campo.nombre} visto de arriba`} className="absolute inset-0 -z-10">
      {e?.cuadros.map((t) => <img key={`${t.x}-${t.y}`} src={tileEsri(e.z, t.y, t.x)} alt="" draggable={false} className="absolute max-w-none brightness-[1.45] contrast-[1.05] saturate-[1.2] select-none" style={{ left: t.left, top: t.top, width: t.lado + 0.5, height: t.lado + 0.5 }} />)}
      {e && (
        <svg aria-hidden className="absolute inset-0 size-full">
          <mask id={id}>
            <rect width="100%" height="100%" fill="#fff" />
            {todo.map((c, i) => <path key={i} d={c} fill="#000" />)}
          </mask>
          <rect width="100%" height="100%" fill="#1c1a0e" fillOpacity=".5" mask={`url(#${id})`} />
          {bordes.map((b, i) => <path key={i} d={camino(b)} fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="2" strokeDasharray="7 6" />)}
          <g strokeLinejoin="round" className="[filter:drop-shadow(0_1px_3px_rgb(0_0_0/.45))]">
            {potreros.map((p) => {
              const uso = usoDe(p)
              return <path key={p.id} d={camino(p.poligono)} fill={COLOR[uso]} fillOpacity={uso === 'descanso' ? 0.6 : 0.34} stroke="#fff" strokeWidth="2" />
            })}
          </g>
        </svg>
      )}
      {/* En una foto baja no entran todos los nombres: con dos sueltos se veía a medio hacer. */}
      {e && !chico && !(suelto && medida.h < 185) && potreros.map((p) => {
        const { x, y, radio } = lugarParaEscribir(p.poligono.map(e.xy))
        // Si no entra, no se escribe: un nombre pisando al vecino confunde más de lo que dice.
        if (radio < 11 || Math.hypot(p.nombre.length * 4.2, 7) > radio * 1.7) return null
        // Las cabezas o el cultivo, sólo donde las referencias dicen que son cabezas.
        const n = !ancho ? '' : p.cabezas > 0 ? p.cabezas.toLocaleString('es-AR') : p.tipo === 'sembrado' && p.que !== 'Sembrado' ? p.que : ''
        const entra = n !== '' && Math.hypot(n.length * 4.5 + 8, 18) < radio * 1.2
        return (
          <span key={p.id} aria-hidden className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[3px] text-[14px] leading-none font-bold whitespace-nowrap text-white [text-shadow:0_1px_3px_rgb(0_0_0/.8),0_0_1px_#000]" style={{ left: x, top: y }}>
            {p.nombre}
            {entra && <b className="rounded-full bg-[#fffaf2] px-2 py-[3px] text-[14px] leading-none font-extrabold text-[#2a140a] shadow-[0_1px_4px_rgb(0_0_0/.35)] [text-shadow:none]">{n}</b>}
          </span>
        )
      })}
      {/* La atribución es condición de la licencia del satélite: se achica, no se quita. */}
      <span className={cn('absolute right-2 text-[10px]', chico ? 'bottom-[3px]' : 'bottom-1', ' text-white/75 [text-shadow:0_1px_2px_#000]')}>Powered by Esri</span>
    </div>
  )
}
