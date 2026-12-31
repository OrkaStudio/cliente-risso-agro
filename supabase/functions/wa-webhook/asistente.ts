import {mensajeSoporte,pideSoporte,TEXTOS_SOPORTE} from '../_shared/wa/soporte.ts'
import { ejecutarAsistente,FalloAsistente,type PasoAsistente,type PedidoModelo,type RespuestaModelo } from '../_shared/wa/asistente.ts'
import { empresaEnPiloto,leerServicio } from '../_shared/wa/servicios.ts'
import { pistaTranscripcion } from '../_shared/wa/interpretar.ts'
import { cargaSeccion,nivelDe,veSeccion,type Niveles,type Seccion } from '../_shared/wa/permisos.ts'
import { hectareasDe,type MapaCampo } from '../_shared/wa/mapa.ts'
import type { Borrador,Contexto,Mensaje } from '../_shared/wa/tipos.ts'
import type { Vinculo } from './db.ts'
import * as db from './db.ts'
import * as meta from './meta.ts'
import * as store from './asistente-store.ts'
import { herramientasAsistente } from './asistente-herramientas.ts'
import { recibirOriginal,abrirOriginal,leerOriginal } from './asistente-archivos.ts'
import { aplicarReversas,ejecutarPropuesta } from './asistente-operaciones.ts'
import * as avisos from './avisos.ts'
import { imagenMapa } from './mapa-imagen.ts'
import { transcribir } from './llm.ts'
import { enLaCuenta } from '../_shared/wa/cuentas.ts'
import { canalOriginal } from './asistente-medios.ts'
import { marcar } from './reloj.ts'
import { alertarEquipo } from './alertas.ts'
import { esAgradecimiento,esConfirmacionDeGuardar,esPedidoDeAyuda,esPedidoDePendientes,esPedidoDeResumen,esSaludo,formatoWhatsApp,opcionesComoBotones,OPCIONES_INICIO,PREGUNTA_CARGAR,respuestaAyuda,respuestaSaludo,sinSegun } from '../_shared/wa/respuesta-whatsapp.ts'
import { elegirMapa } from './resumen-campo.ts'
import { botonDudoso,botonesCosto,esperaDe,esTareaDePagar,leerPasoCosto,pasoEscrito,PEDIDO_COSTO,pedidoFalta,PREGUNTA_COSTO,preguntaIgual,type DatoCosto,type EsperaCosto,type PasoCosto,type TareaCosto } from '../_shared/wa/costo-tarea.ts'
import { atenderBotonConsulta,botonConsulta,botonEscribe,contestarConsulta,pagoPreguntado,resumenDeHoy,type TareaPedida } from './consultas.ts'
import { leerConsulta } from '../_shared/wa/consulta-pedida.ts'
import { soloMonto } from '../_shared/wa/consulta-plata.ts'
import { armarRespuesta,controlDiseno } from '../_shared/wa/diseno-respuesta.ts'
import { fechasParaElegir } from '../_shared/wa/fechas-elegir.ts'
import { esFecha,lineaPendiente,norm } from '../_shared/wa/texto.ts'
import type { Boton } from '../_shared/wa/tipos.ts'
import { partesTarea } from '../_shared/wa/tareas.ts'
import { fechaLarga,leerBotonTarea } from '../_shared/wa/avisos-diarios.ts'
import { atenderVencimiento,elegirDiaTarea,pasarTarea,posponerTarea,tareasDelGrupo,verTarea } from './vencimientos.ts'

// El modelo se puede cambiar por variable para compararlo en el banco de pruebas (plan del 01/12, fase 5); si no está, Haiku.
export const MODELO_ASISTENTE=Deno.env.get('WA_ASISTENTE_MODELO')||'claude-haiku-5-5'
// El croquis se dibuja en milisegundos; el tope evita mandar una pila de imágenes, ya no la CPU (TASK-077).
export const MAPAS_POR_TURNO=6
export const asistenteHabilitado=(empresa:string)=>empresaEnPiloto(Deno.env.get('WA_ASISTENTE_EMPRESAS'),empresa)
export type EntradaAsistente={
  id:string;from:string;type:string;text?:{body:string}
  interactive?:{button_reply?:{id:string;title:string};list_reply?:{id:string;title:string}}
  button?:{payload:string;text:string};audio?:{id:string};image?:{id:string;caption?:string;mime_type?:string}
  document?:{id:string;filename?:string;caption?:string;mime_type?:string}
  video?:{id:string;caption?:string};sticker?:{id:string}
  location?:{latitude:number;longitude:number;name?:string;address?:string}
  /** El mensaje que la persona citó al responder (WhatsApp manda su wamid). */
  context?:{id?:string}
}
const boton=(m:EntradaAsistente)=>m.interactive?.button_reply?.id??m.interactive?.list_reply?.id??m.button?.payload
export const botonAsistente=(m:EntradaAsistente)=>/^(?:waas|wamapa|waop|wapend|waub|waok|waco|watarea|wavence|wac)\|/.test(boton(m)??'')
const idValido=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)

type RespuestaGuardada={mensaje:Mensaje;mapas?:{campoId:string;potreroId?:string}[];archivos?:string[];secciones:Seccion[]}
type Propuesta=store.PropuestaAsistente

// ── Tarjetas de carga (ronda 3: D2, D3, E2, E3, E4) ─────────────────────────────────────────────────────────────
// Lau: «no se termina de entender lo que propone hacer», «repite lo mismo… está todo muy junto». La carga la muestra
// el servidor, siempre igual: qué (con un ícono), dónde y cuándo, una vez cada cosa, y los botones.
const ICONOS:[RegExp,string][]=[[/^Tarea hecha/,'✅'],[/^Tarea/,'📌'],[/^lluvia/i,'🌧️'],[/^\$|^Sin precio|\bgasto|\bfactura/i,'💵'],[/agua|aguada|bebedero|tanque/i,'💧'],
  [/el[eé]ctric|alambr|boyero/i,'⚡'],[/molino|ruido|roto|rota|tranquera/i,'🔧'],[/vacun/i,'💉'],[/muri|muert|baja|alta de|movimiento|vaca|ternero|novillo|toro/i,'🐄'],[/pasto|verdeo|pastura/i,'🌾']]
const icono=(que:string)=>ICONOS.find(([r])=>r.test(que))?.[1]??'📝'
const FECHA=/^\d\d\/\d\d$/
/** «Lluvia de 18 mm · La Porteña · 30/11» → partes. Las propuestas de antes de la ronda 3 quedan enteras en «qué». */
function partes(p:Propuesta){const t=partesTarea(p.resumen);if(t)return t;const [que,...resto]=p.resumen.split(' · ');return {que,donde:resto.find(x=>!FECHA.test(x))??'',cuando:resto.find(x=>FECHA.test(x))??''}}
const marca=(p:Propuesta)=>`${p.id.slice(0,8)}.${p.revision.slice(0,8)}`
const grupo=(accion:'si'|'no'|'ver'|'luego'|'deshacer',ps:Propuesta[])=>`waas|todas|${accion}|${ps.map(marca).join(',')}`
const SECCION:Record<Seccion,string>={hacienda:'Hacienda',campos:'Campos',plata:'Plata'}
/** Lo común a todas (el campo, el día) va arriba y no se repite en cada renglón. */
function renglones(ps:Propuesta[]){
  const ps2=ps.map(partes),cuando=new Set(ps2.map(x=>x.cuando)),campos=new Set(ps2.map(x=>x.donde.split(' de ').at(-1)))
  const comun=[campos.size===1?[...campos][0]:'',cuando.size===1?[...cuando][0]:''].filter(Boolean).join(' · ')
  const lineas=ps2.map((x,i)=>{
    const donde=campos.size===1&&x.donde.includes(' de ')?x.donde.split(' de ')[0]:campos.size===1?'':x.donde
    return `${i+1}. ${icono(x.que)} ${x.que}${donde?` · ${donde}`:''}${cuando.size===1?'':x.cuando?` · ${x.cuando}`:''}`})
  return {comun,lineas}
}
const FALTA:Record<string,string>={datos_costo:'completar los datos',monto_dudoso:'confirmar el monto',potrero:'el potrero',campo:'el campo',milimetros:'los milímetros',monto:'el monto',categoria_del_gasto:'en qué se gastó',
  si_se_pago_y_quien_pago:'si se pagó',vencimiento:'cuándo hay que pagarlo',vacuna:'la vacuna',categoria_animal:'la categoría',cantidad:'cuántos son',
  responsable:'para quién es',para_cuando:'para cuándo es'}
