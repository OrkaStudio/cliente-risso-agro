export type PasoUrl = { tipo: 'adoptar'; id: string } | { tipo: 'escribir'; id: string | null } | null

/**
 * Qué hacer entre la dirección y el campo elegido (TRA-02). Lo decide una
 * función sola para probarla sin navegador.
 * - `enUrl`: el `?campo=` de la dirección.
 * - `escrito`: lo último que la barra puso en la dirección.
 * - `guardado`: lo elegido en memoria (null si todos).
 * - `quiero`: lo que tiene que decir la dirección (null si todos, con un solo
 *   campo o si el elegido no es de esta cuenta).
 * - `cargados`: ya llegaron los campos.
 */
export function pasoUrl(a: { enUrl: string | null; escrito: string | null; guardado: string | null; quiero: string | null; cargados: boolean }): PasoUrl {
  // Recargar, un link o «atrás» trajo un campo que no puso la barra: manda ése.
  if (a.enUrl && a.enUrl !== a.escrito && a.enUrl !== a.guardado) return { tipo: 'adoptar', id: a.enUrl }
  // Sin los campos todavía no se sabe si el de la dirección existe: no se la toca.
  if (!a.cargados) return null
  return a.enUrl === a.quiero ? null : { tipo: 'escribir', id: a.quiero }
}
