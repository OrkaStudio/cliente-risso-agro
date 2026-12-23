/** Las hojas del Plan: suben desde abajo en el celular y entran por la derecha en la compu. */
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { BotonPrincipal } from '@/components/tropero/boton'
import { Icono } from '@/components/tropero/icono'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { Motivo, useAccion, type Accion } from '@/components/tropero/use-accion'
import { fechaLarga } from '@/features/configuracion/fecha-alta'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'
import { cancelarSuscripcion, mandarComprobante, TOPE_COMPROBANTE_MB, usePagos, useTransferencia } from '../api'
import { estadoDelPago, pesos } from '../reglas'
import { dolares, fecha, type MiPlan } from './momento'
import { BotonBlanco, CAJA, Filas, Pasos, SUAVE, TuLugar } from './piezas'

/** Transferencia del año: cuánto, a dónde y subir el comprobante. */
export function HojaTransferencia({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const qc = useQueryClient()
  const { data: membresia } = useEmpresa()
  const { data: t, isLoading, error, refetch } = useTransferencia(abierto)
  const input = useRef<HTMLInputElement>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const mandar = useAccion(
    async () => {
      if (!archivo || !t || !membresia) return 'falta'
      if (archivo.size > TOPE_COMPROBANTE_MB * 1024 * 1024) throw new Motivo(`Pesa más de ${TOPE_COMPROBANTE_MB} MB`, { reintentar: false })
      await mandarComprobante({ empresaId: membresia.empresa_id, ordenId: t.orden_id, archivo })
      await Promise.all(['mi-plan', 'estado-cuenta', 'ultima-transferencia', 'transferencia'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    },
    { alTerminar: onCerrar },
  )
  return (
    <PanelLateral
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={t?.recibido ? 'Transferí la diferencia' : 'Pagar por transferencia'}
      bajada="Transferí y subí el comprobante."
      pie={
        t ? (
          <div className="flex flex-col gap-2.5">
            {archivo && (
              <p className="flex items-center gap-2 text-[14px] text-texto">
                <Icono nombre="Comprobante" tamano={16} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate font-semibold">{archivo.name}</span>
                <button type="button" onClick={() => input.current?.click()} className="h-9 shrink-0 rounded-full px-3 text-[14px] font-bold shadow-[inset_0_0_0_1.5px_var(--borde)]">
                  Cambiar
                </button>
              </p>
            )}
            {archivo ? (
              <BotonPrincipal icono="Siguiente" accion={mandar}>Mandar el comprobante</BotonPrincipal>
            ) : (
              <BotonPrincipal icono="Siguiente" onClick={() => input.current?.click()}>Subir el comprobante</BotonPrincipal>
            )}
            <input ref={input} type="file" accept="image/*,application/pdf" className="sr-only" tabIndex={-1} aria-label="El comprobante" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
          </div>
        ) : undefined
      }
    >
      {isLoading ? (
        <p className={SUAVE}>Buscando los datos…</p>
      ) : !t ? (
        <div className="flex flex-col gap-3">
          <p role="alert" className="text-[15px] text-texto">{(error as { code?: string } | null)?.code === 'P0001' ? error!.message : 'No pudimos traer los datos para transferir.'}</p>
          <BotonBlanco onClick={() => void refetch()}>Probar de nuevo</BotonBlanco>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <section className={cn(CAJA, 'p-4')}>
            <p className={SUAVE}>{t.recibido ? 'Te falta transferir' : 'El año'}</p>
            <p className="titulo-display mt-1 mb-1.5 text-[34px] !leading-none text-texto">{pesos(t.monto)}</p>
            <p className={SUAVE}>{t.recibido ? <>Ya nos llegaron {pesos(t.recibido)} de {pesos(t.monto + t.recibido)}</> : <>Este monto vale hasta el {fecha.corta(t.vence_at)}</>}</p>
          </section>
          <section className={cn(CAJA, 'divide-y divide-borde/70 overflow-hidden')}>
            <Dato nombre="Alias" valor={t.alias} copiar="el alias" />
            <Dato nombre="CBU" valor={t.cbu} copiar="el CBU" chico />
            <Dato nombre="A nombre de" valor={t.titular} />
          </section>
        </div>
      )}
    </PanelLateral>
  )
}

function Dato({ nombre, valor, copiar, chico }: { nombre: string; valor: string; copiar?: string; chico?: boolean }) {
  const [copiado, setCopiado] = useState(false)
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(valor)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1800)
    } catch {
      toast.error('No pudimos copiarlo. Mantenelo apretado para copiarlo a mano.')
    }
  }
  return (
    <div className="flex min-h-[60px] items-center justify-between gap-2.5 py-[11px] pr-3 pl-4">
      <p className={cn('min-w-0', SUAVE)}>
        {nombre}
        <b className={cn('block [overflow-wrap:anywhere] text-texto select-text', chico ? 'text-[14.5px] tracking-[-0.025em] max-[375px]:text-[13px]' : 'text-[15.5px]')}>{valor}</b>
      </p>
      {copiar && (
        <button type="button" onClick={() => void copia()} aria-label={`Copiar ${copiar}`} className={cn('h-10 w-[94px] shrink-0 rounded-full text-[14px] font-bold transition-colors', copiado ? 'bg-listo text-listo-texto' : 'text-texto shadow-[inset_0_0_0_1.5px_var(--borde)]')}>
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
      )}
    </div>
  )
}

