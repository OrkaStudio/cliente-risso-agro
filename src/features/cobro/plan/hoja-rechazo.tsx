/** «Resolverlo»: el aviso en el Plan y la hoja con el motivo, lo que mandó y cómo resolverlo. */
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { BotonPrincipal } from '@/components/tropero/boton'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { Motivo, useAccion } from '@/components/tropero/use-accion'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'
import { linkDelComprobante, mandarComprobante, TOPE_COMPROBANTE_MB, useUltimaTransferencia } from '../api'
import { pesos } from '../reglas'
import { rechazoAbierto } from './franja-regla'
import { fecha, type MiPlan } from './momento'
import { DibujoRechazo } from './dibujo-rechazo'
import { HojaTransferencia } from './hojas'
import { Aurora, BotonBlanco } from './piezas'
import { quePaso } from './rechazo'
import { useEscribinos } from './use-escribinos'

export function Rechazo({ plan }: { plan: MiPlan }) {
  const qc = useQueryClient()
  const { data: membresia } = useEmpresa()
  const { data: t } = useUltimaTransferencia()
  const [params, setParams] = useSearchParams()
  const q = quePaso(t?.motivo, t?.monto ?? 0, t?.monto_recibido)
  const escribinos = useEscribinos(q.consulta)
  const input = useRef<HTMLInputElement>(null)
  const [transfiere, setTransfiere] = useState(false)
  const abierta = params.get('transferencia') === 'ver'
  const abrir = (si: boolean) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (si) n.set('transferencia', 'ver')
      else n.delete('transferencia')
      return n
    }, { replace: true })

  const mandar = useAccion(
    async () => {
      const archivo = input.current?.files?.[0]
      if (!archivo || !t || !membresia) return 'falta'
      if (archivo.size > TOPE_COMPROBANTE_MB * 1024 * 1024) throw new Motivo(`Pesa más de ${TOPE_COMPROBANTE_MB} MB`, { reintentar: false })
      // Va a la misma orden: ya transfirió, no es un pago nuevo.
      await mandarComprobante({ empresaId: membresia.empresa_id, ordenId: t.id, archivo })
      await Promise.all(['mi-plan', 'estado-cuenta', 'ultima-transferencia', 'transferencia'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    },
    { alTerminar: () => abrir(false) },
  )
  if (!t || !rechazoAbierto(plan, t)) return null

  const hasta = plan.tope_para_pagar ?? plan.pagado_hasta ?? plan.prueba_hasta
  const subir = () => input.current?.click()
  const primeroEscribir = q.hace === 'escribir' && !!escribinos
  const ver = async () => {
    // La ventana se abre con el toque: si espera a la base, el navegador la bloquea.
    const ventana = window.open('', '_blank')
    const link = await linkDelComprobante(t.comprobante!).catch(() => null)
    if (link && ventana) ventana.location.href = link
    else ventana?.close()
  }
  return (
    <>
      <section aria-label="Tu transferencia" className="flex flex-col gap-3 rounded-[20px] bg-[linear-gradient(100deg,#fbe9e4,#f3c9bf)] p-4 text-[#6b1c15] shadow-[inset_0_0_0_1px_rgb(168_50_42/.25)] md:flex-row md:items-center md:py-3 md:pr-3">
        <div role="status" className="min-w-0 flex-1">
          <p className="text-[16.5px] leading-tight font-bold">No pudimos confirmar tu transferencia</p>
          <p className="mt-1 text-[14.5px] leading-snug text-pretty opacity-90">{q.corto}</p>
        </div>
        <button type="button" onClick={() => abrir(true)} className="h-11 shrink-0 rounded-full bg-principal px-5 text-[15px] font-bold whitespace-nowrap text-principal-texto">Resolverlo</button>
      </section>
      <PanelLateral
        abierto={abierta}
        onCerrar={() => abrir(false)}
        titulo={q.titulo}
        bajada={hasta && new Date(hasta) > new Date() ? <>Tenés hasta el <b className="whitespace-nowrap text-texto">{fecha.corta(hasta)}</b> para resolverlo.</> : 'Se resuelve en estos pasos.'}
        pie={
          <div className="flex flex-col gap-2.5">
            {q.hace === 'transferir' ? (
              <>
                <BotonPrincipal icono="Siguiente" onClick={() => { abrir(false); setTransfiere(true) }}>{t.monto_recibido ? `Transferir ${pesos(t.monto - t.monto_recibido)}` : 'Transferir la diferencia'}</BotonPrincipal>
                {escribinos && <BotonBlanco whatsapp onClick={escribinos}>Escribinos</BotonBlanco>}
              </>
            ) : primeroEscribir ? (
              <>
                <BotonPrincipal icono="Siguiente" onClick={escribinos}>Escribinos</BotonPrincipal>
                <BotonBlanco onClick={subir} disabled={mandar.estado === 'cargando'}>{mandar.estado === 'cargando' ? 'Mandando…' : mandar.estado === 'motivo' ? mandar.motivo : mandar.estado === 'fallo' ? 'No salió. Probar de nuevo' : 'Mandar otro comprobante'}</BotonBlanco>
              </>
            ) : (
              <>
                {/* En reposo elige el archivo; al elegirlo, el mismo botón cuenta cómo va. */}
                <BotonPrincipal icono="Siguiente" accion={mandar.estado === 'reposo' ? undefined : mandar} onClick={mandar.estado === 'reposo' ? subir : undefined}>Mandar el comprobante</BotonPrincipal>
                {escribinos && <BotonBlanco whatsapp onClick={escribinos}>Escribinos</BotonBlanco>}
              </>
            )}
            <input ref={input} type="file" accept="image/*,application/pdf" className="sr-only" tabIndex={-1} aria-label="El comprobante" onChange={(e) => e.target.files?.length && void mandar.correr()} />
          </div>
        }
      >
        <section aria-label="Qué pasó" className="relative isolate overflow-hidden rounded-[22px] bg-[#f3d9c2] text-[#2a140a]">
          <Aurora />
          <div className="px-5 pt-5 pb-4 md:px-7 md:pt-7 md:pb-6"><DibujoRechazo motivo={q.motivo} monto={t.monto} recibido={t.monto_recibido} /></div>
          <div className="flex min-h-[60px] items-center justify-between gap-3 bg-white/55 py-2.5 pr-2.5 pl-4 md:pl-5">
            <p className="min-w-0 text-[13.5px] leading-snug">
              <b className="block text-[15px]">Plan anual · {pesos(t.monto)}</b>
              {t.enviada_at && <>Lo mandaste el {fecha.diaMes(t.enviada_at)}</>}
            </p>
            {t.comprobante && (
              <button type="button" onClick={() => void ver()} aria-label="Ver el comprobante que mandaste" className="h-10 shrink-0 rounded-full bg-white px-4 text-[14px] font-bold">Verlo</button>
            )}
          </div>
        </section>
        <ol className="mt-5 flex flex-col gap-4 md:mt-7 md:gap-5">
          {q.pasos.map((p, i) => (
            <li key={p.titulo} className="relative flex gap-3.5">
              {i < q.pasos.length - 1 && <span aria-hidden className="absolute top-9 -bottom-3 left-[15px] w-[2px] rounded-full bg-principal/25" />}
              <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full text-[15px] font-extrabold', i === 0 ? 'bg-principal text-principal-texto' : 'bg-[#f5e2d8] text-[#984b25]')}>{i + 1}</span>
              <p className="min-w-0 pt-[3px] text-[15px] leading-snug text-pretty text-texto-suave">
                <b className="block text-[16.5px] text-texto">{p.titulo}</b>
                {p.texto}
              </p>
            </li>
          ))}
        </ol>
      </PanelLateral>
      <HojaTransferencia abierto={transfiere} onCerrar={() => setTransfiere(false)} />
    </>
  )
}
