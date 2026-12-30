/** Las hojas del Plan: suben desde abajo en el celular y entran por la derecha en la compu. */
import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { LogoWhatsapp } from '@/components/tropero/aviso-partes'
import { BotonPrincipal } from '@/components/tropero/boton'
import { Icono } from '@/components/tropero/icono'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { Motivo, useAccion, type Accion } from '@/components/tropero/use-accion'
import { WHATSAPP_TROPERO } from '@/features/acceso/reglas'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'
import { mandarComprobante, TOPE_COMPROBANTE_MB, useTransferencia } from '../api'
import { pesos } from '../reglas'
import { fecha } from './momento'
import { Aurora, BotonBlanco, CAJA, SUAVE } from './piezas'

/**
 * Transferencia del año, en tres pasos (Lau, 29/12: volver a la app a subir el comprobante es incómodo).
 * El que transfiere está en la app del banco: de ahí lo comparte al WhatsApp de Troppero, donde el bot
 * ya lo espera (`wa-webhook/comprobantes.ts`). Subirlo acá queda como segunda opción.
 */
export function HojaTransferencia({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const qc = useQueryClient()
  const { data: membresia } = useEmpresa()
  const { data: t, isLoading, error, refetch } = useTransferencia(abierto)
  const input = useRef<HTMLInputElement>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const actualizar = () => Promise.all(['mi-plan', 'estado-cuenta', 'ultima-transferencia', 'transferencia'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
  const mandar = useAccion(
    async () => {
      if (!archivo || !t || !membresia) return 'falta'
      if (archivo.size > TOPE_COMPROBANTE_MB * 1024 * 1024) throw new Motivo(`Pesa más de ${TOPE_COMPROBANTE_MB} MB`, { reintentar: false })
      await mandarComprobante({ empresaId: membresia.empresa_id, ordenId: t.orden_id, archivo })
      await actualizar()
    },
    { alTerminar: onCerrar },
  )
  // Vuelve del banco o de WhatsApp: si ya lo mandó por ahí, que la pantalla lo sepa.
  useEffect(() => {
    if (!abierto) return
    const alVolver = () => document.visibilityState === 'visible' && void Promise.all(['mi-plan', 'estado-cuenta', 'ultima-transferencia'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [abierto, qc])
  return (
    <PanelLateral
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={t?.recibido ? 'Transferí la diferencia' : 'Pagar por transferencia'}
      pie={
        t ? (
          <div className="flex flex-col gap-2.5">
            {archivo ? (
              <>
                <Elegido key={archivo.name + archivo.lastModified} archivo={archivo} onCambiar={() => input.current?.click()} />
                <BotonPrincipal icono="Siguiente" accion={mandar}>Mandar el comprobante</BotonPrincipal>
              </>
            ) : (
              <>
                <a href={`https://wa.me/${WHATSAPP_TROPERO}`} target="_blank" rel="noopener" className="flex h-[56px] w-full items-center justify-center gap-2.5 rounded-full bg-[#157a3c] px-5 text-[16.5px] font-bold text-white transition-transform active:scale-[0.98]">
                  <LogoWhatsapp className="size-[22px]" />
                  Mandarlo por WhatsApp
                </a>
                <BotonBlanco onClick={() => input.current?.click()}>Subirlo desde acá</BotonBlanco>
              </>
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
        <>
          <section className="relative isolate overflow-hidden rounded-[22px] bg-[#f3d9c2] px-4 pt-4 pb-4 text-center text-[#2a140a] sm:pt-5 sm:pb-5">
            <Aurora />
            <p className="text-[15.5px] leading-tight font-medium">{t.recibido ? 'Te falta transferir' : 'Plan anual, un solo pago'}</p>
            <p className="titulo-display mt-1.5 text-[42px] !leading-none max-[340px]:text-[36px] sm:text-[52px]">{pesos(t.monto)}</p>
            <p className="mt-2 text-[14.5px] leading-snug font-medium text-[#4a2411]">{t.recibido ? <>Ya nos llegaron {pesos(t.recibido)} de {pesos(t.monto + t.recibido)}</> : <>Este precio vale hasta el {fecha.corta(t.vence_at)}</>}</p>
          </section>
          <ol className="mt-5 flex flex-col gap-5">
            <Paso n={1} titulo="Transferí a esta cuenta">
              <div className={cn(CAJA, 'mt-2.5 divide-y divide-borde/70 overflow-hidden')}>
                <Dato nombre="Alias" valor={t.alias} copiar="el alias" />
                <Dato nombre="CBU" valor={t.cbu} copiar="el CBU" chico />
                <Dato nombre="A nombre de" valor={t.titular} />
              </div>
            </Paso>
            <Paso n={2} titulo="Mandanos el comprobante">En la app de tu banco tocá «Compartir» y elegí el WhatsApp de Troppero.</Paso>
            <Paso n={3} titulo="Lo revisamos y listo" ultimo>Tarda hasta 3 días hábiles. Mientras tanto, seguís usando todo.</Paso>
          </ol>
        </>
      )}
    </PanelLateral>
  )
}

/** Lo que eligió, a la vista antes de mandarlo: un comprobante equivocado se ve acá. */
function Elegido({ archivo, onCambiar }: { archivo: File; onCambiar: () => void }) {
  const [foto, setFoto] = useState<string | null>(null)
  useEffect(() => {
    if (!archivo.type.startsWith('image/')) return
    const url = URL.createObjectURL(archivo)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la dirección se crea y se libera con el archivo
    setFoto(url)
    return () => URL.revokeObjectURL(url)
  }, [archivo])
  return (
    <div className={cn(CAJA, 'flex items-center gap-3 p-2.5 pr-3')}>
      <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-[13px] bg-[#fbeadd] text-[#984b25]">
        {foto ? <img src={foto} alt="El comprobante que elegiste" className="size-full object-cover" /> : <Icono nombre="Comprobante" tamano={24} />}
      </span>
      <p className="min-w-0 flex-1 text-[14px] leading-snug text-texto-suave">
        <b className="block text-[15.5px] text-texto">Tu comprobante</b>
        <span className="block truncate">{archivo.name}</span>
      </p>
      <button type="button" onClick={onCambiar} className="h-10 shrink-0 rounded-full px-3.5 text-[14px] font-bold text-texto shadow-[inset_0_0_0_1.5px_var(--borde)]">Cambiar</button>
    </div>
  )
}

function Paso({ n, titulo, ultimo = false, children }: { n: number; titulo: string; ultimo?: boolean; children: React.ReactNode }) {
  return (
    <li className="relative flex gap-3.5">
      {!ultimo && <span aria-hidden className="absolute top-9 -bottom-4 left-[15px] w-[2px] rounded-full bg-principal/25" />}
      <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full text-[15px] font-extrabold', n === 1 ? 'bg-principal text-principal-texto' : 'bg-[#f5e2d8] text-[#984b25]')}>{n}</span>
      <div className="min-w-0 flex-1 pt-[3px] text-[15px] leading-snug text-pretty text-texto-suave">
        <b className="block text-[16.5px] text-texto">{titulo}</b>
        {children}
      </div>
    </li>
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
        <b className={cn('block [overflow-wrap:anywhere] text-texto select-text', chico ? 'text-[14.5px] tracking-[-0.025em] max-sm:text-[12.5px]' : 'text-[15.5px]')}>{valor}</b>
      </p>
      {copiar && (
        <button type="button" onClick={() => void copia()} aria-label={`Copiar ${copiar}`} className={cn('h-10 w-[94px] shrink-0 rounded-full max-sm:w-[80px] text-[14px] font-bold transition-colors', copiado ? 'bg-listo text-listo-texto' : 'text-texto shadow-[inset_0_0_0_1.5px_var(--borde)]')}>
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
      )}
    </div>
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
