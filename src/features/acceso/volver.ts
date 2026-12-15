// TRA-04 (auditoría 7/12): quien abre un link de adentro (/agenda, /hacienda/…)
// sin sesión pasa por entrar y vuelve a ese link, no al Inicio. El link viaja en
// la dirección de entrar como `?volver=`; acá se decide si es seguro seguirlo.

/** Pantallas de acceso: volver a ellas después de entrar no tiene sentido. */
const DE_ACCESO = ['/login', '/registro', '/invitacion', '/cambie-de-numero', '/recuperar', '/restablecer']

/** Una base inventada sólo para que `URL` resuelva la ruta; nunca se navega a ella. */
const BASE = 'https://troppero.invalid'

/**
 * La ruta interna a la que se puede volver, o null. Sólo acepta rutas de esta
 * misma app («/agenda?filtro=cheque»): nada de otro dominio («//otro.com»,
 * «https://…», «/\otro.com»), ni las pantallas de entrar, ni el Inicio (que ya
 * es a donde se va igual).
 */
export function destinoSeguro(valor: string | null | undefined): string | null {
  if (!valor || valor.length > 512) return null
  // Tiene que ser una ruta: «/algo», nunca «//algo» ni «/\algo» (el navegador
  // los toma como otro dominio), ni barras invertidas o caracteres de control.
  if (!valor.startsWith('/') || valor.startsWith('//')) return null
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(valor)) return null
  let url: URL
  try {
    url = new URL(valor, BASE)
  } catch {
    return null
  }
  if (url.origin !== BASE) return null
  const ruta = url.pathname
  if (ruta === '/') return null
  if (DE_ACCESO.some((p) => ruta === p || ruta.startsWith(`${p}/`))) return null
  return `${ruta}${url.search}${url.hash}`
}

/** Lee `?volver=` de la dirección (de entrar o del código) y lo filtra. */
export function volverDe(search: string): string | null {
  return destinoSeguro(new URLSearchParams(search).get('volver'))
}

/** `ruta` con el `?volver=` puesto, si hay a dónde volver. */
export function conVolver(ruta: string, volver: string | null): string {
  return volver ? `${ruta}?${new URLSearchParams({ volver }).toString()}` : ruta
}
