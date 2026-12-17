// El PDF del resumen semanal: arma el contenido con lo que la base sabe de la semana y lo dibuja para el celular.
// Dependencia sólo del servidor: PDF vectorial, sin servicio externo ni datos enviados a un modelo. Las fuentes (Geist, OFL)
// y el fondo de la tapa viajan con la función (static_files en config.toml).
import { armarResumen, type SemanaCampo } from '../_shared/wa/semanal.ts'
import { dibujarResumen, type Archivos } from './dibujo.ts'

let archivos: Promise<Archivos> | null = null
const leer = (n: string) => Deno.readFile(new URL(`./assets/${n}`, import.meta.url))
const cargar = () => (archivos ??= (async () => ({
  regular: await leer('Geist-Regular.ttf'), medio: await leer('Geist-Medium.ttf'), semi: await leer('Geist-SemiBold.ttf'),
  negrita: await leer('Geist-Bold.ttf'), aurora: await leer('aurora.jpg'),
}))().catch((e) => { archivos = null; throw e }))

export async function pdfSemana(datos: SemanaCampo): Promise<Uint8Array> {
  return await dibujarResumen(armarResumen(datos), await cargar())
}
