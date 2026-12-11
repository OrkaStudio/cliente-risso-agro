import { useQuery } from '@tanstack/react-query'
import * as api from '@/features/campos/api'
import type { Database } from '@/lib/supabase/types'

type EstadoCiclo = Database['public']['Enums']['estado_ciclo_potrero']
type TipoCampo = Database['public']['Enums']['tipo_campo']

/** Uso visual del potrero (3 estados) derivado del ciclo real (7 estados). */
export type Uso = 'ganadero' | 'agricola' | 'vacio'
export function usoDeEstado(e: EstadoCiclo): Uso {
  if (e === 'ganadero') return 'ganadero'
  if (e === 'siembra' || e === 'cultivo' || e === 'cosecha') return 'agricola'
  return 'vacio' // descanso, preparacion, rastrojo
}

/**
 * Lo que se muestra de un potrero (TASK-077, 03/12): con animales adentro nunca «Descansa», aunque su estado diga
 * descanso. El mapa ya mostraba las cabezas; la tarjeta usaba sólo el estado y decía «Descansa» con hacienda.
 * Y al revés (CAM-02, auditoría del 07/12): un potrero «ganadero» del que salieron todos los animales descansa, no
 * figura «Con hacienda» con 0 cabezas. Eso sólo cuando las cabezas son ciertas (`cabezasCiertas`): quien no ve
 * Hacienda las recibe en 0 por la base, y una cuenta que todavía no cargó animales tiene todo en 0.
 * El editor sigue usando `usoDeEstado` (el estado real).
 */
export function usoVisible(p: { estadoCiclo: EstadoCiclo; cabezas?: number | null }, cabezasCiertas = false): Uso {
  const u = usoDeEstado(p.estadoCiclo)
  const cabezas = p.cabezas ?? 0
  if (u === 'vacio' && cabezas > 0) return 'ganadero'
  if (u === 'ganadero' && cabezasCiertas && p.cabezas != null && cabezas === 0) return 'vacio'
  return u
}

/**
 * Mapea el uso elegido en el editor (3 estados) a un estado_ciclo real. Si el
 * uso no cambió respecto del estado actual, se preserva el estado fino (no pisa
 * un "siembra"/"cosecha" por haber tocado "Agrícola"). Solo al cambiar de uso
 * se aterriza en el estado canónico de ese uso.
 */
export function usoToEstadoCiclo(uso: Uso, actual: EstadoCiclo): EstadoCiclo {
  if (usoDeEstado(actual) === uso) return actual
  if (uso === 'ganadero') return 'ganadero'
  if (uso === 'agricola') return 'cultivo'
  return 'descanso'
}

/**
 * Color de identidad por campo. El índice viene de `campo.color_idx` (guardado
 * en la DB por orden de creación, estable: agregar un campo no recorre los
 * demás). La LETRA también sale del índice (A, B, C…) — coincide con la letra
 * de sus potreros (campo A → potreros 1A, 2A). Todo el sistema queda coherente:
 * campo A = amarillo = potreros 1A/2A.
 */
export type CampoColor = { hex: string; nombre: string; letra: string }
// SIN verde ni marrón (ni sus variantes oliva/teja): se confunden con el pasto
// y la tierra en el campo, y el verde ya es el color de "hecho" en el croquis.
// idx 0 (Amarillo) y 1 (Azul) se conservan para no mover Don Gilberto/La Porteña.
// Paleta VIBRANTE y variada — sin verde (pasto) ni marrón (tierra). 5 cálidos
// + 5 fríos bien repartidos por todo el círculo (oro, naranja, coral, rojo,
// fucsia / azul, turquesa, índigo, púrpura, celeste) para que NO sea todo
// rojo-azul-violeta. Ordenados cálido/frío alternado: campos consecutivos
// contrastan al máximo. Los de familia parecida se separan por brillo (azul
// medio vs celeste claro vs turquesa; índigo oscuro vs púrpura).
const PALETA: { hex: string; nombre: string }[] = [
  { hex: '#f5b301', nombre: 'Oro' },
  { hex: '#2e7df7', nombre: 'Azul' },
  { hex: '#fb6107', nombre: 'Naranja' },
  { hex: '#08bdba', nombre: 'Turquesa' },
  { hex: '#f72585', nombre: 'Fucsia' },
  { hex: '#4f46e5', nombre: 'Índigo' },
  { hex: '#e5383b', nombre: 'Rojo' },
  { hex: '#9333ea', nombre: 'Púrpura' },
  { hex: '#ff8c42', nombre: 'Coral' },
  { hex: '#38bdf8', nombre: 'Celeste' },
]
/** Letra del campo por su índice: 0→A, 1→B, … Z, AA, AB… Igual que la base (`letra_de_campo`). */
export function letraDeIndice(i: number): string {
  let n = i
  let s = ''
  do {
    s = String.fromCharCode(65 + (n % 26)) + s
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return s
}
export function colorDeCampo(colorIdx: number): CampoColor {
  const i = colorIdx < 0 ? 0 : colorIdx
  const c = PALETA[i % PALETA.length]
  return { hex: c.hex, nombre: c.nombre, letra: letraDeIndice(i) }
}

/**
 * Vista de un campo para los componentes del mapa (lo que antes daba el mock):
 * identidad real (UUID) + color derivado. Reemplaza al tipo `Campo` del mock.
 */
export type CampoVM = {
  id: string
  nombre: string
  tipo: TipoCampo
  hectareas: number | null
  color: CampoColor
  /** Centro del campo (localidad o centroide) — donde arranca el mapa sin contorno. */
  centro: { lat: number; lon: number } | null
}

export const useCampoMapa = (campoId: string) =>
  useQuery({
    queryKey: ['campo-mapa', campoId],
    queryFn: () => api.getCampoMapa(campoId),
    enabled: !!campoId,
  })

/** Construye el CampoVM (identidad real + color) para los componentes del mapa. */
export function vmDe(c: api.CampoConPotreros): CampoVM {
  return {
    id: c.id,
    nombre: c.nombre,
    tipo: c.tipo,
    hectareas: c.hectareas,
    color: colorDeCampo(c.color_idx),
    centro: c.ubicacion.lat != null && c.ubicacion.lon != null ? { lat: c.ubicacion.lat, lon: c.ubicacion.lon } : null,
  }
}
