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
import { elegirMapa,resumenDelCampo } from './resumen-campo.ts'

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
export const botonAsistente=(m:EntradaAsistente)=>/^(?:waas|wamapa|waop|wapend|waub|waok)\|/.test(boton(m)??'')
const idValido=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)

type RespuestaGuardada={mensaje:Mensaje;mapas?:{campoId:string;potreroId?:string}[];archivos?:string[];secciones:Seccion[]}
type Propuesta=store.PropuestaAsistente

// ── Tarjetas de carga (ronda 3: D2, D3, E2, E3, E4) ─────────────────────────────────────────────────────────────
// Lau: «no se termina de entender lo que propone hacer», «repite lo mismo… está todo muy junto». La carga la muestra
// el servidor, siempre igual: qué (con un ícono), dónde y cuándo, una vez cada cosa, y los botones.
const ICONOS:[RegExp,string][]=[[/^lluvia/i,'🌧️'],[/^\$|\bgasto|\bfactura/i,'💵'],[/agua|aguada|bebedero|tanque/i,'💧'],
  [/el[eé]ctric|alambr|boyero/i,'⚡'],[/molino|ruido|roto|rota|tranquera/i,'🔧'],[/vacun/i,'💉'],[/muri|muert|baja|alta de|movimiento|vaca|ternero|novillo|toro/i,'🐄'],[/pasto|verdeo|pastura/i,'🌾']]
const icono=(que:string)=>ICONOS.find(([r])=>r.test(que))?.[1]??'📝'
const FECHA=/^\d\d\/\d\d$/
/** «Lluvia de 18 mm · La Porteña · 30/11» → partes. Las propuestas de antes de la ronda 3 quedan enteras en «qué». */
function partes(p:Propuesta){const [que,...resto]=p.resumen.split(' · ');return {que,donde:resto.find(x=>!FECHA.test(x))??'',cuando:resto.find(x=>FECHA.test(x))??''}}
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
const FALTA:Record<string,string>={potrero:'el potrero',campo:'el campo',milimetros:'los milímetros',monto:'el monto',categoria_del_gasto:'en qué se gastó',
  si_se_pago_y_quien_pago:'si se pagó',vencimiento:'cuándo hay que pagarlo',vacuna:'la vacuna',categoria_animal:'la categoría',cantidad:'cuántos son'}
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
type Sumable={categoria:string;cantidad:number;potreroId:string;potrero:string;campo?:string|null;descansa?:boolean;nota?:string|null}
/**
 * B1 (ronda 6): vio un animal de una categoría que no hay en ese potrero. Lau: «si el productor confirma, el bot debe
 * agregar ese animal al potrero, sacar el potrero de descanso y anotar lo que corresponda en la ficha». Se muestra el
 * plan y un solo toque lo hace todo; «Sólo anotar» deja la observación como estaba.
 */
