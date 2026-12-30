import { useSearchParams } from 'react-router-dom'
import { AlquilerDialog } from '@/features/analitica/alquiler-dialog'
import { usePermiso } from '@/features/empresa/use-permiso'

/**
 * El formulario del alquiler abierto desde afuera: el botón «Cargar el alquiler» que manda el bot (ronda 9, E9).
 * `?alquiler=cargar`, o el id del campo para que venga marcado. En la compu abre en Plata; en el celular, en su Plata.
 */
export function AlquilerPorEnlace({ empresaId }: { empresaId: string }) {
  const [params, setParams] = useSearchParams()
  const { carga } = usePermiso('plata')
  const pedido = params.get('alquiler')
  if (!carga || !empresaId) return null
  const cerrar = () =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      n.delete('alquiler')
      return n
    }, { replace: true })
  return <AlquilerDialog empresaId={empresaId} campoId={pedido && pedido !== 'cargar' ? pedido : undefined} open={!!pedido} onOpenChange={(v) => !v && cerrar()} />
}