/** «⚠️ Vaca caída · falta el potrero» (ronda 4, F2/H1/H2: la frase larga del modelo entre comillas, pegada al final de cada mensaje). */
function lineaIncompleta(p:Propuesta){
  const que=partes(p).que.split(/\s*[,(]|\s+en el potrero/)[0].trim()
  const f=((p.datos as {faltantes?:string[]}).faltantes??[]).map(x=>FALTA[x]??x.replace(/_/g,' '))
  return `⚠️ ${que}${f.length?` · falta ${f.length>1?f.slice(0,-1).join(', ')+' y '+f.at(-1):f[0]}`:''}${p.creada&&Date.now()-Date.parse(p.creada)>3600_000?` · desde el ${desde(p.creada)}`:''}`
}
/** «01/12 13:37», en hora argentina (ronda 5, A5: «ni siquiera desde cuándo quedó pendiente»). */
const desde=(iso:string)=>{const d=new Date(Date.parse(iso)-3*3600_000).toISOString();return `${d.slice(8,10)}/${d.slice(5,7)} ${d.slice(11,16)}`}
/** La tarjeta de lo que queda para guardar. `despues`: también se puede dejar para más tarde (hay algo nuevo esperando). */
/** «Esto va a pasar»: cada consecuencia del plan en una línea, antes de guardar (plan del 03/12). */
const pasa=(ps:Propuesta[])=>{const e=[...new Set(ps.flatMap(p=>((p.datos as {efectos?:string[]}).efectos??[])))];return e.length?`\n\n*Esto va a pasar:*\n${e.map(x=>`• ${x}`).join('\n')}`:''}
type Sumable={categoria:string;cantidad:number;vistos?:number;figuran?:number;potreroId:string;potrero:string;campo?:string|null;descansa?:boolean;nota?:string|null}
/**
 * B1 (ronda 6): vio un animal de una categoría que no hay en ese potrero. Lau: «si el productor confirma, el bot debe
 * agregar ese animal al potrero, sacar el potrero de descanso y anotar lo que corresponda en la ficha». Se muestra el
 * plan y un solo toque lo hace todo; «Sólo anotar» deja la observación como estaba.
 */
function tarjetaSumable(p:Propuesta):Mensaje{
  const s=(p.datos as {sumable:Sumable}).sumable,x=partes(p),cat=s.cantidad===1?s.categoria:plurales(s.categoria)
  const lugar=`el ${s.potrero}${s.campo?` de ${s.campo}`:''}`,uno=s.cantidad===1
  const pasa=[`Alta de ${s.cantidad} ${cat} en el ${s.potrero}`,...(s.descansa?[`El ${s.potrero} sale de descanso: pasa a tener hacienda`]:[]),...(s.nota?[`En ${uno?'su ficha':'sus fichas'}: «${s.nota}»`]:[])]
  // Ronda 7: también cuando vio más de los que figuran («vi 2 vaquillonas» y hay 1): se suma la diferencia.
  const titulo=s.figuran?`⚠️ En ${lugar} ${s.figuran===1?'figura':'figuran'} *${s.figuran} ${s.figuran===1?s.categoria:plurales(s.categoria)}* y viste ${s.vistos}. ¿Sumo ${uno?'la que falta':`las ${s.cantidad} que faltan`}?`
    :`⚠️ En ${lugar} no figuran ${plurales(s.categoria)} en Hacienda. ¿${uno?'La sumo':'Los sumo'}?`
  return {texto:`${titulo}\n\n${cita(`${icono(x.que)} *${x.que}*`,[x.donde,x.cuando].filter(Boolean).join(' · '))}`
    +`\n\n*Si ${uno?'la':'los'} sumás, va a pasar:*\n${pasa.map(l=>`• ${l}`).join('\n')}`,
    botones:[{id:`waas|sumar|${p.id}|${p.revision}`,titulo:'Sumar y guardar'},{id:`waas|si|${p.id}|${p.revision}`,titulo:'Sólo anotar'},
      {id:`waop|Era otro potrero, no el ${s.potrero}`.slice(0,200),titulo:'Era otro potrero'}]}
}
type Choque={tipo:'faltan'|'no_hay';motivo:string;aviso?:boolean;categoria:string;dichos:number;hay:number;potrero:{id:string;nombre:string;campo:string|null};
  otros:{id:string;potrero:string;campo:string;cabezas:number}[]}
type Repetido={cuando:string;quien:string|null;que:string;lugar:string|null}
const FEMENINAS=new Set(['vaca','vaquillona','ternera','oveja','cordera','yegua','potranca'])
/** «el 10B (2) y el 3D de Los Pampas (1)»: dónde hay de esa categoría, con el campo sólo si es otro. */
const dondeHayTexto=(c:Choque)=>{const xs=c.otros.slice(0,4).map(o=>`el ${o.potrero}${o.campo!==c.potrero.campo?` de ${o.campo}`:''} (${o.cabezas})`)
  return xs.length>1?xs.slice(0,-1).join(', ')+' y '+xs.at(-1):xs[0]??''}
/**
 * Ronda 7 (A7, A8): lo que cuenta no cuadra con Hacienda. Lau: «debemos cuidar que el usuario no se esté equivocando de
 * potrero» y «no hay ninguna intención de ayudar al productor». El servidor dice qué hay, dónde hay de esa categoría y
 * deja las salidas posibles a un toque. Vale para cualquier potrero, categoría y cantidad.
 */
function tarjetaChoque(p:Propuesta):Mensaje{
  const c=(p.datos as {choque:Choque}).choque,x=partes(p)
  const lugar=`el ${c.potrero.nombre}${c.potrero.campo?` de ${c.potrero.campo}`:''}`,las=FEMENINAS.has(c.categoria)?'las':'los'
  const cat=(n:number)=>n===1?c.categoria:plurales(c.categoria)
  const titulo=c.tipo==='no_hay'?`⚠️ En ${lugar} no hay ${plurales(c.categoria)} cargad${las==='las'?'as':'os'}. ¿Fue ahí?`
    :`⚠️ En ${lugar} hay *${c.hay} ${cat(c.hay)}*, no ${c.dichos}.`
  const donde=c.otros.length?`\n\n📍 Hay ${plurales(c.categoria)} en ${dondeHayTexto(c)}.`:''
  const otro={id:c.otros.length?`waas|otrop|${p.id}|${p.revision}`:`waop|Fue en otro potrero, no en el ${c.potrero.nombre}`,titulo:'Era otro potrero'}
  const anotar={id:`waas|anotar|${p.id}|${p.revision}`,titulo:c.aviso?'Sí, anotar el aviso':'Sólo anotar'}
  const botones=c.tipo==='no_hay'
    ?(c.aviso?[anotar,otro,{id:`waas|no|${p.id}|${p.revision}`,titulo:'Descartar'}]:[otro,anotar,{id:`waas|no|${p.id}|${p.revision}`,titulo:'Descartar'}])
    :[{id:`waas|ajustar|${p.id}|${p.revision}`,titulo:[...(c.motivo==='venta'?`Vender ${las} ${c.hay}`:`Fueron ${c.hay}`)].slice(0,20).join('')},otro,anotar]
  const pregunta=c.tipo==='no_hay'?'':`\n\n¿Cómo sigo?`
  return {texto:`${titulo}${donde}\n\n${cita(`${icono(x.que)} *${x.que}*`,[x.donde,x.cuando].filter(Boolean).join(' · '))}${pregunta}`,botones}
}
/** Ronda 7 (B1, B2): lo mismo ya está anotado. Se pregunta antes de guardarlo dos veces. */
function tarjetaRepetido(p:Propuesta):Mensaje{
  const r=(p.datos as {repetido:Repetido}).repetido,x=partes(p)
  const quien=r.quien==='vos'?'Ya anotaste':r.quien?'Alguien del equipo ya anotó':'Ya está anotado'
  return {texto:`🔁 *¿Es lo mismo?*\n${quien} ${r.cuando}${r.lugar?` en ${/^\d/.test(r.lugar)?'el ':''}${r.lugar}`:''}: ${r.que}.\n\n${cita(`${icono(x.que)} *${x.que}*`,[x.donde,x.cuando].filter(Boolean).join(' · '))}\n\n¿Es lo mismo o pasó de nuevo?`,
    botones:[{id:`waas|igual|${p.id}|${p.revision}`,titulo:'Es lo mismo'},{id:`waas|si|${p.id}|${p.revision}`,titulo:'Es nuevo, guardar'}]}
}
/** Lo que hay que resolver antes de guardar: un choque con Hacienda, un animal que no figura o algo repetido. */
const esPrioridad=(p:Propuesta)=>{const d=p.datos as {choque?:unknown;sumable?:unknown;repetido?:unknown};return p.estado==='propuesta'&&!!(d.choque||d.sumable||d.repetido)}
function tarjetaPrioridad(p:Propuesta):Mensaje{
  const d=p.datos as {choque?:unknown;sumable?:unknown}
  return d.choque?tarjetaChoque(p):d.sumable?tarjetaSumable(p):tarjetaRepetido(p)
}
const PREGUNTAS:Record<string,string>={campo:'📍 *¿De qué campo es?*',vencimiento:'📅 *¿Para cuándo hay que pagarlo?*',fecha_de_cobro:'📅 *¿Para cuándo se cobra?*',
  si_se_pago_y_quien_pago:'💵 *¿Ya está pagado?*',si_se_cobro:'💵 *¿Ya lo cobraste?*',categoria_del_gasto:'🏷️ *¿En qué se gastó?*',categoria_del_ingreso:'🏷️ *¿De qué es esa plata?*',
  monto:'💵 *¿Cuánto fue?* Escribime el monto.',monto_dudoso:'💵 *¿Cuánto salió?*',milimetros:'🌧️ *¿Cuántos milímetros?*',cantidad:'🐄 *¿Cuántos son?*',categoria_animal:'🐄 *¿Qué animales son?* (vacas, terneros…)',
  motivo:'🐄 *¿Se murieron o se vendieron?*',vacuna:'💉 *¿Qué vacuna?*',responsable:'👤 *¿Para quién es?*',para_cuando:'📅 *¿Para cuándo es?*'}
const BOTON_LISTA:Record<string,string>={campo:'Elegir campo',vencimiento:'Elegir fecha',fecha_de_cobro:'Elegir fecha',categoria_del_gasto:'Elegir',categoria_del_ingreso:'Elegir',
  responsable:'Elegir',para_cuando:'Elegir fecha'}
const ORDEN_FALTA=['monto_dudoso','datos_costo','potrero','campo','responsable','para_cuando','motivo','categoria_animal','cantidad','monto','milimetros','si_se_pago_y_quien_pago','si_se_cobro','categoria_del_gasto','categoria_del_ingreso','vencimiento','fecha_de_cobro','vacuna']
/** «$ 45.000 pagado por vos, categoría por indicar» → «$ 45.000 pagado por vos»: lo que falta se pregunta abajo. */
const sinLoQueFalta=(que:string)=>que.replace(/,?\s*(categor[ií]a por indicar|sin decir si se (pag[oó]|cobr[oó])|destino por indicar)/gi,'').replace(/\$ \?/,'$ …').replace(/\s+,/g,',').trim()
/**
 * Ronda 7 (B2, B3): «el primer mensaje sale sin formato». Una carga a la que le falta un dato se ve igual que las demás
 * (la tarjeta) y abajo la pregunta de UN dato, con las opciones reales de la cuenta: sus campos, sus categorías, si se
 * pagó y días concretos para elegir. Al tocar una, el servidor completa la carga sin volver al modelo.
 */
function preguntaFaltante(ctx:Contexto,p:Propuesta,hoy:string):Mensaje|null{
  const f=(p.datos as {faltantes?:string[]}).faltantes??[]
  const falta=ORDEN_FALTA.find(x=>f.includes(x))??f[0]
  if(!falta||falta==='potrero'||p.estado!=='incompleta')return null
  const x=partes(p),m=marca(p),corto=(t:string)=>[...t].slice(0,24).join('')
  const op=(clave:string,valor:string,titulo:string,detalle?:string):Boton=>({id:`waco|${m}|${clave}|${valor}`.slice(0,200),titulo,...(detalle?{detalle}:{})})
  let opciones:Boton[]=[]
  if(falta==='campo')opciones=filasDeCampos(ctx,c=>`waco|${m}|campo|${c.id}`)
  if(falta==='motivo')opciones=[op('motivo','muerte','Se murieron'),op('motivo','venta','Se vendieron')]
  if(falta==='si_se_pago_y_quien_pago')opciones=[op('pago','campo','Ya está pagado'),op('pago','yo','Lo pagué yo'),op('pago','a_pagar','Falta pagarlo')]
  // Lo que costó una tarea: sólo si ya se pagó; quién la hizo ya se preguntó (28/12).
  if(falta==='si_se_pago_y_quien_pago'&&costoDe(p))opciones=[op('pago','campo','Ya lo pagué'),op('pago','a_pagar','Lo debo')]
  if(falta==='datos_costo')return {texto:`${cita(`💵 *${x.que}*`,[x.donde,sinDe(p).includes('fecha')?'':x.cuando].filter(Boolean).join(' · '))}\n\n${preguntaIgual(sinDe(p))}`,
    botones:[op('igual','si','Sí, guardala'),op('igual','no','No, la completo')]}
  if(falta==='monto_dudoso'){
    const n=Number((p.datos as {entrada?:{monto?:number}}).entrada?.monto),chico=n<1000?n:n/1000
    return {texto:`${PREGUNTAS.monto_dudoso}\nEs por «${costoDe(p)?.que??''}».`,botones:[chico*1000,chico].map(x=>op('monto',String(x),botonDudoso(x)))}
  }
  if(falta==='si_se_cobro')opciones=[op('cobro','cobrado','Ya lo cobré'),op('cobro','a_cobrar','Lo cobro después')]
  if(falta==='categoria_del_gasto')opciones=ctx.categoriasGasto.slice(0,10).map(c=>op('categoria',c.id,corto(c.nombre)))
  if(falta==='categoria_del_ingreso')opciones=['Venta de hacienda','Venta de cosecha','Otros ingresos'].map(n=>op('categoria_ingreso',n,n))
  if(falta==='vencimiento'||falta==='fecha_de_cobro')opciones=[...fechasParaElegir(hoy).map(d=>op('fecha',d.fecha,d.titulo,d.detalle)),{id:'waop|Es para otra fecha',titulo:'Otra fecha',detalle:'Escribila, por ejemplo 20/01'}]
  // Una tarea: la gente de la cuenta (quien escribe primero, «Para mí») y días desde hoy.
  if(falta==='responsable')opciones=((p.datos as {opciones?:{responsable?:{id:string;nombre:string;propio:boolean}[]}}).opciones?.responsable??[])
    .slice(0,10).map(x=>op('responsable',x.id,x.propio?'Para mí':corto(x.nombre)))
  if(falta==='para_cuando')opciones=[op('fecha',hoy,'Hoy'),...fechasParaElegir(hoy,8).map(d=>op('fecha',d.fecha,d.titulo,d.detalle)),{id:'waop|Es para otra fecha',titulo:'Otra fecha',detalle:'Escribila, por ejemplo 20/01'}]
  // Un pago sin precio: la pregunta es el título, sin un «$ …» a medio llenar (ronda 9, E8).
  if(falta==='monto'){
    // «Lana en La Porteña del 10/12: a cobrar, falta el monto» → «Lana en La Porteña del 10/12».
    const linea=lineaPendiente(p.resumen).slice(2),que=linea.split(': ')[0],ingreso=/cobr/.test(linea)
    return {texto:`💵 *${que}*\n¿Cuánto ${/a pagar/.test(linea)?'hay que pagar':/a cobrar/.test(linea)?'tenés que cobrar':ingreso?'cobraste':'pagaste'}? Escribime el monto o mandame la foto de la factura.`}
  }
  const texto=`${cita(`${icono(x.que)} *${sinLoQueFalta(x.que)}*`,[x.donde,x.cuando].filter(Boolean).join(' · '))}\n\n${PREGUNTAS[falta]??`Me falta ${FALTA[falta]??falta.replace(/_/g,' ')}.`}`
  if(!opciones.length)return {texto}
  return opciones.length<=3?{texto,botones:opciones}:{texto,lista:{boton:BOTON_LISTA[falta]??'Elegir',filas:opciones.slice(0,10)}}
}
/** Todos los campos de la cuenta. La lista de WhatsApp llega a 10: con más, el resto se pide por nombre. */
function filasDeCampos(ctx:Contexto,id:(c:{id:string;nombre:string})=>string):Boton[]{
  const cs=ctx.campos.length>10?ctx.campos.slice(0,9):ctx.campos
  return [...cs.map(c=>({id:id(c),titulo:[...c.nombre].slice(0,24).join('')})),...(ctx.campos.length>10?[{id:'waop|Es otro campo',titulo:'Otro campo',detalle:'Escribime el nombre'}]:[])]
}
const PLURALES:Record<string,string>={vaca:'vacas',vaquillona:'vaquillonas',ternero:'terneros',ternera:'terneras',novillo:'novillos',toro:'toros',oveja:'ovejas',cordero:'corderos',cordera:'corderas',carnero:'carneros',capon:'capones'}
const plurales=(c:string)=>PLURALES[c]??c+'s'
function tarjeta(ps:Propuesta[],o:{despues?:boolean}={}):Mensaje{
  // Lo que choca con lo registrado se resuelve primero, solo; el resto sigue después (ronda 6, B1: se guardaba con las demás).
  // Ronda 7 (B1): también un choque con Hacienda o algo repetido. Lau: «queda muy abajo "Después te muestro las otras 3"
  // y el usuario piensa que el bot sólo entendió lo de la vaquillona; empezar con "resolvamos primero esto"».
  const prioridad=ps.find(esPrioridad)
  if(prioridad){
    const t=tarjetaPrioridad(prioridad),resto=ps.filter(p=>p!==prioridad&&['propuesta','incompleta'].includes(p.estado))
    if(!resto.length)return t
    const lineas=resto.slice(0,6).map(p=>{const y=partes(p);return `• ${icono(y.que)} ${y.que}${y.donde?` · ${y.donde.split(' de ')[0]}`:''}`})
    return {...t,texto:`*Entendí ${resto.length+1} cosas.* Resolvamos primero esta 👇\n\n${t.texto}\n\n*Después sigo con:*\n${lineas.join('\n')}${resto.length>6?`\n• y ${resto.length-6} más`:''}`}
  }
  const listas=ps.filter(p=>p.estado==='propuesta'),incompletas=ps.filter(p=>p.estado==='incompleta')
  const falta=incompletas.length?`\n\n${incompletas.map(lineaIncompleta).join('\n')}\nDecímelo y la completo.`:''
  if(listas.length===1){
    const p=listas[0],x=partes(p)
    return {texto:`${cita(`${icono(x.que)} *${x.que}*`,[x.donde,x.cuando].filter(Boolean).join(' · '))}${pasa([p])}\n\nSi algo está mal, decímelo y lo corrijo.${falta}`,botones:[
      {id:`waas|si|${p.id}|${p.revision}`,titulo:'Guardar'},{id:`waas|no|${p.id}|${p.revision}`,titulo:'Descartar'},
      ...(o.despues?[{id:`waas|luego|${p.id}|${p.revision}`,titulo:'Después'}]:[])]}
  }
  if(listas.length>1){
    const r=renglones(listas.slice(0,10)),n=Math.min(listas.length,10),l=listas.slice(0,10)
    return {texto:`📝 *${n} cargas para guardar*${r.comun?` · ${r.comun}`:''}\n\n${cita(...r.lineas)}${pasa(l)}${falta}`,botones:[
      {id:grupo('si',l),titulo:`Guardar las ${n}`},
      o.despues?{id:grupo('luego',l),titulo:'Después'}:{id:grupo('ver',l),titulo:'Una por una'},
      {id:grupo('no',l),titulo:`Descartar las ${n}`}]}
  }
  return {texto:incompletas.length?`${incompletas.map(lineaIncompleta).join('\n')}\nDecímelo y la completo.`:'No queda nada para guardar.'}
}
/** Ronda 3 (E4): «deshacé lo último» no descarta solo; pregunta. */
function tarjetaDescartar(ps:Propuesta[]):Mensaje{
  const r=renglones(ps.slice(0,10)),n=Math.min(ps.length,10),l=ps.slice(0,10)
  const que=n===1?`«${partes(l[0]).que}»`:`estas ${n} cargas${r.comun?` (${r.comun})`:''}`
  return {texto:`¿Descarto ${que}? No se guarda nada.${n>1?`\n\n${r.lineas.join('\n')}`:''}`,
    botones:[{id:grupo('no',l),titulo:'Sí, descartar'},{id:grupo('ver',l),titulo:'No, dejarlas'}]}
}
/** «Lo de recién»: preparado en las últimas 2 horas, sin guardar ni dejar para después. Se resuelve antes de seguir (E2). */
async function abiertasRecientes(v:Vinculo):Promise<Propuesta[]>{
  const [ps,pospuestas]=await Promise.all([store.propuestas(v),db.propuestasPospuestas(v).catch(()=>new Set<string>())])
  return ps.filter(p=>p.estado==='propuesta'&&p.creada&&Date.now()-Date.parse(p.creada)<2*3600_000&&!pospuestas.has(p.id.slice(0,8))).reverse()
}
/** Las marcas cortas de un botón de grupo, contra lo que sigue abierto. null si alguna cambió. */
async function delGrupo(v:Vinculo,marcas:string[]):Promise<Propuesta[]|null>{
  const ps=await store.propuestas(v)
  const r=marcas.map(m=>{const [id,rev]=m.split('.');return ps.find(p=>p.id.startsWith(id)&&p.revision.startsWith(rev))})
  return r.every(Boolean)&&r.length?r as Propuesta[]:null
}
/** La tarea de la que es este costo (28/12), si es eso. */
const costoDe=(p:Propuesta)=>(p.datos as {tareaCosto?:TareaCosto}).tareaCosto??null
/** Lo que costó una tarea se guarda al contestar, con Deshacer: ya dijo que sí. Una corrección o un choque se confirman. */
const sinDe=(p:Propuesta)=>(p.datos as {sin?:DatoCosto[]}).sin??[]
const seGuardaSolo=(p:Propuesta)=>p.estado==='propuesta'&&!!costoDe(p)&&!(p.datos as {reemplaza?:string}).reemplaza&&!esPrioridad(p)
/** Guarda una por una (cada una con su permiso y su revisión) y lo dice en una tarjeta: qué quedó, dónde verlo y qué implica. */
async function guardar(v:Vinculo,ps:Propuesta[]):Promise<{texto:string;hechas:Propuesta[]}>{
  const hechas:Propuesta[]=[],fallas:string[]=[]
  for(const p of ps){
    // Un choque con Hacienda se resuelve con sus botones: un «sí» suelto no lo guarda (la salida fallaría por stock).
    if((p.datos as {choque?:unknown}).choque){fallas.push(`${partes(p).que}: primero decime qué hacemos (no cuadra con Hacienda)`);continue}
    try{
      const r=await store.confirmarPropuesta(v,p.id,p.revision,(tx,x)=>ejecutarPropuesta(tx,v,x))
      if(r.estado==='confirmada'||r.estado==='ya_confirmada')hechas.push(p)
      else fallas.push(`${partes(p).que}: ${r.estado==='sin_permiso'?'cambió tu permiso':'cambió antes de guardarla'}`)
    }catch(e){
      console.error('guardar propuesta',p.id,e instanceof Error?e.message:e)
      const c=await store.resultadoPropuesta(v,p.id,p.revision).catch(()=>null)
      if(c?.estado==='confirmada')hechas.push(p);else fallas.push(`${partes(p).que}: no pude comprobar si se guardó`)
    }
  }
  // Lo que falta pagar o cobrar (con su vencimiento) se ve en Agenda; lo que ya se movió, en Plata (ronda 4, I2: «no sé dónde cargó el gasto»; ronda 9, E7).
  // Las tareas todavía no se ven en la app (09/12): no se manda a buscarlas ahí.
  const esTarea=(p:Propuesta)=>['tarea','tarea_hecha'].includes(String((p.datos as {tipo?:string}).tipo))
  const secciones=[...new Set(hechas.filter(p=>!esTarea(p)).map(p=>(p.datos as {pago?:string}).pago==='a_pagar'||(p.datos as {cobro?:string}).cobro==='a_cobrar'?'Agenda':p.seccion==='campos'&&partes(p).donde?`Campos, en ${partes(p).donde.split(' de ').at(-1)}`:SECCION[p.seccion]))]
  // Honesto (como «Mañana»): el bot todavía no le escribe a la otra persona.
  const ajenas=[...new Set(hechas.filter(p=>(p.datos as {tipo?:string;propia?:boolean}).tipo==='tarea'&&!(p.datos as {propia?:boolean}).propia)
    .map(p=>String((p.datos as {responsableNombre?:string}).responsableNombre??'')).filter(Boolean))]
  const donde=(secciones.length?`\n\nLo ves en la app, en *${secciones.join('* y *')}*.`:'')
    +(ajenas.length?`\n\nPor ahora no le aviso a ${ajenas.join(' ni a ')} por WhatsApp: contáselo vos.`:'')
  const nota=hechas.some(p=>(p.datos as {tipo?:string}).tipo==='nota'&&p.seccion==='hacienda')?'\nQuedó como nota: la hacienda no cambia.':''
  const ok=hechas.length===1?(()=>{const x=partes(hechas[0]);return `✅ *Guardado*\n${cita(`${icono(x.que)} ${x.que}`,[x.donde,x.cuando].filter(Boolean).join(' · '))}`})()
    :hechas.length?`✅ *Guardé ${hechas.length} cargas*\n${cita(...renglones(hechas).lineas)}`:''
  const precio=hechas.some(p=>(p.datos as {sinPrecio?:boolean}).sinPrecio)?'\n\nQuedó pendiente en la app, en *Agenda*: ahí le ponés el precio.':''
  const mal=fallas.length?`${ok?'\n\n':''}⚠️ No se guardó:\n${fallas.map(f=>`• ${f}`).join('\n')}`:''
  // Lo urgente que carga el equipo le llega al dueño (plan del 03/12). Nunca frena la respuesta a quien cargó.
  if(hechas.length)await avisos.avisarAlDueno(v,hechas.map(p=>{const x=partes(p);return {que:x.que,donde:x.donde,datos:p.datos as avisos.CargaHecha}}))
    .catch(e=>console.error('aviso al dueño',e instanceof Error?e.message:e))
  return {texto:`${ok}${precio&&hechas.length===1?'':donde}${precio}${nota}${mal}`.trim(),hechas}
}
/** Después de resolver algo, lo que seguía esperando (E2); si no hay nada y venía a cargar, se le vuelve a preguntar. */
async function conLoQueSigue(v:Vinculo,mensajeId:string,texto:string,siNoHayNada?:Mensaje['botones']):Promise<Mensaje>{
  const sig=await abiertasRecientes(v).catch(()=>[])
  if(sig.length){const t=tarjeta(sig);return {...t,texto:`${texto}\n\n*Sigue:*\n${t.texto}`}}
  const seguir=await db.veniaACargar(v,mensajeId).catch(()=>false)
  return {texto:seguir?`${texto}\n\n${PREGUNTA_CARGAR.replace(/^Dale\. /,'')}`:texto,...(siNoHayNada?.length&&!seguir?{botones:siNoHayNada}:{})}
}
/** Guarda y deja «Deshacer» a un toque (plan del 03/12: «Listo», qué cambió, dónde verlo y Deshacer). */
async function guardarYSeguir(v:Vinculo,mensajeId:string,ps:Propuesta[]):Promise<Mensaje>{
  const {texto,hechas}=await guardar(v,ps)
  // Una tarea terminada: la única pregunta es lo que costó (Lau, 28/12). Si no contesta, la tarea ya quedó hecha.
  const una=hechas.length===1?hechas[0]:null,d1=una?.datos as {tipo?:string;tareaId?:string;descripcion?:string;campoId?:string}|undefined
  if(una&&d1?.tipo==='tarea_hecha'&&d1.tareaId&&await store.conAlcance(v,async(_tx,n)=>nivelDe(n,'plata')==='carga')){
    const volver={id:`waas|deshacer|${una.id}|${una.revision}`,titulo:'Deshacer'}
    // «Pagar el gasoil» no tiene un costo aparte: es un pago que ya está en la Agenda.
    if(esTareaDePagar(d1.descripcion??''))return {texto:`${texto}\n\n¿Marcamos también el pago?`,botones:[{id:`wac|pague|${d1.campoId??'todos'}|0`,titulo:'Elegir el pago'},volver]}
    return {texto:`${texto}\n\n${PREGUNTA_COSTO}`,botones:[...botonesCosto(d1.tareaId),volver]}
  }
  // El Deshacer del costo de una tarea vuelve las dos cosas: el gasto y la tarea.
  const suTarea=una&&costoDe(una)?(await store.confirmadasRecientes(v).catch(()=>[])).find(p=>(p.datos as {tareaId?:string}).tareaId===costoDe(una)!.id):undefined
  const deshacer=suTarea?[{id:grupo('deshacer',[suTarea,una!]),titulo:'Deshacer'}]:hechas.length===1?[{id:`waas|deshacer|${hechas[0].id}|${hechas[0].revision}`,titulo:'Deshacer'}]
    :hechas.length>1&&hechas.length<=10?[{id:grupo('deshacer',hechas),titulo:`Deshacer las ${hechas.length}`}]:undefined
  // Ronda 7 (A5): «el bot debería preguntar si quiere avisar una fecha de cobro o anotar la plata, y así para ventas,
  // compras, etc.». Después de una venta o una compra de hacienda, la plata a un toque (si no queda otra cosa abierta).
  const plata=hechas.length===1&&deshacer?seguimientoDePlata(hechas[0]):null
  if(plata&&!(await abiertasRecientes(v).catch(()=>[])).length)return {texto:`${texto}\n\n${plata.texto}`,botones:[...deshacer!,...plata.botones]}
  return conLoQueSigue(v,mensajeId,texto,deshacer)
}
/** «¿Anotamos la plata de la venta?» con «Ya la cobré» / «La cobro después»; en una compra, el pago. */
function seguimientoDePlata(p:Propuesta):{texto:string;botones:Boton[]}|null{
  const d=p.datos as {tipo?:string;motivo?:string;fuente?:string;descripcion?:string},x=partes(p)
  const que=`${x.que}${x.donde?` del ${x.donde}`:''}${x.cuando?` (${x.cuando})`:''}`
  if(d.tipo==='salida'&&d.motivo==='venta')return {texto:'💵 *¿Anotamos la plata de la venta?*',botones:[
    {id:`waop|Ya cobré la venta: ${que}`.slice(0,200),titulo:'Ya la cobré'},{id:`waop|La venta la cobro más adelante: ${que}`.slice(0,200),titulo:'La cobro después'}]}
  if(d.tipo==='alta'&&/compr/i.test(`${d.fuente??''} ${d.descripcion??''}`))return {texto:'💵 *¿Anotamos lo que se pagó por la compra?*',botones:[
    {id:`waop|Ya pagué la compra: ${que}`.slice(0,200),titulo:'Ya la pagué'},{id:`waop|La compra la pago más adelante: ${que}`.slice(0,200),titulo:'La pago después'}]}
  return null
}
/**
 * Rearma una carga con lo que la persona eligió en un botón (ronda 7): completar un dato, cambiar la cantidad o el
 * potrero, o pasarla a aviso. Va por la misma herramienta que usa el modelo (mismas reglas y permisos), sin el modelo.
 * Si cambia el tipo (un aviso de muerte pasa a salida), se prepara una nueva y la anterior se descarta.
 */
async function reproponer(v:Vinculo,ctx:Contexto,mensajeId:string,p:Propuesta,cambios:Record<string,unknown>,o:{tipo?:string;sinControles?:boolean;guardarIgual?:boolean}={}):Promise<Propuesta|{error:string}>{
  const d=p.datos as {tipo?:string;entrada?:Record<string,unknown>;fuente?:string}
  const entrada={...(d.entrada??{})}
  const tipo=String(d.tipo==='incompleta'?entrada.tipo:d.tipo),fuente=String(entrada.fuente??d.fuente??'')
  const h=herramientasAsistente(v,ctx,mensajeId,{mensaje:fuente,historial:await store.historial(v,mensajeId).catch(()=>[]),
    consultar:async()=>'',leer:async()=>null,mapa:async()=>({estado:'no_disponible'}),sinControles:o.sinControles,guardarIgual:o.guardarIgual,rearmado:true})
  const ps=await store.propuestas(v),lista=await h.ejecutar('ver_pendientes',{}) as {propuestas?:{referencia:string}[]}
  const ref=lista.propuestas?.[ps.findIndex(x=>x.id===p.id)]?.referencia
  const cambiaTipo=!!o.tipo&&o.tipo!==tipo
  if(!cambiaTipo&&!ref)return {error:'Esa carga ya cambió.'}
  const pedido:Record<string,unknown>={...entrada,...cambios,fuente,tipo:o.tipo??tipo}
  // Ronda 8 (A1): si cambia la cantidad, la descripción que armó el modelo para la cantidad pedida ya no vale.
  if('cantidad' in cambios&&cambios.cantidad!==entrada.cantidad)delete pedido.descripcion
  if(cambiaTipo)delete pedido.referencia_propuesta;else pedido.referencia_propuesta=ref
  for(const k of Object.keys(pedido))if(pedido[k]===undefined)delete pedido[k]
  const r=await h.ejecutar('proponer_registro',pedido) as Record<string,unknown>
  if(!['propuesta','incompleta'].includes(String(r.estado)))return {error:String(r.detalle??r.estado)}
  const nueva=(await store.propuestas(v)).find(x=>h.propuestasNuevas.has(x.id))
  if(!nueva)return {error:'No encontré la carga rearmada.'}
  if(cambiaTipo)await store.descartarPropuesta(v,p.id,p.revision).catch(()=>false)
  return nueva
}
/** La tarjeta de una carga rearmada: la pregunta de lo que falta, el choque o el «Guardar». */
const mostrar=(ctx:Contexto,p:Propuesta,hoy:string):Mensaje=>preguntaFaltante(ctx,p,hoy)??tarjeta([p])
/**
 * Lo que el modelo escribe junto a una tarjeta, sin repetirla (ronda 4, E3/I4: «repite lo mismo 2 veces»). Se va todo lo
 * que la tarjeta ya dice: listas, «preparé…», «confirmala con el botón»; queda, como mucho, una advertencia corta.
 */
function sinPreguntaDeGuardar(texto:string){
  const bloques=texto.split(/\n{2,}/).map(b=>b.trim()).filter(b=>b
    &&!/^(•|-|\d+[.)]) /m.test(b)
    // Una lista con íconos en vez de viñetas también repite la tarjeta (banco del 03/12, H1).
    &&b.split('\n').length<2
    &&!/prepar|confirm|tarjeta|bot[oó]n|guard|listas? para|dej[eé] (list|anotad)|qued[aó] (list|para)|propuesta/i.test(b)
    // La tarjeta de «Sumar» ya pregunta qué hacer con el animal que no figura (banco del 03/12, E1/H1).
    &&!/no (hay|figuran?|tengo|ten[eé]s) \S+( \S+)? registrad|anot[oa] igual|otro potrero|qu[eé] hacemos con|dejarla igual/i.test(b))
  const t=bloques.slice(0,1).join('\n\n')
  return t.length>240?'':t
}
/** Renglones como cita de WhatsApp (se ve como una tarjeta con barra al costado; ronda 4: «falta diseño»). */
const cita=(...xs:string[])=>xs.filter(Boolean).map(x=>`> ${x}`).join('\n')
// ── Memoria de trabajo (plan del 01/12, fase 1) ─────────────────────────────────────────────────────────────────
// Lau, ronda 5: «le falta tener en cuenta cosas que ya sabe». Preguntaba el campo del 2D (sólo existe en Los Pampas),
// la fecha de «llovieron 7 mm», y leía otra foto. Lo que el servidor sabe se lo da resuelto.
/** Los potreros y campos que nombra el mensaje, con el campo de cada potrero (o los varios, si el nombre se repite). */
export function lugaresDelMensaje(textoOriginal:string,campos:{nombre:string;potreros:{nombre:string}[]}[],eliminados:{nombre:string;fecha:string}[]=[]){
  // Ronda 7: «en el tres de», «el nueve be», «del 9 b» también nombran potreros (audio y teclado apurado).
  const texto=`${textoOriginal}\n${potrerosEnPalabras(textoOriginal)}`
  const esc=(x:string)=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const dice=(n:string)=>new RegExp(`(^|[^0-9a-záéíóúñ])${esc(n)}([^0-9a-záéíóúñ]|$)`,'i').test(texto)
  const porNombre=new Map<string,string[]>()
  for(const c of campos)for(const p of c.potreros)porNombre.set(p.nombre.toLowerCase(),[...(porNombre.get(p.nombre.toLowerCase())??[]),c.nombre])
  const potreros=[...porNombre.entries()].filter(([n])=>dice(n)).map(([n,cs])=>{
    const nombre=campos.flatMap(c=>c.potreros).find(p=>p.nombre.toLowerCase()===n)!.nombre
    return cs.length===1?{potrero:nombre,campo:cs[0]}:{potrero:nombre,ambiguo_entre:cs}
  })
  // Un campo que ya no está, si lo nombra: fuera del nombre de uno vigente («La Loma Chica» no nombra a «La Loma»).
  const resto=campos.map(c=>c.nombre).sort((a,b)=>b.length-a.length).reduce((t,n)=>t.replace(new RegExp(`(^|[^0-9a-záéíóúñ])${esc(n)}(?![0-9a-záéíóúñ])`,'gi'),'$1·'),texto)
  const yaNoEstan=eliminados.filter((e,i)=>eliminados.findIndex(x=>x.nombre===e.nombre)===i&&new RegExp(`(^|[^0-9a-záéíóúñ])${esc(e.nombre)}([^0-9a-záéíóúñ]|$)`,'i').test(resto))
  return {potreros,campos:campos.filter(c=>dice(c.nombre)).map(c=>c.nombre),
    ...(yaNoEstan.length?{campos_eliminados:yaNoEstan.map(e=>({campo:e.nombre,eliminado_el:e.fecha.split('-').reverse().join('/')}))}:{})}
}
const NUMEROS:Record<string,number>={un:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,
  dieciseis:16,'dieciséis':16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20}
