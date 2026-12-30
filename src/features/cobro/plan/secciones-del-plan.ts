import type { NombreIcono } from '@/components/tropero/icono'

/** Lo que da el plan, dicho igual al que paga y al que está en pausa. WhatsApp va aparte: lleva su logo. */
export const SECCIONES_DEL_PLAN: { icono: NombreIcono; titulo: string; que: string }[] = [
  { icono: 'Hacienda', titulo: 'Hacienda', que: 'Cuántos hay y dónde' },
  { icono: 'Campos', titulo: 'Campos', que: 'Tus potreros en el mapa' },
  { icono: 'Plata', titulo: 'Plata', que: 'Lo que entra y lo que sale' },
  { icono: 'Agenda', titulo: 'Agenda', que: 'Lo que vence y las tareas' },
]