/** Dejar de pagar: qué pasa y qué pierde, antes de decidir. */
export function HojaDejarDePagar({ abierto, onCerrar, plan }: { abierto: boolean; onCerrar: () => void; plan: MiPlan }) {
  const qc = useQueryClient()
  const hasta = plan.estado === 'pago_pendiente' ? plan.tope_para_pagar : (plan.pagado_hasta ?? plan.prueba_hasta)
  const numero = plan.fundador_numero
  const dejar = useAccion(
    async () => {
      const r = await cancelarSuscripcion()
      if ('error' in r) throw new Motivo(r.error)
      await Promise.all(['mi-plan', 'estado-cuenta'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    },
    { alTerminar: onCerrar },
  )
  return (
    <PanelLateral
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="¿Dejás de pagar?"
      bajada="No tiene costo y podés volver cuando quieras."
      pie={
        <div className="flex flex-col gap-2.5">
          <BotonPrincipal icono="Siguiente" onClick={onCerrar}>Seguir con mi plan</BotonPrincipal>
          <BotonAccion accion={dejar}>Dejar de pagar</BotonAccion>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <section className={cn(CAJA, 'p-4')}>
          <Pasos
            pasos={[
              { titulo: 'Hoy', texto: 'No se te cobra nada más', hecho: true },
              ...(hasta ? [{ titulo: `Hasta el ${fecha.diaMes(hasta)}`, texto: numero !== null ? 'Tu cuenta sigue activa y sos fundador' : 'Tu cuenta sigue activa', hecho: true }] : []),
              { titulo: 'Después', texto: numero !== null ? 'Se pausa y tu lugar queda libre. No se borra nada' : 'Se pausa. No se borra nada' },
            ]}
          />
        </section>
        <TuLugar numero={numero} titulo="Vas a perder tu lugar">
          Hoy pagás USD {dolares(plan.mensual_usd)} y no USD {dolares(plan.mensual_lista_usd)}
        </TuLugar>
      </div>
    </PanelLateral>
  )
}

/** El botón blanco que hace algo: dice cómo va, sin competir con el principal. */
export function BotonAccion({ accion, children }: { accion: Accion; children: React.ReactNode }) {
  const texto = { reposo: children, cargando: 'Un momento…', listo: 'Listo', telefono: 'Listo', motivo: accion.motivo, fallo: 'Probar de nuevo' }[accion.estado]
  return (
    <BotonBlanco onClick={() => void accion.correr()} disabled={accion.estado === 'cargando'} aria-live="polite">
      {texto}
    </BotonBlanco>
  )
}

export function HojaPagos({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const { data: pagos, isLoading, error } = usePagos(abierto)
  return (
    <PanelLateral abierto={abierto} onCerrar={onCerrar} titulo="Mis pagos" bajada="Todo lo que pagaste de Troppero.">
      {isLoading ? (
        <p className={SUAVE}>Cargando…</p>
      ) : error ? (
        <p role="alert" className="text-[15px] text-texto">No pudimos traer tus pagos. Probá de nuevo en un rato.</p>
      ) : !pagos?.length ? (
        <p className="text-[15px] text-texto-suave">Todavía no hay pagos.</p>
      ) : (
        <Filas>
          {pagos.map((p) => {
            const e = estadoDelPago(p.estado)
            return (
              <p key={p.id} className="flex items-center justify-between gap-4 px-4 py-3 text-[15px] text-texto">
                {fechaLarga(p.fecha ?? p.created_at)}
                <span className="text-right">
                  <b className="block tabular-nums">{pesos(p.monto)}</b>
                  <span className={cn('block text-[13px] font-semibold', { bien: 'text-estado-bien-texto', problema: 'text-estado-problema-texto', neutro: 'text-texto-suave' }[e.tono])}>{e.texto}</span>
                </span>
              </p>
            )
          })}
        </Filas>
      )}
    </PanelLateral>
  )
}
