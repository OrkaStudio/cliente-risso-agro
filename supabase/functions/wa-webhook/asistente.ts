import { ejecutarAsistente,FalloAsistente,type PasoAsistente,type PedidoModelo,type RespuestaModelo } from '../_shared/wa/asistente.ts'
import { empresaEnPiloto,leerServicio } from '../_shared/wa/servicios.ts'
import { pistaTranscripcion } from '../_shared/wa/interpretar.ts'
import { cargaSeccion,veSeccion,type Seccion } from '../_shared/wa/permisos.ts'
import { hectareasDe,type MapaCampo } from '../_shared/wa/mapa.ts'
import type { Borrador,Contexto,Mensaje } from '../_shared/wa/tipos.ts'
import type { Vinculo } from './db.ts'
import * as db from './db.ts'
import * as meta from './meta.ts'
import * as store from './asistente-store.ts'
import { herramientasAsistente } from './asistente-herramientas.ts'
import { recibirOriginal,abrirOriginal,leerOriginal } from './asistente-archivos.ts'
import { ejecutarOperacion } from './asistente-operaciones.ts'
import { imagenMapa } from './mapa-imagen.ts'
import { transcribir } from './llm.ts'
import { enLaCuenta } from '../_shared/wa/cuentas.ts'
import { canalOriginal } from './asistente-medios.ts'
import { marcar } from './reloj.ts'
import { esAgradecimiento,esConfirmacionDeGuardar,esPedidoDeAyuda,esPedidoDeResumen,esSaludo,formatoWhatsApp,opcionesComoBotones,OPCIONES_INICIO,PREGUNTA_CARGAR,respuestaAyuda,respuestaSaludo,sinSegun } from '../_shared/wa/respuesta-whatsapp.ts'
import { elegirMapa,resumenDelCampo } from './resumen-campo.ts'

export const MODELO_ASISTENTE='claude-haiku-5-5'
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
}
const boton=(m:EntradaAsistente)=>m.interactive?.button_reply?.id??m.interactive?.list_reply?.id??m.button?.payload
export const botonAsistente=(m:EntradaAsistente)=>/^(?:waas|wamapa|waop|wapend)\|/.test(boton(m)??'')
const idValido=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)

type RespuestaGuardada={mensaje:Mensaje;mapas?:{campoId:string;potreroId?:string}[];archivos?:string[];secciones:Seccion[]}
type Propuesta=store.PropuestaAsistente

// ── Tarjetas de carga (ronda 3: D2, D3, E2, E3, E4) ─────────────────────────────────────────────────────────────
// Lau: «no se termina de entender lo que propone hacer», «repite lo mismo… está todo muy junto». La carga la muestra
// el servidor, siempre igual: qué (con un ícono), dónde y cuándo, una vez cada cosa, y los botones.
const ICONOS:[RegExp,string][]=[[/^lluvia/i,'🌧️'],[/^\$|\bgasto|\bfactura/i,'💵'],[/agua|aguada|bebedero|tanque|molino/i,'💧'],
  [/el[eé]ctric|alambr|boyero/i,'⚡'],[/vacun/i,'💉'],[/muri|muert|baja|alta de|movimiento|vaca|ternero|novillo|toro/i,'🐄'],[/pasto|verdeo|pastura/i,'🌾']]