const LETRAS:Record<string,string>={a:'A',be:'B',ve:'B',b:'B',ce:'C',c:'C',de:'D',d:'D',e:'E',efe:'F',f:'F'}
const MESES=/^\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|este mes|hoy)\b/i
/** «en el tres de y en el nueve be» → «3D 9B»: los nombres que suenan a potrero, sólo después de el/del/al/potrero. */
export function potrerosEnPalabras(texto:string):string{
  const r=/\b(?:el|del|al|potrero)\s+(\d{1,2}|[a-záéíóúñ]+)\s*-?\s*(a|be|ve|b|ce|c|de|d|e|efe|f)\b/gi
  const xs:string[]=[]
  for(const m of texto.matchAll(r)){
    const n=/^\d+$/.test(m[1])?Number(m[1]):NUMEROS[m[1].toLowerCase()]
    if(!n||MESES.test(texto.slice((m.index??0)+m[0].length)))continue
    xs.push(`${n}${LETRAS[m[2].toLowerCase()]}`)
  }
  return xs.join(' ')
}
const sumarDias=(f:string,d:number)=>{const x=new Date(f+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+d);return x.toISOString().slice(0,10)}
async function memoriaDeTrabajo(v:Vinculo,ctx:Contexto,mensajeId:string,texto:string,citadoWamid:string|undefined,referenciaDe:(id:string)=>Promise<string|null>){
  const hoy=ctx.fechaMensaje??ctx.hoy
  const [citado,pregunta]=await Promise.all([
    citadoWamid?db.mensajeCitado(v,citadoWamid).catch(()=>null):Promise.resolve(null),
    db.preguntaAbierta(v,mensajeId).catch(()=>null),
  ])
  const archivoCitado=citado?await referenciaDe(citado.id).catch(()=>null):null
  // Qué puede hacer la persona, en palabras (03/12: al encargado «Avisa» le prometía cargar un gasto sin Plata y le
  // ofrecía Hacienda). Se sabe antes de empezar, no cuando una herramienta contesta «sin permiso».
  const niveles=await store.conAlcance(v,async(_tx,n)=>n)
  const ACCESO:Record<string,string>={no:'no tiene acceso',ve:'ve, pero no carga',carga:'ve y carga',solo_manda:'avisa: carga lo que ve, pero no ve lo que cargaron otros ni los datos de esa sección'}
  const tu_acceso=niveles===null?'dueño: ve y carga todo':Object.fromEntries((['campos','hacienda','plata'] as const).map(s=>[s,ACCESO[nivelDe(niveles,s)]]))
  return {
    tu_acceso,
    fechas:{hoy,ayer:sumarDias(hoy,-1),anteayer:sumarDias(hoy,-2)},
    lugares_del_mensaje:lugaresDelMensaje(texto,ctx.campos,ctx.eliminados),
    mensaje_citado:citado?{quien:citado.quien,fecha:citado.fecha,texto:citado.texto,archivo:archivoCitado}:null,
    ultima_pregunta_de_troppero:pregunta,
  }
}

