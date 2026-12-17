// El PDF del resumen semanal: arma el contenido con lo que la base sabe de la semana y lo dibuja para el celular.
// Dependencia sólo del servidor: PDF vectorial, sin servicio externo ni datos enviados a un modelo. Las fuentes (Geist, OFL)
// y el fondo de la tapa van dentro del código (recursos.ts).
import { armarResumen, type SemanaCampo } from '../_shared/wa/semanal.ts'
import { dibujarResumen, type Archivos } from './dibujo.ts'
import * as R from './recursos.ts'

const archivos = (): Archivos => ({ regular: R.regular(), medio: R.medio(), semi: R.semi(), negrita: R.negrita(), aurora: R.aurora() })

export async function pdfSemana(datos: SemanaCampo): Promise<Uint8Array> {
  return await dibujarResumen(armarResumen(datos), archivos())
}
