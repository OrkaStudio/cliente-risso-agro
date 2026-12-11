import { useEffect, useRef, useState, type Ref } from 'react'
import { Icono } from '@/components/tropero/icono'
import { cn } from '@/lib/utils'
import type { CampoDeLaFrase, Parte, Renglon } from './frase-del-dia'

function Marca({ r, campos }: { r: Renglon; campos: CampoDeLaFrase[] }) {
  const campo = campos.find((c) => c.id === r.campoId)
  return campo ? (
    <span className="grid size-5 shrink-0 place-items-center rounded-[6px] text-[11px] font-extrabold text-white" style={{ background: campo.color }}>
      {campo.letra}
    </span>
  ) : (
    <span className="grid size-5 shrink-0 place-items-center rounded-[6px] bg-estado-bien-suave text-estado-bien-texto">
      <Icono nombre="Plata" tamano={16} className="size-3" />
    </span>
  )
}

function Pastilla({ r, p, campos, grande = false }: { r: Renglon; p: Parte; campos: CampoDeLaFrase[]; grande?: boolean }) {
  return (
    <li className={cn('flex shrink-0 items-center gap-2 rounded-full border border-borde bg-superficie/80 backdrop-blur-sm', grande ? 'py-2 pr-4 pl-2 text-[15px]' : 'py-1.5 pr-3.5 pl-1.5 text-[14px]')}>
      <Marca r={r} campos={campos} />
      <span className="font-semibold text-texto">{p.texto}</span>
      {p.dato && <span className="text-texto-suave">{p.dato}</span>}
      {p.tono === 'urgente' && <span aria-label="Urgente" className="size-[7px] rounded-full bg-estado-problema" />}
    </li>
  )
}

/**
 * Lo de hoy, en el celular y en la compu (Lau, 11/12, opción E y opción 2): pastillas sueltas debajo de la portada, sin tarjeta propia (abajo ya
 * son todas tarjetas), una por cosa y lo urgente primero. Si no entran, pasan solas y despacio; al tocarlas se frenan.
 * Con «menos movimiento» quedan quietas y se pasan con el dedo.
 */
export function FraseEnPastillas({ renglones, campos, grande = false }: { renglones: Renglon[]; campos: CampoDeLaFrase[]; /** En la compu, un poco más grandes. */ grande?: boolean }) {
  const items = renglones
    .flatMap((r) => r.partes.map((p) => ({ r, p })))
    .sort((a, b) => Number(b.p.tono === 'urgente') - Number(a.p.tono === 'urgente'))
  const caja = useRef<HTMLDivElement>(null)
  const cinta = useRef<HTMLUListElement>(null)
  const [noEntran, setNoEntran] = useState(false)
  useEffect(() => {
    const medir = () => setNoEntran(!!caja.current && !!cinta.current && cinta.current.scrollWidth > caja.current.clientWidth + 1)
    medir()
    const ro = new ResizeObserver(medir)
    if (caja.current) ro.observe(caja.current)
    return () => ro.disconnect()
  }, [items.length])
  if (!items.length) return null
  const lista = (copia: boolean, ref?: Ref<HTMLUListElement>) => (
    <ul ref={ref} aria-hidden={copia || undefined} className="flex shrink-0 gap-2 pr-2">
      {items.map(({ r, p }) => <Pastilla key={r.key + p.key} r={r} p={p} campos={campos} grande={grande} />)}
    </ul>
  )
  return (
    <div
      ref={caja}
      aria-label="Hoy en tus campos"
      className={cn(
        grande ? 'overflow-hidden py-0.5' : '-mx-4 overflow-hidden px-4 py-0.5',
        noEntran && 'cinta-que-pasa [mask-image:linear-gradient(90deg,transparent,#000_16px,#000_calc(100%-24px),transparent)] motion-reduce:overflow-x-auto motion-reduce:[scrollbar-width:none]',
      )}
    >
      {/* Dos copias seguidas: al llegar a la mitad vuelve a empezar sin salto. La copia no se lee. */}
      <div className="flex w-max" style={noEntran ? { animationDuration: `${Math.max(20, items.length * 7)}s` } : undefined}>
        {lista(false, cinta)}
        {noEntran && lista(true)}
      </div>
    </div>
  )
}
