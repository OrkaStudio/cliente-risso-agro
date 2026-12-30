/**
 * El campo del productor visto de arriba, con cuánto tiene cargado: es la mejor razón para seguir o para volver
 * (Lau, 30/12). El mismo recuadro en la prueba, cuando algo salió mal, al cancelar y en pausa. Todo de su base.
 */
import { motion, useReducedMotion } from 'framer-motion'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { useMapa } from '@/features/mapa/api'
import { cn } from '@/lib/utils'
import { elMasDibujado, seVe } from './lo-suyo'
import { PANEL } from './piezas'
import { DeArriba } from './tu-campo'

type Props = {
  /** Debajo de la foto: cuánto tiene cargado (grande o en un renglón), o sólo cómo se llama. */
  dice?: 'cuanto' | 'renglon' | 'nombre'
  /** En pausa la base no deja leer la hacienda: van las hectáreas en su lugar. */
  enPausa?: boolean
  /** Toma el alto que quede en la tarjeta. */
  llena?: boolean
  /** El alto mínimo de la foto. */
  foto?: string
  className?: string
  /** Sin nada cargado. */
  siNo?: React.ReactNode
}

export function SuCampo({ dice = 'cuanto', enPausa = false, llena = false, foto = 'min-h-[150px]', className, siNo = null }: Props) {
  const quieto = !!useReducedMotion()
  const { data: membresia } = useEmpresa()
  const { data: campos } = useMapa(membresia?.empresa_id)
  if (!campos) return null
  const campo = elMasDibujado(campos)
  const dibujado = !!campo && seVe(campo)
  if (!campo || (!dibujado && dice === 'nombre')) return siNo
  const potreros = campos.flatMap((c) => c.potreros)
  const nPotreros = { n: potreros.length, uno: 'potrero', varios: 'potreros' }
  const nCampos = { n: campos.length, uno: 'campo', varios: 'campos' }
  const cuentas = (
    enPausa
      ? // Si a un campo le faltan las hectáreas, la suma mentiría.
        [nCampos, nPotreros, { n: campos.every((c) => c.hectareas) ? Math.round(campos.reduce((s, c) => s + (c.hectareas ?? 0), 0)) : 0, uno: 'hectárea', varios: 'hectáreas' }]
      : // Los mismos números que ve en la barra de la izquierda.
        [{ n: potreros.reduce((s, p) => s + p.cabezas, 0), uno: 'cabeza', varios: 'cabezas' }, nPotreros, nCampos]
  ).filter((x) => x.n > 0)
  const otros = campos.length - 1
  return (
    <div className={cn(PANEL, 'flex flex-col overflow-hidden rounded-[18px] text-center text-[#2a140a]', llena && dibujado && 'flex-1', className)}>
      {dibujado && (
        <motion.div
          className={cn('relative isolate overflow-hidden bg-[#3d4a2c]', foto, llena && 'flex-1')}
          // En pausa aparece apagado y se enciende, como cuando vuelva.
          initial={enPausa && !quieto ? { filter: 'grayscale(1) brightness(.55)' } : false}
          animate={{ filter: 'grayscale(0) brightness(1)' }}
          transition={{ duration: 1.6, delay: 0.7, ease: 'easeInOut' }}
        >
          <DeArriba campo={campo} suelto />
        </motion.div>
      )}
      {dice === 'cuanto' ? (
        <dl className="flex py-3">
          {cuentas.map((x) => (
            <div key={x.varios} className="flex min-w-0 flex-1 flex-col-reverse items-center gap-1 border-[#5a2410]/15 not-first:border-l">
              <dt className="text-[14px] leading-none font-medium text-[#4a2411] xl:text-[15px]">{x.n === 1 ? x.uno : x.varios}</dt>
              <dd className="titulo-display text-[25px] !leading-none whitespace-nowrap max-[340px]:text-[21px] xl:text-[29px]">{x.n.toLocaleString('es-AR')}</dd>
            </div>
          ))}
        </dl>
      ) : dice === 'renglon' ? (
        <p className="flex flex-wrap justify-center gap-x-4 px-2 py-2 text-[14.5px] leading-tight font-medium text-[#4a2411] max-[340px]:gap-x-2.5 max-[340px]:text-[13px]">
          {cuentas.map((x) => <span key={x.varios} className="whitespace-nowrap"><b className="font-extrabold text-[#2a140a]">{x.n.toLocaleString('es-AR')}</b> {x.n === 1 ? x.uno : x.varios}</span>)}
        </p>
      ) : (
        <p className="flex items-baseline justify-center gap-1.5 px-3 py-2 text-[14.5px] leading-tight font-medium text-[#4a2411]">
          <b className="truncate font-extrabold text-[#2a140a]">{campo.nombre}</b>
          {otros > 0 && <span className="whitespace-nowrap">y {otros} {otros === 1 ? 'campo' : 'campos'} más</span>}
        </p>
      )}
    </div>
  )
}