/** Deshace lo guardado, al revés y en una transacción por carga. */
async function deshacer(v:Vinculo,ps:Propuesta[]):Promise<string>{
  if(!ps.length)return 'Eso ya no se puede deshacer desde acá. Corregilo en la app.'
  // Al deshacer una tarea se va también lo que se anotó que costó, aunque el botón sea el de antes de cargarlo.
  const tareas=new Set(ps.map(p=>(p.datos as {tareaId?:string}).tareaId).filter(Boolean))
  if(tareas.size){
    const costos=(await store.confirmadasRecientes(v)).filter(p=>costoDe(p)&&tareas.has(costoDe(p)!.id))
    const viejos=new Set(costos.map(p=>(p.datos as {reemplaza?:string}).reemplaza))
    ps=[...ps,...costos.filter(p=>!viejos.has(p.id)&&!ps.some(x=>x.id===p.id))]
  }
  const ok:string[]=[],mal:string[]=[]
  for(const p of ps){
    const r=await store.deshacerPropuesta(v,p.id,(tx,rev)=>aplicarReversas(tx,v,rev)).catch(e=>(console.error('deshacer',p.id,e),{estado:'error' as const}))
    if(r.estado==='deshecha'||r.estado==='ya_deshecha')ok.push(partes(p).que);else mal.push(partes(p).que)
  }
  return [ok.length?`↩️ *Deshice ${ok.length===1?'la carga':`${ok.length} cargas`}*\n${cita(...ok)}\n\nVolvió todo a como estaba.`:'',
    mal.length?`⚠️ No pude deshacer: ${mal.join(', ')}. Corregilo en la app.`:''].filter(Boolean).join('\n\n')
}
/** La tarea terminada y, si ya se anotó, lo que costó. null: se reabrió o no es de esta cuenta. */
async function tareaTerminada(v:Vinculo,id:string):Promise<(TareaCosto&{previo?:Propuesta})|null>{
  const [t]=await store.conAlcance(v,async(tx,n)=>nivelDe(n,'plata')==='carga'?await tx<{que:string;campo:string;potrero:string|null}[]>`select t.descripcion as que,c.nombre as campo,p.nombre as potrero
    from campo_tarea t join campo c on c.id=t.campo_id left join potrero p on p.id=t.potrero_id where t.id=${id} and t.empresa_id=${v.empresa_id} and t.estado='completa'`:[])
  if(!t)return null
  const previo=(await store.confirmadasRecientes(v)).find(p=>costoDe(p)?.id===id&&(p.datos as {tipo?:string}).tipo==='gasto')
  return {id,que:t.que.trim(),campo:t.campo,potrero:t.potrero,...(previo?{previo}:{})}
}
/**
 * La tarea de la que se está hablando: la pregunta del costo fue lo último que dijo el bot, o lo último fue el gasto ya
 * guardado (para corregirlo). Si en el medio se habló de otra cosa, no hay ninguna: nada se ata por las dudas.
 */
type CostoAbierto={tarea:TareaCosto&{previo?:Propuesta;abierta?:Propuesta};espera:EsperaCosto|null}
async function costoAbierto(v:Vinculo,mensajeId:string):Promise<CostoAbierto|null>{
  const u=await db.ultimoIntercambio(v,mensajeId)
  if(!u)return null
  const espera=esperaDe(u.dicho)
  if(!espera&&!/Guardado\*/.test(u.dicho))return null
  if(espera==='igual'||espera==='falta'){
    const abierta=(await store.propuestas(v)).filter(p=>p.estado==='incompleta'&&costoDe(p)&&sinDe(p).length).sort((a,b)=>String(b.creada).localeCompare(String(a.creada)))[0]
    const tarea=abierta?await tareaTerminada(v,costoDe(abierta)!.id):null
    return tarea?{tarea:{...tarea,abierta},espera}:null
  }
  const recientes=await store.confirmadasRecientes(v)
  const id=espera?/^watarea\|(?:hecha|costo)\|([0-9a-f-]{36})$/i.exec(u.boton??'')?.[1]??(recientes.find(p=>(p.datos as {tipo?:string}).tipo==='tarea_hecha')?.datos as {tareaId?:string}|undefined)?.tareaId
    :recientes[0]&&(recientes[0].datos as {tipo?:string}).tipo==='gasto'?costoDe(recientes[0])?.id:undefined
  const tarea=id?await tareaTerminada(v,id):null
  return tarea&&(espera||tarea.previo)?{tarea,espera}:null
}
/** «¿La guardo sin…?»: sí la guarda como está; no, le pide lo que falta. */
async function costoIgual(v:Vinculo,ctx:Contexto,mensajeId:string,p:Propuesta,si:boolean):Promise<Mensaje>{
  if(!si)return {texto:pedidoFalta(sinDe(p))}
  const r=await reproponer(v,ctx,mensajeId,p,{},{guardarIgual:true})
  if('error' in r){console.error('costo igual',r.error);return {texto:'La tarea quedó hecha, pero no pude guardar el gasto. Contame cuánto salió y lo anoto.'}}
  return seGuardaSolo(r)?await guardarYSeguir(v,mensajeId,[r]):mostrar(ctx,r,ctx.fechaMensaje??ctx.hoy)
}
/** Un paso escrito: sobre lo que ya contó a medias, o sobre la pregunta del principio. */
async function pasoAbierto(v:Vinculo,ctx:Contexto,mensajeId:string,c:CostoAbierto,paso:PasoCosto):Promise<Mensaje>{
  const p=c.tarea.abierta
  if(!p||!['igual','falta'].includes(c.espera??''))return await pasoCosto(v,ctx,mensajeId,paso,c.tarea.id)
  if(paso==='nocosto'){await store.descartarPropuesta(v,p.id,p.revision);return await pasoCosto(v,ctx,mensajeId,paso,c.tarea.id)}
  // «No sé» después de pedirle lo que falta: se le vuelve a ofrecer guardarla así.
  return c.espera==='falta'?mostrar(ctx,p,ctx.fechaMensaje??ctx.hoy):await costoIgual(v,ctx,mensajeId,p,paso==='costo')
}
/** Los pasos de «¿Me pasás cuánto salió…?», por botón o escritos. */
async function pasoCosto(v:Vinculo,ctx:Contexto,mensajeId:string,paso:PasoCosto,id:string):Promise<Mensaje>{
  const t=await tareaTerminada(v,id)
  if(!t)return {texto:'Esa tarea ya no figura como hecha, así que no anoté nada.'}
  if(t.previo)return {texto:`Ya está anotado:\n${cita(partes(t.previo).que)}\n\nSi algo cambió, decímelo y lo corrijo.`}
  if(paso==='costo')return {texto:PEDIDO_COSTO}
  if(paso==='nocosto')return {texto:'👍 Listo. La tarea queda hecha y no anoto ningún gasto.'}
  const h=herramientasAsistente(v,ctx,mensajeId,{mensaje:t.que,historial:[],consultar:async()=>'',leer:async()=>null,mapa:async()=>({estado:'no_disponible'}),tareaCosto:t,guardarIgual:true})
  const r=await h.ejecutar('proponer_registro',{tipo:'gasto',fuente:t.que,de_tarea:true}) as {estado?:string}
  const p=(await store.propuestas(v)).find(x=>h.propuestasNuevas.has(x.id))
  if(!p){console.error('costo sin precio',r.estado);return {texto:'La tarea quedó hecha, pero no pude guardar el gasto. Contame cuánto salió y lo anoto.'}}
  const r2=seGuardaSolo(p)?await guardarYSeguir(v,mensajeId,[p]):mostrar(ctx,p,ctx.fechaMensaje??ctx.hoy)
  // Si la tarea no costó nada, se saca el gasto y la tarea sigue hecha.
  return {...r2,botones:r2.botones?.map(b=>b.titulo==='Deshacer'?{id:`waas|deshacer|${p.id}|${p.revision}`,titulo:'Sacar el gasto'}:b)}
}
/** «sí», «no» o «no costó nada» escritos en lugar del botón. */
async function costoEscrito(v:Vinculo,ctx:Contexto,mensajeId:string,dijo:string,io:{responder:(m:Mensaje)=>Promise<void>}):Promise<boolean>{
  if(!pasoEscrito(dijo))return false
  const c=await costoAbierto(v,mensajeId),paso=c?.espera?pasoEscrito(dijo):null
  if(!c||!paso)return false
  const turno=await store.iniciarTurno(v,mensajeId,dijo,'texto')
  if(!turno.nuevo)return true
  const mensaje=await pasoAbierto(v,ctx,mensajeId,c,paso)
  await io.responder(mensaje);await store.finalizarTurno(v,mensajeId,{mensaje,secciones:[]}).catch(()=>{})
  return true
}
/**
 * El botón `watarea|hecha|<id>` del recordatorio (y `watarea|manana|…`, `watarea|hecha|g:<aviso>` del aviso diario): la tarea se cierra con el mismo camino que una carga (propuesta de
 * tarea_hecha, confirmación como la persona y Deshacer). El toque es la confirmación; un reenvío del mismo toque no repite.
 */
async function tareaHecha(v:Vinculo,ctx:Contexto,payload:string,m:EntradaAsistente,mensajeId:string,io:{responder:(m:Mensaje)=>Promise<void>}){
  const dijo=m.interactive?.button_reply?.title??m.interactive?.list_reply?.title??m.button?.text??'Ya está hecha'
  const turno=await store.iniciarTurno(v,mensajeId,dijo,'texto').catch(()=>null)
  if(!turno?.nuevo)return
  const responder=async(x:Mensaje)=>{await io.responder(x);await store.finalizarTurno(v,mensajeId,{mensaje:x,secciones:[]}).catch(()=>{})}
  const paso=leerPasoCosto(payload)
  if(paso){await responder(await pasoCosto(v,ctx,mensajeId,paso.paso,paso.id));return}
  const b=leerBotonTarea(payload)
  if(!b){await responder({texto:'Ese botón ya no está disponible.'});return}
  // Los botones del recordatorio diario (10/12): «Recordámelo mañana» corre el vencimiento; con varias tareas, «Listo» las lista.
  if(b.accion==='manana'){await responder(await posponerTarea(v,b.ref,b.grupo,ctx.hoy));return}
  if(b.accion==='ver'){await responder(await verTarea(v,b.ref,ctx.hoy));return}
  if(b.accion==='dia'){await responder(await elegirDiaTarea(v,b.ref,ctx.hoy));return}
  if(b.accion==='al'){await responder(await pasarTarea(v,b.ref,b.fecha,ctx.hoy));return}
  if(b.accion==='volver'){await responder(await pasarTarea(v,b.ref,b.fecha,ctx.hoy,b.desde));return}
  if(b.grupo){await responder(await tareasDelGrupo(v,b.ref));return}
  const tareaId=b.ref
  const h=herramientasAsistente(v,ctx,mensajeId,{mensaje:dijo,historial:[],consultar:async()=>'',leer:async()=>null,mapa:async()=>({estado:'no_disponible'})})
  const ref=await h.referenciaTarea(tareaId).catch(e=>(console.error('tarea hecha',e instanceof Error?e.message:e),null))
  if(!ref){await responder({texto:'Esa tarea ya está cerrada o no la encuentro en esta cuenta. Si hace falta, contame qué hiciste.'});return}
  const r=await h.ejecutar('proponer_registro',{tipo:'tarea_hecha',tarea:ref,fuente:dijo}) as {estado?:string}
  const p=r.estado==='propuesta'?(await store.propuestas(v)).find(x=>h.propuestasNuevas.has(x.id)):undefined
  if(!p){await responder({texto:r.estado==='sin_permiso'?'Con tu acceso no la puedo cerrar desde acá: pedíselo a quien carga en Campos.':'No pude cerrar esa tarea. Contame qué hiciste y la cierro.'});return}
  await responder(await guardarYSeguir(v,mensajeId,[p]))
}
/**
 * Cargar un contrato de alquiler es de la app (cuánto por hectárea, cada cuánto y hasta cuándo): dos renglones y el botón
 * que abre esa pantalla, en la compu o en el celular (ronda 9, E9). El modelo sólo lo reconoce con la marca.
 */
