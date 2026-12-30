/**
 * Corre el contenido hasta dejar `el` a `margen` píxeles de arriba. Mueve sólo lo que ya se
 * desplaza: `scrollIntoView` corría también el marco de la app, con el menú y el encabezado.
 */
export function mostrar(el: HTMLElement, margen: number) {
  let caja = el.parentElement
  while (caja && !(/auto|scroll/.test(getComputedStyle(caja).overflowY) && caja.scrollHeight > caja.clientHeight)) caja = caja.parentElement
  if (!caja) return
  const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  caja.scrollBy({ top: el.getBoundingClientRect().top - caja.getBoundingClientRect().top - margen, behavior: suave ? 'smooth' : 'auto' })
}