function tarjetaSumable(p:Propuesta):Mensaje{
  const s=(p.datos as {sumable:Sumable}).sumable,x=partes(p),cat=s.cantidad===1?s.categoria:plurales(s.categoria)
  const lugar=`el ${s.potrero}${s.campo?` de ${s.campo}`:''}`,uno=s.cantidad===1
  const pasa=[`Alta de ${s.cantidad} ${cat} en el ${s.potrero}`,...(s.descansa?[`El ${s.potrero} sale de descanso: pasa a tener hacienda`]:[]),...(s.nota?[`En ${uno?'su ficha':'sus fichas'}: «${s.nota}»`]:[])]
  return {texto:`⚠️ En ${lugar} no figuran ${plurales(s.categoria)} en Hacienda. ¿${uno?'La sumo':'Los sumo'}?\n\n${cita(`${icono(x.que)} *${x.que}*`,[x.donde,x.cuando].filter(Boolean).join(' · '))}`
    +`\n\n*Si ${uno?'la':'los'} sumás, va a pasar:*\n${pasa.map(l=>`• ${l}`).join('\n')}`,
    botones:[{id:`waas|sumar|${p.id}|${p.revision}`,titulo:'Sumar y guardar'},{id:`waas|si|${p.id}|${p.revision}`,titulo:'Sólo anotar'},
      {id:`waop|Era otro potrero, no el ${s.potrero}`.slice(0,200),titulo:'Era otro potrero'}]}
}
const PLURALES:Record<string,string>={vaca:'vacas',vaquillona:'vaquillonas',ternero:'terneros',ternera:'terneras',novillo:'novillos',toro:'toros',oveja:'ovejas',cordero:'corderos',cordera:'corderas',carnero:'carneros',capon:'capones'}
const plurales=(c:string)=>PLURALES[c]??c+'s'
function tarjeta(ps:Propuesta[],o:{despues?:boolean}={}):Mensaje{
  // Lo que choca con lo registrado se resuelve primero, solo; el resto sigue después (ronda 6, B1: se guardaba con las demás).
  const sumable=ps.find(p=>p.estado==='propuesta'&&(p.datos as {sumable?:Sumable}).sumable)
  if(sumable){
    const t=tarjetaSumable(sumable),resto=ps.filter(p=>p!==sumable&&['propuesta','incompleta'].includes(p.estado)).length
    return resto?{...t,texto:`${t.texto}\n\n_Después te muestro ${resto===1?'la otra carga':`las otras ${resto} cargas`}._`}:t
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
/** Guarda una por una (cada una con su permiso y su revisión) y lo dice en una tarjeta: qué quedó, dónde verlo y qué implica. */
async function guardar(v:Vinculo,ps:Propuesta[]):Promise<{texto:string;hechas:Propuesta[]}>{
  const hechas:Propuesta[]=[],fallas:string[]=[]
  for(const p of ps){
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
  // Un gasto a pagar (la deuda, con su vencimiento) se ve en Agenda; uno pagado, en Plata (ronda 4, I2: «no sé dónde cargó el gasto»).
  const secciones=[...new Set(hechas.map(p=>(p.datos as {pago?:string}).pago==='a_pagar'?'Agenda':p.seccion==='campos'&&partes(p).donde?`Campos, en ${partes(p).donde.split(' de ').at(-1)}`:SECCION[p.seccion]))]
  const donde=secciones.length?`\n\nLo ves en la app, en *${secciones.join('* y *')}*.`:''
  const nota=hechas.some(p=>(p.datos as {tipo?:string}).tipo==='nota'&&p.seccion==='hacienda')?'\nQuedó como nota: la hacienda no cambia.':''
  const ok=hechas.length===1?(()=>{const x=partes(hechas[0]);return `✅ *Guardado*\n${cita(`${icono(x.que)} ${x.que}`,[x.donde,x.cuando].filter(Boolean).join(' · '))}`})()
    :hechas.length?`✅ *Guardé ${hechas.length} cargas*\n${cita(...renglones(hechas).lineas)}`:''
  const mal=fallas.length?`${ok?'\n\n':''}⚠️ No se guardó:\n${fallas.map(f=>`• ${f}`).join('\n')}`:''
  // Lo urgente que carga el equipo le llega al dueño (plan del 03/12). Nunca frena la respuesta a quien cargó.
  if(hechas.length)await avisos.avisarAlDueno(v,hechas.map(p=>{const x=partes(p);return {que:x.que,donde:x.donde,datos:p.datos as avisos.CargaHecha}}))
    .catch(e=>console.error('aviso al dueño',e instanceof Error?e.message:e))
  return {texto:`${ok}${donde}${nota}${mal}`.trim(),hechas}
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
  const deshacer=hechas.length===1?[{id:`waas|deshacer|${hechas[0].id}|${hechas[0].revision}`,titulo:'Deshacer'}]
    :hechas.length>1&&hechas.length<=10?[{id:grupo('deshacer',hechas),titulo:`Deshacer las ${hechas.length}`}]:undefined
  return conLoQueSigue(v,mensajeId,texto,deshacer)
}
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
export function lugaresDelMensaje(texto:string,campos:{nombre:string;potreros:{nombre:string}[]}[]){
  const esc=(x:string)=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const dice=(n:string)=>new RegExp(`(^|[^0-9a-záéíóúñ])${esc(n)}([^0-9a-záéíóúñ]|$)`,'i').test(texto)
  const porNombre=new Map<string,string[]>()
  for(const c of campos)for(const p of c.potreros)porNombre.set(p.nombre.toLowerCase(),[...(porNombre.get(p.nombre.toLowerCase())??[]),c.nombre])
  const potreros=[...porNombre.entries()].filter(([n])=>dice(n)).map(([n,cs])=>{
    const nombre=campos.flatMap(c=>c.potreros).find(p=>p.nombre.toLowerCase()===n)!.nombre
    return cs.length===1?{potrero:nombre,campo:cs[0]}:{potrero:nombre,ambiguo_entre:cs}
  })
  return {potreros,campos:campos.filter(c=>dice(c.nombre)).map(c=>c.nombre)}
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
    lugares_del_mensaje:lugaresDelMensaje(texto,ctx.campos),
    mensaje_citado:citado?{quien:citado.quien,fecha:citado.fecha,texto:citado.texto,archivo:archivoCitado}:null,
    ultima_pregunta_de_troppero:pregunta,
  }
}

/** Deshace lo guardado, al revés y en una transacción por carga. */
async function deshacer(v:Vinculo,ps:Propuesta[]):Promise<string>{
  if(!ps.length)return 'Eso ya no se puede deshacer desde acá. Corregilo en la app.'
  const ok:string[]=[],mal:string[]=[]
  for(const p of ps){
    const r=await store.deshacerPropuesta(v,p.id,(tx,rev)=>aplicarReversas(tx,v,rev)).catch(e=>(console.error('deshacer',p.id,e),{estado:'error' as const}))
    if(r.estado==='deshecha'||r.estado==='ya_deshecha')ok.push(partes(p).que);else mal.push(partes(p).que)
  }
  return [ok.length?`↩️ *Deshice ${ok.length===1?'la carga':`${ok.length} cargas`}*\n${cita(...ok)}\n\nVolvió todo a como estaba.`:'',
    mal.length?`⚠️ No pude deshacer: ${mal.join(', ')}. Corregilo en la app.`:''].filter(Boolean).join('\n\n')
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
  // Los avisos que quedaron en cola mientras no escribía (fuera de las 24 h de WhatsApp), antes de responder.
  await avisos.entregarPendientes(v).catch(e=>console.error('avisos en cola',e instanceof Error?e.message:e))
  if(boton(m)?.startsWith('wamapa|')){await verMapa(v,ctx,boton(m)!,mensajeId,io);return}
  // Aviso al dueño (util_aviso_carga_v1): «Ya lo sé» sólo acusa recibo.
  if(boton(m)==='waok|aviso'){await io.responder({texto:'👍'});return}
  // Ubicar el potrero (Lau, ronda 5, E2): eligió el campo → el croquis y sus potreros para tocar.
  if(boton(m)?.startsWith('waub|')){await ayudarAUbicar(v,ctx,boton(m)!.split('|')[1],mensajeId,io);return}
  // Pendientes (TASK-077): se ofrecen una vez por día con contexto; «Sí» los muestra para guardar, «Mañana» los deja quietos.
  // Honesto (ronda 2): el bot todavía no escribe solo, así que no promete un aviso a una hora.
  if(boton(m)==='wapend|luego'){await io.responder({texto:'Dale. Mañana, la primera vez que me escribas, te las muestro.'});return}
  if(boton(m)==='wapend|ver'){
    const ps=(await store.propuestas(v)).filter(p=>p.estado==='propuesta'||p.estado==='incompleta')
    await io.responder(ps.length?tarjeta(ps):{texto:'No te queda nada pendiente.'})
    return
  }
  // Una sola elección por pregunta: un segundo toque sobre las opciones del mismo mensaje no abre otra charla.
  if(boton(m)?.startsWith('waop|')&&m.context?.id){
    const ya=await db.opcionYaElegida(v,m.context.id,mensajeId).catch(()=>null)
    if(ya){await io.responder({texto:`Ya elegiste «${ya}» en esa pregunta. Si querés cambiarlo, decímelo.`});return}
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
      const botones=sola?[{id:`waop|Quiero completar: ${partes(sola).que}`.slice(0,200),titulo:'Completarla'},{id:`waas|no|${sola.id}|${sola.revision}`,titulo:'Descartarla'}]:t.botones
      await io.responder({...t,botones,texto:`${ps.length===1?'Te queda *1 cosa* sin terminar:':`Te quedan *${ps.length} cosas* sin terminar:`}\n\n${t.texto.replace(/\nDecímelo y la completo\.$/,'')}`});return
    }
    // Un «gracias» se contesta con 👍 sobre su mensaje, sin texto (ronda 3, C3).
    if(esAgradecimiento(dijo)){await meta.reaccionar(v.telefono,m.id,'👍');return}
    // «sí», «guardalas», «confirmá todas» justo a la tarjeta: guarda lo que esa tarjeta ofrecía (ronda 3, E3).
    if(esConfirmacionDeGuardar(dijo)){
      const ofrecidas=await db.propuestasOfrecidas(v).catch(()=>[])
      const ps=ofrecidas.length?await delGrupo(v,ofrecidas.map(x=>x.length>17?`${x.slice(0,8)}.${x.split('.')[1].slice(0,8)}`:x)):null
      if(ps){await io.responder(await guardarYSeguir(v,mensajeId,ps));return}
    }
    // Las opciones del saludo tienen la respuesta lista (ronda 2: «debería tener las respuestas ya armadas»).
    if(dijo==='Quiero cargar algo'){await io.responder({texto:PREGUNTA_CARGAR});return}
    if(dijo==='Mandame el mapa'){const r=await elegirMapa(v).catch(()=>null);if(r){await io.responder(r);return}}
    if(esPedidoDeResumen(dijo)){
      const r=await resumenDelCampo(v,ctx.fechaMensaje??ctx.hoy).catch(e=>(console.error('resumen del campo',e),null))
      if(r){await io.responder(r);return}
      // Quien sólo avisa no ve el resumen: se le dice simple y se le deja lo que sí puede hacer (03/12, V4).
      const n=await store.conAlcance(v,async(_tx,x)=>x)
      if(cargaSeccion(n,'campos')&&!veSeccion(n,'campos')){await io.responder({texto:'El resumen del campo lo ve el dueño de la cuenta. Vos podés avisarme lo que ves en la recorrida 👇\n\nEscribime o mandame un audio: un potrero sin agua, un eléctrico cortado, un animal caído o la lluvia.',
        botones:[{id:'waop|Quiero avisar algo del campo',titulo:'Avisar algo'},{id:'waop|Quiero cargar la lluvia',titulo:'Cargar la lluvia'}]});return}
    }
  }
  if(botonAsistente(m)){
    const partesBoton=boton(m)!.split('|'),[_,accion,id,revision]=partesBoton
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
      if(id==='luego'){await io.responder(await conLoQueSigue(v,mensajeId,`Quedan para después. Mañana, la primera vez que me escribas, te las muestro.`));return}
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
      await io.responder(actual?await conLoQueSigue(v,mensajeId,'Queda para después. Mañana, la primera vez que me escribas, te la muestro.'):{texto:'Esa propuesta ya cambió o no está disponible.'})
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
        if(!veSeccion(niveles,'campos')&&!cargaSeccion(niveles,'campos'))return {estado:'sin_permiso'}
        const datos=await mapaSegunAcceso(v,campoId,niveles)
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
        categoriasGasto:ctx.categoriasGasto.map(c=>c.nombre),historial:historia,archivos:contexto.archivos,
        // Lo que el sistema ya sabe y el modelo no tiene que preguntar (plan del 01/12, fase 1).
        ...memoria},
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
      // Una carga sin potrero: se ayuda a ubicarlo (campo → croquis → potrero), sin texto abierto (ronda 5, E2).
      const sinPotrero=nuevas.map(p=>({p,o:opcionesParaUbicar(ctx,p)})).find(x=>x.o)
      // Un gasto sin categoría: las de la cuenta como opciones, no un «decímelo» abierto (banco del 03/12, U6).
      const sinCategoria=nuevas.find(p=>p.estado==='incompleta'&&((p.datos as {faltantes?:string[]}).faltantes??[]).includes('categoria_del_gasto'))
      if(sinCategoria&&!antes.length&&!sinPotrero){
        const filas=ctx.categoriasGasto.slice(0,10).map(c=>({id:`waop|Es de ${c.nombre}`.slice(0,200),titulo:[...c.nombre].slice(0,24).join('')}))
        if(filas.length)mensaje={texto:juntar(mensaje.texto.replace(/\nDecímelo y la completo\.$/,''),'¿En qué se gastó?'),lista:{boton:'Elegir',filas}}
      }
      if(sinPotrero&&!antes.length&&!mensaje.botones?.length){
        if(sinPotrero.o!.campos)mensaje={texto:juntar(mensaje.texto.replace(/\nDecímelo y la completo\.$/,'').split(/\n{2,}/).filter(b=>!/\?/.test(b)&&!/campo|mapa|croquis/i.test(b)||/^⚠️/.test(b.trim())).join('\n\n'),'¿En qué campo fue? Te muestro el croquis para ubicar el potrero.'),lista:sinPotrero.o!.campos}
        else ubicarDespues=sinPotrero.o!.campoId!
      }
    }else if(vistas.some(p=>p.estado==='propuesta')){
      const t=tarjeta(vistas)
      mensaje={...t,texto:juntar(sinPreguntaDeGuardar(final.texto),t.texto)}
    }else mensaje=final
    // Con un mapa, la leyenda ya dice qué es: se saca el «Acá tenés el mapa…» del modelo (banco del 03/12, Q3; Lau, B1:
    // «decir "acá tenés" suena muy agresivo»).
    if(imagenes.size&&!mensaje.botones?.length&&!mensaje.lista)mensaje={...mensaje,texto:mensaje.texto.split(/\n{2,}/).filter(b=>!/^(📍\s*)?\*?(ac[aá] (ten[eé]s|va)|ah[ií] (va|ten[eé]s|te mando))/i.test(b.trim())).join('\n\n').trim()}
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
    // Si el que falla es el proveedor del modelo (sin crédito, caído, sobrecargado), se avisa al equipo con el motivo:
    // el productor recibe la disculpa, pero el problema es de todos los mensajes (03/12).
    if(e instanceof FalloAsistente&&e.codigo==='proveedor')await alertarEquipo(`el modelo no responde (${e.detalle??'sin detalle'})`,v,'proveedor').catch(()=>{})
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