const pideContrato=(t:string)=>/\[\[\s*contrato_alquiler\s*\]\]/i.test(t)
export function contratoAlquiler(ctx:Pick<Contexto,'campos'>,dijo:string,puede:boolean):Mensaje{
  if(!puede)return {texto:'El contrato del alquiler lo carga quien lleva la plata de la cuenta.'}
  const t=` ${norm(dijo).replace(/[^a-z0-9ñ ]+/g,' ').replace(/\s+/g,' ')} `,nombrados=ctx.campos.filter(c=>t.includes(` ${norm(c.nombre)} `)),c=nombrados.length===1?nombrados[0]:null
  return {texto:`📄 *El contrato${c&&ctx.campos.length>1?` de ${c.nombre}`:' del alquiler'} se carga en la app*\nPonés cuánto pagás y hasta cuándo, y te quedan todos los pagos en la Agenda.`,
    enlace:{titulo:'Cargar el alquiler',url:`https://app.troppero.com/analitica?alquiler=${c?c.id:'cargar'}`}}
}
/** Una tarea: «Ya está hecha» y «Pasarla de día». Varias: la lista para elegir cuál. El texto es el del modelo. */
export function conTareas(final:Mensaje,ts:{id:string;descripcion:string;vence:string;campo:string|null}[],varios:boolean):Mensaje{
  if(ts.length===1)return {texto:final.texto,botones:[{id:`watarea|hecha|${ts[0].id}`,titulo:'Ya está hecha'},{id:`watarea|dia|${ts[0].id}`,titulo:'Pasarla de día'}]}
  const corto=(s:string,n:number)=>[...s].length>n?[...s].slice(0,n-1).join('')+'…':s
  return {texto:final.texto,lista:{boton:'Elegir una tarea',filas:ts.slice(0,10).map(t=>{const d=t.descripcion.trim();return {id:`watarea|ver|${t.id}`,titulo:corto(d.charAt(0).toUpperCase()+d.slice(1),24),
    detalle:corto([[...d].length>24?d:'',varios&&t.campo?t.campo:'',`para el ${fechaLarga(t.vence)}`].filter(Boolean).join(' · '),72)}})}}
}
/** `wavence|…`: dentro de un turno, como un mensaje; un reenvío del mismo toque no repite nada. */
async function botonVencimiento(v:Vinculo,ctx:Contexto,payload:string,m:EntradaAsistente,mensajeId:string,io:{responder:(m:Mensaje)=>Promise<void>}){
  const dijo=m.interactive?.button_reply?.title??m.interactive?.list_reply?.title??m.button?.text??'(botón del aviso)'
  const turno=await store.iniciarTurno(v,mensajeId,dijo,'texto').catch(()=>null)
  if(!turno?.nuevo)return
  const x=await atenderVencimiento(v,payload,ctx.hoy).catch(e=>(console.error('aviso de vencimiento',e instanceof Error?e.message:e),{texto:'No pude hacerlo ahora. Probá de nuevo en un rato.'} as Mensaje))
  await io.responder(x)
  await store.finalizarTurno(v,mensajeId,{mensaje:x,secciones:[]}).catch(()=>{})
}
/** «Sumarla y guardar» (B1): el aviso pasa a ser el plan completo: alta, el potrero con hacienda, la nota en su ficha y la observación. */
async function planDeSumar(v:Vinculo,p:Propuesta,s:Sumable,hoy:string):Promise<Propuesta|null>{
  const obs={...(p.datos as Record<string,unknown>)};delete obs.sumable;delete obs.consecuencias;delete obs.efectos
  const [pot]=await store.conAlcance(v,tx=>tx<{estado:string|null;campo:string;campo_id:string}[]>`select to_jsonb(p)->>'estado_ciclo' as estado,c.nombre as campo,c.id as campo_id
    from potrero p join campo c on c.id=p.campo_id where p.id=${s.potreroId} and p.empresa_id=${v.empresa_id}`)
  if(!pot)return null
  const sacaDeDescanso=['descanso','preparacion','rastrojo'].includes(pot.estado??'')
  const cat=s.cantidad===1?s.categoria:plurales(s.categoria),nota=s.nota??null
  const datos={tipo:'alta',fecha:hoy,fuente:obs.fuente,descripcion:obs.descripcion,seccion:'hacienda',campoId:pot.campo_id,potreroId:s.potreroId,
    categoria:s.categoria,cantidad:s.cantidad,caravanas:[],notaFicha:nota,entrada:obs.entrada,
    consecuencias:[{...obs,tipo:'observacion'},...(sacaDeDescanso?[{tipo:'estado_potrero',potreroId:s.potreroId,estado:'ganadero'}]:[])],
    efectos:[`Alta de ${s.cantidad} ${cat} en el ${s.potrero}`,...(sacaDeDescanso?[`El ${s.potrero} sale de descanso: pasa a tener hacienda`]:[]),...(nota?[`En su ficha: «${nota}»`]:[]),`La observación queda en la recorrida`]}
  const resumen=[`Alta de ${s.cantidad} ${cat}`,`${s.potrero} de ${pot.campo}`,`${hoy.slice(8,10)}/${hoy.slice(5,7)}`].join(' · ')
  return store.reemplazarDatos(v,p.id,p.revision,{datos,resumen,seccion:'hacienda'})
}

const juntar=(...xs:string[])=>xs.map(x=>x.trim()).filter(Boolean).join('\n\n')

const ha=(x:number|null)=>x==null?'':`${x<10?x.toLocaleString('es-AR',{maximumFractionDigits:1}):Math.round(x).toLocaleString('es-AR')} ha`
/** «*7B* de La Porteña · 12 ha · 15 cabezas» o «*La Porteña* · 453 ha · 12 potreros · 138 cabezas» (ronda 3, B1 y C1). */
function leyendaMapa(datos:MapaCampo,potreroId?:string){
  const cab=(n:number|undefined)=>typeof n!=='number'?'':n?`${n} ${n===1?'cabeza':'cabezas'}`:'sin hacienda'
  const p=potreroId?datos.potreros.find(x=>x.id===potreroId):undefined
  // Ronda 5 (B3): si no hay hectáreas cargadas, se dice (no se inventan ni se omiten en silencio).
  if(p)return [`*${p.nombre}* de ${datos.nombre}`,ha(hectareasDe(p))||'sin hectáreas cargadas',cab(p.cabezas)].filter(Boolean).join(' · ')
  const conCab=datos.potreros.filter(x=>typeof x.cabezas==='number')
  const total=conCab.length?conCab.reduce((a,x)=>a+(x.cabezas??0),0):undefined
  return [`*${datos.nombre}*`,ha(hectareasDe({hectareas:datos.hectareas}))||'sin hectáreas cargadas',`${datos.potreros.length} ${datos.potreros.length===1?'potrero':'potreros'}`,
    total===0?'sin hacienda cargada':cab(total)].filter(Boolean).join(' · ')
}
/** «Ver mapa» (TASK-077): lo resuelve el servidor con los datos del momento, sin volver a llamar al modelo. */
async function verMapa(v:Vinculo,ctx:Contexto,id:string,mensajeId:string,io:{responder:(m:Mensaje)=>Promise<void>;enviarImagen:(bytes:Uint8Array,caption:string,campoId:string)=>Promise<void>}){
  const [,campoId,potreroId]=id.split('|')
  const campo=idValido(campoId)?ctx.campos.find(c=>c.id===campoId):undefined
  if(!campo||(potreroId&&(!idValido(potreroId)||!campo.potreros.some(p=>p.id===potreroId)))){await io.responder({texto:'Ese mapa ya no está disponible. Pedime el campo que querés ver.'});return}
  const niveles=await store.conAlcance(v,async(_tx,n)=>n)
  if(!veSeccion(niveles,'campos')&&!cargaSeccion(niveles,'campos')){await io.responder({texto:'Los mapas los ve el dueño de la cuenta.'});return}
  // Sin acuse de texto (ronda 3, B1 y C3: llegaba junto con el mapa y no sumaba): el «escribiendo…» alcanza, tarda ~2 s.
  const datos=await mapaSegunAcceso(v,campo.id,niveles)
  marcar(mensajeId,'mapa_datos')
  const imagen=datos&&await imagenMapa(datos,ctx.hoy,fetch,potreroId||undefined).catch(()=>null)
  marcar(mensajeId,'mapa_dibujo')
  if(!datos||!imagen){await io.responder({texto:`Todavía no está dibujado ${campo.nombre}. Se dibuja una vez en la app, en Campos.`});return}
  await io.enviarImagen(imagen.bytes,leyendaMapa(datos,potreroId||undefined),campo.id)
  marcar(mensajeId,'mapa_envio')
  // Un campo sin hacienda (ronda 3, B4: «siento vacío el croquis… ¿podemos avisarle algo más?»): el próximo paso, a un toque.
  if(!potreroId&&datos.potreros.length&&datos.potreros.every(p=>p.cabezas===0)&&cargaSeccion(niveles,'hacienda'))
    await io.responder({texto:`Todavía no hay hacienda cargada en ${campo.nombre}.`,botones:[{id:`waop|Quiero cargar hacienda en ${campo.nombre}`.slice(0,200),titulo:'Cargar hacienda'}]})
}
/**
 * «No sé cómo se llama el potrero» (Lau, ronda 5, E2: «debe ser más servicial, ofrecer el selector de campos y una vez
 * elige el campo enviarle la imagen para que diga de qué potrero habla»). Manda el croquis del campo y los potreros
 * como opciones; al tocar uno vuelve como texto («Fue en el 7B de La Porteña») y el asistente completa la misma carga.
 */
async function ayudarAUbicar(v:Vinculo,ctx:Contexto,campoId:string,mensajeId:string,io:{responder:(m:Mensaje)=>Promise<void>;enviarImagen:(bytes:Uint8Array,caption:string,campoId:string)=>Promise<void>}){
  const campo=idValido(campoId)?ctx.campos.find(c=>c.id===campoId):undefined
  if(!campo){await io.responder({texto:'Ese campo ya no está disponible. Decime en qué campo fue.'});return}
  await verMapa(v,ctx,`wamapa|${campo.id}`,mensajeId,{...io,responder:async(x)=>{if(!/Todavía no hay hacienda/.test(x.texto))await io.responder(x)}})
  const filas=campo.potreros.map(p=>({id:`waop|Fue en el ${p.nombre} de ${campo.nombre}`.slice(0,200),titulo:[...p.nombre].slice(0,24).join('')}))
  await io.responder(filas.length<=10?{texto:'📍 ¿En cuál potrero fue? Tocalo en la lista.',lista:{boton:'Elegir potrero',filas}}
    :{texto:'📍 ¿En cuál potrero fue? Mirá el croquis y decime el nombre.'})
}
/** Opciones para ubicar una carga sin potrero: el campo, si no se sabe; si se sabe, el croquis directo. */
function opcionesParaUbicar(ctx:Contexto,p:Propuesta):{campoId?:string;campos?:Mensaje['lista']}|null{
  const d=p.datos as {tipo?:string;faltantes?:string[];entrada?:{campo?:string}}
  if(p.estado!=='incompleta'||!d.faltantes?.includes('potrero'))return null
  const dicho=d.entrada?.campo?.trim().toLowerCase()
  const campo=dicho?ctx.campos.find(c=>c.nombre.toLowerCase()===dicho):undefined
  if(campo)return {campoId:campo.id}
  return {campos:{boton:'Elegir campo',filas:ctx.campos.slice(0,10).map(c=>({id:`waub|${c.id}`,titulo:[...c.nombre].slice(0,24).join('')}))}}
}
/**
 * El croquis según lo que la persona puede ver. Quien sólo avisa (carga en Campos sin ver) recibe el dibujo con los
 * nombres de los potreros, para ubicarse en la recorrida, pero sin datos de nadie: ni hacienda, ni novedades, ni
 * recorridas (03/12: «armar todo en base a la persona que carga y no ve»).
 */
async function mapaSegunAcceso(v:Vinculo,campoId:string,niveles:Niveles):Promise<MapaCampo|null>{
  const ve=veSeccion(niveles,'campos')
  const datos=await db.datosMapa(v,campoId,ve&&veSeccion(niveles,'hacienda'))
  if(!datos||ve)return datos
  return {...datos,potreros:datos.potreros.map(p=>({id:p.id,nombre:p.nombre,poligono:p.poligono,hectareas:p.hectareas}))}
}
/** «Quedaron 3 avisos de La Porteña del 13/11 sin guardar…»: con contexto, para que se entienda de qué se habla. */
/** Lo que se abre con «Terminarlas»: la primera incompleta con su pregunta, o la tarjeta de lo que está listo. */
function terminar(ctx:Contexto,ps:Propuesta[],hoy:string):Mensaje{
  if(ps.some(p=>p.estado==='propuesta'))return tarjeta(ps)
  const p=ps[0],m=mostrar(ctx,p,hoy)
  return {...m,texto:`${ps.length>1?`*1 de ${ps.length}*\n\n`:''}${m.texto}`,...(!m.botones&&!m.lista?{botones:[{id:`waas|no|${p.id}|${p.revision}`,titulo:'Descartarla'}]}:{})}
}
/** Un botón que sólo muestra algo se puede tocar las veces que haga falta. Sólo se bloquea si cambiaría lo que se está cargando. */
const SOLO_MUESTRA=/^(ver|mapa|mostr|c[oó]mo|qu[eé]|cu[aá]nt|resumen|mandame|probar|cargar|avisar|¿)/i
type HerramientasTurno=ReturnType<typeof herramientasAsistente>
const herramientasDeBoton=(v:Vinculo,ctx:Contexto,mensajeId:string,mensaje:string):HerramientasTurno=>
  herramientasAsistente(v,ctx,mensajeId,{mensaje,historial:[],consultar:async()=>'',leer:async()=>null,mapa:async()=>({estado:'no_disponible'})})
