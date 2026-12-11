/**
 * Reintenta un `import()` dinámico antes de darlo por perdido (CAM-07).
 *
 * El editor del mapa llega en un pedazo aparte del bundle (y ese pedazo trae
 * Geoman). Con señal floja en el campo, ese pedido puede cortarse una vez y
 * `React.lazy` guarda el fallo para siempre: el mapa queda en «No se pudo
 * cargar» hasta recargar la página. Acá se vuelve a pedir un par de veces,
 * con una pausa corta, antes de rendirse.
 */
export async function importarConReintento<T>(importar: () => Promise<T>, esperasMs: readonly number[] = [500, 1500]): Promise<T> {
  for (let intento = 0; ; intento++) {
    try {
      return await importar()
    } catch (error) {
      const espera = esperasMs[intento]
      if (espera === undefined) throw error
      await new Promise((listo) => setTimeout(listo, espera))
    }
  }
}

/**
 * ¿El error es de bajar un pedazo del bundle? Pasa con la red cortada o cuando
 * se publicó una versión nueva y el pedazo viejo ya no existe: en ese caso
 * reintentar no alcanza y hay que recargar la página.
 */
export function esErrorDeCarga(error: unknown): boolean {
  const texto = error instanceof Error ? `${error.name} ${error.message}` : String(error)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading chunk|Unable to preload CSS/i.test(texto)
}