const icono=(que:string)=>ICONOS.find(([r])=>r.test(que))?.[1]??'📝'
const FECHA=/^\d\d\/\d\d$/
/** «Lluvia de 18 mm · La Porteña · 30/11» → partes. Las propuestas de antes de la ronda 3 quedan enteras en «qué». */
function partes(p:Propuesta){const [que,...resto]=p.resumen.split(' · ');return {que,donde:resto.find(x=>!FECHA.test(x))??'',cuando:resto.find(x=>FECHA.test(x))??''}}
const marca=(p:Propuesta)=>`${p.id.slice(0,8)}.${p.revision.slice(0,8)}`
const grupo=(accion:'si'|'no'|'ver'|'luego',ps:Propuesta[])=>`waas|todas|${accion}|${ps.map(marca).join(',')}`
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
/** La tarjeta de lo que queda para guardar. `despues`: también se puede dejar para más tarde (hay algo nuevo esperando). */
function tarjeta(ps:Propuesta[],o:{despues?:boolean}={}):Mensaje{
  const listas=ps.filter(p=>p.estado==='propuesta'),incompletas=ps.filter(p=>p.estado==='incompleta')
  const falta=incompletas.length?`\n\nLe falta un dato a ${incompletas.length===1?`«${partes(incompletas[0]).que}»`:`${incompletas.length} cargas`}: decímelo y la completo.`:''
  if(listas.length===1){
    const p=listas[0],x=partes(p)
    return {texto:`${icono(x.que)} *${x.que}*${x.donde||x.cuando?`\n${[x.donde,x.cuando].filter(Boolean).join(' · ')}`:''}\n\nSi algo está mal, decímelo y lo corrijo.${falta}`,botones:[
      {id:`waas|si|${p.id}|${p.revision}`,titulo:'Guardar'},{id:`waas|no|${p.id}|${p.revision}`,titulo:'Descartar'},
      ...(o.despues?[{id:`waas|luego|${p.id}|${p.revision}`,titulo:'Después'}]:[])]}
  }
  if(listas.length>1){
    const r=renglones(listas.slice(0,10)),n=Math.min(listas.length,10),l=listas.slice(0,10)
    return {texto:`📝 *${n} cargas para guardar*${r.comun?` · ${r.comun}`:''}\n\n${r.lineas.join('\n')}${falta}`,botones:[
      {id:grupo('si',l),titulo:`Guardar las ${n}`},
      o.despues?{id:grupo('luego',l),titulo:'Después'}:{id:grupo('ver',l),titulo:'Una por una'},
      {id:grupo('no',l),titulo:`Descartar las ${n}`}]}
  }
  return {texto:incompletas.length?`Le falta un dato a ${incompletas.length===1?`«${partes(incompletas[0]).que}»`:`${incompletas.length} cargas`}: decímelo y la completo.`:'No queda nada para guardar.'}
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
/** Guarda una por una (cada una con su permiso y su revisión) y lo dice en una tarjeta: qué quedó, dónde verlo y qué implica. */
async function guardar(v:Vinculo,ps:Propuesta[]):Promise<string>{
  const hechas:Propuesta[]=[],fallas:string[]=[]
  for(const p of ps){
    try{
      const r=await store.confirmarPropuesta(v,p.id,p.revision,(tx,x)=>ejecutarOperacion(tx,v,x))
      if(r.estado==='confirmada'||r.estado==='ya_confirmada')hechas.push(p)
      else fallas.push(`${partes(p).que}: ${r.estado==='sin_permiso'?'cambió tu permiso':'cambió antes de guardarla'}`)
    }catch{
      const c=await store.resultadoPropuesta(v,p.id,p.revision).catch(()=>null)
      if(c?.estado==='confirmada')hechas.push(p);else fallas.push(`${partes(p).que}: no pude comprobar si se guardó`)
    }
  }
  const secciones=[...new Set(hechas.map(p=>SECCION[p.seccion]))]
  const donde=secciones.length?`\n\nLo ves en la app, en *${secciones.join('* y *')}*.`:''
  const nota=hechas.some(p=>(p.datos as {tipo?:string}).tipo==='nota'&&p.seccion==='hacienda')?'\nQuedó como nota: la hacienda no cambia.':''
  const ok=hechas.length===1?(()=>{const x=partes(hechas[0]);return `✅ *Guardado:* ${x.que}${x.donde||x.cuando?`\n${[x.donde,x.cuando].filter(Boolean).join(' · ')}`:''}`})()
    :hechas.length?`✅ *Guardé ${hechas.length} cargas*\n\n${renglones(hechas).lineas.join('\n')}`:''
  const mal=fallas.length?`${ok?'\n\n':''}⚠️ No se guardó:\n${fallas.map(f=>`• ${f}`).join('\n')}`:''
  return `${ok}${donde}${nota}${mal}`.trim()
}
/** Después de resolver algo, lo que seguía esperando (E2); si no hay nada y venía a cargar, se le vuelve a preguntar. */
async function conLoQueSigue(v:Vinculo,mensajeId:string,texto:string):Promise<Mensaje>{
  const sig=await abiertasRecientes(v).catch(()=>[])
  if(sig.length){const t=tarjeta(sig);return {...t,texto:`${texto}\n\n*Sigue:*\n${t.texto}`}}
  const seguir=await db.veniaACargar(v,mensajeId).catch(()=>false)
  return {texto:seguir?`${texto}\n\n${PREGUNTA_CARGAR.replace(/^Dale\. /,'')}`:texto}
}
/** El texto del modelo sin la pregunta de confirmar (la tarjeta ya la hace) ni las opciones. */
function sinPreguntaDeGuardar(texto:string){
  return texto.split(/\n{2,}/).filter(b=>!/\?\s*$/.test(b.trim())||!/confirm|guard|cargo|registr|dejo list/i.test(b)).join('\n\n').trim()
}
const juntar=(...xs:string[])=>xs.map(x=>x.trim()).filter(Boolean).join('\n\n')

const ha=(x:number|null)=>x==null?'':`${x<10?x.toLocaleString('es-AR',{maximumFractionDigits:1}):Math.round(x).toLocaleString('es-AR')} ha`
/** «*7B* de La Porteña · 12 ha · 15 cabezas» o «*La Porteña* · 453 ha · 12 potreros · 138 cabezas» (ronda 3, B1 y C1). */
function leyendaMapa(datos:MapaCampo,potreroId?:string){
  const cab=(n:number|undefined)=>typeof n!=='number'?'':n?`${n} ${n===1?'cabeza':'cabezas'}`:'sin hacienda'
  const p=potreroId?datos.potreros.find(x=>x.id===potreroId):undefined
  if(p)return [`*${p.nombre}* de ${datos.nombre}`,ha(hectareasDe(p)),cab(p.cabezas)].filter(Boolean).join(' · ')
  const conCab=datos.potreros.filter(x=>typeof x.cabezas==='number')
  const total=conCab.length?conCab.reduce((a,x)=>a+(x.cabezas??0),0):undefined
  return [`*${datos.nombre}*`,ha(hectareasDe({hectareas:datos.hectareas})),`${datos.potreros.length} ${datos.potreros.length===1?'potrero':'potreros'}`,
    total===0?'sin hacienda cargada':cab(total)].filter(Boolean).join(' · ')
}
/** «Ver mapa» (TASK-077): lo resuelve el servidor con los datos del momento, sin volver a llamar al modelo. */
async function verMapa(v:Vinculo,ctx:Contexto,id:string,mensajeId:string,io:{responder:(m:Mensaje)=>Promise<void>;enviarImagen:(bytes:Uint8Array,caption:string,campoId:string)=>Promise<void>}){
  const [,campoId,potreroId]=id.split('|')
  const campo=idValido(campoId)?ctx.campos.find(c=>c.id===campoId):undefined
  if(!campo||(potreroId&&(!idValido(potreroId)||!campo.potreros.some(p=>p.id===potreroId)))){await io.responder({texto:'Ese mapa ya no está disponible. Pedime el campo que querés ver.'});return}
  const niveles=await store.conAlcance(v,async(_tx,n)=>n)
  if(!veSeccion(niveles,'campos')){await io.responder({texto:'Tu acceso no incluye ver los campos de esta cuenta.'});return}
  // Sin acuse de texto (ronda 3, B1 y C3: llegaba junto con el mapa y no sumaba): el «escribiendo…» alcanza, tarda ~2 s.
  const datos=await db.datosMapa(v,campo.id,veSeccion(niveles,'hacienda'))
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
/** «Quedaron 3 avisos de La Porteña del 13/11 sin guardar…»: con contexto, para que se entienda de qué se habla. */
function textoPendientes(ps:store.PropuestaAsistente[]){
  const fechas=[...new Set(ps.map(p=>p.fecha).filter(Boolean))].map(f=>f!.slice(8,10)+'/'+f!.slice(5,7))
  const lineas=ps.slice(0,5).map(p=>`• ${p.resumen.replace(/\s+/g,' ').slice(0,90)}`)
  return `Quedaron ${ps.length===1?'una carga':`${ps.length} cargas`} sin terminar${fechas.length===1?` del ${fechas[0]}`:''}:\n\n${lineas.join('\n')}${ps.length>5?`\n• y ${ps.length-5} más`:''}`
}
const BOTONES_PENDIENTES=[{id:'wapend|ver',titulo:'Sí, terminarlas'},{id:'wapend|luego',titulo:'Mañana'}]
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
}):Promise<void> {
  if(m.from!==v.telefono)throw new store.AccesoAsistente()
  if(boton(m)?.startsWith('wamapa|')){await verMapa(v,ctx,boton(m)!,mensajeId,io);return}
  // Pendientes (TASK-077): se ofrecen una vez por día con contexto; «Sí» los muestra para guardar, «Mañana» los deja quietos.
  // Honesto (ronda 2): el bot todavía no escribe solo, así que no promete un aviso a una hora.
  if(boton(m)==='wapend|luego'){await io.responder({texto:'Dale. Mañana, la primera vez que me escribas, te las muestro.'});return}
  if(boton(m)==='wapend|ver'){
    const ps=(await store.propuestas(v)).filter(p=>p.estado==='propuesta'||p.estado==='incompleta')
    await io.responder(ps.length?tarjeta(ps):{texto:'No te queda nada pendiente.'})
    return
  }
  // Una opción tocada vuelve como si la hubiera escrito.
  if(boton(m)?.startsWith('waop|'))m={id:m.id,from:m.from,type:'text',text:{body:boton(m)!.slice(5)}}
  // Al instante, sin modelo (A1, A3): un saludo solo o el pedido de ayuda.
  if(m.type==='text'&&m.text?.body){
    const dijo=m.text.body
    if(esSaludo(dijo)){await io.responder({texto:respuestaSaludo(ctx.nombre),botones:OPCIONES_INICIO});return}
    if(esPedidoDeAyuda(dijo)){await io.responder({texto:respuestaAyuda(ctx.campos),botones:OPCIONES_INICIO});return}
    // Un «gracias» se contesta con 👍 sobre su mensaje, sin texto (ronda 3, C3).
    if(esAgradecimiento(dijo)){await meta.reaccionar(v.telefono,m.id,'👍');return}
    // «sí», «guardalas», «confirmá todas» justo a la tarjeta: guarda lo que esa tarjeta ofrecía (ronda 3, E3).
    if(esConfirmacionDeGuardar(dijo)){
      const ofrecidas=await db.propuestasOfrecidas(v).catch(()=>[])
      const ps=ofrecidas.length?await delGrupo(v,ofrecidas.map(x=>x.length>17?`${x.slice(0,8)}.${x.split('.')[1].slice(0,8)}`:x)):null
      if(ps){await io.responder(await conLoQueSigue(v,mensajeId,await guardar(v,ps)));return}
    }
    // Las opciones del saludo tienen la respuesta lista (ronda 2: «debería tener las respuestas ya armadas»).
    if(dijo==='Quiero cargar algo'){await io.responder({texto:PREGUNTA_CARGAR});return}
    if(dijo==='Mandame el mapa'){const r=await elegirMapa(v).catch(()=>null);if(r){await io.responder(r);return}}
    if(esPedidoDeResumen(dijo)){const r=await resumenDelCampo(v,ctx.fechaMensaje??ctx.hoy).catch(e=>(console.error('resumen del campo',e),null));if(r){await io.responder(r);return}}
  }
  if(botonAsistente(m)){
    const partesBoton=boton(m)!.split('|'),[_,accion,id,revision]=partesBoton
    // Ronda 3: guardar, descartar, ver una por una o dejar para después todas las de una tarjeta.
    if(accion==='todas'&&partesBoton.length===4&&['si','no','ver','luego'].includes(id)&&/^[0-9a-f]{8}\.[0-9a-f]{8}(,[0-9a-f]{8}\.[0-9a-f]{8}){0,9}$/i.test(revision)){
      const ps=await delGrupo(v,revision.split(','))
      if(!ps){const abiertas=await abiertasRecientes(v);await io.responder(abiertas.length?{...tarjeta(abiertas),texto:`Alguna de esas cargas cambió. Así quedaron:\n\n${tarjeta(abiertas).texto}`}:{texto:'Esas cargas ya cambiaron o no están disponibles.'});return}
      if(id==='si'){await io.responder(await conLoQueSigue(v,mensajeId,await guardar(v,ps)));return}
      if(id==='no'){
        let n=0;for(const p of ps)if(await store.descartarPropuesta(v,p.id,p.revision))n++
        await io.responder(await conLoQueSigue(v,mensajeId,n?`🗑️ ${n===1?'Descartada':`Descarté ${n === ps.length ? `las ${n}` : n}`}. No se guardó nada.`:'Esas cargas ya cambiaron.'));return
      }
      if(id==='luego'){await io.responder(await conLoQueSigue(v,mensajeId,`Quedan para después. Mañana, la primera vez que me escribas, te las muestro.`));return}
      const primera=ps[0]
      await io.responder({...tarjeta([primera]),texto:`${ps.length>1?`1 de ${ps.length}\n\n`:''}${tarjeta([primera]).texto}`});return
    }
    if(partesBoton.length!==4||!idValido(id)||!idValido(revision)){await io.responder({texto:'Ese botón no corresponde a una propuesta disponible.'});return}
    const actual=(await store.propuestas(v)).find(p=>p.id===id&&p.revision===revision)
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
      await io.responder(actual?await conLoQueSigue(v,mensajeId,'Queda para después. Mañana, la primera vez que me escribas, te la muestro.'):{texto:'Esa propuesta ya cambió o no está disponible.'})
      return
    }
    if(accion!=='si'){await io.responder({texto:'Ese botón ya no está disponible.'});return}
    if(actual){await io.responder(await conLoQueSigue(v,mensajeId,await guardar(v,[actual])));return}
    // Ya no está abierta: el store dice por qué (guardada, corregida, sin permiso) sin ejecutar nada de nuevo.
    try{
      const r=await store.confirmarPropuesta(v,id,revision,(tx,p)=>ejecutarOperacion(tx,v,p))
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
    }
    marcar(mensajeId,'turno_y_original')
    const historia=await store.historial(v,mensajeId)
    marcar(mensajeId,'historial')
    herramientas=herramientasAsistente(v,ctx,mensajeId,{mensaje:texto,ubicacion:m.type==='location'?m.location:undefined,historial:historia,consultar:io.consultar,
      leer:(e,desde)=>leerOriginal(v,e,desde),
      mapa:async(campoId,potreroId)=>{
        // Tope de mapas por turno (TASK-077): con el satélite, cuatro en un turno agotaron la CPU de Edge el 26/11.
        if(imagenes.size>=MAPAS_POR_TURNO&&!imagenes.has(campoId+':'+(potreroId??'')))
          return {estado:'limite_mapas',detalle:'Ya preparé los mapas que entran en este mensaje. Ofrecé mandar el resto si lo pide; no digas que falló.'}
        const niveles=await store.conAlcance(v,async(_tx,n)=>n)
        if(!veSeccion(niveles,'campos'))return {estado:'sin_permiso'}
        const datos=await db.datosMapa(v,campoId,veSeccion(niveles,'hacienda'))
        if(!datos)return {estado:'campo_no_disponible'}
        const imagen=await imagenMapa(datos,ctx.hoy,fetch,potreroId)
        if(!imagen)return {estado:'sin_geometria',potreros:datos.potreros.map(p=>p.nombre)}
        if(veSeccion(niveles,'hacienda'))herramientas?.seccionesLeidas.add('hacienda')
        const potrero=datos.potreros.find(p=>p.id===potreroId)?.nombre
        const caption=leyendaMapa(datos,potreroId)+(imagen.faltantes.length?` Sin dibujo: ${imagen.faltantes.join(', ')}.`:'')
        imagenes.set(campoId+':'+(potreroId??''),{bytes:imagen.bytes,caption,campoId,potreroId})
        return {estado:'generado',faltantes:imagen.faltantes,
          potreros:datos.potreros.map(p=>p.nombre),referencias:(datos.infraestructura??[]).slice(0,60).map(e=>({tipo:e.tipo,nombre:e.apodo??e.nombre}))}
      },
    })
    const contexto=await herramientas.contexto()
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
        categoriasGasto:ctx.categoriasGasto.map(c=>c.nombre),historial:historia,archivos:contexto.archivos},
    })
    const pendientes=await store.propuestas(v)
    // Formato de WhatsApp y opciones como botones, lo hace el servidor (TASK-077).
    const final=opcionesComoBotones(formatoWhatsApp(sinSegun(resultado.texto)))
    // En el orden en que se prepararon en este turno (el de la persona), no el de la base.
    const orden=[...herramientas.propuestasNuevas]
    const nuevas=pendientes.filter(p=>herramientas!.propuestasNuevas.has(p.id)).sort((a,b)=>orden.indexOf(a.id)-orden.indexOf(b.id))
    const vistas=pendientes.filter(p=>herramientas!.propuestasMostradas.has(p.id)&&!herramientas!.propuestasNuevas.has(p.id))
    const descartar=pendientes.filter(p=>herramientas!.aDescartar.has(p.id))
    let mensaje:Mensaje
    if(descartar.length){
      // E4: nunca descarta solo; pregunta con botones. El texto del modelo queda si no dice que ya lo hizo.
      const t=tarjetaDescartar(descartar)
      mensaje={...t,texto:juntar(/descart/i.test(final.texto)?'':sinPreguntaDeGuardar(final.texto),t.texto)}
    }else if(nuevas.length){
      // E2: «para avanzar se debe resolver lo de antes». Lo de recién va primero; lo nuevo queda y se muestra después.
      const antes=(await abiertasRecientes(v)).filter(p=>!herramientas!.propuestasNuevas.has(p.id))
      const t=antes.length?tarjeta(antes,{despues:true}):tarjeta(nuevas)
      mensaje={...t,texto:antes.length
        ?juntar(sinPreguntaDeGuardar(final.texto),`Antes de guardar esto, quedó sin resolver:\n\n${t.texto}`,'Después sigo con lo nuevo.')
        :juntar(sinPreguntaDeGuardar(final.texto),t.texto)}
    }else if(vistas.length){
      const t=tarjeta(vistas)
      mensaje={...t,texto:juntar(sinPreguntaDeGuardar(final.texto),t.texto)}
    }else mensaje=final
    // Se habló de un solo campo y no salió un mapa: el botón «Mapa …» lo pone el servidor (C2: el del modelo mandaba el
    // campo sin marcar el potrero). Reemplaza las opciones del modelo que ofrecían el mapa.
    const lugares=[...herramientas.lugaresUsados.values()],campos=new Set(lugares.map(l=>l.campoId))
    const ofreceMapa=!!mensaje.botones?.some(b=>/mapa/i.test(b.titulo))&&!nuevas.length&&!vistas.length&&!descartar.length
    if((ofreceMapa||!mensaje.botones&&!mensaje.lista)&&!imagenes.size&&campos.size===1&&mensaje.texto.length<=1000
      &&veSeccion(await store.conAlcance(v,async(_tx,n)=>n),'campos')){
      const potreros=[...new Set(lugares.map(l=>l.potreroId).filter(Boolean))]
      // El botón dice de qué es el mapa (B4: tocó «Ver mapa» y le llegó Don Gilberto sin saberlo).
      const c=ctx.campos.find(x=>x.id===lugares[0].campoId),p=potreros.length===1?c?.potreros.find(x=>x.id===potreros[0]):undefined
      if(ofreceMapa)mensaje={texto:mensaje.texto.replace(/\n*[^\n]*\bmapa\b[^\n]*\?\s*$/i,'').trim()||mensaje.texto}
      mensaje={...mensaje,botones:[{id:`wamapa|${lugares[0].campoId}${p?'|'+p.id:''}`,titulo:[...`Mapa ${p?.nombre??c?.nombre??''}`.trim()].slice(0,20).join('')}]}
    }
    // Pendientes de antes: una vez por día, con contexto y con dos botones; nunca en cada respuesta (A1, A2, B5, C2).
    if(!mensaje.botones&&!mensaje.lista){
      const viejos=pendientes.filter(p=>!herramientas!.propuestasMostradas.has(p.id)&&p.fecha&&p.fecha<(ctx.fechaMensaje??ctx.hoy))
      if(viejos.length&&!await db.pendientesOfrecidosHoy(v).catch(e=>(console.error('pendientes ofrecidos',e),true))&&mensaje.texto.length<=600)
        mensaje={texto:`${mensaje.texto}\n\n${textoPendientes(viejos)}\n\n¿Las terminamos ahora?`,botones:BOTONES_PENDIENTES}
    }
    if(archivo&&!archivo.archivado)mensaje={...mensaje,texto:mensaje.texto+'\n\nEl original todavía no pudo archivarse. Su referencia y lo que recibí quedan para revisión.'}
    respuesta={mensaje,mapas:[...imagenes.values()].map(i=>({campoId:i.campoId,potreroId:i.potreroId})),
      archivos:herramientas.devoluciones.map(a=>a.id),secciones:[...herramientas.seccionesLeidas]}
    await store.finalizarTurno(v,mensajeId,respuesta as unknown as Record<string,unknown>)
  }catch(e){
    if(e instanceof store.AccesoAsistente)throw e
    const pendientes=await store.propuestas(v).catch(()=>[])
    const propias=pendientes.filter(p=>herramientas?.propuestasMostradas.has(p.id))
    const asunto=porAudio?(texto.trim()?'La transcripción del audio quedó recibida.':'Recibí el audio, pero no pude obtener una transcripción legible.'):'No pude terminar esta respuesta.'
    const original=porAudio?(originalArchivado?' El original está archivado.':' El original todavía está pendiente de archivar.'):''
    const detalle=propias.length?' Las propuestas que alcancé a preparar siguen disponibles para revisar.':''
    respuesta={mensaje:(()=>{const texto=`${asunto}${original}${porAudio?' No pude terminar de revisar este turno.':''}${detalle} No hice cambios en los datos del campo.`;if(!propias.length)return {texto};const t=tarjeta(propias);return {...t,texto:juntar(texto,t.texto)}})(),secciones:[]}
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
    await io.responder(respuesta.mensaje)
    marcar(mensajeId,'envio_texto')
    for(const pedido of respuesta.mapas??[]){
      const imagen=imagenes.get(pedido.campoId+':'+(pedido.potreroId??''))
      if(!imagen)throw Error('La imagen preparada requiere revisión')
      await io.enviarImagen(imagen.bytes,imagen.caption,imagen.campoId)
    }
    for(const id of respuesta.archivos??[])await devolverOriginal(v,id)
    enviado=true
  }finally{
    await store.terminarSalida(v,mensajeId,enviado)
    await trabajando;await meta.reaccionar(v.telefono,m.id,'')
  }
}