import * as db from '../wa-webhook/db.ts'
import * as meta from '../wa-webhook/meta.ts'
import * as store from './store.ts'
import { pdfSemana } from './pdf.ts'
import { armarResumen, ejecutarEnvioSemana, variablesSemana, type PeriodoSemana } from '../_shared/wa/semanal.ts'
import { archivoResumen, botonesResumen, leyendaResumen, semanaVacia, textoResumen } from '../_shared/wa/semanal-resumen.ts'
import { botonesSemana } from '../_shared/wa/semana-pedida.ts'
import { alertarEquipo } from '../wa-webhook/alertas.ts'
import { paraRevisar } from '../wa-webhook/consultas.ts'

// Con el nombre de la cuenta: quien atiende varios campos recibe uno de cada uno (varias cuentas, 14/11).
const archivo = (empresa: string, p: PeriodoSemana) => archivoResumen(empresa, p.desde, p.hasta)

/** Los datos de la semana con lo que hay para revisar hoy. Una semana pasada no lo lleva. Si eso falla, el resumen sale igual. */
async function datosCompletos(v: db.Vinculo, p: PeriodoSemana) {
  const [datos, revisar] = await Promise.all([db.datosSemana(v,p),
    p.modo === 'pasada' ? {} : paraRevisar(v, p.hoy ?? p.corte).catch((e) => { console.error('semanal: para revisar', e instanceof Error ? e.message : e); return {} })])
  return { ...datos, ...revisar }
}

export async function enviarSolicitado(v: db.Vinculo, p: PeriodoSemana) {
  const datos = await datosCompletos(v,p)
  const resumen = armarResumen(datos)
  const botones = botonesResumen(resumen, botonesSemana(p,v.empresa_id))
  if (p.modo === 'pasada' && semanaVacia(datos)) {
    const result = await meta.enviar(v.telefono,{ texto: `No hay nada anotado en ${datos.empresa} esa semana (${resumen.rango.toLowerCase()}).`, botones })
    await db.guardarSaliente({ ...result, telefono:v.telefono,vinculo:v })
    return
  }
  try {
    const bytes = await pdfSemana(datos)
    const leyenda = leyendaResumen(resumen)
    const filename = archivo(datos.empresa,p)
    const id = await meta.subirDocumento(bytes,filename)
    const result = await meta.enviarDocumentoConBotones(v.telefono,id,filename,leyenda,botones)
    await db.guardarSaliente({ ...result, telefono:v.telefono,vinculo:v })
  } catch (e) {
    // Si el PDF no sale, el resumen igual llega: en texto, con lo mismo. Y el equipo se entera.
    await alertarEquipo(`no salió el PDF del resumen semanal (${e instanceof Error ? e.message.slice(0, 160) : 'sin detalle'})`, v, 'resumen-pdf').catch(() => {})
    for (const parte of meta.prepararMensajes({ texto: textoResumen(resumen), botones })) {
      const result = await meta.enviar(v.telefono, parte)
      await db.guardarSaliente({ ...result, telefono:v.telefono,vinculo:v })
    }
  }
}

export async function enviarProgramado(v: db.Vinculo, p: PeriodoSemana, template: string) {
  let empresa = ''
  let filename = ''
  let mediaId = ''
  let lease = ''
  return await ejecutarEnvioSemana({
    reclamar: async () => { lease = await store.reclamar(v,p) ?? ''; return Boolean(lease) },
    preparar: async () => {
      const datos = await datosCompletos(v,p)
      empresa = datos.empresa
      filename = archivo(datos.empresa,p)
      const bytes = await pdfSemana(datos)
      mediaId = await meta.subirDocumento(bytes,filename)
    },
    listoParaEnviar: () => store.sigueActivo(v,p,lease),
    marcarEnviando: () => store.marcarEnviando(v,p,lease),
    enviar: async () => {
      const result = await meta.enviarDocumento(v.telefono,mediaId,filename,'',template,variablesSemana(empresa,p))
      await store.estado(v,p,lease,'enviado',result.wamid)
      // Un fallo técnico al registrar el mensaje no cambia el envío a reintentable.
      await db.guardarSaliente({ ...result, telefono:v.telefono,vinculo:v }).catch(() => console.error('semanal: registro técnico pendiente'))
      return result.wamid
    },
    guardarEnviado: wamid => store.estado(v,p,lease,'enviado',wamid),
    fallo: async fase => { await store.estado(v,p,lease,fase==='envio'?'incierto':'error_preparacion',null,fase==='envio'?'Resultado de entrega no confirmado; revisar Meta antes de repetir.':'Fallo al preparar el informe; reintento limitado.'); },
  })
}
