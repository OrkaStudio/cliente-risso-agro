/**
 * Cómo abre y qué ofrece abajo el panel de un movimiento (auditoría del 7/12, PLA-06 y PLA-07).
 */

/**
 * Cada vez que el panel se abre es una apertura nueva (PLA-07). El panel queda montado
 * mientras sale, así que la apertura no se puede deducir sólo del movimiento: después de
 * corregir uno, volver a abrirlo arrancaba en «Corregir» hasta recargar la página.
 * Con esto, abrir (de cerrado a abierto, o de un movimiento a otro) suma una vuelta y el
 * panel arranca de cero; cerrarlo o que se refresque el mismo movimiento no cambia nada.
 */
export type Apertura = { abierto: string | null; vez: number }

export function apertura(antes: Apertura, ahora: string | null): Apertura {
  if (ahora === antes.abierto) return antes
  return { abierto: ahora, vez: ahora ? antes.vez + 1 : antes.vez }
}

/**
 * Lo que va abajo del panel (PLA-06: anular tiene que estar a la vista, también al corregir):
 * · `nada`: no carga la plata, o el movimiento ya está anulado;
 * · `confirmar`: tocó «Anular» (en el detalle o en «Corregir») y falta el «Sí»;
 * · `guardar`: corrigiendo, con «Guardar» y «Anular» abajo;
 * · `acciones`: el detalle, con «Está bien» (si es nuevo), «Corregir» y «Anular».
 */
export type Pie = 'nada' | 'confirmar' | 'guardar' | 'acciones'

export function pieDelPanel({ carga, anulado, editando, seguro }: { carga: boolean; anulado: boolean; editando: boolean; seguro: boolean }): Pie {
  if (!carga || anulado) return 'nada'
  if (seguro) return 'confirmar'
  return editando ? 'guardar' : 'acciones'
}

/** Si ese pie ofrece «Anular» a la vista (PLA-06). */
export function ofreceAnular(pie: Pie): boolean {
  return pie === 'guardar' || pie === 'acciones'
}