/** Una tarea desde un botón: si está todo, queda guardada con Deshacer; si falta quién o cuándo, se pregunta con opciones. */
async function crearTarea(v:Vinculo,ctx:Contexto,mensajeId:string,t:TareaPedida,hoy:string):Promise<Mensaje>{
  const h=herramientasDeBoton(v,ctx,mensajeId,t.descripcion)
  const r=await h.ejecutar('proponer_registro',{tipo:'tarea',fuente:t.descripcion,...t}) as {estado?:string}
  const p=(await store.propuestas(v)).find(x=>h.propuestasNuevas.has(x.id))
  if(!p){console.error('tarea del botón',r.estado);return {texto:'No pude armar la tarea. Contame qué hay que hacer, quién y para cuándo, y la anoto.'}}
  return p.estado==='propuesta'?await guardarYSeguir(v,mensajeId,[p]):mostrar(ctx,p,hoy)
}
/** Contestó sólo con el monto a «¿Cuánto pagaste por…?»: queda armado contra ese pago, para confirmar. */
async function pagoConMonto(v:Vinculo,ctx:Contexto,mensajeId:string,dijo:string,io:{responder:(m:Mensaje)=>Promise<void>}):Promise<boolean>{
  const monto=soloMonto(dijo)
  if(monto==null)return false
  const pago=await pagoPreguntado(v,mensajeId,ctx.fechaMensaje??ctx.hoy)
  if(!pago)return false
  const h=herramientasDeBoton(v,ctx,mensajeId,dijo),ref=await h.referenciaPago(pago)
  if(!ref)return false
  const turno=await store.iniciarTurno(v,mensajeId,dijo,'texto')
  if(!turno.nuevo)return true
  await h.ejecutar('proponer_registro',{tipo:'pago_hecho',fuente:dijo,pago_agenda:ref,monto})
  const p=(await store.propuestas(v)).find(x=>h.propuestasNuevas.has(x.id))
  const mensaje=p?mostrar(ctx,p,ctx.fechaMensaje??ctx.hoy):{texto:'No pude armar ese pago. Decime qué pagaste y cuánto, y lo anoto.'}
  await io.responder(mensaje);await store.finalizarTurno(v,mensajeId,{mensaje,secciones:[]}).catch(()=>{})
  return true
}
/** Una palabra suelta («lluvia», «gastos») después de que el bot preguntó algo es la respuesta, no una consulta. */
async function esRespuesta(v:Vinculo,mensajeId:string,dijo:string){
  if(/[?¿]/.test(dijo)||dijo.trim().split(/\s+/).length>1)return false
  const p=await db.preguntaAbierta(v,mensajeId).catch(()=>null)
  return !!p&&/\?/.test(p.texto)&&!/te doy una mano/.test(p.texto)
}
/** Las consultas de todos los días, contestadas por el servidor con los datos de hoy. null: sigue el modelo. */
async function atajo(v:Vinculo,ctx:Contexto,mensajeId:string,dijo:string):Promise<Mensaje|null>{
  const hoy=ctx.fechaMensaje??ctx.hoy,q=leerConsulta(dijo,ctx.campos)
  // «Le pagué a Juan» contestando lo que costó la tarea no es uno de los pagos de la Agenda.
  if(q&&!await esRespuesta(v,mensajeId,dijo)&&!(q.k==='pague'&&await costoAbierto(v,mensajeId).catch(()=>null))){
    const r=await contestarConsulta(v,ctx,hoy,q).catch(e=>{if(e instanceof store.AccesoAsistente)throw e;console.error('consulta',q.k,e);return null})
    if(r)return r
  }
  if(!esPedidoDeResumen(dijo))return null
  return await resumenDeHoy(v,ctx,hoy).catch(e=>{if(e instanceof store.AccesoAsistente)throw e;console.error('resumen de hoy',e);return null})
}
async function devolverOriginal(v:Vinculo,id:string) {
  const e=await store.evidenciaPorId(v,id)
  if(!e)throw new store.AccesoAsistente()
  const canal=canalOriginal(e.mime,e.tamano)
  if(!canal)throw Error('Formato no habilitado para reenvío')
  const f=await abrirOriginal(v,e),caption=enLaCuenta({texto:f.nombre},v.cuenta).texto
  const media=canal==='image'?await meta.subirImagen(f.bytes,f.nombre):await meta.subirDocumento(f.bytes,f.nombre,f.mime)
  const r=canal==='image'?await meta.enviarImagen(v.telefono,media,caption):await meta.enviarDocumento(v.telefono,media,f.nombre,caption)
  await db.guardarSaliente({wamid:r.wamid,telefono:v.telefono,vinculo:v,cuerpo:r.cuerpo})
}
async function pedidoModelo(p:PedidoModelo,signal:AbortSignal):Promise<RespuestaModelo> {
  const key=Deno.env.get('ANTHROPIC_API_KEY')
  if(!key)throw new FalloAsistente('proveedor')
  return leerServicio<RespuestaModelo>({pedir:()=>fetch('https://api.anthropic.com/v1/messages',{
    method:'POST',headers:{'x-api-key':key,'anthropic-version':'2023-06-01','Content-Type':'application/json'},
    body:JSON.stringify({...p,model:MODELO_ASISTENTE,thinking:{type:'adaptive'},output_config:{effort:'medium'}}),signal,
  })})
}

