/** El aviso en el Plan y la hoja con el motivo, lo que mandó y cómo resolverlo. */
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { ReceiptText } from 'lucide-react'
import { BotonPrincipal } from '@/components/tropero/boton'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { Motivo, useAccion } from '@/components/tropero/use-accion'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'
import { linkDelComprobante, mandarComprobante, TOPE_COMPROBANTE_MB, useUltimaTransferencia } from '../api'
import { pesos } from '../reglas'
import { rechazoAbierto } from './franja-regla'
import { fecha, type MiPlan } from './momento'
import { ComoTieneQueSer, DibujoRechazo } from './dibujo-rechazo'
import { HojaTransferencia } from './hojas'
import { Aurora, BotonBlanco, CAJA, PANEL } from './piezas'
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
      {/* Toma el lugar del cartel del estado: creyó que había pagado y es lo primero que tiene que saber. */}
      <section aria-label="Tu transferencia" className="relative isolate flex flex-col items-center gap-x-5 gap-y-4 overflow-hidden rounded-[24px] bg-[#f3cfc2] px-5 pt-6 pb-5 text-center text-[#2a140a] md:flex-row md:py-5 md:pr-6 md:pl-6 md:text-left">
        <Aurora tono="problema" />
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#c4483a,#a02d20)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/.28),0_10px_18px_-7px_rgb(42_20_10/.55)]"><ReceiptText className="size-7" strokeWidth={1.900} /></span>
        <div role="status" className="min-w-0 flex-1">
          <h2 className="titulo-display text-[25px] !leading-[1.08] text-balance md:text-[27px]">{q.titulo}</h2>
          <p className="mt-1.5 text-[16px] leading-snug font-medium text-balance">{q.corto.replace(`${q.titulo}. `, '')}</p>
        </div>
        <button type="button" onClick={() => abrir(true)} className="h-13 shrink-0 rounded-full bg-[#fffaf2] px-7 text-[16px] font-bold whitespace-nowrap text-[#7d2116] shadow-[0_12px_22px_-10px_rgb(60_12_6/.6)] transition-[background-color,transform] hover:bg-white active:scale-[0.98] max-md:w-full">{q.boton}</button>
      </section>
      <PanelLateral
        abierto={abierta}
        onCerrar={() => abrir(false)}
        titulo={q.titulo}
        bajada={q.motivo === 'no_se_lee' ? <>El que mandaste no se lee bien. <b className="text-texto">No hace falta que transfieras de nuevo.</b></> : hasta && new Date(hasta) > new Date() ? <>Tenés hasta el <b className="whitespace-nowrap text-texto">{fecha.corta(hasta)}</b> para resolverlo.</> : 'Se resuelve en estos pasos.'}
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
                <BotonPrincipal icono="Siguiente" accion={mandar.estado === 'reposo' ? undefined : mandar} onClick={mandar.estado === 'reposo' ? subir : undefined}>{q.motivo === 'no_se_lee' ? 'Elegir el comprobante' : 'Mandar el comprobante'}</BotonPrincipal>
                {escribinos && <BotonBlanco whatsapp onClick={escribinos}>Escribinos</BotonBlanco>}
              </>
            )}
            <input ref={input} type="file" accept="image/*,application/pdf" className="sr-only" tabIndex={-1} aria-label="El comprobante" onChange={(e) => e.target.files?.length && void mandar.correr()} />
          </div>
        }
      >
        {q.motivo === 'no_se_lee' ? (
          <ComoTieneQueSer monto={t.monto} ver={t.comprobante ? () => void ver() : undefined} />
        ) : (
          <>
        <section aria-label="Qué pasó" className="relative isolate overflow-hidden rounded-[24px] bg-[#f3cfc2] p-3 text-[#2a140a] md:p-3.5">
          <Aurora tono="problema" />
          <div className={q.motivo === 'monto' ? '' : 'px-2 pt-5 pb-6 md:px-4 md:pt-6'}><DibujoRechazo motivo={q.motivo} monto={t.monto} recibido={t.monto_recibido} /></div>
          <div className={cn(PANEL, 'flex min-h-[64px] items-center justify-between gap-3 rounded-[18px] py-2.5 pr-3 pl-4', q.motivo === 'monto' && 'mt-3')}>
            <p className="min-w-0 text-[14.500px] leading-snug">
              <b className="block text-[16px]">Plan anual · {pesos(t.monto)}</b>
              {t.enviada_at && <>Lo mandaste el {fecha.corto(t.enviada_at)}</>}
            </p>
            {t.comprobante && (
              <button type="button" onClick={() => void ver()} aria-label="Ver el comprobante que mandaste" className="h-10 shrink-0 rounded-full bg-[#f8e2ca] px-5 text-[15px] font-bold text-[#6e2e0f] transition-colors hover:bg-[#f3d5b6]">Verlo</button>
            )}
          </div>
        </section>
        <h3 className="titulo-display mt-6 text-[20px] !leading-tight text-texto">Cómo se resuelve</h3>
        <ol className={cn(CAJA, 'mt-3 flex flex-col gap-5 rounded-[22px] p-4 md:p-5')}>
          {q.pasos.map((p, i) => (
            <li key={p.titulo} className="relative flex gap-3.5">
              {i < q.pasos.length - 1 && <span aria-hidden className="absolute top-[46px] -bottom-[14px] left-[19px] w-[2px] rounded-full bg-principal/25" />}
              <span aria-hidden className={cn('titulo-display grid size-10 shrink-0 place-items-center rounded-full text-[17px]', i === 0 ? 'bg-[linear-gradient(180deg,#cc6d3f,#a94d1c)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/.28),0_8px_14px_-7px_rgb(42_20_10/.55)]' : 'bg-[#fbe6d8] text-[#8f3d14]')}>{i + 1}</span>
              <p className="min-w-0 self-center text-[15px] leading-snug text-pretty text-texto-suave">
                <b className="block text-[16.5px] text-texto">{p.titulo}</b>
                {p.texto}
              </p>
            </li>
          ))}
        </ol>
          </>
        )}
      </PanelLateral>
      <HojaTransferencia abierto={transfiere} onCerrar={() => setTransfiere(false)} />
    </>
  )
}
