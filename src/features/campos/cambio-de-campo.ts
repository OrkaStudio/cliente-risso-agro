import { toast } from 'sonner'
import { elegirCampo } from '@/features/campos/campo-elegido'

type Campo = { id: string; nombre: string }

/**
 * Qué decir cuando un link («Ver el potrero», «Ver la plata de Toimil») tiene
 * que cambiar el campo de la barra para mostrar lo que se pidió (auditoría del
 * 7/12, TRA-01). null si no cambia nada: ya era ése o hay un solo campo.
 * Separado del aviso para probarlo sin pantalla.
 */
export function textoCambioDeCampo(a: { nuevo: Campo; anterior: Campo | null; cuantos: number }): { titulo: string; detalle: string; volver: string } | null {
  if (a.cuantos <= 1 || a.anterior?.id === a.nuevo.id) return null
  return {
    titulo: `Ahora ves ${a.nuevo.nombre}`,
    detalle: `Estabas viendo ${a.anterior ? a.anterior.nombre : 'todos tus campos'}. Se cambió en la barra para mostrarte esto.`,
    volver: a.anterior ? `Volver a ${a.anterior.nombre}` : 'Volver a todos',
  }
}

/**
 * Elige el campo en la barra (sigue siendo el filtro de toda la app, Lau 29/10)
 * y, si cambió, lo dice con un aviso que deja volver al que estaba: el campo ya
 * no cambia en silencio (TRA-01).
 */
export function elegirCampoAvisando(nuevo: Campo, anterior: Campo | null, cuantos: number) {
  const texto = textoCambioDeCampo({ nuevo, anterior, cuantos })
  elegirCampo(nuevo.id)
  if (!texto) return
  toast.info(texto.titulo, {
    id: 'cambio-de-campo',
    description: texto.detalle,
    duration: 8000,
    action: { label: texto.volver, onClick: () => elegirCampo(anterior?.id ?? null) },
  })
}