export async function atenderAsistente(m:EntradaAsistente,mensajeId:string,v:Vinculo,ctx:Contexto,io:{
  responder:(m:Mensaje)=>Promise<void>
  consultar:(b:Borrador)=>Promise<string>
  enviarImagen:(bytes:Uint8Array,caption:string,campoId:string)=>Promise<void>
  textoPrevio?:string|null
  /** Si lo dicho pide el resumen de una semana, lo manda y devuelve true. */
  semanal?:(texto:string)=>Promise<boolean>
}):Promise<void> {
  if(m.from!==v.telefono)throw new store.AccesoAsistente()
  // Los avisos que quedaron en cola mientras no escribía (fuera de las 24 h de WhatsApp), antes de responder.
  await avisos.entregarPendientes(v).catch(e=>console.error('avisos en cola',e instanceof Error?e.message:e))
  if(boton(m)?.startsWith('wamapa|')){await verMapa(v,ctx,boton(m)!,mensajeId,io);return}
  // Aviso al dueño (util_aviso_carga_v1): «Ya lo sé» sólo acusa recibo.
  if(boton(m)==='waok|aviso'){await io.responder({texto:'👍'});return}
  // Ubicar el potrero (Lau, ronda 5, E2): eligió el campo → el croquis y sus potreros para tocar.
  if(boton(m)?.startsWith('waub|')){await ayudarAUbicar(v,ctx,boton(m)!.split('|')[1],mensajeId,io);return}
  // «Ya está hecha» (el recordatorio de una tarea, 09/12): la cierra como la persona, con «Guardado» y Deshacer.
  if(boton(m)?.startsWith('watarea|')){await tareaHecha(v,ctx,boton(m)!,m,mensajeId,io);return}
  // Los botones del aviso de pagos y cobros (wa-avisos-diarios, 10/12): «Ya está», «Avisame mañana», «Ver detalle» y Deshacer.
  if(boton(m)?.startsWith('wavence|')){await botonVencimiento(v,ctx,boton(m)!,m,mensajeId,io);return}
  // Pendientes (TASK-077): se ofrecen una vez por día con contexto; «Sí» los muestra para guardar, «Mañana» los deja quietos.
  // Honesto (ronda 2; revisado el 10/12): el bot ya escribe solo los avisos diarios (pagos, cobros y tareas, a la hora
  // que elige cada uno), pero las cargas sin terminar no están entre ellos: no se promete un aviso a una hora.
  if(boton(m)==='wapend|luego'){await io.responder({texto:'Dale. Cuando quieras verlas, escribime «qué me quedó pendiente».'});return}
  if(boton(m)==='wapend|ver'){
    const ps=(await store.propuestas(v)).filter(p=>p.estado==='propuesta'||p.estado==='incompleta')
    await io.responder(ps.length?terminar(ctx,ps,ctx.fechaMensaje??ctx.hoy):{texto:'No te queda nada pendiente.'})
    return
  }
  // Las consultas del servidor y sus acciones (ronda 9). Lo que cambia datos va dentro de un turno: un reenvío no lo repite.
  if(botonConsulta(boton(m))){
    const id=boton(m)!,hoy=ctx.fechaMensaje??ctx.hoy,io2={crearTarea:(t:TareaPedida)=>crearTarea(v,ctx,mensajeId,t,hoy)}
    if(!botonEscribe(id)){await io.responder(await atenderBotonConsulta(v,ctx,hoy,id,io2));return}
    const turno=await store.iniciarTurno(v,mensajeId,m.interactive?.list_reply?.title??m.interactive?.button_reply?.title??'(opción)','texto')
    if(!turno.nuevo)return
    const r=await atenderBotonConsulta(v,ctx,hoy,id,io2).catch((e):Mensaje=>{if(e instanceof store.AccesoAsistente)throw e;console.error('botón de consulta',e);return {texto:'No pude hacerlo y no cambié nada. Probá de nuevo en un rato.'}})
    await io.responder(r);await store.finalizarTurno(v,mensajeId,{mensaje:r,secciones:[]}).catch(()=>{})
    return
  }
  // Una sola elección por pregunta: un segundo toque sobre las opciones del mismo mensaje no abre otra charla.
  if(boton(m)?.startsWith('waop|')&&m.context?.id&&!SOLO_MUESTRA.test(m.interactive?.button_reply?.title??m.interactive?.list_reply?.title??'')){
    const ya=await db.opcionYaElegida(v,m.context.id,mensajeId).catch(()=>null)
    if(ya&&!SOLO_MUESTRA.test(ya)){await io.responder({texto:`Ya elegiste «${ya}» en esa pregunta. Si querés cambiarlo, decímelo.`});return}
  }
  // Una opción tocada vuelve como si la hubiera escrito.
  if(boton(m)?.startsWith('waop|'))m={id:m.id,from:m.from,type:'text',text:{body:boton(m)!.slice(5)}}
  // Al instante, sin modelo (A1, A3): un saludo solo o el pedido de ayuda.
  if(m.type==='text'&&m.text?.body){
    const dijo=m.text.body
    if(esSaludo(dijo)){await io.responder({texto:respuestaSaludo(ctx.nombre),botones:OPCIONES_INICIO});return}
    if(esPedidoDeAyuda(dijo)){await io.responder({texto:respuestaAyuda(ctx.campos),botones:OPCIONES_INICIO});return}
    // «¿En qué nos quedamos?» (ronda 4, H1: «resumen largo y tedioso»): lo que quedó sin terminar, en una tarjeta.
    if(esPedidoDePendientes(dijo)){
      const ps=(await store.propuestas(v)).filter(p=>p.estado==='propuesta'||p.estado==='incompleta')
      if(!ps.length){await io.responder({texto:'No te queda nada sin terminar ✅'});return}
      const t=tarjeta(ps)
      // Con una sola cosa a medias, a un toque: completarla o descartarla (ronda 5, A5: «no da botón de acción»).
      const sola=ps.length===1&&ps[0].estado==='incompleta'?ps[0]:null
      if(sola&&costoDe(sola)){await io.responder(mostrar(ctx,sola,ctx.fechaMensaje??ctx.hoy));return}
      const botones=sola?[{id:`waop|Quiero completar: ${partes(sola).que}`.slice(0,200),titulo:'Completarla'},{id:`waas|no|${sola.id}|${sola.revision}`,titulo:'Descartarla'}]:t.botones
      await io.responder({...t,botones,texto:`${ps.length===1?'Te queda *1 cosa* sin terminar:':`Te quedan *${ps.length} cosas* sin terminar:`}\n\n${t.texto.replace(/\nDecímelo y la completo\.$/,'')}`});return
    }
    // Un «gracias» se contesta con 👍 sobre su mensaje, sin texto (ronda 3, C3).
    if(esAgradecimiento(dijo)){await meta.reaccionar(v.telefono,m.id,'👍');return}
    if(await costoEscrito(v,ctx,mensajeId,dijo,io))return
    // «sí», «guardalas», «confirmá todas» justo a la tarjeta: guarda lo que esa tarjeta ofrecía (ronda 3, E3).
    if(esConfirmacionDeGuardar(dijo)){
      const ofrecidas=await db.propuestasOfrecidas(v).catch(()=>[])
      const ps=ofrecidas.length?await delGrupo(v,ofrecidas.map(x=>x.length>17?`${x.slice(0,8)}.${x.split('.')[1].slice(0,8)}`:x)):null
      if(ps){await io.responder(await guardarYSeguir(v,mensajeId,ps));return}
    }
    // Las opciones del saludo tienen la respuesta lista (ronda 2: «debería tener las respuestas ya armadas»).
    if(dijo==='Quiero cargar algo'){await io.responder({texto:PREGUNTA_CARGAR});return}
    if(dijo==='Mandame el mapa'){const r=await elegirMapa(v).catch(()=>null);if(r){await io.responder(r);return}}
    if(dijo==='Quiero mandar una boleta'){await io.responder({texto:'Dale, mandame la foto o el PDF por acá 📷'});return}
    if(await pagoConMonto(v,ctx,mensajeId,dijo,io))return
    const directa=await atajo(v,ctx,mensajeId,dijo)
    if(directa){await io.responder(directa);return}
    if(esPedidoDeResumen(dijo)){
      // Quien sólo avisa no ve el resumen: se le dice simple y se le deja lo que sí puede hacer (03/12, V4).
      const n=await store.conAlcance(v,async(_tx,x)=>x)
      if(cargaSeccion(n,'campos')&&!veSeccion(n,'campos')){await io.responder({texto:'El resumen del campo lo ve el dueño de la cuenta. Vos podés avisarme lo que ves en la recorrida 👇\n\nEscribime o mandame un audio: un potrero sin agua, un eléctrico cortado, un animal caído o la lluvia.',
        botones:[{id:'waop|Quiero avisar algo del campo',titulo:'Avisar algo'},{id:'waop|Quiero cargar la lluvia',titulo:'Cargar la lluvia'}]});return}
    }
  }
  // Ronda 7: completar el dato que faltaba con un toque (campo, si se pagó, categoría, fecha), sin volver al modelo.
  if(boton(m)?.startsWith('waco|')){
    // Rearmar una carga escribe una propuesta: va dentro de un turno, como un mensaje. Un reenvío del mismo toque no repite nada.
    const turno=await store.iniciarTurno(v,mensajeId,m.interactive?.list_reply?.title??m.interactive?.button_reply?.title??'(opción)','texto').catch(()=>null)
    if(!turno?.nuevo)return
    const responder=async(x:Mensaje)=>{await io.responder(x);await store.finalizarTurno(v,mensajeId,{mensaje:x,secciones:[]}).catch(()=>{})}
    const [,marcaP,clave,valor]=boton(m)!.split('|'),[a,b]=(marcaP??'').split('.'),hoy=ctx.fechaMensaje??ctx.hoy
    const p=(await store.propuestas(v)).find(x=>a&&b&&x.id.startsWith(a)&&x.revision.startsWith(b)&&['propuesta','incompleta'].includes(x.estado))
    if(!p){await responder({texto:'Esa carga ya cambió. Contámela de nuevo y la armo.'});return}
    if(clave==='igual'){await responder(await costoIgual(v,ctx,mensajeId,p,valor==='si'));return}
    const cambios:Record<string,unknown>={}
    if(clave==='campo')cambios.campo=ctx.campos.find(c=>c.id===valor)?.nombre
    else if(clave==='categoria')cambios.categoria_gasto=ctx.categoriasGasto.find(c=>c.id===valor)?.nombre
    else if(clave==='categoria_ingreso')cambios.categoria_ingreso=valor
    else if(clave==='pago'&&['campo','yo','a_pagar'].includes(valor))cambios.pago=valor
    else if(clave==='monto'&&Number(valor)>0&&(p.datos as {faltantes?:string[]}).faltantes?.includes('monto_dudoso'))cambios.monto=Number(valor)
    else if(clave==='cobro'&&['cobrado','a_cobrar'].includes(valor))cambios.cobro=valor
    else if(clave==='motivo'&&['muerte','venta'].includes(valor))cambios.motivo=valor
    else if(clave==='fecha'&&esFecha(valor)&&valor>=hoy)cambios.vencimiento=valor
    else if(clave==='responsable'&&((p.datos as {opciones?:{responsable?:{id:string}[]}}).opciones?.responsable??[]).some(x=>x.id===valor))cambios.responsable=valor
    if(!Object.values(cambios).some(Boolean)){await responder({texto:'Esa opción ya no está disponible. Decímelo escrito y lo completo.'});return}
    const r=await reproponer(v,ctx,mensajeId,p,cambios).catch(e=>({error:e instanceof Error?e.message:String(e)}))
    if('error' in r){console.error('completar',r.error);await responder({texto:'No pude completar esa carga. Decímelo escrito y la armo de nuevo.'});return}
    await responder(seGuardaSolo(r)?await guardarYSeguir(v,mensajeId,[r]):mostrar(ctx,r,hoy));return
  }
  // Ronda 7 (A7, A8): las salidas de un choque con Hacienda.
  {
    const [pre,accion,id,revision,potreroId]=(boton(m)??'').split('|')
    if(pre==='waas'&&['ajustar','anotar','otrop','potrero','igual'].includes(accion)&&idValido(id??'')&&idValido(revision??'')){
      const turno=await store.iniciarTurno(v,mensajeId,m.interactive?.list_reply?.title??m.interactive?.button_reply?.title??'(opción)','texto').catch(()=>null)
      if(!turno?.nuevo)return
      const responder=async(x:Mensaje)=>{await io.responder(x);await store.finalizarTurno(v,mensajeId,{mensaje:x,secciones:[]}).catch(()=>{})}
      const hoy=ctx.fechaMensaje??ctx.hoy
      const p=(await store.propuestas(v)).find(x=>x.id===id&&x.revision===revision&&x.estado==='propuesta')
      if(!p){await responder({texto:'Esa carga ya cambió. Contámela de nuevo y la armo.'});return}
      const d=p.datos as {tipo?:string;choque?:Choque;descripcion?:string}
      const c=d.choque
      if(accion==='igual'){
        await store.descartarPropuesta(v,p.id,p.revision)
        await responder(await conLoQueSigue(v,mensajeId,'👍 Listo, no lo anoto de nuevo.'));return
      }
      if(accion==='otrop'&&c){
        const filas=c.otros.slice(0,9).map(o=>({id:`waas|potrero|${p.id}|${p.revision}|${o.id}`,titulo:[...`${o.potrero} · ${o.cabezas} ${o.cabezas===1?c.categoria:plurales(c.categoria)}`].slice(0,24).join(''),detalle:o.campo}))
        await responder({texto:`📍 *¿En qué potrero fue?*\nEstos tienen ${plurales(c.categoria)} cargad${FEMENINAS.has(c.categoria)?'as':'os'}.`,
          lista:{boton:'Elegir potrero',filas:[...filas,{id:`waop|Fue en otro potrero, no en el ${c.potrero.nombre}`.slice(0,200),titulo:'Otro potrero',detalle:'Decime cuál'}]}});return
      }
      let r:Propuesta|{error:string}|null=null
      if(accion==='ajustar'&&c&&c.hay>0)r=await reproponer(v,ctx,mensajeId,p,{cantidad:c.hay})
      if(accion==='potrero'&&c){
        const campo=ctx.campos.find(x=>x.potreros.some(y=>y.id===potreroId)),pot=campo?.potreros.find(y=>y.id===potreroId)
        if(campo&&pot)r=c.aviso
          // Un aviso de muerte en un potrero donde sí hay de esa categoría pasa a ser la salida (descuenta del rodeo).
          ?await reproponer(v,ctx,mensajeId,p,{potrero:pot.nombre,campo:campo.nombre,motivo:'muerte',categoria_animal:c.categoria,cantidad:c.dichos},{tipo:'salida'})
          :await reproponer(v,ctx,mensajeId,p,{potrero:pot.nombre,campo:campo.nombre})
      }
      if(accion==='anotar'){
        // Queda el aviso, sin tocar Hacienda: lo que pasó con su lugar, la categoría y cuántos.
        r=c&&d.tipo==='salida'
          ?await reproponer(v,ctx,mensajeId,p,{descripcion:partes(p).que,categoria_animal:c.categoria,cantidad:c.dichos,motivo:undefined},{tipo:'observacion',sinControles:true})
          :await reproponer(v,ctx,mensajeId,p,{},{sinControles:true})
        if(r&&!('error' in r)&&r.estado==='propuesta'){await responder(await guardarYSeguir(v,mensajeId,[r]));return}
      }
      if(!r||'error' in r){console.error('choque',accion,r&&'error' in r?r.error:'sin datos');await responder({texto:'No pude rearmar esa carga. Contámela de nuevo y la armo.'});return}
      await responder(mostrar(ctx,r,hoy));return
    }
  }
  if(botonAsistente(m)){
    const partesBoton=boton(m)!.split('|'),[,accion,id,revision]=partesBoton
    // Ronda 3: guardar, descartar, ver una por una o dejar para después todas las de una tarjeta.
    // Deshacer lo guardado (plan del 03/12): uno o el grupo, sólo lo propio y de las últimas 24 h.
    if(accion==='todas'&&id==='deshacer'&&partesBoton.length===4){
      const recientes=await store.confirmadasRecientes(v)
      const ps=revision.split(',').map(m=>{const [a,b]=m.split('.');return recientes.find(p=>p.id.startsWith(a)&&p.revision.startsWith(b))}).filter(Boolean) as Propuesta[]
      await io.responder({texto:await deshacer(v,ps)});return
    }
    if(accion==='todas'&&partesBoton.length===4&&['si','no','ver','luego'].includes(id)&&/^[0-9a-f]{8}\.[0-9a-f]{8}(,[0-9a-f]{8}\.[0-9a-f]{8}){0,9}$/i.test(revision)){
      const ps=await delGrupo(v,revision.split(','))
      if(!ps){const abiertas=await abiertasRecientes(v);await io.responder(abiertas.length?{...tarjeta(abiertas),texto:`Alguna de esas cargas cambió. Así quedaron:\n\n${tarjeta(abiertas).texto}`}:{texto:'Esas cargas ya cambiaron o no están disponibles.'});return}
      if(id==='si'){await io.responder(await guardarYSeguir(v,mensajeId,ps));return}
      if(id==='no'){
        let n=0;for(const p of ps)if(await store.descartarPropuesta(v,p.id,p.revision))n++
        await io.responder(await conLoQueSigue(v,mensajeId,n?`🗑️ ${n===1?'Descartada':`Descarté ${n === ps.length ? `las ${n}` : n}`}. No se guardó nada.`:'Esas cargas ya cambiaron.'));return
      }
      if(id==='luego'){await io.responder(await conLoQueSigue(v,mensajeId,`Quedan para después. Cuando quieras verlas, escribime «qué me quedó pendiente».`));return}
      const primera=ps[0]
      await io.responder({...tarjeta([primera]),texto:`${ps.length>1?`1 de ${ps.length}\n\n`:''}${tarjeta([primera]).texto}`});return
    }
    if(partesBoton.length!==4||!idValido(id)||!idValido(revision)){await io.responder({texto:'Ese botón no corresponde a una propuesta disponible.'});return}
    if(accion==='deshacer'){
      const p=(await store.confirmadasRecientes(v)).find(x=>x.id===id&&x.revision===revision)
      await io.responder({texto:p?await deshacer(v,[p]):'Eso ya no se puede deshacer desde acá (pasó más de un día o ya se deshizo). Corregilo en la app.'});return
    }
    const actual=(await store.propuestas(v)).find(p=>p.id===id&&p.revision===revision)
    if(accion==='sumar'){
      const s=(actual?.datos as {sumable?:Sumable}|undefined)?.sumable
      if(!actual||!s){await io.responder({texto:'Ese aviso ya cambió. Contame de nuevo qué viste y lo armo.'});return}
      const plan=await planDeSumar(v,actual,s,ctx.fechaMensaje??ctx.hoy).catch(e=>(console.error('plan de sumar',e),null))
      if(!plan){await io.responder({texto:'No pude armar el alta de ese animal. Lo dejo como aviso: tocá «Sólo anotar» o contame de nuevo.'});return}
      await io.responder(await guardarYSeguir(v,mensajeId,[plan]));return
    }
    if(accion==='ver'){
      await io.responder(actual?tarjeta([actual]):{texto:'Esa propuesta cambió. Pedime que te muestre las cargas pendientes.'})
      return
    }
    if(accion==='no'){
      const ok=await store.descartarPropuesta(v,id,revision)
      await io.responder(ok?await conLoQueSigue(v,mensajeId,`🗑️ Descartada${actual?`: ${partes(actual).que}`:''}. No se guardó nada.`):{texto:'Esa propuesta ya cambió o no está disponible para esta cuenta.'})
      return
    }
    if(accion==='luego'){
      await io.responder(actual?await conLoQueSigue(v,mensajeId,'Queda para después. Cuando quieras verla, escribime «qué me quedó pendiente».'):{texto:'Esa propuesta ya cambió o no está disponible.'})
      return
    }
    if(accion!=='si'){await io.responder({texto:'Ese botón ya no está disponible.'});return}
    if(actual){await io.responder(await guardarYSeguir(v,mensajeId,[actual]));return}
    // Ya no está abierta: el store dice por qué (guardada, corregida, sin permiso) sin ejecutar nada de nuevo.
    try{
      const r=await store.confirmarPropuesta(v,id,revision,(tx,p)=>ejecutarPropuesta(tx,v,p))
      await io.responder(r.estado==='confirmada'?await conLoQueSigue(v,mensajeId,`✅ *Guardado:* ${r.detalle}`):{texto:r.estado==='ya_confirmada'?'Esa carga ya estaba guardada. No la repetí.'
        :r.estado==='sin_permiso'?'Cambió tu permiso para esa carga. La propuesta quedó sin ejecutar.'
        :r.estado==='version_anterior'?'Ese botón es anterior a la corrección. Revisá la propuesta más reciente.'
        :'Esa propuesta ya no está disponible para confirmar en esta cuenta.'})
    }catch{
      const c=await store.resultadoPropuesta(v,id,revision).catch(()=>null)
      await io.responder({texto:c?.estado==='confirmada'?`La carga quedó registrada: ${c.resumen}.`
        :c?'No se confirmó esa carga. Revisemos la propuesta y los datos actuales antes de intentarlo de nuevo.'
        :'No pude comprobar el resultado de esa confirmación. Conservé su referencia para revisarla sin duplicar la carga.'})
    }
    return
  }
  let texto=m.text?.body??m.document?.caption??m.image?.caption??m.video?.caption??(m.type==='location'?'Compartí un punto en el mapa por WhatsApp.':'')
  const porAudio=m.type==='audio',entrada=porAudio?'audio':m.type==='image'?'foto':'texto'
  const turno=await store.iniciarTurno(v,mensajeId,texto,entrada)
  if(!turno.nuevo){
    // Nunca reejecutar automáticamente un turno con resultado o envío ambiguo.
    if(turno.respuesta&&turno.salida_estado==='pendiente'){
      const r=turno.respuesta as unknown as RespuestaGuardada
      const permite=await store.conAlcance(v,async(_tx,n)=>r.secciones.every(s=>veSeccion(n,s)))
      if(!permite)return
      if(await store.tomarSalida(v,mensajeId)){
        let ok=false
        try{
          await io.responder(r.mensaje)
          for(const pedido of r.mapas??[]){
            const n=await store.conAlcance(v,async(_tx,n)=>n)
            if(!veSeccion(n,'campos'))throw new store.AccesoAsistente()
            const datos=await db.datosMapa(v,pedido.campoId,veSeccion(n,'hacienda'))
            const imagen=datos&&await imagenMapa(datos,ctx.hoy,fetch,pedido.potreroId)
            if(!imagen)throw Error('La imagen requiere revisión')
            await io.enviarImagen(imagen.bytes,leyendaMapa(datos!,pedido.potreroId),pedido.campoId)
          }
          for(const id of r.archivos??[])await devolverOriginal(v,id)
          ok=true
        }finally{await store.terminarSalida(v,mensajeId,ok)}
      }
    }
    return
  }
  // Ronda 3 (B1, C3, D2): ⏳ sobre su mensaje mientras se piensa; se saca al responder. No frena nada si falla.
  const trabajando=meta.reaccionar(v.telefono,m.id,'⏳')
  let originalArchivado=false
  let respuesta:RespuestaGuardada
  // El campo de una carga sin potrero: después de responder se manda su croquis para ubicarlo (ronda 5, E2).
  let ubicarDespues:string|null=null
  const imagenes=new Map<string,{bytes:Uint8Array;caption:string;campoId:string;potreroId?:string}>()
  let herramientas:ReturnType<typeof herramientasAsistente>|undefined
  try{
    const media=m.audio??m.image??m.document??m.video??m.sticker
    const archivo=media?await recibirOriginal(v,mensajeId,media.id,m.document?.filename??
      (porAudio?'Audio.ogg':m.type==='image'?'Foto.jpg':m.type==='video'?'Video.mp4':'Adjunto')):null
    originalArchivado=archivo?.archivado??false
    if(porAudio){
      if(io.textoPrevio)texto=io.textoPrevio
      else if(archivo?.bytes&&archivo.mime)texto=await transcribir(archivo.bytes,archivo.mime,pistaTranscripcion(ctx))
      if(!texto.trim())throw new FalloAsistente('respuesta_invalida')
      await store.transcripcionGuardada(v,mensajeId,texto)
      if(archivo)await store.guardarEvidencia(v,mensajeId,{media:media!.id,nombre:archivo.evidencia.nombre,
        texto,estado:archivo.archivado?'archivada':'error'})
      // Por audio, el resumen de una semana sale igual que escrito: sin el modelo.
      const listo=async()=>{await trabajando;await meta.reaccionar(v.telefono,m.id,'')}
      if(await io.semanal?.(texto)){await store.finalizarTurno(v,mensajeId,{mensaje:{texto:'Le mandé el resumen semanal que pidió.'},secciones:[]});await listo();return}
      if(pideSoporte(texto)){const s=mensajeSoporte(Deno.env.get('WA_SOPORTE_NUMERO'),TEXTOS_SOPORTE.pidio);await store.finalizarTurno(v,mensajeId,{mensaje:s,secciones:[]} as unknown as Record<string,unknown>);await io.responder(s);await listo();return}
      const c=pasoEscrito(texto)?await costoAbierto(v,mensajeId):null,paso=c?.espera?pasoEscrito(texto):null
      const directa=c&&paso?await pasoAbierto(v,ctx,mensajeId,c,paso):await atajo(v,ctx,mensajeId,texto)
      if(directa){
        await store.finalizarTurno(v,mensajeId,{mensaje:directa,secciones:[]})
        if(await store.tomarSalida(v,mensajeId)){let ok=false;try{await io.responder(directa);ok=true}finally{await store.terminarSalida(v,mensajeId,ok);await listo()}}
        return
      }
    }
    marcar(mensajeId,'turno_y_original')
    const historia=await store.historial(v,mensajeId)
    marcar(mensajeId,'historial')
    const costo=await costoAbierto(v,mensajeId).catch(e=>{if(e instanceof store.AccesoAsistente)throw e;console.error('costo de la tarea',e);return null})
    herramientas=herramientasAsistente(v,ctx,mensajeId,{mensaje:texto,tareaCosto:costo?.tarea,ubicacion:m.type==='location'?m.location:undefined,historial:historia,consultar:io.consultar,
      leer:(e,desde)=>leerOriginal(v,e,desde),
      mapa:async(campoId,potreroId)=>{
        // Tope de mapas por turno (TASK-077): con el satélite, cuatro en un turno agotaron la CPU de Edge el 26/11.
        if(imagenes.size>=MAPAS_POR_TURNO&&!imagenes.has(campoId+':'+(potreroId??'')))
          return {estado:'limite_mapas',detalle:'Ya preparé los mapas que entran en este mensaje. Ofrecé mandar el resto si lo pide; no digas que falló.'}
        const niveles=await store.conAlcance(v,async(_tx,n)=>n)
        if(!veSeccion(niveles,'campos')&&!cargaSeccion(niveles,'campos'))return {estado:'sin_permiso'}
        const datos=await mapaSegunAcceso(v,campoId,niveles)
        if(!datos)return {estado:'campo_no_disponible'}
        const imagen=await imagenMapa(datos,ctx.hoy,fetch,potreroId)
        if(!imagen)return {estado:'sin_geometria',potreros:datos.potreros.map(p=>p.nombre)}
        if(veSeccion(niveles,'hacienda'))herramientas?.seccionesLeidas.add('hacienda')
        const caption=leyendaMapa(datos,potreroId)+(imagen.faltantes.length?` Sin dibujo: ${imagen.faltantes.join(', ')}.`:'')
        imagenes.set(campoId+':'+(potreroId??''),{bytes:imagen.bytes,caption,campoId,potreroId})
        return {estado:'generado',faltantes:imagen.faltantes,
          potreros:datos.potreros.map(p=>p.nombre),referencias:(datos.infraestructura??[]).slice(0,60).map(e=>({tipo:e.tipo,nombre:e.apodo??e.nombre}))}
      },
    })
    const contexto=await herramientas.contexto()
    marcar(mensajeId,'contexto_modelo')
    const memoria=await memoriaDeTrabajo(v,ctx,mensajeId,texto,m.context?.id,herramientas.referenciaDe)
    const limiteModelo=AbortSignal.timeout(60_000)
    const contenido=[{type:'text',text:JSON.stringify({mensaje:texto,ubicacion_compartida:m.type==='location'&&!!m.location,tipo:porAudio?'audio transcripto':m.type,
      archivoActual:archivo?{nombre:archivo.evidencia.nombre,archivado:archivo.archivado}:null})}]
    const resultadosTurno:PasoAsistente['llamadas']=[]
    const resultado=await ejecutarAsistente({
      contenido,
      objetivoCaracteres:420,
      limiteCaracteres:()=>Math.max(1,(herramientas!.propuestasMostradas.size?950:3500)-enLaCuenta({texto:''},v.cuenta).texto.length-(archivo&&!archivo.archivado?150:0)),
      herramientas:herramientas.herramientas,pedir:async p=>{
        marcar(mensajeId,'herramientas')
        const r=await pedidoModelo(p,limiteModelo)
        marcar(mensajeId,'modelo')
        // Ronda 3: la carga la describe la tarjeta del servidor; ya no hay otra vuelta del modelo para redactar el cierre (E2 tardó 23 s).
        return r
      },
      ejecutar:herramientas.ejecutar,registrar:async p=>{await store.registrarPaso(v,mensajeId,p);resultadosTurno.push(...p.llamadas)},
      contexto:{hoy:ctx.fechaMensaje??ctx.hoy,productor:ctx.nombre,cuenta:v.cuenta??null,
        campos:ctx.campos.map(c=>({nombre:c.nombre,potreros:c.potreros.map(p=>p.nombre)})),
        categoriasGasto:ctx.categoriasGasto.map(c=>c.nombre),categoriasIngreso:['Venta de hacienda','Venta de cosecha','Otros ingresos'],historial:historia,archivos:contexto.archivos,
        // Lo que el sistema ya sabe y el modelo no tiene que preguntar (plan del 01/12, fase 1).
        ...memoria,
        ...(costo?{tarea_recien_hecha:{que:costo.tarea.que,campo:costo.tarea.campo,potrero:costo.tarea.potrero,ya_anotado:costo.tarea.previo?.resumen??null,ya_dijo:costo.tarea.abierta?.resumen??null}}:{})},
    })
    const pendientes=await store.propuestas(v)
    // Formato de WhatsApp y opciones como botones, lo hace el servidor (TASK-077).
    // El diseño lo pone el servidor (17/12): las piezas que marcó el modelo se arman con un solo formato y lo que rompa
    // las reglas se corrige antes de mandar. Lo corregido se anota para medir.
    const disenio=controlDiseno(formatoWhatsApp(armarRespuesta(sinSegun(resultado.texto))))
    if(disenio.correcciones.length)console.log('wa-diseno',JSON.stringify({mensaje:mensajeId,correcciones:disenio.correcciones,marcas:/^#\s*\p{L}+\s*:/mu.test(resultado.texto)}))
    const final=opcionesComoBotones(disenio.texto)
    // Ronda 7 (B2): la lista dice qué se elige («Elegir campo», «Elegir potrero»), no un «Elegir» suelto.
    // Si el modelo ofreció algunos campos, van todos los de la cuenta: se salteaba los últimos (ronda 9: 4 de 7).
    const ofrecidas=(final.botones??final.lista?.filas??[]).filter(o=>o.id.startsWith('waop|')).map(o=>o.id.slice(5))
    const nombresCampos=ctx.campos.map(c=>c.nombre)
    if(ofrecidas.length>1&&ofrecidas.length<nombresCampos.length&&ofrecidas.every(o=>nombresCampos.some(n=>norm(n)===norm(o)))){delete final.botones;final.lista={boton:'Elegir campo',filas:filasDeCampos(ctx,c=>`waop|${c.nombre}`)}}
    if(final.lista){
      const titulos=final.lista.filas.map(f=>f.titulo.toLowerCase()),es=(xs:string[])=>titulos.every(t=>xs.some(x=>x.toLowerCase().startsWith(t.replace(/…$/,''))))
      final.lista={...final.lista,boton:es(ctx.campos.map(c=>c.nombre))?'Elegir campo':es(ctx.campos.flatMap(c=>c.potreros.map(p=>p.nombre)))?'Elegir potrero':'Ver opciones'}
    }
    // En el orden en que se prepararon en este turno (el de la persona), no el de la base.
    const orden=[...herramientas.propuestasNuevas]
    const nuevas=pendientes.filter(p=>herramientas!.propuestasNuevas.has(p.id)).sort((a,b)=>orden.indexOf(a.id)-orden.indexOf(b.id))
    const vistas=pendientes.filter(p=>herramientas!.propuestasMostradas.has(p.id)&&!herramientas!.propuestasNuevas.has(p.id))
    const descartar=pendientes.filter(p=>herramientas!.aDescartar.has(p.id))
    let mensaje:Mensaje
    // La pregunta de un dato que falta va sola: sin el botón del mapa ni los pendientes de otros días (ronda 7, R8).
    let preguntaSola=false
    // Lo que costó la tarea que se acaba de cerrar: se guarda con su Deshacer; si falta algo que no se puede suponer, sólo eso.
    const suCosto=nuevas.length===1&&!descartar.length&&costoDe(nuevas[0])?nuevas[0]:null
    if(suCosto){mensaje=seGuardaSolo(suCosto)?await guardarYSeguir(v,mensajeId,[suCosto]):mostrar(ctx,suCosto,ctx.fechaMensaje??ctx.hoy);preguntaSola=true}
    else if(descartar.length){
      // E4: nunca descarta solo; pregunta con botones. El texto del modelo queda si no dice que ya lo hizo.
      const t=tarjetaDescartar(descartar)
      mensaje={...t,texto:juntar(/descart/i.test(final.texto)?'':sinPreguntaDeGuardar(final.texto),t.texto)}
    }else if(nuevas.length){
      // E2: «para avanzar se debe resolver lo de antes». Lo de recién va primero; lo nuevo queda y se muestra después.
      const antes=(await abiertasRecientes(v)).filter(p=>!herramientas!.propuestasNuevas.has(p.id))
      const t=antes.length?tarjeta(antes,{despues:true}):tarjeta(nuevas)
      // Una tarjeta que hay que resolver primero (choque, animal que no figura, repetido) habla sola: el texto del
      // modelo encima la contradecía o la repetía (ronda 7, A8: «No pude cargar la venta… la dejé como observación»).
      const habla=!antes.length&&nuevas.some(esPrioridad)
      mensaje={...t,texto:antes.length
        ?juntar(sinPreguntaDeGuardar(final.texto),`Antes de guardar esto, quedó sin resolver:\n\n${t.texto}`,'Después sigo con lo nuevo.')
        :habla?t.texto:juntar(sinPreguntaDeGuardar(final.texto),t.texto)}
      // Una carga sin potrero: se ayuda a ubicarlo (campo → croquis → potrero), sin texto abierto (ronda 5, E2).
      const sinPotrero=nuevas.map(p=>({p,o:opcionesParaUbicar(ctx,p)})).find(x=>x.o)
      // Ronda 7 (B2, B3): una sola carga a la que le falta un dato se ve como tarjeta, con la pregunta de ese dato y sus
      // opciones reales (campos, si se pagó, categorías, días para elegir). Reemplaza la pregunta suelta del modelo.
      const aCompletar=!antes.length&&!sinPotrero&&nuevas.length===1?preguntaFaltante(ctx,nuevas[0],ctx.fechaMensaje??ctx.hoy):null
      if(aCompletar){mensaje=aCompletar;preguntaSola=true}
      if(sinPotrero&&!antes.length&&!mensaje.botones?.length){
        if(sinPotrero.o!.campos)mensaje={texto:juntar(mensaje.texto.replace(/\nDecímelo y la completo\.$/,'').split(/\n{2,}/).filter(b=>!/\?/.test(b)&&!/campo|mapa|croquis/i.test(b)||/^⚠️/.test(b.trim())).join('\n\n'),'¿En qué campo fue? Te muestro el croquis para ubicar el potrero.'),lista:sinPotrero.o!.campos}
        else ubicarDespues=sinPotrero.o!.campoId!
      }
    }else if(vistas.some(p=>p.estado==='propuesta')){
      const t=tarjeta(vistas)
      mensaje={...t,texto:juntar(sinPreguntaDeGuardar(final.texto),t.texto)}
    }else if(pideContrato(resultado.texto))mensaje=contratoAlquiler(ctx,texto,await store.conAlcance(v,async(_tx,n)=>nivelDe(n,'plata')==='carga'))
    // Preguntó por sus tareas: cada una con sus salidas, no opciones del modelo que no cambian nada (ronda 9, B6: «Más adelante»).
    else if(herramientas.tareasVistas().length)mensaje=conTareas(final,herramientas.tareasVistas(),ctx.campos.length>1)
    else mensaje=final
    // Con un mapa, la leyenda ya dice qué es: se saca el «Acá tenés el mapa…» del modelo (banco del 03/12, Q3; Lau, B1:
    // «decir "acá tenés" suena muy agresivo»).
    if(imagenes.size&&!mensaje.botones?.length&&!mensaje.lista)mensaje={...mensaje,texto:mensaje.texto.split(/\n{2,}/).filter(b=>!/^(📍\s*)?\*?(ac[aá] (ten[eé]s|va)|ah[ií] (va|ten[eé]s|te mando))/i.test(b.trim())).join('\n\n').trim()}
    // Se habló de un solo campo y no salió un mapa: el botón «Mapa …» lo pone el servidor (C2: el del modelo mandaba el
    // campo sin marcar el potrero). Reemplaza las opciones del modelo que ofrecían el mapa.
    const lugares=[...herramientas.lugaresUsados.values()],campos=new Set(lugares.map(l=>l.campoId))
    const ofreceMapa=!!mensaje.botones?.some(b=>/mapa/i.test(b.titulo))&&!nuevas.length&&!vistas.length&&!descartar.length
    if(!preguntaSola&&(ofreceMapa||!mensaje.botones&&!mensaje.lista)&&!imagenes.size&&campos.size===1&&mensaje.texto.length<=1000
      &&veSeccion(await store.conAlcance(v,async(_tx,n)=>n),'campos')){
      const potreros=[...new Set(lugares.map(l=>l.potreroId).filter(Boolean))]
      // El botón dice de qué es el mapa (B4: tocó «Ver mapa» y le llegó Don Gilberto sin saberlo).
      const c=ctx.campos.find(x=>x.id===lugares[0].campoId),p=potreros.length===1?c?.potreros.find(x=>x.id===potreros[0]):undefined
      if(ofreceMapa)mensaje={texto:mensaje.texto.replace(/\n*[^\n]*\bmapa\b[^\n]*\?\s*$/i,'').trim()||mensaje.texto}
      mensaje={...mensaje,botones:[{id:`wamapa|${lugares[0].campoId}${p?'|'+p.id:''}`,titulo:[...`Mapa ${p?.nombre??c?.nombre??''}`.trim()].slice(0,20).join('')}]}
    }
    if(archivo&&!archivo.archivado)mensaje={...mensaje,texto:mensaje.texto+'\n\nEl original todavía no pudo archivarse. Su referencia y lo que recibí quedan para revisión.'}
    respuesta={mensaje,mapas:[...imagenes.values()].map(i=>({campoId:i.campoId,potreroId:i.potreroId})),
      archivos:herramientas.devoluciones.map(a=>a.id),secciones:[...herramientas.seccionesLeidas]}
    await store.finalizarTurno(v,mensajeId,respuesta as unknown as Record<string,unknown>)
  }catch(e){
    if(e instanceof store.AccesoAsistente)throw e
    // Si el que falla es el proveedor del modelo (sin crédito, caído, sobrecargado), se avisa al equipo con el motivo:
    // el productor recibe la disculpa, pero el problema es de todos los mensajes (03/12).
    // Cada falla avisa, una vez cada 30 min por persona: el equipo le escribe sin esperar que se queje (Lau, 30/12).
    const motivo=e instanceof FalloAsistente?(e.codigo==='proveedor'?`el modelo no responde (${e.detalle??'sin detalle'})`:`la respuesta falló (${e.codigo})`):`la respuesta falló (${e instanceof Error?e.message.slice(0,120):'sin detalle'})`
    await alertarEquipo(motivo,v,`asistente:${v.id}`,mensajeId).catch(()=>{})
    const pendientes=await store.propuestas(v).catch(()=>[])
    const propias=pendientes.filter(p=>herramientas?.propuestasMostradas.has(p.id))
    const pregunta=texto
    const asunto=porAudio?(texto.trim()?'La transcripción del audio quedó recibida.':'Recibí el audio, pero no pude obtener una transcripción legible.'):'No pude terminar esta respuesta.'
    const original=porAudio?(originalArchivado?' El original está archivado.':' El original todavía está pendiente de archivar.'):''
    const detalle=propias.length?' Las propuestas que alcancé a preparar siguen disponibles para revisar.':''
    respuesta={mensaje:(()=>{const texto=`${asunto}${original}${porAudio?' No pude terminar de revisar este turno.':''}${detalle} No hice cambios en los datos del campo.`;if(!propias.length)return mensajeSoporte(Deno.env.get('WA_SOPORTE_NUMERO'),porAudio?`${texto} Escribinos y lo resolvemos con vos.`:`${TEXTOS_SOPORTE.falla} No se guardó nada.`,pregunta);const t=tarjeta(propias);return {...t,texto:juntar(texto,t.texto)}})(),secciones:[]}
    await store.finalizarTurno(v,mensajeId,{...respuesta,error:e instanceof FalloAsistente?e.codigo:'interno'} as unknown as Record<string,unknown>,true)
  }
  // Si se revocó un permiso mientras razonaba, no enviar resultados viejos.
  const autorizado=await store.conAlcance(v,async(_tx,n)=>respuesta.secciones.every(s=>veSeccion(n,s)))
  if(!autorizado){
    respuesta={mensaje:{texto:'Cambió tu acceso mientras revisaba el mensaje. Conservé lo recibido; revisemos los permisos antes de mostrar esos datos.'},secciones:[]}
    await store.finalizarTurno(v,mensajeId,{...respuesta,error:'permiso_cambio'} as unknown as Record<string,unknown>,true)
    imagenes.clear()
  }
  if(!await store.tomarSalida(v,mensajeId))return
  let enviado=false
  marcar(mensajeId,'cierre')
  try{
    // Con un mapa y sin nada más que decir, va sólo la imagen (la leyenda dice qué es).
    if(respuesta.mensaje.texto.trim()||respuesta.mensaje.botones?.length||respuesta.mensaje.lista||!respuesta.mapas?.length)await io.responder(respuesta.mensaje)
    marcar(mensajeId,'envio_texto')
    for(const pedido of respuesta.mapas??[]){
      const imagen=imagenes.get(pedido.campoId+':'+(pedido.potreroId??''))
      if(!imagen)throw Error('La imagen preparada requiere revisión')
      await io.enviarImagen(imagen.bytes,imagen.caption,imagen.campoId)
    }
    for(const id of respuesta.archivos??[])await devolverOriginal(v,id)
    enviado=true
    if(ubicarDespues)await ayudarAUbicar(v,ctx,ubicarDespues,mensajeId,io).catch(e=>console.error('ubicar potrero',e))
  }finally{
    await store.terminarSalida(v,mensajeId,enviado)
    await trabajando;await meta.reaccionar(v.telefono,m.id,'')
  }
}