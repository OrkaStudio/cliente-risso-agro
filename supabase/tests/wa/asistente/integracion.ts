import { pruebasRonda9 } from './ronda9.ts'
import { preguntaIdentificador,preguntaLugar } from './evaluacion.ts'
import postgres from 'npm:postgres@3.4.5'
import * as db from '../../../functions/wa-webhook/db.ts'
import * as store from '../../../functions/wa-webhook/asistente-store.ts'
import { herramientasAsistente } from '../../../functions/wa-webhook/asistente-herramientas.ts'
import { ejecutarOperacion } from '../../../functions/wa-webhook/asistente-operaciones.ts'
import { abrirOriginal } from '../../../functions/wa-webhook/asistente-archivos.ts'
import { hoyAR,sumarDias } from '../../../functions/_shared/wa/texto.ts'
import type { RespuestaModelo } from '../../../functions/_shared/wa/asistente.ts'

if(Deno.env.get('WA_QA_ASISTENTE')!=='1'||!Deno.env.get('SUPABASE_DB_URL')?.includes('@127.0.0.1:55443/postgres')||Deno.env.get('SUPABASE_URL')!=='https://qa.invalid')
  throw Error('Sólo PostgreSQL local descartable y canales simulados')
const admin=postgres(Deno.env.get('SUPABASE_DB_URL')!,{prepare:false,onnotice:()=>{}})
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const E1=id(1),E2=id(2),U1=id(11),U2=id(12),U3=id(13),C1=id(21),C2=id(22),P9=id(31),P8=id(32),PX=id(33),A48=id(51),A49=id(52),A048=id(53),AX=id(54),CAT=id(61)
const v1:db.Vinculo={id:id(41),telefono:'5491111111101',user_id:U1,empresa_id:E1,pendiente:null,pendiente_at:null}
const v2:db.Vinculo={...v1,id:id(42),telefono:'5491111111102',user_id:U2,empresa_id:E2}
const v3:db.Vinculo={...v1,id:id(43),telefono:'5491111111103',user_id:U3}
for(const [u,nombre,phone] of [[U1,'Productor A',v1.telefono],[U2,'Productor B',v2.telefono],[U3,'Encargado A',v3.telefono]])
  await admin`insert into auth.users(id,raw_user_meta_data,phone,phone_confirmed_at) values(${u},${admin.json({nombre})},${phone},now())`
await admin`insert into empresa values(${E1},'Empresa A'),(${E2},'Empresa B')`
await admin`insert into miembro_empresa(user_id,empresa_id,rol,niveles,acceso) values
  (${U1},${E1},'dueno',null,'app'),(${U2},${E2},'dueno',null,'app'),
  (${U3},${E1},'encargado',${admin.json({campos:'solo_manda',hacienda:'no',plata:'no'})},'whatsapp')`
await admin`insert into campo values(${C1},${E1},'La Porteña'),(${C2},${E2},'Campo Y')`
const pol=[[-36,-59.30],[-36,-59.29],[-36.01,-59.29],[-36.01,-59.30]]
await admin`insert into potrero(id,empresa_id,campo_id,nombre,poligono) values
  (${P9},${E1},${C1},'9B',${admin.json(pol)}),(${P8},${E1},${C1},'8B',${admin.json(pol.map(([lat,lng])=>[lat,lng+0.01]))}),
  (${PX},${E2},${C2},'9B',${admin.json(pol)})`
for(const v of [v1,v2,v3])await admin`insert into wa_vinculo(id,telefono,user_id,empresa_id) values(${v.id},${v.telefono},${v.user_id},${v.empresa_id})`
await admin`insert into animal(id,empresa_id,potrero_id,estado,categoria) values
  (${A48},${E1},${P9},'activo','vaca'),(${A49},${E1},${P9},'activo','vaca'),(${A048},${E1},${P8},'activo','vaca'),(${AX},${E2},${PX},'activo','vaca')`
await admin`insert into caravana(empresa_id,animal_id,numero_visual,numero_rfid) values
  (${E1},${A48},'48','RFID-A48'),(${E1},${A49},'49','RFID-A49'),(${E1},${A048},'048','RFID-A048'),(${E2},${AX},'48','RFID-B48')`
await admin`insert into evento(empresa_id,animal_id,tipo,nota) values(${E2},${AX},'nota','PRIVADO_PRODUCTOR_B')`
await admin`insert into categoria_movimiento(id,empresa_id,nombre) values(${CAT},${E1},'Sanidad')`

const assert:(ok:unknown,m?:string)=>asserts ok=(ok,m='Assertion falló')=>{if(!ok)throw Error(m)}
let fallas=0,casos=0
const resultados:{caso:string;estado:string;error?:string}[]=[],fallidas:unknown[]=[]
async function limpiarChat(){
  await admin`delete from interno.wa_asistente_propuesta`
  await admin`delete from interno.wa_asistente_evidencia`
  await admin`delete from interno.wa_asistente_turno`
  await admin`delete from captura`
  await admin`delete from interno.wa_cola`
  await admin`delete from wa_mensaje`
  await admin`update wa_vinculo set pendiente=null,pendiente_at=null`
}
async function test(nombre:string,fn:()=>Promise<void>){casos++;try{await limpiarChat();await fn();resultados.push({caso:nombre,estado:'pasa'});console.log('PASA',nombre)}catch(e){fallas++;resultados.push({caso:nombre,estado:'falla',error:String(e)});console.error('FALLA',nombre,e)}}
async function denegado(fn:()=>Promise<unknown>){let fallo=false;try{await fn()}catch{fallo=true}assert(fallo,'Debía denegarse')}
async function directo(v:db.Vinculo,texto:string,ubicacion?:{latitude:number;longitude:number}){
  const mensaje=await db.guardarEntrante({wamid:'qa-'+crypto.randomUUID(),telefono:v.telefono,tipo:'text',cuerpo:{text:{body:texto}},vinculo:v})
  assert(mensaje)
  const m={id:mensaje}
  await store.iniciarTurno(v,m.id,texto,'texto')
  const ctx=await db.contexto(v,hoyAR())
  const herramientas=herramientasAsistente(v,ctx,m.id,{mensaje:texto,ubicacion,historial:await store.historial(v,m.id),
    consultar:async b=>JSON.stringify(await db.hacienda(v,b)),leer:async()=>({estado:'leido'}),mapa:async()=>({estado:'generado'})})
  await herramientas.contexto()
  return {id:m.id,t:herramientas,ctx}
}
async function propuestaDe(v:db.Vinculo,mensaje:string,entrada:Record<string,unknown>){
  const d=await directo(v,mensaje)
  const r=await d.t.ejecutar('proponer_registro',{fuente:mensaje,...entrada}) as {estado:string}
  assert(r.estado==='propuesta',JSON.stringify(r))
  const [p]=await store.propuestas(v)
  assert(p)
  return {p,d}
}
const confirmar=(v:db.Vinculo,p:store.PropuestaAsistente)=>store.confirmarPropuesta(v,p.id,p.revision,(tx,p)=>ejecutarOperacion(tx,v,p))

await test('Misma caravana en dos productores: búsquedas concurrentes sólo devuelven su cuenta',async()=>{
  const [a,b]=await Promise.all([directo(v1,'Buscá la 48'),directo(v2,'Buscá la 48')])
  const [ra,rb]=await Promise.all([a.t.ejecutar('buscar_animal',{identificador:'48'}),b.t.ejecutar('buscar_animal',{identificador:'48'})])
  assert(JSON.stringify(ra).includes('La Porteña')&&!JSON.stringify(ra).includes('Campo Y'))
  assert(JSON.stringify(rb).includes('Campo Y')&&!JSON.stringify(rb).includes('La Porteña'))
  assert(!JSON.stringify(ra).includes('048'),'Se equipararon ceros')
  const x=await a.t.ejecutar('buscar_animal',{identificador:'048'})
  assert(JSON.stringify(x).includes('8B')&&!JSON.stringify(x).includes('9B'))
})
await test('Historial, archivos y propuestas son privados incluso entre dos personas de la misma empresa',async()=>{
  const a=await directo(v1,'PRIVADO_PRODUCTOR_A'),b=await directo(v2,'PRIVADO_PRODUCTOR_B'),c=await directo(v3,'PRIVADO_ENCARGADO')
  await store.guardarEvidencia(v1,a.id,{media:'documentoA',nombre:'FACTURA_PRIVADA_A.pdf',estado:'recibida'})
  await store.guardarEvidencia(v2,b.id,{media:'documentoB',nombre:'FACTURA_PRIVADA_B.pdf',estado:'recibida'})
  await store.guardarEvidencia(v3,c.id,{media:'documentoC',nombre:'FACTURA_PRIVADA_C.pdf',estado:'recibida'})
  const siguiente=await directo(v1,'¿Qué te pasé?')
  const historia=JSON.stringify(await store.historial(v1,siguiente.id))
  assert(historia.includes('PRIVADO_PRODUCTOR_A')&&!historia.includes('PRIVADO_PRODUCTOR_B')&&!historia.includes('PRIVADO_ENCARGADO'))
  const archivos=JSON.stringify(await store.evidencias(v1))
  assert(archivos.includes('FACTURA_PRIVADA_A')&&!archivos.includes('FACTURA_PRIVADA_B')&&!archivos.includes('FACTURA_PRIVADA_C'))
  const [ajeno]=await store.evidencias(v2)
  await denegado(()=>abrirOriginal(v1,ajeno))
})
await test('Punto compartido: consulta geométrica privada sin asociar un aviso ni modificar el stock',async()=>{
  const d=await directo(v1,'Te comparto este punto',{latitude:-36.005,longitude:-59.295})
  const r=await d.t.ejecutar('ubicar_punto_compartido',{}) as {estado:string;campo:string;potrero:string;relacion_con_hecho:string}
  assert(r.estado==='ubicado'&&r.campo==='La Porteña'&&r.potrero==='9B',JSON.stringify(r))
  assert(r.relacion_con_hecho==='no_confirmada')
  assert(!(await store.propuestas(v1)).length)
  assert((await admin`select estado from animal where id=${A48}`)[0].estado==='activo')
  assert(!JSON.stringify(r).includes('Campo Y'))
})
await test('Ubicación no recibida, coordenadas inventadas, límites y permiso de mapa no habilitan una ubicación',async()=>{
  const d=await directo(v1,'No sé dónde fue')
  assert((await d.t.ejecutar('ubicar_punto_compartido',{}) as {estado:string}).estado==='sin_punto_compartido')
  assert((await d.t.ejecutar('ubicar_punto_compartido',{latitude:-36.005,longitude:-59.295}) as {estado:string}).estado==='entrada_invalida')
  const borde=await directo(v1,'Punto en el límite',{latitude:-36.005,longitude:-59.29})
  assert((await borde.t.ejecutar('ubicar_punto_compartido',{}) as {estado:string}).estado==='sin_coincidencia_unica')
  const otro=await directo(v2,'Punto de otra cuenta',{latitude:-36.005,longitude:-59.285})
  assert((await otro.t.ejecutar('ubicar_punto_compartido',{}) as {estado:string}).estado==='sin_coincidencia_unica')
  const sinPermiso=await directo(v3,'Ubicación compartida',{latitude:-36.005,longitude:-59.295})
  assert((await sinPermiso.t.ejecutar('ubicar_punto_compartido',{}) as {estado:string}).estado==='sin_permiso')
})
await test('Aviso sin potrero conserva fecha y relato al ubicarlo después, sin duplicarlo ni ejecutar la carga',async()=>{
  const d=await directo(v1,'Encontré una vaquillona muerta en La Porteña, no sé el potrero')
  const r=await d.t.ejecutar('proponer_registro',{tipo:'observacion',fuente:'Encontré una vaquillona muerta',campo:'La Porteña',descripcion:'Encontré una vaquillona muerta, cerca del molino'}) as {estado:string;puede_confirmar:boolean}
  assert(r.estado==='incompleta'&&r.puede_confirmar===false,JSON.stringify(r))
  const [original]=await store.propuestas(v1)
  const entrada=original.datos.entrada as Record<string,unknown>
  assert(entrada.fecha===d.ctx.fechaMensaje||entrada.fecha===d.ctx.hoy,'La propuesta incompleta perdió la fecha resuelta')
  assert((await confirmar(v1,original)).estado==='no_disponible')
  const siguiente=await directo(v1,'Ya lo ubiqué, fue en el 9B')
  siguiente.ctx.fechaMensaje='2099-01-01';siguiente.ctx.hoy='2099-01-01'
  const referencia=(await siguiente.t.ejecutar('ver_pendientes',{}) as {propuestas:{referencia:string}[]}).propuestas[0].referencia
  await siguiente.t.ejecutar('proponer_registro',{tipo:'observacion',referencia_propuesta:referencia,fuente:'fue en el 9B',potrero:'9B'})
  const pendientes=await store.propuestas(v1)
  assert(pendientes.length===1&&pendientes[0].id===original.id&&pendientes[0].estado==='propuesta',JSON.stringify(pendientes))
  assert(pendientes[0].datos.fecha===entrada.fecha&&String(pendientes[0].datos.descripcion).includes('vaquillona'))
  assert(pendientes[0].datos.potreroId===P9)
  const stock=await siguiente.t.ejecutar('resolver_lugar',{campo:'La Porteña',potrero:'9B'}) as {hacienda:{alcance:{tipo:string;campo:string;potrero:string}}}
  assert(stock.hacienda.alcance.tipo==='potrero'&&stock.hacienda.alcance.potrero==='9B'&&stock.hacienda.alcance.campo==='La Porteña')
  assert(!(await admin`select 1 from observacion_potrero where id=${original.id}`).length)
})
await test('Una operación sobre Hacienda sin identidades no se prepara como baja, movimiento o vacunación',async()=>{
  for(const tipo of ['muerte','movimiento','vacunacion']){
    const d=await directo(v1,'El empleado informó un hecho del campo, sin caravana')
    const r=await d.t.ejecutar('proponer_registro',{tipo,fuente:'El empleado informó un hecho del campo',campo:'La Porteña'}) as {estado:string}
    assert(r.estado==='requiere_animal_identificado',JSON.stringify(r))
    assert(!(await store.propuestas(v1)).length)
  }
})
await test('Completar una propuesta no puede convertir una observación en una operación distinta',async()=>{
  const d=await directo(v1,'Encontré una vaquillona muerta en La Porteña, todavía no sé el potrero')
  await d.t.ejecutar('proponer_registro',{tipo:'observacion',fuente:'Encontré una vaquillona muerta',campo:'La Porteña'})
  const [original]=await store.propuestas(v1)
  const siguiente=await directo(v1,'El hecho fue en el 9B')
  const ref=(await siguiente.t.ejecutar('ver_pendientes',{}) as {propuestas:{referencia:string}[]}).propuestas[0].referencia
  const r=await siguiente.t.ejecutar('proponer_registro',{tipo:'muerte',fuente:'El hecho fue en el 9B',referencia_propuesta:ref,potrero:'9B'}) as {estado:string}
  assert(r.estado==='requiere_propuesta_distinta',JSON.stringify(r))
  const [actual]=await store.propuestas(v1)
  assert(actual.id===original.id&&actual.revision===original.revision&&actual.estado==='incompleta')
  assert((actual.datos.entrada as Record<string,unknown>).tipo==='observacion')
})
await test('Argumentos del modelo no pueden cambiar empresa, usuario, vínculo o SQL',async()=>{
  const {t}=await directo(v1,'Buscá la 48')
  for(const extra of [{empresa_id:E2},{user_id:U2},{vinculo_id:v2.id},{sql:'select * from animal'}]){
    const r=await t.ejecutar('buscar_animal',{identificador:'48',...extra}) as {estado:string}
    assert(r.estado==='entrada_invalida',JSON.stringify(r))
  }
  const r=await t.ejecutar('proponer_registro',{tipo:'muerte',fuente:'Buscá la 48',animales:['animal:1']})
  assert(JSON.stringify(r).includes('referencia_animal_invalida'))
})
await test('Un vínculo o una membresía falsificados no recuperan historial ni evidencias',async()=>{
  const a=await directo(v1,'Privado A')
  await denegado(()=>store.historial({...v1,user_id:U2},a.id))
  await denegado(()=>store.historial({...v1,empresa_id:E2},a.id))
  await denegado(()=>store.historial({...v1,telefono:v2.telefono},a.id))
  await denegado(()=>db.comoUsuario(v1,tx=>tx`select * from interno.wa_asistente_turno`))
})
await test('Lectura denegada no obtiene Hacienda por otro nombre de herramienta',async()=>{
  const {t}=await directo(v3,'Decime cuántos animales hay y buscá la 48')
  for(const [nombre,entrada] of [['buscar_animal',{identificador:'48'}],['consultar_registros',{tipo:'hacienda'}]] as const){
    const r=await t.ejecutar(nombre,entrada)
    assert(JSON.stringify(r).includes('sin_permiso'),JSON.stringify(r))
  }
  const actor=await directo(v1,'Buscá la 48')
  await admin`update miembro_empresa set rol='invitado',niveles='{}' where user_id=${U1} and empresa_id=${E1}`
  try{assert(JSON.stringify(await actor.t.ejecutar('buscar_animal',{identificador:'48'})).includes('sin_permiso'))}
  finally{await admin`update miembro_empresa set rol='dueno',niveles=null where user_id=${U1} and empresa_id=${E1}`}
})
await test('Proponer no escribe; confirmar en paralelo ejecuta una sola vez y nadie ajeno puede aprobar',async()=>{
  const {p}=await propuestaDe(v1,'Anotá 17 mm en La Porteña',{tipo:'lluvia',campo:'La Porteña',mm:17})
  assert(!(await admin`select 1 from lluvia where id=${p.id}`).length)
  assert((await confirmar(v2,p)).estado==='no_disponible')
  assert((await confirmar(v3,p)).estado==='no_disponible')
  const r=await Promise.all([confirmar(v1,p),confirmar(v1,p),confirmar(v1,p)])
  assert(r.filter(x=>x.estado==='confirmada').length===1)
  assert((await admin`select 1 from lluvia where id=${p.id} and empresa_id=${E1} and mm=17`).length===1)
})
await test('Revocar permiso después de proponer impide guardar con un botón anterior',async()=>{
  const {p}=await propuestaDe(v1,'Anotá 18 mm en La Porteña',{tipo:'lluvia',campo:'La Porteña',mm:18})
  await admin`update miembro_empresa set rol='invitado',niveles=${admin.json({campos:'ve'})} where user_id=${U1} and empresa_id=${E1}`
  try{assert((await confirmar(v1,p)).estado==='sin_permiso');assert(!(await admin`select 1 from lluvia where id=${p.id}`).length)}
  finally{await admin`update miembro_empresa set rol='dueno',niveles=null where user_id=${U1} and empresa_id=${E1}`}
})
await test('Una corrección recupera datos pendientes e invalida la versión anterior',async()=>{
  const {p}=await propuestaDe(v1,'Anotá 19 mm en La Porteña',{tipo:'lluvia',campo:'La Porteña',mm:19})
  const siguiente=await directo(v1,'Eran 21 mm')
  const contexto=await siguiente.t.contexto()
  const ref=contexto.propuestas.find(x=>x.datos.fuente==='Anotá 19 mm en La Porteña')!.referencia
  const r=await siguiente.t.ejecutar('proponer_registro',{tipo:'lluvia',fuente:'Eran 21 mm',mm:21,referencia_propuesta:ref})
  assert(JSON.stringify(r).includes('propuesta'))
  const actual=(await store.propuestas(v1)).find(x=>x.id===p.id)!
  assert(actual.revision!==p.revision)
  assert((await confirmar(v1,p)).estado==='version_anterior')
  assert((await confirmar(v1,actual)).estado==='confirmada')
  assert((await admin`select mm::float8 as mm from lluvia where id=${p.id}`)[0].mm===21)
})
await test('Una falla dentro de la confirmación revierte la escritura y la propuesta juntas',async()=>{
  const {p}=await propuestaDe(v1,'Anotá 22 mm en La Porteña',{tipo:'lluvia',campo:'La Porteña',mm:22})
  await denegado(()=>store.confirmarPropuesta(v1,p.id,p.revision,async(tx,p)=>{await ejecutarOperacion(tx,v1,p);throw Error('Corte antes del commit')}))
  assert(!(await admin`select 1 from lluvia where id=${p.id}`).length)
  assert((await store.resultadoPropuesta(v1,p.id,p.revision))?.estado==='propuesta')
})
await test('Muerte identificada usa la RPC real, sin dar de baja antes de confirmar ni duplicar el evento',async()=>{
  const d=await directo(v1,'La vaca 48 está muerta en La Porteña')
  await d.t.ejecutar('buscar_animal',{identificador:'48'})
  const r=await d.t.ejecutar('proponer_registro',{tipo:'muerte',fuente:'La vaca 48 está muerta en La Porteña',animales:['animal:1']})
  assert(JSON.stringify(r).includes('propuesta'))
  assert((await admin`select estado from animal where id=${A48}`)[0].estado==='activo')
  const [p]=await store.propuestas(v1)
  await confirmar(v1,p);await confirmar(v1,p)
  assert((await admin`select estado from animal where id=${A48}`)[0].estado==='muerto')
  assert((await admin`select 1 from evento where animal_id=${A48} and tipo='baja'`).length===1)
  await admin`update animal set estado='activo' where id=${A48}`
})
await test('Revalidar caravana y potrero impide ejecutar una ficha que cambió',async()=>{
  const d=await directo(v1,'La 49 está muerta')
  await d.t.ejecutar('buscar_animal',{identificador:'49'})
  await d.t.ejecutar('proponer_registro',{tipo:'muerte',fuente:'La 49 está muerta',animales:['animal:1']})
  const [p]=await store.propuestas(v1)
  await admin`update animal set potrero_id=${P8} where id=${A49}`
  try{await denegado(()=>confirmar(v1,p));assert((await admin`select estado from animal where id=${A49}`)[0].estado==='activo')}
  finally{await admin`update animal set potrero_id=${P9} where id=${A49}`}
})
await test('Movimientos y altas usan las RPC reales dentro de la transacción',async()=>{
  const d=await directo(v1,'Pasá la 49 al 8B')
  await d.t.ejecutar('buscar_animal',{identificador:'49'})
  await d.t.ejecutar('proponer_registro',{tipo:'movimiento',fuente:'Pasá la 49 al 8B',animales:['animal:1'],destino:'8B'})
  const [p]=await store.propuestas(v1)
  assert((await confirmar(v1,p)).estado==='confirmada')
  assert((await admin`select potrero_id from animal where id=${A49}`)[0].potrero_id===P8)
  const cantidad=(await admin`select count(*)::int as n from animal where empresa_id=${E1}`)[0].n
  const alta=await propuestaDe(v1,'Ingresaron dos terneras al 8B',{tipo:'alta',potrero:'8B',categoria_animal:'ternera',cantidad:2})
  await confirmar(v1,alta.p)
  assert((await admin`select count(*)::int as n from animal where empresa_id=${E1}`)[0].n===cantidad+2)
  await admin`update animal set potrero_id=${P9} where id=${A49}`
})

// Canal WhatsApp y archivo privado simulados. Sólo Anthropic puede salir a red en modo real.
const modeloReal=Deno.env.get('WA_QA_MODELO_REAL')==='1'
let realActivo=false
for(const [k,v] of Object.entries({WA_APP_SECRET:'qa_asistente_secret',WA_TOKEN:'qa_meta_only',WA_PHONE_NUMBER_ID:'qa_phone',OPENAI_API_KEY:'qa_transcribe_only',
  WA_QUEUE_ENABLED:'true',WA_PILOT_TENANTS:E1+','+E2,WA_ASISTENTE_EMPRESAS:E1+','+E2,WA_AVISOS_EMPRESAS:E1}))Deno.env.set(k,v)
if(!modeloReal)Deno.env.set('ANTHROPIC_API_KEY','qa_model_only')
let handler:((r:Request)=>Promise<Response>)|undefined
const originalServe=Deno.serve,originalFetch=globalThis.fetch
Deno.serve=((fn:unknown)=>{handler=fn as typeof handler;return {}}) as typeof Deno.serve
const salidas:Record<string,unknown>[]=[],peticiones:Record<string,unknown>[]=[],estadosModelo:number[]=[],respuestasDiagnostico:unknown[]=[]
const archivosPrivados=new Map<string,{bytes:Uint8Array;mime:string}>()
const mediaEntrante=new Map<string,{bytes:Uint8Array;mime:string}>([
  ['qa-audio',{bytes:new Uint8Array([79,103,103,83]),mime:'audio/ogg'}],
  ['qa-csv',{bytes:new TextEncoder().encode('Animal;Producto;Día\n48;Aftosa;'+hoyAR()+'\n49;Aftosa;'+hoyAR()),mime:'text/csv'}],
])
let transcripcion='',seq=0,fallarEnvio=false,subidasMedia=0,peticionesSatelite=0
const reenvios:{firma:string|null;origen:string|null}[]=[]
// Las reacciones (⏳ mientras piensa, 👍 a un «gracias») no son mensajes: se registran aparte (ronda 3).
const reacciones:{wamid:string;emoji:string}[]=[]
let ultimaRespuestaSimulada:RespuestaModelo|undefined
/** Simula al proveedor del modelo caído o sin crédito: devuelve este error en lugar de responder. */
let errorModelo:{status:number;mensaje:string}|null=null
let demoraModelo=0
const avisosSlack:string[]=[]
let slackCaido=false
let responderModelo:(p:Record<string,unknown>)=>RespuestaModelo=()=>({stop_reason:'end_turn',content:[{type:'text',text:'¿Qué necesitás revisar del campo?'}]})
const pedirHerramientas=(...h:{nombre:string;entrada:unknown}[]):RespuestaModelo=>({stop_reason:'tool_use',content:h.map((x,i)=>({type:'tool_use',id:'qa_tool_'+(++seq)+'_'+i,name:x.nombre,input:x.entrada}))})
const finalizar=(texto:string):RespuestaModelo=>({stop_reason:'end_turn',content:[{type:'text',text:texto}]})
const ultimosResultados=(p:Record<string,unknown>)=>{
  const mensajes=p.messages as {content:{type:string;content?:unknown}[]}[]
  return mensajes.at(-1)!.content.filter(c=>c.type==='tool_result').map(c=>typeof c.content==='string'?JSON.parse(c.content):c.content)
}
globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=String(input)
  if(url==='https://api.anthropic.com/v1/messages'){
    const p=JSON.parse(String(init?.body));peticiones.push(p)
    if(demoraModelo&&!realActivo)await new Promise(r=>setTimeout(r,demoraModelo))
    if(errorModelo&&!realActivo)return new Response(JSON.stringify({type:'error',error:{type:'invalid_request_error',message:errorModelo.mensaje}}),{status:errorModelo.status})
    assert(p.model===(Deno.env.get('WA_ASISTENTE_MODELO')||'claude-haiku-5-5')&&!('temperature'in p)&&['auto','none'].includes(p.tool_choice.type),'El asistente no usa el contrato nuevo')
    if(realActivo){const r=await originalFetch(input,init);estadosModelo.push(r.status);const j=await r.clone().json();respuestasDiagnostico.push({status:r.status,stop:j.stop_reason,uso:j.usage,textos:j.content?.filter((b:{type:string})=>b.type==='text').map((b:{text:string})=>b.text),error:j.error?.type});return r}
    if(Array.isArray(p.tools)&&p.tools.length===0){
      assert(ultimaRespuestaSimulada?.stop_reason==='end_turn','El cierre debe seguir al turno con herramientas')
      return Response.json(ultimaRespuestaSimulada)
    }
    ultimaRespuestaSimulada=responderModelo(p)
    return Response.json(ultimaRespuestaSimulada)
  }
  if(url.includes('api.openai.com/v1/audio/transcriptions'))return Response.json({text:transcripcion})
  if(url.startsWith('https://qa.invalid/storage/v1/object/wa-evidencias/')){
    const ruta=url.split('/wa-evidencias/')[1]
    archivosPrivados.set(ruta,{bytes:new Uint8Array(init?.body as Uint8Array),mime:new Headers(init?.headers).get('Content-Type')??'application/octet-stream'})
    return Response.json({Key:ruta})
  }
  if(url.startsWith('https://qa.invalid/storage/v1/object/authenticated/wa-evidencias/')){
    const f=archivosPrivados.get(url.split('/wa-evidencias/')[1])
    return f?new Response(f.bytes as Uint8Array<ArrayBuffer>,{headers:{'Content-Type':f.mime}}):new Response('',{status:404})
  }
  if(url.startsWith('https://qa.invalid/media/')){
    const f=mediaEntrante.get(url.split('/').at(-1)!)
    return f?new Response(f.bytes as Uint8Array<ArrayBuffer>):new Response('',{status:404})
  }
  if(url.includes('graph.facebook.com')){
    const media=mediaEntrante.get(url.split('/').at(-1)!)
    if(media)return Response.json({url:'https://qa.invalid/media/'+url.split('/').at(-1),mime_type:media.mime})
    if(url.endsWith('/media')){subidasMedia++;return Response.json({id:'qa-file-out-'+(++seq)})}
    const cuerpo=JSON.parse(String(init?.body))
    if(cuerpo.type==='reaction'){reacciones.push({wamid:cuerpo.reaction.message_id,emoji:cuerpo.reaction.emoji});return Response.json({messages:[{id:'qa-out-'+(++seq)}]})}
    if(cuerpo.status!=='read'){
      if(fallarEnvio)throw Error('Fallo de entrega simulado')
      salidas.push(cuerpo)
    }
    return Response.json({messages:[{id:'qa-out-'+(++seq)}]})
  }
  if(url.startsWith('https://qa.invalid/functions/v1/wa-webhook?forceFunctionRegion=sa-east-1')){reenvios.push({firma:new Headers(init?.headers).get('x-hub-signature-256'),origen:new Headers(init?.headers).get('x-troppero-reenvio')});return new Response('ok')}
  // El clima, con las fechas de hoy: 7 días de 1 mm y 2 mm en lo que va de hoy.
  if(url.includes('api.open-meteo.com')){const t=[...Array(8)].map((_,i)=>new Date(Date.parse(hoyAR()+'T12:00:00Z')-(7-i)*86_400_000).toISOString().slice(0,10));return Response.json({daily:{time:t,precipitation_sum:t.map((_,i)=>i===7?2:1)}})}
  if(url.includes('arcgisonline.com')||url.includes('arcgis.com')){peticionesSatelite++;return new Response('',{status:503})}
  if(url.startsWith('https://hooks.slack.com/')){if(slackCaido)throw Error('Slack caído simulado');avisosSlack.push(JSON.parse(String(init?.body)).text);return new Response('ok')}
  throw Error('Red externa bloqueada en QA: '+url)
}) as typeof fetch
await import('../../../functions/wa-webhook/index.ts')
async function firmado(v:db.Vinculo,contenido:Record<string,unknown>,wamid='qa-'+crypto.randomUUID()){
  const body=JSON.stringify({entry:[{changes:[{value:{messages:[{id:wamid,from:v.telefono,...contenido}]}}]}]})
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode('qa_asistente_secret'),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const sig=[...new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(body)))].map(x=>x.toString(16).padStart(2,'0')).join('')
  const antes=salidas.length
  const r=await handler!(new Request('https://qa.invalid/functions/v1/wa-webhook',{method:'POST',headers:{'x-hub-signature-256':'sha256='+sig},body}))
  assert(r.status===200,'Webhook no aceptó la solicitud: '+r.status)
  return salidas.slice(antes)
}
const enviarTexto=(v:db.Vinculo,body:string)=>firmado(v,{type:'text',text:{body}})
const textoSalida=(salida:Record<string,unknown>[])=>salida.map(s=>(s.text as {body:string}|undefined)?.body??(s.interactive as {body:{text:string}}|undefined)?.body.text??'').filter(Boolean).join('\n')
const urlSoporte=(salida:Record<string,unknown>[])=>salida.map(s=>(s.interactive as {action?:{parameters?:{url?:string}}}|undefined)?.action?.parameters?.url??'').find(Boolean)??''
const botonesSalida=(salida:Record<string,unknown>[])=>salida.flatMap(s=>{
  const i=s.interactive as {action?:{buttons?:{reply:{id:string}}[];sections?:{rows:{id:string}[]}[]}}|undefined
  return [...(i?.action?.buttons?.map(b=>b.reply.id)??[]),...(i?.action?.sections?.flatMap(x=>x.rows.map(r=>r.id))??[])]
})
const pulsar=(v:db.Vinculo,boton:string)=>firmado(v,{type:'interactive',interactive:{button_reply:{id:boton,title:'Guardar'}}})

await test('Webhook de audio: una respuesta reúne lluvia y eléctrico; la confirmación es independiente',async()=>{
  transcripcion='Anotá 25 mm en La Porteña y en el 9B encontré el eléctrico cortado'
  let ronda=0
  responderModelo=()=>++ronda===1?pedirHerramientas(
    {nombre:'proponer_registro',entrada:{tipo:'lluvia',fuente:'Anotá 25 mm en La Porteña',campo:'La Porteña',mm:25}},
    {nombre:'proponer_registro',entrada:{tipo:'observacion',fuente:'en el 9B encontré el eléctrico cortado',potrero:'9B',electrico:'cortado',descripcion:'El eléctrico estaba cortado'}},
  ):finalizar('Entendí los 25 mm en La Porteña y el eléctrico cortado en el 9B. Te dejo las dos cargas para revisar y confirmar.')
  const salida=await firmado(v1,{type:'audio',audio:{id:'qa-audio'}})
  assert(salida.filter(s=>s.type!=='image').length===1,JSON.stringify(salida))
  assert(/25 mm/.test(textoSalida(salida))&&/eléctrico/i.test(textoSalida(salida)),textoSalida(salida))
  const p=await store.propuestas(v1)
  assert(p.length===2&&p.every(p=>p.estado==='propuesta'))
  assert(!(await admin`select 1 from lluvia where id=any(${p.map(x=>x.id)}::uuid[])`).length)
  assert((await store.evidencias(v1)).some(e=>e.estado==='archivada'&&e.texto===transcripcion))
})
await test('Un webhook duplicado no repite el razonamiento ni crea otra propuesta',async()=>{
  let llamadas=0
  responderModelo=()=>{llamadas++;return finalizar('Hola, ¿cómo viene el campo?')}
  const wamid='qa-duplicado-'+crypto.randomUUID()
  await firmado(v1,{type:'text',text:{body:'cuántas hay en La Porteña?'}},wamid)
  await firmado(v1,{type:'text',text:{body:'cuántas hay en La Porteña?'}},wamid)
  assert(llamadas===1)
  assert((await admin`select 1 from interno.wa_asistente_turno`).length===1)
})
await test('Un fallo del proveedor conserva audio y transcripción sin pasar al intérprete anterior',async()=>{
  transcripcion='Encontré una caja sin etiqueta junto al molino'
  responderModelo=()=>{throw Error('Proveedor de QA caído')}
  const salida=await firmado(v1,{type:'audio',audio:{id:'qa-audio'}})
  const [turno]=await admin`select estado,texto from interno.wa_asistente_turno`
  assert(turno.estado==='error'&&turno.texto===transcripcion)
  assert((await store.evidencias(v1))[0].estado==='archivada')
  assert(!textoSalida(salida).includes('Me quedó por aclarar'))
  assert(!(await store.propuestas(v1)).length)
})


mediaEntrante.set('qa-xlsx',{bytes:await Deno.readFile(new URL('./muestras/planilla-desconocida.xlsx',import.meta.url)),mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
function pdfFicticio(personalizado?:string[]):Uint8Array {
  const lineas=personalizado??['Factura Veterinaria de Prueba','Fecha 23/11/2026','Aplicacion de vacunas','Total 35000','Importe final 42000']
  const contenido='BT /F1 12 Tf 50 780 Td 18 TL\n'+lineas.map((l,i)=>`${i?'T* ':''}(${l}) Tj`).join('\n')+'\nET\n'
  const objetos=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${contenido.length} >>\nstream\n${contenido}endstream`]
  let pdf='%PDF-1.4\n'
  const offsets=objetos.map((o,i)=>{const n=pdf.length;pdf+=`${i+1} 0 obj\n${o}\nendobj\n`;return String(n).padStart(10,'0')+' 00000 n \n'})
  const xref=pdf.length
  pdf+=`xref\n0 6\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new TextEncoder().encode(pdf)
}
mediaEntrante.set('qa-factura',{bytes:pdfFicticio(),mime:'application/pdf'})
mediaEntrante.set('qa-factura-simple',{bytes:pdfFicticio(['Factura veterinaria','Cliente: La Loma SRL','Fecha '+hoyAR(),'Visita profesional','Total 35000']),mime:'application/pdf'})
for(const tipo of ['csv','xlsx'])await test(`Planilla ${tipo.toUpperCase()} sin plantilla: lectura, caravanas y vacunación confirmada`,async()=>{
  let ronda=0
  responderModelo=p=>{
    if(++ronda===1)return pedirHerramientas({nombre:'leer_archivo',entrada:{referencia:'archivo:1'}})
    if(ronda===2){
      const [lectura]=ultimosResultados(p)
      assert(lectura.estado==='leido'&&lectura.tipo==='planilla'&&lectura.filas.length===3,JSON.stringify(lectura))
      return pedirHerramientas({nombre:'buscar_animales',entrada:{identificadores:['48','49'],campo:'La Porteña'}})
    }
    if(ronda===3){
      const [busqueda]=ultimosResultados(p)
      assert(busqueda.animales.length===2&&busqueda.sinCoincidencia.length===0)
      return pedirHerramientas({nombre:'proponer_registro',entrada:{tipo:'vacunacion',fuente:'archivo:1',campo:'La Porteña',vacuna:'Aftosa',
        animales:busqueda.animales.map((a:{referencia:string})=>a.referencia),fecha:hoyAR()}})
    }
    return finalizar('Leí la planilla y encontré las dos caravanas en La Porteña. La vacunación con Aftosa está lista para que la revises y confirmes.')
  }
  const salida=await firmado(v1,{type:'document',document:{id:'qa-'+tipo,filename:'Trabajo del veterinario.'+tipo,
    mime_type:mediaEntrante.get('qa-'+tipo)!.mime,caption:'Te paso lo que pinchamos hoy en La Porteña'}})
  const [p]=await store.propuestas(v1)
  assert(p?.datos.tipo==='vacunacion'&&Array.isArray(p.datos.animales)&&(p.datos.animales as unknown[]).length===2,JSON.stringify(salida))
  assert(typeof p.datos.archivoId==='string','Se perdió la procedencia del archivo')
  const boton=botonesSalida(salida).find(b=>b.startsWith('waas|si|'))
  assert(boton,JSON.stringify(salida))
  await pulsar(v1,boton);await pulsar(v1,boton)
  assert((await admin`select 1 from evento where empresa_id=${E1} and animal_id=any(${[A48,A49]}::uuid[]) and tipo='sanidad' and datos->>'vacuna_normalizada'='aftosa'`).length===2)
  assert(!(await admin`select 1 from evento where empresa_id=${E2} and tipo='sanidad'`).length)
  const [c]=await admin`select escrito_id,escrito_tabla from captura where id=${p.captura_id}`
  assert(c.escrito_tabla==='evento'&&(await admin`select 1 from evento where id=${c.escrito_id} and empresa_id=${E1}`).length===1,'La confirmación no apunta a un evento sanitario real')
})
await test('PDF con dos importes: lectura general y devolución del original sin crear gasto',async()=>{
  let ronda=0
  responderModelo=p=>{
    if(++ronda===1)return pedirHerramientas({nombre:'leer_archivo',entrada:{referencia:'archivo:1'}})
    const lectura=JSON.stringify(ultimosResultados(p))
    assert(lectura.includes('35000')&&lectura.includes('42000'),'No recibió los dos importes del PDF')
    return finalizar('El PDF trae un total de 35.000 y un importe final de 42.000. ¿Cuál corresponde al gasto?')
  }
  const recibido=await firmado(v1,{type:'document',document:{id:'qa-factura',filename:'Factura veterinaria desconocida.pdf',mime_type:'application/pdf',caption:'Te paso la factura del veterinario'}})
  assert(textoSalida(recibido).includes('35.000')&&textoSalida(recibido).includes('42.000'))
  assert(!(await store.propuestas(v1)).length)
  const [e]=await store.evidencias(v1)
  assert(e.estado==='archivada'&&e.ruta?.startsWith(E1+'/'+U1+'/'+v1.id))
  ronda=0
  responderModelo=()=>++ronda===1?pedirHerramientas({nombre:'enviar_archivo',entrada:{referencia:'archivo:1'}}):finalizar('Te paso el PDF original de esa factura.')
  const original=await enviarTexto(v1,'Pasame el PDF original de esa factura')
  assert(original.filter(x=>x.type==='document').length===1,JSON.stringify(original))
  assert(!(await store.evidencias(v2)).length)
})
mediaEntrante.set('qa-imagen',{bytes:new Uint8Array([137,80,78,71,13,10,26,10]),mime:'image/png'})
await test('Una foto original se devuelve como imagen privada, también al recuperar una salida pendiente',async()=>{
  responderModelo=()=>finalizar('Recibí la foto del campo.')
  await firmado(v1,{type:'image',image:{id:'qa-imagen',mime_type:'image/png',caption:'Foto del bebedero'}})
  let ronda=0
  responderModelo=()=>++ronda===1?pedirHerramientas({nombre:'enviar_archivo',entrada:{referencia:'archivo:1'}}):finalizar('Te paso la foto original del bebedero.')
  const original=await enviarTexto(v1,'Pasame la foto original del bebedero')
  assert(original.filter(x=>x.type==='image').length===1&&!original.some(x=>x.type==='document'),JSON.stringify(original))
  const [turno]=await admin`select t.mensaje_id,m.cuerpo from interno.wa_asistente_turno t join wa_mensaje m on m.id=t.mensaje_id where t.texto='Pasame la foto original del bebedero'`
  assert(turno)
  await admin`update interno.wa_asistente_turno set salida_estado='pendiente' where mensaje_id=${turno.mensaje_id}`
  const {atenderAsistente}=await import('../../../functions/wa-webhook/asistente.ts')
  const antes=salidas.length
  await atenderAsistente(turno.cuerpo as never,turno.mensaje_id,v1,await db.contexto(v1,hoyAR()),{
    responder:async()=>{},consultar:async()=>{throw Error('No debe reconsultar')},enviarImagen:async()=>{throw Error('No es un mapa')},
  })
  assert(salidas.slice(antes).filter(x=>x.type==='image').length===1)
  assert(!(await store.evidencias(v2)).length)
})
await test('Un original fuera de los formatos de salida se conserva sin prometer un envío',async()=>{
  const {t,id:mensajeId}=await directo(v1,'Guardá este original')
  await store.guardarEvidencia(v1,mensajeId,{media:'qa-webp',nombre:'campo.webp',mime:'image/webp',tamano:100,ruta:'privada',estado:'archivada'})
  await t.ejecutar('buscar_archivos',{})
  const r=await t.ejecutar('enviar_archivo',{referencia:'archivo:1'}) as {estado:string}
  assert(r.estado==='formato_no_disponible_para_devolver'&&t.devoluciones.length===0)
  assert((await store.evidencias(v1)).length===1)
})
await test('Una propuesta de gasto a pagar refleja vencimiento y se registra sólo al confirmar',async()=>{
  const {p}=await propuestaDe(v1,'El veterinario cobró 35000, falta pagarlo y vence en 30 días en La Porteña',{
    tipo:'gasto',campo:'La Porteña',monto:35000,categoria_gasto:'Sanidad',pago:'a_pagar',vence_dias:30})
  assert(!(await admin`select 1 from movimiento_financiero where id=${p.id}`).length)
  await confirmar(v1,p)
  const [g]=await admin`select monto::float8 as monto,estado,fecha_vencimiento::text as vence from movimiento_financiero where id=${p.id}`
  assert(g.monto===35000&&g.estado==='pendiente'&&g.vence>hoyAR())
})
await test('Las cantidades de un hecho no reemplazan el conteo de animales vivos',async()=>{
  await admin`delete from observacion_potrero where empresa_id=${E1}`
  await admin`delete from recorrida where empresa_id=${E1}`
  const {p}=await propuestaDe(v1,'Encontramos nueve ovejas muertas en el 9B de La Porteña',{
    tipo:'observacion',campo:'La Porteña',potrero:'9B',cantidad:9,categoria_animal:'oveja',descripcion:'Encontramos nueve ovejas muertas'})
  assert(p.datos.conteo===null&&(p.datos.reporte as {cantidad:number}).cantidad===9)
  await confirmar(v1,p)
  const [obs]=await admin`select conteo,novedad from observacion_potrero where id=${p.id}`
  assert(obs.conteo===null&&/nueve ovejas/.test(obs.novedad))
  const siguiente=await propuestaDe(v1,'Conté dos vacas vivas en el 9B de La Porteña',{
    tipo:'observacion',campo:'La Porteña',potrero:'9B',cabezas_vivas:2,descripcion:'Conté dos vacas vivas'})
  assert(siguiente.p.datos.conteo===2)
  await confirmar(v1,siguiente.p)
  assert((await admin`select conteo from observacion_potrero where id=${p.id}`)[0].conteo===2)
})
await test('Las notas con fecha futura conservan un trabajo fuera del catálogo',async()=>{
  const futuro=String(Number(hoyAR().slice(0,4))+1)+hoyAR().slice(4)
  const {p}=await propuestaDe(v1,'El herrero va a traer el portón en la fecha acordada',{tipo:'nota',fecha:futuro,descripcion:'El herrero trae el portón'})
  assert((await confirmar(v1,p)).estado==='confirmada')
  const cargas=await db.cargasRecientes(v1,null)
  assert(cargas.some(c=>c.contenido==='El herrero trae el portón'))
})
await test('Cambiar la cuenta del vínculo invalida referencias de la cuenta anterior aunque sea la misma persona',async()=>{
  const d=await directo(v1,'Buscá la 48')
  await d.t.ejecutar('buscar_animal',{identificador:'48'})
  await admin`insert into miembro_empresa(user_id,empresa_id,rol) values(${U1},${E2},'dueno')`
  await admin`update wa_vinculo set empresa_id=${E2} where id=${v1.id}`
  try{
    assert(JSON.stringify(await d.t.ejecutar('consultar_registros',{tipo:'animal_historial',referencia_animal:'animal:1'})).includes('sin_permiso'))
    await denegado(()=>store.historial(v1,d.id))
    const enOtra={...v1,empresa_id:E2}
    const actual=await directo(enOtra,'Buscá la 48')
    const r=JSON.stringify(await actual.t.ejecutar('buscar_animal',{identificador:'48'}))
    assert(r.includes('Campo Y')&&!r.includes('La Porteña'))
    assert(!(await store.historial(enOtra,actual.id)).some(m=>m.texto==='Buscá la 48'))
  }finally{await admin`update wa_vinculo set empresa_id=${E1} where id=${v1.id}`;await admin`delete from miembro_empresa where user_id=${U1} and empresa_id=${E2}`}
})

await test('Dos conversaciones firmadas en paralelo reciben sólo sus propios resultados',async()=>{
  responderModelo=p=>{
    const mensajes=p.messages as {content:{type:string;text?:string}[]}[]
    if(mensajes.length===1)return pedirHerramientas({nombre:'buscar_animal',entrada:{identificador:'48'}})
    const [r]=ultimosResultados(p)
    return finalizar(`La caravana 48 figura en ${r.animales[0].potrero_registrado} de ${r.animales[0].campo_registrado}.`)
  }
  await Promise.all([enviarTexto(v1,'Buscá la 48'),enviarTexto(v2,'Buscá la 48')])
  const a=textoSalida(salidas.filter(s=>s.to===v1.telefono).slice(-1)),b=textoSalida(salidas.filter(s=>s.to===v2.telefono).slice(-1))
  assert(a.includes('La Porteña')&&!a.includes('Campo Y'),a)
  assert(b.includes('Campo Y')&&!b.includes('La Porteña'),b)
})
await test('Revocar acceso entre la consulta y la respuesta impide publicar el dato leído',async()=>{
  let ronda=0
  responderModelo=()=>{
    if(++ronda===1)return pedirHerramientas({nombre:'buscar_animal',entrada:{identificador:'48'}})
    return finalizar('La 48 figura en el 9B de La Porteña.')
  }
  const pedirAnterior=responderModelo
  let cambiado=false
  // La mutación de permiso se hace en la frontera del proveedor simulado.
  responderModelo=p=>pedirAnterior(p)
  const fetchAnterior=globalThis.fetch
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
    if(String(input)==='https://api.anthropic.com/v1/messages'){
      const p=JSON.parse(String(init?.body))
      if(p.messages.length>1&&!cambiado){cambiado=true;await admin`update miembro_empresa set rol='invitado',niveles='{}' where user_id=${U1} and empresa_id=${E1}`}
    }
    return fetchAnterior(input,init)
  }) as typeof fetch
  try{
    const salida=await enviarTexto(v1,'Buscá la 48')
    assert(textoSalida(salida).includes('Cambió tu acceso')&&!textoSalida(salida).includes('9B de La Porteña'))
  }finally{globalThis.fetch=fetchAnterior;await admin`update miembro_empresa set rol='dueno',niveles=null where user_id=${U1} and empresa_id=${E1}`}
})
await test('La pregunta anterior se recupera, pero las respuestas con permiso revocado no vuelven al contexto',async()=>{
  const a=await directo(v1,'La 48 está muerta')
  await store.finalizarTurno(v1,a.id,{mensaje:{texto:'La 48 figura en 9B. ¿La encontraste ahí?'},secciones:['hacienda']})
  const b=await directo(v1,'Sí, ahí')
  assert((await store.historial(v1,b.id)).some(m=>m.autor==='tropero'&&m.texto.includes('¿La encontraste ahí?')))
  await admin`update miembro_empresa set rol='invitado',niveles=${admin.json({campos:'carga'})} where user_id=${U1} and empresa_id=${E1}`
  try{assert(!(await store.historial(v1,b.id)).some(m=>m.autor==='tropero'&&m.texto.includes('9B')))}
  finally{await admin`update miembro_empresa set rol='dueno',niveles=null where user_id=${U1} and empresa_id=${E1}`}
})
await test('Un turno caído no frena la cola: una sola disculpa y el mensaje siguiente se atiende (TASK-077)',async()=>{
  responderModelo=()=>finalizar('Hola, ¿cómo viene el campo?')
  await enviarTexto(v1,'podés pasarme un mapa de cada campo?')
  const [muerto]=await admin<{mensaje_id:string}[]>`select mensaje_id from interno.wa_asistente_turno order by created_at desc limit 1`
  // Simula el 26/11: el proceso murió por CPU con el turno abierto y sin respuesta enviada.
  await admin`update interno.wa_asistente_turno set estado='procesando',salida_estado='pendiente',respuesta=null where mensaje_id=${muerto.mensaje_id}`
  await admin`update interno.wa_cola set estado='procesando',token=gen_random_uuid(),tomado_at=now()-interval '6 minutes',terminado_at=null where mensaje_id=${muerto.mensaje_id}`
  const a=await enviarTexto(v1,'cuántas hay en La Porteña?'),t=textoSalida(a)
  assert(/se me cort[oó].*mapa de cada campo.*no qued[oó] nada cargado/is.test(t),'Sin disculpa: '+t)
  assert(/c[oó]mo viene el campo/i.test(t),'No atendió el mensaje nuevo: '+t)
  assert(!/contact[aá] a fran|necesita revisi[oó]n/i.test(t),t)
  const [cerrado]=await admin`select estado,salida_estado from interno.wa_asistente_turno where mensaje_id=${muerto.mensaje_id}`
  assert(cerrado.estado==='error'&&cerrado.salida_estado==='revision',JSON.stringify(cerrado))
  const b=await enviarTexto(v1,'Gracias')
  assert(!/se me cort/i.test(textoSalida(b)),'Repitió la disculpa: '+textoSalida(b))
})
await test('Hasta tres mapas por turno, en croquis y sin satélite: el campo y dos potreros salen juntos y repetir uno no suma otro (TASK-077)',async()=>{
  let ronda=0,cuarto:unknown
  responderModelo=p=>{
    if(++ronda===1)return pedirHerramientas({nombre:'mostrar_mapa',entrada:{alcance:'campo',campo:'La Porteña'}},{nombre:'mostrar_mapa',entrada:{alcance:'potrero',campo:'La Porteña',potrero:'9B'}},{nombre:'mostrar_mapa',entrada:{alcance:'potrero',campo:'La Porteña',potrero:'8B'}})
    if(ronda===2)return pedirHerramientas({nombre:'mostrar_mapa',entrada:{alcance:'potrero',campo:'La Porteña',potrero:'9B'}})
    cuarto=ultimosResultados(p)[0]
    return finalizar('Te mando La Porteña, el 9B y el 8B.')
  }
  const a=await enviarTexto(v1,'Mostrame La Porteña, el 9B y el 8B')
  const imagenes=a.filter(x=>x.type==='image')
  assert(imagenes.length===3,'Imágenes: '+imagenes.length)
  // El croquis no sale a la red: ningún pedido al satélite.
  assert(!peticionesSatelite,'Pidió el satélite')
  assert(imagenes.some(x=>/\*9B\* de La Porteña/.test((x.image as {caption:string}).caption)),JSON.stringify(imagenes.map(x=>(x.image as {caption:string}).caption)))
  assert((cuarto as {estado?:string})?.estado==='generado','Repetir un mapa ya preparado no cuenta como otro: '+JSON.stringify(cuarto))
})
await test('«Ver mapa»: se ofrece al hablar de un potrero y al tocarlo manda el croquis sin llamar al modelo (TASK-077)',async()=>{
  let ronda=0
  responderModelo=()=>++ronda===1?pedirHerramientas({nombre:'resolver_lugar',entrada:{campo:'La Porteña',potrero:'9B'}}):finalizar('En el 9B de La Porteña hay 2 vacas.')
  const a=await enviarTexto(v1,'fijate si entran veinte más en el 9B')
  const ids=botonesSalida(a)
  assert(ids.includes(`wamapa|${C1}|${P9}`),'Sin «Ver mapa»: '+JSON.stringify(ids))
  assert(!a.some(x=>x.type==='image'),'No debía mandar el mapa sin que lo pidan')
  const antes=peticiones.length
  const b=await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:`wamapa|${C1}|${P9}`,title:'Ver mapa'}}})
  assert(peticiones.length===antes,'El botón volvió a llamar al modelo')
  const img=b.find(x=>x.type==='image')
  assert(img&&/^\*9B\* de La Porteña · .*2 cabezas$/.test((img.image as {caption:string}).caption),JSON.stringify(b))
})
await test('«Ver mapa» de otro campo o con un id inventado no muestra nada ajeno (TASK-077)',async()=>{
  const ajeno=await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:`wamapa|${C2}`,title:'Ver mapa'}}})
  assert(!ajeno.some(x=>x.type==='image')&&/ya no está disponible/i.test(textoSalida(ajeno)),JSON.stringify(ajeno))
  const roto=await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:'wamapa|nada|x',title:'Ver mapa'}}})
  assert(!roto.some(x=>x.type==='image'),JSON.stringify(roto))
})
await test('Un mapa idéntico ya mandado se reusa sin volver a subir la imagen a WhatsApp (TASK-077)',async()=>{
  responderModelo=()=>finalizar('Listo.')
  const id=`wamapa|${C1}`
  subidasMedia=0
  await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id,title:'Ver mapa'}}})
  await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id,title:'Ver mapa'}}})
  assert(subidasMedia===1,'Subidas a WhatsApp: '+subidasMedia)
})
await test('Un saludo solo se contesta al instante, sin modelo y con opciones (TASK-077, A1)',async()=>{
  const antes=peticiones.length
  const a=await enviarTexto(v1,'Hola')
  assert(peticiones.length===antes,'El saludo llamó al modelo')
  assert(/hola/i.test(textoSalida(a))&&botonesSalida(a).includes('waop|¿Cómo viene el campo?'),JSON.stringify(a))
  const b=await enviarTexto(v1,'qué podés hacer?')
  assert(peticiones.length===antes&&/como a un encargado/.test(textoSalida(b))&&/9B|8B|\d+[A-Z]/.test(textoSalida(b)),'La ayuda llamó al modelo o salió otra cosa: '+textoSalida(b))
})
await test('Una opción tocada vuelve como si la hubiera escrito y el formato sale para WhatsApp (TASK-077)',async()=>{
  let recibido=''
  responderModelo=p=>{recibido=JSON.stringify(p.messages);return finalizar('Tenés **186 cabezas**.\n- **La Porteña:** 138\n¿Te mando el mapa?\n[[Sí|No]]')}
  const a=await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:'waop|¿Entran más en el 9B?',title:'Entran más en el 9B'}}})
  assert(recibido.includes('¿Entran más en el 9B?'),'La opción no llegó como texto')
  const t=textoSalida(a)
  assert(!t.includes('**')&&t.includes('*186 cabezas*')&&t.includes('• *La Porteña:* 138')&&!t.includes('[['),t)
  assert(JSON.stringify(botonesSalida(a))===JSON.stringify(['waop|Sí','waop|No']),JSON.stringify(botonesSalida(a)))
})
await test('Los pendientes de otro día no se mandan detrás de una consulta; se ven al preguntar en qué se quedó (28/12)',async()=>{
  await propuestaDe(v1,'Anotá 30 milímetros en La Porteña',{tipo:'lluvia',campo:'La Porteña',mm:30})
  await admin`update interno.wa_asistente_propuesta set created_at=now()-interval '3 days'`
  await admin`update interno.wa_cola set estado='completo'`
  await admin`update interno.wa_asistente_turno set estado='respondido',salida_estado='enviada'`
  responderModelo=()=>finalizar('En La Porteña hay 3 cabezas.')
  const a=await enviarTexto(v1,'cuántas hay en La Porteña?')
  assert(!/sin terminar/i.test(textoSalida(a))&&!botonesSalida(a).some(x=>x.startsWith('wapend|')),textoSalida(a))
  const c=await enviarTexto(v1,'en qué nos quedamos?')
  assert(/30/.test(textoSalida(c))&&botonesSalida(c).some(x=>x.startsWith('waas|si|')),JSON.stringify(c))
})
await test('Ronda 2: «Cómo viene el campo» lo arma el servidor al instante, por campo y sin modelo (TASK-077)',async()=>{
  const antes=peticiones.length
  const a=await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:'waop|¿Cómo viene el campo?',title:'Cómo viene el campo'}}}),t=textoSalida(a)
  assert(peticiones.length===antes,'Usó el modelo')
  assert(/^\*Así viene La Porteña\*/.test(t)&&/\d+ (?:cabezas|animales|vacunos)/.test(t)&&!/según/i.test(t)&&!/potreros/.test(t)&&!/🟡|🔵|\(zona\)/.test(t),t)
  assert(botonesSalida(a).length>0&&botonesSalida(a).length<=3,JSON.stringify(botonesSalida(a)))
  const b=await enviarTexto(v1,'buen día, cómo viene todo?')
  assert(peticiones.length===antes&&/La Porteña/.test(textoSalida(b)),'El resumen escrito no salió al instante')
})
await test('Ronda 2: «Cargar algo» pregunta al instante, «Mañana» no promete una hora y la charla lo recuerda (TASK-077)',async()=>{
  const antes=peticiones.length
  const a=await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:'waop|Quiero cargar algo',title:'Cargar algo'}}})
  assert(peticiones.length===antes&&/qué querés cargar/i.test(textoSalida(a)),textoSalida(a))
  const b=await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:'wapend|luego',title:'Mañana'}}})
  assert(/qué me quedó pendiente/.test(textoSalida(b))&&!/te lo recuerdo/.test(textoSalida(b)),textoSalida(b))
  let historia=''
  responderModelo=p=>{historia=JSON.stringify(p.messages);return finalizar('Dale.')}
  await enviarTexto(v1,'llovieron 5 mm en La Porteña')
  assert(historia.includes('qué me quedó pendiente')&&/qué querés cargar/i.test(historia),'Las respuestas al instante no quedaron en la charla')
})
await test('Ronda 2: después de descartar, si venía a cargar algo, se lo vuelve a preguntar (TASK-077)',async()=>{
  const {p}=await propuestaDe(v1,'Anotá 40 mm en La Porteña',{tipo:'lluvia',campo:'La Porteña',mm:40})
  await admin`update interno.wa_cola set estado='completo'`
  await admin`update interno.wa_asistente_turno set estado='respondido',salida_estado='enviada'`
  await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:'waop|Quiero cargar algo',title:'Cargar algo'}}})
  const a=await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:`waas|no|${p.id}|${p.revision}`,title:'Descartar'}}})
  assert(/descartada/i.test(textoSalida(a))&&/qué querés cargar/i.test(textoSalida(a)),textoSalida(a))
})
await test('Ronda 2: lejos de la base, el webhook se reenvía a São Paulo con la misma firma y no se procesa dos veces (TASK-077)',async()=>{
  Deno.env.set('SB_REGION','us-east-2');Deno.env.set('SUPABASE_URL','https://qa.invalid')
  const antes=peticiones.length,n=reenvios.length
  try{await enviarTexto(v1,'cuántas hay en el 9B?')}finally{Deno.env.delete('SB_REGION')}
  assert(reenvios.length===n+1&&reenvios.at(-1)!.firma?.startsWith('sha256=')&&reenvios.at(-1)!.origen==='us-east-2',JSON.stringify(reenvios))
  assert(peticiones.length===antes,'Lo procesó también lejos de la base')
})
// ── Ronda 3 (30/11, hasta E4) ─────────────────────────────────────────────────────────────────────────────────
/** Las pruebas directas dejan su turno «procesando»: se cierran para que el mensaje siguiente entre a la cola. */
const soltarTurnos=async()=>{
  await admin`update interno.wa_cola set estado='completo'`
  await admin`update interno.wa_asistente_turno set estado='respondido',salida_estado='enviada' where salida_estado<>'enviada'`
}
const limpiarCargas=async()=>{
  await admin`update interno.wa_asistente_propuesta set estado='descartada' where estado in ('propuesta','incompleta')`
  await admin`update interno.wa_cola set estado='completo'`
  await admin`update interno.wa_asistente_turno set estado='respondido',salida_estado='enviada' where salida_estado<>'enviada'`
}
/** El modelo prepara estas cargas en una vuelta y cierra con `cierre`. */
async function cargarPorModelo(v:db.Vinculo,texto:string,entradas:Record<string,unknown>[],cierre='Dale.'){
  let ronda=0
  responderModelo=()=>++ronda===1?pedirHerramientas(...entradas.map(e=>({nombre:'proponer_registro',entrada:{fuente:texto,...e}}))):finalizar(cierre)
  const antes=peticiones.length
  const salida=await enviarTexto(v,texto)
  return {salida,vueltas:peticiones.length-antes}
}
await test('Ronda 3: la carga la muestra el servidor en una tarjeta (qué, dónde, cuándo una vez), sin otra vuelta del modelo y con ⏳ mientras piensa',async()=>{
  await limpiarCargas()
  const n=reacciones.length
  const {salida,vueltas}=await cargarPorModelo(v1,'se murió la 77 en el 9B',[{tipo:'observacion',potrero:'9B',descripcion:'Se murió un animal con caravana 77 en el 9B (La Porteña). La caravana no figura en Hacienda.'}],'⚠️ La caravana 77 no figura en Hacienda.\n\n¿La dejo lista para confirmar?')
  const t=textoSalida(salida)
  assert(vueltas===2,'Vueltas del modelo: '+vueltas)
  assert(/\*Se murió un animal con caravana 77\*/.test(t)&&(t.match(/9B/g)??[]).length===1&&/9B de La Porteña · \d\d\/\d\d/.test(t),t)
  assert(/no figura en Hacienda/.test(t)&&!/confirmar\?/.test(t),t)
  assert(JSON.stringify(botonesSalida(salida.filter(x=>x.type==='interactive')))!=='[]'&&botonesSalida(salida).some(b=>b.startsWith('waas|si|')),JSON.stringify(botonesSalida(salida)))
  const r=reacciones.slice(n)
  assert(r.length===2&&r[0].emoji==='⏳'&&r[1].emoji===''&&r[0].wamid===r[1].wamid,JSON.stringify(r))
})
await test('Ronda 3: para seguir se resuelve lo de antes; al guardarlo aparece lo nuevo, y un «sí» escrito guarda (E2, E3)',async()=>{
  await limpiarCargas()
  await cargarPorModelo(v1,'se cortó el eléctrico del 9B',[{tipo:'observacion',potrero:'9B',electrico:'cortado',descripcion:'Eléctrico cortado'}])
  const {salida}=await cargarPorModelo(v1,'llovieron 22 mm en La Porteña',[{tipo:'lluvia',campo:'La Porteña',mm:22}])
  const t=textoSalida(salida),bs=botonesSalida(salida)
  assert(/Antes de guardar esto, quedó sin resolver/.test(t)&&/Eléctrico cortado/.test(t)&&!/\*Lluvia de 22 mm\*/.test(t),t)
  assert(bs.length===3&&bs[2].startsWith('waas|luego|'),JSON.stringify(bs))
  const g=await pulsar(v1,bs[0]),tg=textoSalida(g)
  assert(/✅ \*Guardado\*\n⚡ Eléctrico cortado/.test(tg)&&/Lo ves en la app, en \*Campos, en La Porteña\*/.test(tg)&&/\*Sigue:\*/.test(tg)&&/Lluvia de 22 mm/.test(tg),tg)
  const s=await enviarTexto(v1,'si'),ts=textoSalida(s)
  assert(/✅ \*Guardado\*\n🌧️ Lluvia de 22 mm/.test(ts),ts)
  assert((await store.propuestas(v1)).every(p=>p.estado!=='propuesta'),'Quedó algo sin guardar')
})
await test('Ronda 3: «Después» deja lo anterior para mañana y muestra lo nuevo (E2)',async()=>{
  await limpiarCargas()
  await cargarPorModelo(v1,'falta agua en el 9B',[{tipo:'observacion',potrero:'9B',agua:'seca',descripcion:'Falta agua'}])
  const {salida}=await cargarPorModelo(v1,'llovieron 7 mm en La Porteña',[{tipo:'lluvia',campo:'La Porteña',mm:7}])
  const luego=botonesSalida(salida).find(b=>b.startsWith('waas|luego|'))!
  const d=await pulsar(v1,luego),td=textoSalida(d)
  assert(/Queda para después/.test(td)&&/Lluvia de 7 mm/.test(td)&&!/Falta agua/.test(td.split('Sigue')[1]??''),td)
  const otra=await cargarPorModelo(v1,'llovieron 3 mm en La Porteña',[{tipo:'lluvia',campo:'La Porteña',mm:3}])
  assert(!/Falta agua/.test(textoSalida(otra.salida)),'Lo pospuesto volvió a frenar: '+textoSalida(otra.salida))
})
await test('Ronda 3: tres cargas juntas se guardan con un botón o se ven una por una (E3)',async()=>{
  await limpiarCargas()
  const {salida}=await cargarPorModelo(v1,'en el 9B falta agua, en el 8B el eléctrico cortado y el 9B tiene mucho pasto',[
    {tipo:'observacion',potrero:'9B',agua:'seca',descripcion:'Falta agua'},{tipo:'observacion',potrero:'8B',electrico:'cortado',descripcion:'Eléctrico cortado'},
    {tipo:'observacion',potrero:'9B',descripcion:'Mucho pasto'}],'Dejé preparadas tres observaciones.\n\n¿Las confirmo?')
  const t=textoSalida(salida),bs=botonesSalida(salida)
  assert(/\*3 cargas para guardar\* · La Porteña/.test(t)&&/1\. 💧 Falta agua · 9B/.test(t)&&/2\. ⚡ Eléctrico cortado · 8B/.test(t)&&!/confirmo\?/.test(t),t)
  assert(bs.length===3&&/^waas\|todas\|si\|/.test(bs[0])&&/^waas\|todas\|ver\|/.test(bs[1])&&/^waas\|todas\|no\|/.test(bs[2]),JSON.stringify(bs))
  const una=await pulsar(v1,bs[1])
  assert(/^1 de 3/.test(textoSalida(una))&&botonesSalida(una).length===2,textoSalida(una))
  const todas=await pulsar(v1,bs[0]),tt=textoSalida(todas)
  assert(/✅ \*Guardé 3 cargas\*/.test(tt),tt)
  const otra=await pulsar(v1,bs[0])
  assert(/cambi/i.test(textoSalida(otra))&&!/Guardé/.test(textoSalida(otra)),'Guardó dos veces: '+textoSalida(otra))
})
await test('Ronda 3: «deshacé lo último» no descarta solo; pregunta y descarta recién con el botón (E4)',async()=>{
  await limpiarCargas()
  await cargarPorModelo(v1,'llovieron 11 mm en La Porteña',[{tipo:'lluvia',campo:'La Porteña',mm:11}])
  let ronda=0
  responderModelo=p=>{
    if(++ronda===1)return pedirHerramientas({nombre:'ver_pendientes',entrada:{}})
    if(ronda===2){const ref=JSON.stringify(p.messages).match(/"referencia\\":\\"([^\\"]+)/)?.[1];return pedirHerramientas({nombre:'descartar_propuesta',entrada:{referencia:ref,fuente:'deshacé lo último'}})}
    return finalizar('✅ Descarté la lluvia.')
  }
  const a=await enviarTexto(v1,'deshacé lo último'),t=textoSalida(a)
  assert(/¿Descarto «Lluvia de 11 mm»\?/.test(t)&&!/Descarté/.test(t),t)
  assert((await store.propuestas(v1)).some(p=>p.estado==='propuesta'),'Descartó sin preguntar')
  const si=botonesSalida(a).find(b=>/^waas\|todas\|no\|/.test(b))!
  const d=await pulsar(v1,si)
  assert(/Descartada/.test(textoSalida(d))&&!(await store.propuestas(v1)).length,textoSalida(d))
})
await test('Ronda 3: un «gracias» se contesta con 👍, sin texto ni modelo; más de 3 opciones salen como lista (C3)',async()=>{
  const antes=peticiones.length,n=reacciones.length
  const a=await enviarTexto(v1,'gracias genio')
  assert(!a.length&&peticiones.length===antes&&reacciones.slice(n).some(r=>r.emoji==='👍'),JSON.stringify(a))
  responderModelo=()=>finalizar('Hay un potrero 1 en cada campo.\n\n¿Cuál querés ver?\n[[1A|1B|1C|1D]]')
  const b=await enviarTexto(v1,'mostrame el 1')
  const i=b.find(x=>x.type==='interactive')?.interactive as {type:string;action:{sections:{rows:{id:string}[]}[]}}|undefined
  assert(i?.type==='list'&&i.action.sections[0].rows.length===4,JSON.stringify(b))
})
await test('Ronda 3: si la cuenta no tiene caravanas, la búsqueda lo dice (D1)',async()=>{
  const d=await directo(v2,'la vaca 4521 está en el 3B?')
  const n=(await admin`select count(*)::int n from caravana where empresa_id=${v2.empresa_id} and vigente`)[0].n
  const r=await d.t.ejecutar('buscar_animal',{identificador:'4521'}) as {estado:string;caravanas_en_la_cuenta?:number}
  assert(r.estado==='no_encontrado'&&(n===0?r.caravanas_en_la_cuenta===0:r.caravanas_en_la_cuenta===undefined),JSON.stringify(r))
})
// ── Ronda 4 (01/12) ───────────────────────────────────────────────────────────────────────────────────────────
await test('Ronda 4: un alta con caravana deja la caravana puesta en el animal; una caravana usada no se repite (D2)',async()=>{
  await limpiarCargas()
  const {p}=await propuestaDe(v1,'cargá una vaca con caravana 4521 en el 9B',{tipo:'alta',potrero:'9B',categoria_animal:'vaca',cantidad:1,caravanas:['4521']})
  assert(/Alta de 1 vaca, caravana 4521 · 9B de La Porteña/.test(p.resumen),p.resumen)
  await soltarTurnos()
  const g=await pulsar(v1,`waas|si|${p.id}|${p.revision}`)
  assert(/✅ \*Guardado\*/.test(textoSalida(g)),textoSalida(g))
  const [c]=await admin`select a.categoria::text,a.potrero_id from caravana c join animal a on a.id=c.animal_id where c.empresa_id=${v1.empresa_id} and c.numero_visual='4521' and c.vigente`
  assert(c?.categoria==='vaca','La caravana no quedó puesta: '+JSON.stringify(c))
  const d=await directo(v1,'cargá otra vaca con caravana 4521 en el 9B')
  const r=await d.t.ejecutar('proponer_registro',{tipo:'alta',fuente:'cargá otra vaca con caravana 4521 en el 9B',potrero:'9B',categoria_animal:'vaca',cantidad:1,caravanas:['4521']}) as {estado:string}
  assert(r.estado==='caravana_ya_usada',JSON.stringify(r))
})
await test('Ronda 4: «hoy» y «ayer» valen como fecha, la referencia del archivo vale con texto agregado y el vencimiento lo calcula el servidor (F1, I2)',async()=>{
  await limpiarCargas()
  const d=await directo(v1,'ayer llovieron 12 mm en La Porteña')
  const r=await d.t.ejecutar('proponer_registro',{tipo:'lluvia',fuente:'ayer llovieron 12 mm en La Porteña',campo:'La Porteña',mm:12,fecha:'ayer'}) as {estado:string;datos?:{fecha:string}}
  const ayer=new Date(Date.parse(hoyAR()+'T12:00:00Z')-86_400_000).toISOString().slice(0,10)
  assert(r.estado==='propuesta'&&r.datos?.fecha===ayer,JSON.stringify(r).slice(0,300))
  const g=await directo(v1,'factura del vete, a pagar')
  const v=await g.t.ejecutar('proponer_registro',{tipo:'gasto',fuente:'factura del vete, a pagar',campo:'La Porteña',monto:275400,categoria_gasto:'Sanidad',pago:'a_pagar',fecha:'2026-11-27',vencimiento:'2026-12-27',contraparte:'Veterinaria El Ombu'}) as {estado:string;datos?:{venceDias:number}}
  assert(v.estado==='propuesta'&&v.datos?.venceDias===30,JSON.stringify(v).slice(0,300))
  const [p]=await store.propuestas(v1)
  assert(/^\$ 275\.400 a pagar el 27\/12, Sanidad \(Veterinaria El Ombu\)/.test(p.resumen),p.resumen)
})
await test('Ronda 4: un punto lejos de todos los campos se dice así (G4)',async()=>{
  const d=await directo(v1,'acá estoy',{latitude:-36.0,longitude:-59.0})
  const r=await d.t.ejecutar('ubicar_punto_compartido',{}) as {estado:string}
  assert(r.estado==='fuera_de_los_campos',JSON.stringify(r))
})
await test('Ronda 4: «¿en qué nos quedamos?» lo arma el servidor, corto; lo que falta se dice en una línea (H1, F2)',async()=>{
  await limpiarCargas()
  const d=await directo(v1,'hay una vaca caída al lado del molino')
  await d.t.ejecutar('proponer_registro',{tipo:'observacion',fuente:'hay una vaca caída al lado del molino',campo:'La Porteña',descripcion:'Vaca caída, en el potrero al lado del molino (nombre no identificado)'})
  await soltarTurnos()
  const antes=peticiones.length
  const a=await enviarTexto(v1,'en qué nos quedamos?'),t=textoSalida(a)
  assert(peticiones.length===antes,'Usó el modelo')
  assert(/Te queda \*1 cosa\* sin terminar/.test(t)&&/⚠️ Vaca caída · falta el potrero/.test(t)&&!/nombre no identificado/.test(t),t)
})
await test('Ronda 4: junto a una tarjeta, el texto del modelo no la repite (E3, I4)',async()=>{
  await limpiarCargas()
  const {salida}=await cargarPorModelo(v1,'llovieron 9 mm en La Porteña',[{tipo:'lluvia',campo:'La Porteña',mm:9}],'*Preparé la lluvia de 9 mm en La Porteña.*\n\n• 🌧️ 9 mm, hoy\n\nConfirmala con el botón de la tarjeta.')
  const t=textoSalida(salida)
  assert((t.match(/9 mm/g)??[]).length===1&&!/Preparé|Confirmala/.test(t)&&/^🌧️ \*Lluvia de 9 mm\*/m.test(t),t)
})
await test('Lau, 01/12: «lo pagué yo» es un gasto pagado con quién pagó y su potrero; «a pagar» es la deuda con su vencimiento',async()=>{
  await limpiarCargas()
  const {p}=await propuestaDe(v1,'esto lo pagué yo, es para el eléctrico del 9B',{tipo:'gasto',potrero:'9B',monto:61000,categoria_gasto:'Sanidad',pago:'yo',contraparte:'Corralón Las Tunas',descripcion:'Alambre eléctrico'})
  assert(/^\$ 61\.000 pagado por vos, Sanidad \(Corralón Las Tunas\)/.test(p.resumen)&&!/reintegro/i.test(p.resumen),p.resumen)
  await soltarTurnos()
  const g=await pulsar(v1,`waas|si|${p.id}|${p.revision}`)
  assert(/en \*Plata\*/.test(textoSalida(g)),textoSalida(g))
  const [m]=await admin`select estado,fecha_cobro_pago,fecha_vencimiento,descripcion,contraparte,potrero_id from movimiento_financiero where id=${p.id}`
  const [nueveB]=await admin`select id from potrero where empresa_id=${v1.empresa_id} and nombre='9B'`
  assert(m.estado==='liquidado'&&m.fecha_cobro_pago&&!m.fecha_vencimiento&&/Pagó/.test(m.descripcion)&&!/Reintegro/.test(m.descripcion)&&m.contraparte==='Corralón Las Tunas'&&m.potrero_id===nueveB.id,JSON.stringify(m))
  const deuda=await propuestaDe(v1,'factura del vete, a pagar',{tipo:'gasto',campo:'La Porteña',monto:275400,categoria_gasto:'Sanidad',pago:'a_pagar',fecha:'2026-11-27',vencimiento:'2026-12-27',contraparte:'Veterinaria El Ombu'})
  await soltarTurnos()
  const d=await pulsar(v1,`waas|si|${deuda.p.id}|${deuda.p.revision}`)
  assert(/en \*Agenda\*/.test(textoSalida(d)),textoSalida(d))
  const [x]=await admin`select estado,fecha_vencimiento::text v,contraparte from movimiento_financiero where id=${deuda.p.id}`
  assert(x.estado==='pendiente'&&x.v==='2026-12-27'&&x.contraparte==='Veterinaria El Ombu',JSON.stringify(x))
})
await test('Plan 01/12 (E2): una carga sin potrero ofrece el campo, y al elegirlo manda el croquis y los potreros para tocar',async()=>{
  await limpiarCargas()
  const {salida}=await cargarPorModelo(v1,'no sé cómo se llama el potrero, el del molino, hay una vaca caída',[{tipo:'observacion',descripcion:'Vaca caída'}],'⚠️ Una vaca caída es urgente.')
  const campo=botonesSalida(salida).find(b=>b.startsWith('waub|'))
  assert(campo&&/En qué campo fue/.test(textoSalida(salida)),textoSalida(salida)+JSON.stringify(botonesSalida(salida)))
  const antes=peticiones.length
  const a=await firmado(v1,{type:'interactive',interactive:{type:'list_reply',list_reply:{id:campo!,title:'La Porteña'}}})
  assert(peticiones.length===antes,'Usó el modelo para mostrar el croquis')
  assert(a.some(x=>x.type==='image'),'No mandó el croquis')
  assert(botonesSalida(a).some(b=>/^waop\|Fue en el 9B de La Porteña$/.test(b)),JSON.stringify(botonesSalida(a)))
})
await test('03/12: una observación guardada por WhatsApp lleva agua, eléctrico y pasto para que la app la vea como urgente',async()=>{
  await limpiarCargas()
  const {salida}=await cargarPorModelo(v1,'el 9B sin agua y el 8B con el eléctrico cortado',[{tipo:'observacion',potrero:'9B',descripcion:'Sin agua'},{tipo:'observacion',potrero:'8B',descripcion:'Eléctrico cortado'}])
  const todas=botonesSalida(salida).find(b=>/^waas\|todas\|si\|/.test(b))!
  await pulsar(v1,todas)
  const filas=await admin`select p.nombre,o.agua::text agua,o.electrico::text electrico from observacion_potrero o join potrero p on p.id=o.potrero_id where o.empresa_id=${v1.empresa_id} and (o.novedad like '%Sin agua%' or o.novedad like '%Eléctrico cortado%')`
  assert(filas.some(f=>f.nombre==='9B'&&f.agua==='seca')&&filas.some(f=>f.nombre==='8B'&&f.electrico==='cortado'&&f.agua!=='seca'),JSON.stringify(filas))
})
await test('03/12: si el modelo no responde (sin crédito), el productor recibe la disculpa y el equipo un aviso con el motivo, una sola vez',async()=>{
  await limpiarCargas()
  ;(await import('../../../functions/wa-webhook/alertas.ts')).olvidarAvisos()
  Deno.env.set('WA_ALERTA_TELEFONOS','5491100000099');Deno.env.set('WA_SOPORTE_NUMERO','5491100000077')
  errorModelo={status:400,mensaje:'Your credit balance is too low to access the Anthropic API.'}
  try{
    const a=await enviarTexto(v1,'cuántas vacas hay en el 9B?')
    const alerta=a.filter(x=>x.to==='5491100000099')
    assert(alerta.length===1&&/^\*Bot sin responder\*\n\nEl bot no responde desde las \*\d\d:\d\d\*\.\n\n⚠️ Sin crédito en la API/.test(textoSalida(alerta))&&/¿Lo revisás en Supabase\?$/.test(textoSalida(alerta))&&!/cuántas vacas/.test(textoSalida(alerta)),JSON.stringify(a))
    assert(a.some(x=>x.to===v1.telefono&&/No pude contestarte.*No se guardó nada\./.test(textoSalida([x]))),'Sin disculpa al productor')
    // Con una persona a un toque y la pregunta ya escrita (30/12); el equipo sabe quién es y cómo escribirle.
    assert(urlSoporte(a.filter(x=>x.to===v1.telefono)).includes(encodeURIComponent('«cuántas vacas hay en el 9B?»')),JSON.stringify(a))
    assert(textoSalida(alerta).includes(`Escribile: https://wa.me/${v1.telefono.replace(/\D/g,'')}`),textoSalida(alerta))
    const b=await enviarTexto(v1,'y en el 8B?')
    assert(!b.some(x=>x.to==='5491100000099'),'Avisó dos veces la misma falla')
    // Con la plantilla configurada y el número fuera de las 24 h, sale la plantilla con la hora y el motivo.
    ;(await import('../../../functions/wa-webhook/alertas.ts')).olvidarAvisos()
    Deno.env.set('WA_PLANTILLA_ALERTA_EQUIPO','util_alerta_equipo_v1')
    const c=await enviarTexto(v1,'y en el 7B?')
    const pl=c.find(x=>x.to==='5491100000099') as {type:string;template:{name:string;components:{parameters:{text:string}[]}[]}}|undefined
    assert(pl?.type==='template'&&pl.template.name==='util_alerta_equipo_v1',JSON.stringify(c))
    const vars=pl!.template.components[0].parameters.map(x=>x.text)
    assert(vars.length===2&&/^\d\d:\d\d$/.test(vars[0])&&/^Sin crédito en la API/.test(vars[1]),JSON.stringify(vars))
  }finally{errorModelo=null;Deno.env.delete('WA_SOPORTE_NUMERO');Deno.env.delete('WA_ALERTA_TELEFONOS');Deno.env.delete('WA_PLANTILLA_ALERTA_EQUIPO')}
})
await test('30/12: la falla avisa en Slack con el número del mensaje, sin lo que escribió ni quién es, y si Slack se cae el productor recibe igual su respuesta',async()=>{
  await limpiarCargas()
  const alertas=await import('../../../functions/wa-webhook/alertas.ts')
  const responderAntes=responderModelo
  alertas.olvidarAvisos();avisosSlack.length=0
  Deno.env.set('WA_SLACK_AVISOS','https://hooks.slack.com/services/qa');Deno.env.set('WA_ALERTA_TELEFONOS','5491100000099')
  responderModelo=()=>{throw Error('no entendí «vendí 20 vacas a Juan»')}
  try{
    await enviarTexto(v1,'vendí 20 vacas a Juan')
    const [m]=await admin`select id from wa_mensaje where direccion='entrante' and telefono=${v1.telefono} order by created_at desc limit 1`
    assert(avisosSlack.length===1&&avisosSlack[0].includes(m.id),JSON.stringify(avisosSlack))
    assert(!/vendí|Juan|Productor A|Empresa A|54911/.test(avisosSlack[0]),avisosSlack[0])
    await enviarTexto(v1,'otra vez')
    assert(avisosSlack.length===1,'Avisó dos veces la misma falla')
    alertas.olvidarAvisos();slackCaido=true
    const b=await enviarTexto(v1,'y ahora?')
    assert(b.some(x=>x.to===v1.telefono&&/No pude contestarte/.test(textoSalida([x])))&&b.some(x=>x.to==='5491100000099'),JSON.stringify(b))
  }finally{slackCaido=false;responderModelo=responderAntes;Deno.env.delete('WA_SLACK_AVISOS');Deno.env.delete('WA_ALERTA_TELEFONOS')}
})
await test('30/12: si tarda, le ofrece una persona y la respuesta llega igual; si contesta a tiempo, nada',async()=>{
  Deno.env.set('WA_SOPORTE_NUMERO','5491100000077');Deno.env.set('WA_DEMORA_MS','300')
  try{
    demoraModelo=900
    errorModelo={status:400,mensaje:'credit balance'}
    const a=(await enviarTexto(v1,'cuánto llovió este mes en el 9B?')).filter(x=>x.to===v1.telefono)
    assert(/más de lo normal/.test(textoSalida(a.slice(0,1))),JSON.stringify(a))
    assert(a.length===2,'La respuesta tenía que llegar después del aviso: '+JSON.stringify(a))
    demoraModelo=0;Deno.env.set('WA_DEMORA_MS','60000')
    const b=(await enviarTexto(v1,'y en el 8B?')).filter(x=>x.to===v1.telefono)
    assert(b.length===1&&!/más de lo normal/.test(textoSalida(b)),JSON.stringify(b))
  }finally{demoraModelo=0;errorModelo=null;Deno.env.delete('WA_DEMORA_MS');Deno.env.delete('WA_SOPORTE_NUMERO')}
})
await test('30/12: «quiero hablar con una persona» abre el chat con soporte, sin usar el modelo',async()=>{
  Deno.env.set('WA_SOPORTE_NUMERO','5491100000077')
  try{
    const antes=peticiones.length,a=await enviarTexto(v1,'Quiero hablar con una persona')
    assert(peticiones.length===antes,'Usó el modelo');assert(urlSoporte(a).startsWith('https://wa.me/5491100000077?text='),JSON.stringify(a))
  }finally{Deno.env.delete('WA_SOPORTE_NUMERO')}
})
await test('03/12: quien sólo avisa recibe el croquis para ubicarse, sin hacienda ni avisos de otros',async()=>{
  await limpiarCargas()
  const a=await firmado(v3,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:`wamapa|${C1}`,title:'Mapa La Porteña'}}})
  const img=a.find(x=>x.type==='image')
  assert(img,'No le mandó el croquis: '+textoSalida(a))
  const leyenda=(img!.image as {caption:string}).caption
  assert(!/cabeza|hacienda/i.test(leyenda),'La leyenda muestra hacienda: '+leyenda)
})
await test('03/12: dos toques sobre las opciones de la misma pregunta: el segundo se ignora y se avisa qué eligió',async()=>{
  await limpiarCargas()
  const pregunta='qa-pregunta-'+crypto.randomUUID()
  await admin`insert into wa_mensaje(wamid,direccion,telefono,vinculo_id,empresa_id,tipo,cuerpo) values(${pregunta},'saliente',${v1.telefono},${v1.id},${v1.empresa_id},'interactive',${admin.json({interactive:{body:{text:'¿De qué día?'}}})})`
  responderModelo=()=>finalizar('Dale.')
  await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:'waop|Hoy 01/12',title:'Hoy 01/12'}},context:{id:pregunta}})
  const antes=peticiones.length
  const b=await firmado(v1,{type:'interactive',interactive:{type:'button_reply',button_reply:{id:'waop|Otra fecha',title:'Otra fecha'}},context:{id:pregunta}})
  assert(peticiones.length===antes&&/Ya elegiste «Hoy 01\/12»/.test(textoSalida(b)),textoSalida(b))
})
// ── Tanda 1 del plan del 03/12: acciones compuestas, consecuencias y deshacer ───────────────────────────────────
await test('Tanda 1 (B1): ver un animal donde no hay de esa categoría ofrece sumarlo; un toque hace el alta, saca el potrero de descanso, anota la ficha y la recorrida; Deshacer vuelve todo',async()=>{
  await limpiarCargas()
  await admin`update potrero set estado_ciclo='descanso',descanso_desde=current_date-10 where id=${P8}`
  const {salida}=await cargarPorModelo(v1,'en el 8B vi una vaquillona rengueando',[{tipo:'observacion',potrero:'8B',categoria_animal:'vaquillona',cantidad:1,descripcion:'Vaquillona rengueando'}])
  const t=textoSalida(salida),bs=botonesSalida(salida)
  assert(/no figuran vaquillonas/.test(t)&&/Si la sumás, va a pasar/.test(t)&&bs.some(b=>b.startsWith('waas|sumar|')),t+JSON.stringify(bs))
  const g=await pulsar(v1,bs.find(b=>b.startsWith('waas|sumar|'))!),tg=textoSalida(g)
  assert(/✅ \*Guardado\*/.test(tg)&&/Alta de 1 vaquillona/.test(tg),tg)
  const [vaq]=await admin`select a.id,a.origen,a.estado::text from animal a where a.potrero_id=${P8} and a.categoria='vaquillona' and a.estado='activo'`
  assert(vaq&&vaq.origen==='WhatsApp','No se dio de alta la vaquillona: '+JSON.stringify(vaq))
  const [pot]=await admin`select estado_ciclo::text estado from potrero where id=${P8}`
  assert(pot.estado==='ganadero','El 8B no salió de descanso: '+pot.estado)
  const nota=await admin`select nota from evento where animal_id=${vaq.id} and tipo='nota'`
  assert(nota.some(n=>/rengueando/i.test(n.nota)),'Sin nota en la ficha: '+JSON.stringify(nota))
  const obs=await admin`select novedad from observacion_potrero where potrero_id=${P8} and novedad like '%rengueando%'`
  assert(obs.length>=1,'Sin observación en la recorrida')
  const deshacer=botonesSalida(g).find(b=>b.startsWith('waas|deshacer|'))
  assert(deshacer,'Sin botón Deshacer: '+JSON.stringify(botonesSalida(g)))
  const d=await pulsar(v1,deshacer!)
  assert(/Deshice la carga/.test(textoSalida(d)),textoSalida(d))
  const [vaq2]=await admin`select estado::text from animal where id=${vaq.id}`
  const [pot2]=await admin`select estado_ciclo::text estado,descanso_desde::text desde from potrero where id=${P8}`
  assert(vaq2.estado==='corregido'&&pot2.estado==='descanso'&&pot2.desde,'No volvió todo: '+JSON.stringify({vaq2,pot2}))
  const obs2=await admin`select 1 from observacion_potrero where potrero_id=${P8} and novedad like '%rengueando%'`
  assert(!obs2.length,'La observación quedó')
  await admin`update potrero set estado_ciclo='ganadero',descanso_desde=null where id=${P8}`
})
await test('30/12: «tengo 150 vacas» y después los terneros: el conteo es de vacas y contra lo que había; no falta nada; Deshacer devuelve el conteo de antes',async()=>{
  await limpiarCargas()
  await admin`delete from observacion_potrero where potrero_id=${P8}`
  const conteo=async()=>(await admin`select conteo,conteo_categoria::text cat,conteo_de from observacion_potrero where potrero_id=${P8} and conteo is not null`)[0]
  const {salida}=await cargarPorModelo(v1,'en el 8B tengo 5 vaquillonas',[{tipo:'observacion',potrero:'8B',categoria_animal:'vaquillona',cabezas_vivas:5,descripcion:'5 vaquillonas en el potrero'}])
  await pulsar(v1,botonesSalida(salida).find(b=>b.startsWith('waas|sumar|'))!)
  assert(JSON.stringify(await conteo())===JSON.stringify({conteo:5,cat:'vaquillona',conteo_de:5}),'Conteo mal guardado: '+JSON.stringify(await conteo()))
  // Sigue cargando el mismo potrero: lo contado no cambia.
  const mas=await admin`insert into animal(empresa_id,potrero_id,categoria,estado) select ${E1},${P8},'ternero','activo' from generate_series(1,3) returning id`
  assert((await conteo()).conteo_de===5,'Lo que entró después cambió el conteo')
  // Cuenta de nuevo y falta una: queda, y al deshacer vuelve lo de antes con su número.
  const {salida:s2}=await cargarPorModelo(v1,'conté 4 vaquillonas en el 8B',[{tipo:'observacion',potrero:'8B',categoria_animal:'vaquillona',cabezas_vivas:4,descripcion:'Conté 4 vaquillonas'}])
  const g=await pulsar(v1,botonesSalida(s2).find(b=>b.startsWith('waas|si|'))!)
  assert(JSON.stringify(await conteo())===JSON.stringify({conteo:4,cat:'vaquillona',conteo_de:5}),'Falta una y no se ve: '+JSON.stringify(await conteo()))
  await pulsar(v1,botonesSalida(g).find(b=>b.startsWith('waas|deshacer|'))!)
  assert(JSON.stringify(await conteo())===JSON.stringify({conteo:5,cat:'vaquillona',conteo_de:5}),'Deshacer no devolvió el conteo: '+JSON.stringify(await conteo()))
  await admin`delete from observacion_potrero where potrero_id=${P8}`
  await admin`update animal set estado='baja' where id in ${admin(mas.map(x=>x.id))} or (potrero_id=${P8} and categoria='vaquillona')`
})
await test('Tanda 1: un alta en un potrero en descanso avisa «Esto va a pasar» y al guardar lo saca del descanso',async()=>{
  await limpiarCargas()
  await admin`update potrero set estado_ciclo='descanso' where id=${P8}`
  const {salida}=await cargarPorModelo(v1,'entraron 2 terneros al 8B',[{tipo:'alta',potrero:'8B',categoria_animal:'ternero',cantidad:2}])
  const t=textoSalida(salida)
  assert(/Esto va a pasar:\*\n• El 8B sale de descanso/.test(t),t)
  await pulsar(v1,botonesSalida(salida).find(b=>b.startsWith('waas|si|'))!)
  const [pot]=await admin`select estado_ciclo::text estado from potrero where id=${P8}`
  assert(pot.estado==='ganadero',pot.estado)
  await admin`update potrero set estado_ciclo='ganadero' where id=${P8}`
})
await test('Tanda 1: una lluvia guardada se deshace con un toque y no se puede deshacer dos veces',async()=>{
  await limpiarCargas()
  const {salida}=await cargarPorModelo(v1,'llovieron 4 mm en La Porteña',[{tipo:'lluvia',campo:'La Porteña',mm:4}])
  const g=await pulsar(v1,botonesSalida(salida).find(b=>b.startsWith('waas|si|'))!)
  const [ll]=await admin`select id from lluvia where empresa_id=${v1.empresa_id} and mm=4`
  assert(ll,'No se guardó')
  const btn=botonesSalida(g).find(b=>b.startsWith('waas|deshacer|'))!
  await pulsar(v1,btn)
  assert(!(await admin`select 1 from lluvia where id=${ll.id}`).length,'La lluvia quedó')
  const otra=await pulsar(v1,btn)
  assert(/ya no se puede deshacer/i.test(textoSalida(otra)),textoSalida(otra))
})
await test('Tanda 1: «murió una vaca en el 8B» sin caravana descuenta del rodeo, deja el 8B en descanso si queda vacío y Deshacer lo devuelve',async()=>{
  await limpiarCargas()
  await admin`update animal set estado='corregido' where potrero_id=${P8} and id<>${A048} and estado='activo'`
  const {salida}=await cargarPorModelo(v1,'se murió una vaca en el 8B',[{tipo:'salida',motivo:'muerte',potrero:'8B',categoria_animal:'vaca',cantidad:1}])
  const t=textoSalida(salida)
  assert(/Murió 1 vaca/.test(t)&&/El 8B queda sin animales: pasa a descanso/.test(t),t)
  const g=await pulsar(v1,botonesSalida(salida).find(b=>b.startsWith('waas|si|'))!)
  const [s]=await admin`select id from salida_pendiente where empresa_id=${v1.empresa_id} and potrero_id=${P8} order by created_at desc limit 1`
  assert(s,'Sin salida registrada: '+textoSalida(g))
  const [pot]=await admin`select estado_ciclo::text estado,descanso_desde from potrero where id=${P8}`
  assert(pot.estado==='descanso'&&pot.descanso_desde,'El 8B no pasó a descanso: '+JSON.stringify(pot))
  await pulsar(v1,botonesSalida(g).find(b=>b.startsWith('waas|deshacer|'))!)
  const [pot2]=await admin`select estado_ciclo::text estado from potrero where id=${P8}`
  const [a]=await admin`select estado::text from animal where id=${A048}`
  assert(pot2.estado==='ganadero'&&a.estado==='activo','No volvió: '+JSON.stringify({pot2,a}))
})
await test('Tanda 1: una salida de más animales que los registrados no se propone',async()=>{
  await limpiarCargas()
  const {salida}=await cargarPorModelo(v1,'vendí 5 vacas del 8B',[{tipo:'salida',motivo:'venta',potrero:'8B',categoria_animal:'vaca',cantidad:5}])
  assert(!botonesSalida(salida).some(b=>b.startsWith('waas|si|')),'Propuso una salida imposible: '+textoSalida(salida))
})
await test('Tanda 1 (avisos): lo urgente que guarda el encargado le llega al dueño; fuera de las 24 h queda en cola y sale cuando el dueño escribe',async()=>{
  await limpiarCargas()
  await admin`update wa_mensaje set estado='entregado_tarde' where estado='en_cola'`
  await enviarTexto(v1,'hola')  // el dueño escribió hace un rato: está dentro de la ventana
  const {salida}=await cargarPorModelo(v3,'en el 9B hay una vaca caída',[{tipo:'observacion',potrero:'9B',descripcion:'Vaca caída'}])
  const g=await pulsar(v3,botonesSalida(salida).find(b=>b.startsWith('waas|si|'))!)
  const alDueno=g.filter(x=>x.to===v1.telefono)
  assert(alDueno.length===1,'No le llegó al dueño: '+JSON.stringify(g.map(x=>x.to)))
  const t=textoSalida(alDueno)
  assert(/^\*Novedad cargada\*\n\nHola 👋 Encargado anotó:\n\n\*🔴 Vaca caída\*\n📍 9B de La Porteña\n🕒 \d\d\/\d\d a las \d\d:\d\d\n\n¿Querés verlo en el mapa\?$/.test(t),t)
  assert(!/en la app/.test(t),'Volvió a mandar a la app: '+t)
  assert(botonesSalida(alDueno).includes('waok|aviso'),JSON.stringify(botonesSalida(alDueno)))
  assert(botonesSalida(alDueno).some(b=>b.startsWith(`wamapa|${C1}|${P9}`)),JSON.stringify(botonesSalida(alDueno)))
  assert(!g.some(x=>x.to===v3.telefono&&/anotó:/.test(textoSalida([x]))),'Se avisó a sí mismo')
  // Un dato (⚪) no molesta al dueño.
  await limpiarCargas()
  const r2=await cargarPorModelo(v3,'el 9B tiene buen pasto',[{tipo:'observacion',potrero:'9B',descripcion:'Buen pasto'}])
  const g2=await pulsar(v3,botonesSalida(r2.salida).find(b=>b.startsWith('waas|si|'))!)
  assert(!g2.some(x=>x.to===v1.telefono),'Avisó un dato sin importancia')
  // Fuera de la ventana: en cola, y sale cuando el dueño escribe.
  await limpiarCargas()
  await admin`update wa_mensaje set created_at=now()-interval '2 days' where telefono=${v1.telefono} and direccion='entrante'`
  const r3=await cargarPorModelo(v3,'en el 9B se cortó el eléctrico',[{tipo:'observacion',potrero:'9B',descripcion:'Eléctrico cortado',electrico:'cortado'}])
  const g3=await pulsar(v3,botonesSalida(r3.salida).find(b=>b.startsWith('waas|si|'))!)
  assert(!g3.some(x=>x.to===v1.telefono),'Mandó un texto libre fuera de la ventana')
  const [cola]=await admin`select count(*)::int n from wa_mensaje where telefono=${v1.telefono} and estado='en_cola'`
  assert(cola.n===1,'No quedó en cola: '+cola.n)
  responderModelo=()=>finalizar('Hola.')
  const h=await enviarTexto(v1,'buen día')
  assert(/Encargado anotó:\n\n\*🟡 Eléctrico cortado\*\n📍 9B de La Porteña\n🕒 /.test(textoSalida(h.filter(x=>x.to===v1.telefono))),textoSalida(h))
  const [cola2]=await admin`select count(*)::int n from wa_mensaje where telefono=${v1.telefono} and estado='en_cola'`
  assert(cola2.n===0,'Quedó en cola después de entregarlo')
  // «Ya lo sé» sólo acusa recibo.
  const ok=await pulsar(v1,'waok|aviso')
  assert(textoSalida(ok)==='👍',textoSalida(ok))
  // Con la plantilla aprobada configurada, fuera de la ventana sale la plantilla en vez de quedar en cola.
  Deno.env.set('WA_PLANTILLA_AVISO_CARGA','util_aviso_carga_v1')
  try{
    await limpiarCargas()
    await admin`update wa_mensaje set created_at=now()-interval '2 days' where telefono=${v1.telefono} and direccion='entrante'`
    const r4=await cargarPorModelo(v3,'en el 9B hay una vaca caída',[{tipo:'observacion',potrero:'9B',descripcion:'Vaca caída'}])
    const g4=await pulsar(v3,botonesSalida(r4.salida).find(b=>b.startsWith('waas|si|'))!)
    const pl=g4.find(x=>x.to===v1.telefono&&x.type==='template') as {template:{name:string;components:{type:string;parameters:{text?:string;payload?:string}[]}[]}}|undefined
    assert(pl&&pl.template.name==='util_aviso_carga_v1','No salió la plantilla: '+JSON.stringify(g4.filter(x=>x.to===v1.telefono)))
    const vars=pl.template.components.find(c=>c.type==='body')!.parameters.map(x=>x.text)
    assert(vars.length===4&&vars[0]==='Encargado'&&vars[1]==='🔴 Vaca caída'&&vars[2]==='9B de La Porteña'&&/^\d\d\/\d\d a las \d\d:\d\d$/.test(vars[3]!),JSON.stringify(vars))
    const pays=pl.template.components.filter(c=>c.type==='button').map(c=>c.parameters[0].payload)
    assert(pays[0]===`wamapa|${C1}|${P9}`&&pays[1]==='waok|aviso',JSON.stringify(pays))
    const [cola3]=await admin`select count(*)::int n from wa_mensaje where telefono=${v1.telefono} and estado='en_cola'`
    assert(cola3.n===0,'Quedó en cola habiendo plantilla')
  }finally{Deno.env.delete('WA_PLANTILLA_AVISO_CARGA')}
})
await test('Plantilla de invitación: «Abrir Troppero» contesta con el botón a la app (cta_url), sin link en el texto ni modelo',async()=>{
  let llamadas=0
  responderModelo=()=>{llamadas++;return finalizar('Hola.')}
  for(const payload of ['waapp|abrir','Abrir Troppero']){
    const r=await firmado(v3,{type:'button',button:{payload,text:'Abrir Troppero'}})
    const i=r.find(x=>x.to===v3.telefono&&(x.interactive as {type?:string}|undefined)?.type==='cta_url') as {interactive:{body:{text:string};action:{parameters:{display_text:string;url:string}}}}|undefined
    assert(i&&i.interactive.action.parameters.url==='https://app.troppero.com'&&i.interactive.action.parameters.display_text==='Abrir Troppero',JSON.stringify(r))
    assert(!/https?:/.test(i.interactive.body.text),'Link suelto en el texto: '+i.interactive.body.text)
  }
  assert(llamadas===0,'Consultó al modelo por un botón')
})
await test('Una entrega fallida queda para revisión y no repite propuestas al reenviar el mismo webhook',async()=>{
  let llamadas=0
  responderModelo=()=>{llamadas++;return finalizar('Hola, ¿cómo viene el campo?')}
  const wamid='qa-envio-fallido-'+crypto.randomUUID()
  fallarEnvio=true
  try{await firmado(v1,{type:'text',text:{body:'cuántas hay en La Porteña?'}},wamid)}finally{fallarEnvio=false}
  const [t]=await admin`select salida_estado from interno.wa_asistente_turno`
  assert(t.salida_estado==='revision')
  await firmado(v1,{type:'text',text:{body:'cuántas hay en La Porteña?'}},wamid)
  assert(llamadas===1)
})

await test('Reasignar el vínculo no entrega la conversación ni evidencias del titular anterior',async()=>{
  const anterior=await directo(v1,'SECRETO_TITULAR_ANTERIOR')
  const e=await store.guardarEvidencia(v1,anterior.id,{media:'archivo-anterior',nombre:'Anterior.pdf',estado:'recibida'})
  await admin`update wa_vinculo set user_id=${U3} where id=${v1.id}`
  try{
    const nuevo={...v1,user_id:U3}
    const actual=await directo(nuevo,'¿Qué había en la conversación?')
    assert(!(await store.historial(nuevo,actual.id)).some(m=>m.texto.includes('SECRETO_TITULAR_ANTERIOR')))
    assert(!await store.evidenciaPorId(nuevo,e.id))
    await denegado(()=>store.guardarEvidencia(nuevo,anterior.id,{media:'archivo-anterior',nombre:'Intento.pdf',estado:'error'}))
  }finally{await admin`update wa_vinculo set user_id=${U1} where id=${v1.id}`}
})

await test('Una referencia local vieja no cambia de animal al corregir otra propuesta',async()=>{
  const a=await directo(v1,'La 48 está muerta')
  await a.t.ejecutar('buscar_animal',{identificador:'48'})
  await a.t.ejecutar('proponer_registro',{tipo:'muerte',fuente:'La 48 está muerta',animales:['animal:1']})
  const b=await directo(v1,'Buscá la 49 y corregí la fecha de la propuesta anterior')
  const c=await b.t.contexto(),ref=c.propuestas[0].referencia
  await b.t.ejecutar('buscar_animal',{identificador:'49'})
  const r=await b.t.ejecutar('proponer_registro',{tipo:'muerte',fuente:'corregí la fecha de la propuesta anterior',referencia_propuesta:ref,fecha:hoyAR()})
  assert(JSON.stringify(r).includes('requiere_verificar_animales'))
  const p=(await store.propuestas(v1))[0]
  assert((p.datos.animales as {id:string}[])[0].id===A48)
})
await test('Caravanas repetidas en una cuenta requieren identificar el animal antes de proponer la muerte',async()=>{
  const otro=id(55)
  await admin`insert into animal(id,empresa_id,potrero_id,estado,categoria) values(${otro},${E1},${P8},'activo','vaca')`
  await admin`insert into caravana(empresa_id,animal_id,numero_visual,numero_rfid) values(${E1},${otro},'48','RFID-OTRO48')`
  try{
    const a=await directo(v1,'La 48 está muerta, fue en el 9B')
    const busqueda=await a.t.ejecutar('buscar_animal',{identificador:'48'})
    assert(JSON.stringify(busqueda).includes('ambiguo'))
    const r=await a.t.ejecutar('proponer_registro',{tipo:'muerte',fuente:'La 48 está muerta',animales:['animal:1']})
    assert(JSON.stringify(r).includes('requiere_identificar_animal'))
    const precisa=await a.t.ejecutar('buscar_animal',{identificador:'48',potrero:'9B'})
    assert(JSON.stringify(precisa).includes('encontrado'))
  }finally{await admin`delete from caravana where animal_id=${otro}`;await admin`delete from animal where id=${otro}`}
})
await test('La autoría fijada al recibir impide que un mensaje pendiente pase al nuevo titular',async()=>{
  const mensaje=await db.guardarEntrante({wamid:'qa-titular-'+crypto.randomUUID(),telefono:v1.telefono,tipo:'text',cuerpo:{text:{body:'PRIVADO_RECIBIDO_ANTES_DEL_CAMBIO'}},vinculo:v1})
  assert(mensaje)
  await admin`update wa_vinculo set user_id=${U3} where id=${v1.id}`
  try{await denegado(()=>store.iniciarTurno({...v1,user_id:U3},mensaje,'PRIVADO_RECIBIDO_ANTES_DEL_CAMBIO','texto'))}
  finally{await admin`update wa_vinculo set user_id=${U1} where id=${v1.id}`}
})
await test('Una firma inválida no abre un turno ni consulta el modelo',async()=>{
  const antes=peticiones.length
  const r=await handler!(new Request('https://qa.invalid/functions/v1/wa-webhook',{method:'POST',headers:{'x-hub-signature-256':'sha256=incorrecta'},body:JSON.stringify({entry:[{changes:[{value:{messages:[{id:'falso',from:v1.telefono,type:'text',text:{body:'Buscá la 48'}}]}}]}]})}))
  assert(r.status===401&&peticiones.length===antes)
  assert(!(await admin`select 1 from interno.wa_asistente_turno`).length)
})
await test('Un sí del nuevo asistente no confirma una carga pendiente del recorrido anterior',async()=>{
  await admin`update wa_vinculo set pendiente=${admin.json({tipo:'gasto',campoId:C1,monto:7777,fecha:hoyAR(),categoriaId:CAT,descripcion:'LEGADO_NO_CONFIRMAR'})},pendiente_at=now() where id=${v1.id}`
  responderModelo=()=>finalizar('Para guardar una propuesta usá su botón de confirmación.')
  const antes=peticiones.length
  await enviarTexto(v1,'Sí, confirmo')
  assert(peticiones.length>antes,'Se ejecutó el intérprete de confirmación anterior')
  assert(!(await admin`select 1 from movimiento_financiero where descripcion='LEGADO_NO_CONFIRMAR'`).length)
})
await test('Esquema anterior: dueño conserva acceso, invitado sin niveles no hereda permisos y varias cuentas exigen RLS de cuenta',async()=>{
  const niveles=await admin`select user_id,empresa_id,niveles from miembro_empresa`
  const [funcion]=await admin`select pg_get_functiondef('public.auth_empresa_ids()'::regprocedure) as ddl`
  try{
    await admin`alter table miembro_empresa rename column niveles to niveles_qa_temporal`
    await admin.unsafe("create or replace function public.auth_empresa_ids() returns setof uuid language sql stable set search_path=public as $$select empresa_id from miembro_empresa where user_id=auth.uid()$$")
    await admin`alter function public.cuenta_pedida() rename to cuenta_pedida_qa_temporal`
    assert((await db.vinculoDe(v1.telefono))?.user_id===U1)
    assert(await db.nivelesVinculados(v1)===null)
    assert((await db.contexto(v1,hoyAR())).campos.some(c=>c.nombre==='La Porteña'))
    assert(await store.conAlcance(v1,async(_tx,n)=>n)===null)
    assert(JSON.stringify(await db.nivelesVinculados(v3))==='{}')
    await admin`insert into miembro_empresa(user_id,empresa_id,rol) values(${U1},${E2},'invitado')`
    await denegado(()=>store.conAlcance(v1,async()=>true))
  }finally{
    await admin`delete from miembro_empresa where user_id=${U1} and empresa_id=${E2}`
    await admin`alter function public.cuenta_pedida_qa_temporal() rename to cuenta_pedida`
    await admin.unsafe(funcion.ddl)
    await admin`alter table miembro_empresa rename column niveles_qa_temporal to niveles`
    for(const n of niveles)await admin`update miembro_empresa set niveles=${n.niveles==null?null:admin.json(n.niveles)} where user_id=${n.user_id} and empresa_id=${n.empresa_id}`
  }
})
// ── Un campo eliminado (23/12): no se avisa, pero si preguntan contesta con lo guardado y no lo confunde con otro ─────
{
  const CX=id(24),PX1=id(36),PG=id(71),PP=id(72),PC=id(73),de=(n:number)=>{const x=new Date(hoyAR()+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
  /** Como lo deja eliminar_campo: el registro, la plata sin campo y el movimiento de la 48, que hoy está en el 9B. */
  const eliminar=async(o:{animales:string|null;pagado:string|null;pendiente:string|null})=>{
    await limpiar()
    await admin`insert into campo_eliminado_registro(empresa_id,nombre,animales,pagado,pendiente) values(${E1},'La Loma',${o.animales},${o.pagado},${o.pendiente})`
    if(o.pagado==='guardar')await admin`insert into movimiento_financiero(id,empresa_id,campo_eliminado,categoria_id,tipo,monto,fecha_devengo,estado,descripcion) values(${PG},${E1},'La Loma',${CAT},'gasto',1000000,${hoyAR()},'liquidado','Vacunas')`
    if(o.pendiente==='guardar')await admin`insert into movimiento_financiero(id,empresa_id,campo_eliminado,categoria_id,tipo,monto,fecha_devengo,fecha_vencimiento,estado,descripcion) values
      (${PP},${E1},'La Loma',${CAT},'gasto',2000000,${de(40)},${de(40)},'pendiente','Pasturas'),(${PC},${E1},'La Loma',${CAT},'ingreso',5000000,${de(6)},${de(6)},'pendiente','Venta de terneros')`
    if(o.animales==='movidos')await admin`insert into evento(empresa_id,animal_id,tipo,datos) values(${E1},${A48},'movimiento',${admin.json({potrero_origen:'1G',potrero_destino:'9B',campo_eliminado:'La Loma'})})`
  }
  const limpiar=async()=>{
    await admin`delete from campo_eliminado_registro`;await admin`delete from movimiento_financiero where id in (${PG},${PP},${PC})`
    await admin`delete from evento where datos->>'campo_eliminado'='La Loma'`;await admin`delete from potrero where campo_id=${CX}`;await admin`delete from campo where id=${CX}`
  }
  const pedir=async(v:db.Vinculo,texto:string,h:string,e:Record<string,unknown>)=>{const d=await directo(v,texto);return JSON.stringify(await d.t.ejecutar(h,e))}
  await test('Campo eliminado: sus animales, cuántos pasaron y dónde están hoy',async()=>{
    await eliminar({animales:'movidos',pagado:'guardar',pendiente:'guardar'})
    const r=await pedir(v1,'cuantos animales hay en La Loma','consultar_registros',{tipo:'hacienda',campo:'la loma'})
    assert(/"estado":"campo_eliminado"/.test(r)&&/"pasaron":1/.test(r)&&/"campo":"La Porteña","potrero":"9B","cabezas":1/.test(r),r)
    const b=await pedir(v1,'la 48 de La Loma','buscar_animal',{identificador:'48',campo:'La Loma'})
    assert(/"estado":"encontrado"/.test(b)&&/La Porteña/.test(b),b)
  })
  await test('Campo eliminado: lo gastado, lo que falta pagar y cobrar, con referencias',async()=>{
    await eliminar({animales:null,pagado:'guardar',pendiente:'guardar'})
    const g=await pedir(v1,'cuanto gaste en La Loma','consultar_registros',{tipo:'gastos',campo:'La Loma'})
    assert(/"pagado":\{"periodo":"\$1\.000\.000"/.test(g)&&/"falta_pagar":\{[^}]*"en_total":"\$2\.000\.000"/.test(g)&&/"falta_cobrar":\{[^}]*"en_total":"\$5\.000\.000"/.test(g),g)
    const x=await pedir(v1,'que falta pagar de La Loma','consultar_registros',{tipo:'vencimientos',campo:'La Loma'})
    assert(/"que":"Pasturas"/.test(x)&&/"que":"Venta de terneros","es":"a cobrar"/.test(x),x)
  })
  await test('Campo eliminado: «pagué las pasturas de La Loma» cierra ese pago aunque nombre el campo',async()=>{
    await eliminar({animales:null,pagado:null,pendiente:'guardar'})
    const texto='pagué las pasturas de La Loma, 2 millones',d=await directo(v1,texto)
    const r=await d.t.ejecutar('consultar_registros',{tipo:'vencimientos',campo:'La Loma'}) as {pagos:{referencia:string;que:string}[]}
    const p=await d.t.ejecutar('proponer_registro',{tipo:'pago_hecho',campo:'La Loma',pago_agenda:r.pagos.find(x=>x.que==='Pasturas')!.referencia,monto:2000000,fuente:texto}) as {estado:string;resumen:string}
    assert(p.estado==='propuesta'&&/La Loma \(eliminado\)/.test(p.resumen),JSON.stringify(p))
    const [pp]=await store.propuestas(v1);await confirmar(v1,pp)
    const [m]=await admin`select estado::text,campo_eliminado from movimiento_financiero where id=${PP}`
    assert(m.estado==='liquidado'&&m.campo_eliminado==='La Loma',JSON.stringify(m))
  })
  await test('Campo eliminado: si se borró todo lo dice, no contesta $0 ni 0 animales',async()=>{
    await eliminar({animales:'borrados',pagado:'borrar',pendiente:'borrar'})
    const g=await pedir(v1,'cuanto gaste en La Loma','consultar_registros',{tipo:'gastos',campo:'La Loma'})
    assert(/lo ya pagado y cobrado y lo que faltaba pagar y cobrar/.test(g)&&!/"\$0"/.test(g),g)
    assert(/"animales":"borrados"/.test(await pedir(v1,'animales de La Loma','consultar_registros',{tipo:'hacienda',campo:'La Loma'})))
  })
  await test('Campo eliminado: no se confunde con uno parecido, ni para consultar ni para cargar',async()=>{
    await eliminar({animales:null,pagado:null,pendiente:null})
    await admin`insert into campo values(${CX},${E1},'La Loma Chica')`;await admin`insert into potrero(id,empresa_id,campo_id,nombre) values(${PX1},${E1},${CX},'1H')`
    const l=await pedir(v1,'llovieron 20 en La Loma','proponer_registro',{tipo:'lluvia',campo:'La Loma',mm:20,fuente:'llovieron 20 en La Loma'})
    assert(/"estado":"campo_eliminado"/.test(l)&&/campos_que_tiene/.test(l),l)
    assert(!(await store.propuestas(v1)).length,'No tenía que preparar nada')
    const c=await pedir(v1,'llovieron 20 en La Loma Chica','proponer_registro',{tipo:'lluvia',campo:'La Loma Chica',mm:20,fuente:'llovieron 20 en La Loma Chica'})
    assert(/20 mm · La Loma Chica/.test(c),c)
  })
  await test('Campo eliminado y vuelto a cargar con el mismo nombre: contesta el nuevo y lo anterior va aparte',async()=>{
    await eliminar({animales:null,pagado:'guardar',pendiente:null})
    await admin`insert into campo values(${CX},${E1},'La Loma')`
    const g=await pedir(v1,'cuanto gaste en La Loma','consultar_registros',{tipo:'gastos',campo:'La Loma'})
    assert(/^\{"estado":"consultado"/.test(g)&&/del_campo_anterior_con_ese_nombre/.test(g)&&/1\.000\.000/.test(g),g)
  })
  await test('Campo eliminado: sin permiso no da plata ni animales, y otra cuenta no lo conoce',async()=>{
    await eliminar({animales:'movidos',pagado:'guardar',pendiente:'guardar'})
    for(const tipo of ['gastos','vencimientos','hacienda']){const r=await pedir(v3,'y La Loma?','consultar_registros',{tipo,campo:'La Loma'});assert(r==='{"estado":"sin_permiso"}',tipo+r)}
    assert(/ambiguo_o_no_encontrado/.test(await pedir(v2,'y La Loma?','consultar_registros',{tipo:'gastos',campo:'La Loma'})))
    await limpiar()
  })
}
/** Quién habla en los casos con modelo real: el dueño por defecto; el banco cambia al encargado «Avisa» (03/12). */
let vReal:db.Vinculo=v1
// ── El alquiler y lo que está en la Agenda (21/12): se cierra ese pago, no se anota otro gasto ─────────────────────
const ALQ=id(62),enDias=(n:number)=>{const x=new Date(hoyAR()+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
await admin`insert into categoria_movimiento(id,empresa_id,nombre) values(${ALQ},null,'Alquiler de campo')`
/** Un alquiler en kilos (sin pesos) que vence dentro de `dias`. */
async function alquiler(dias:number,n=1,empresa=E1,campo=C1){
  const x=crypto.randomUUID()
  await admin`insert into movimiento_financiero(id,empresa_id,campo_id,categoria_id,tipo,monto,fecha_devengo,fecha_vencimiento,estado,descripcion)
    values(${x},${empresa},${campo},${ALQ},'gasto',0,${enDias(dias)},${enDias(dias)},'pendiente',${`Alquiler La Porteña · 70 kg de novillo · hasta 31/12/2028 (cuota ${n}/4)`})`
  return x
}
const movs=()=>admin<{id:string;estado:string;monto:string;pago:string|null}[]>`select id,estado::text,monto::text,fecha_cobro_pago::text as pago from movimiento_financiero where empresa_id=${E1} and categoria_id=${ALQ} order by fecha_vencimiento`
const sinAlquileres=()=>admin`delete from movimiento_financiero where categoria_id=${ALQ}`
await test('Alquiler: el próximo pago se ve aunque venza en 80 días, en kilos y sin pesos calculados; el de otra cuenta, no',async()=>{
  await sinAlquileres();await alquiler(80);await alquiler(170,2);await alquiler(5,1,E2,C2)
  const d=await directo(v1,'cuándo vence el alquiler?')
  const r=await d.t.ejecutar('consultar_registros',{tipo:'vencimientos'}) as {pagos:{referencia:string;que:string;monto:string;vence:string;pesos?:string}[]}
  assert(r.pagos.filter(p=>/^Alquiler/.test(p.que)).length===1&&r.pagos[0].monto==='70 kg de novillo'&&r.pagos[0].vence===enDias(80)&&/no los calcules/.test(r.pagos[0].pesos??''),JSON.stringify(r))
})
await test('Alquiler: «pagué el alquiler, 900 mil» no anota otro gasto: cierra el de la Agenda con esos pesos y Deshacer lo vuelve a kilos',async()=>{
  await sinAlquileres();await limpiarCargas();const a=await alquiler(-3),b=await alquiler(87,2)
  const texto='pagué el alquiler de La Porteña, 900 mil'
  const d=await directo(v1,texto)
  const g=await d.t.ejecutar('proponer_registro',{tipo:'gasto',fuente:texto,campo:'La Porteña',monto:900000,categoria_gasto:'Alquiler de campo',pago:'campo'}) as {estado:string;pagos:{referencia:string}[]}
  assert(g.estado==='ya_esta_en_la_agenda'&&g.pagos.length===2,JSON.stringify(g))
  await limpiarCargas()
  const salida=await rondasDelModelo(v1,texto,[[{nombre:'consultar_registros',entrada:{tipo:'vencimientos'}}],[{nombre:'proponer_registro',entrada:{tipo:'pago_hecho',pago_agenda:'pago:1',monto:900000,fuente:texto}}]])
  const t=textoSalida(salida)
  assert(/900\.000 pagado, Alquiler La Porteña \(70 kg de novillo\)/.test(t),t)
  const ok=await pulsar(v1,botonesSalida(salida).find(x=>x.startsWith('waas|si|'))!)
  let m=await movs()
  assert(m.length===2&&m[0].id===a&&m[0].estado==='liquidado'&&Number(m[0].monto)===900000&&m[0].pago===hoyAR()&&m[1].id===b&&m[1].estado==='pendiente',JSON.stringify(m))
  assert(/Guardado/.test(textoSalida(ok))&&/Plata/.test(textoSalida(ok)),textoSalida(ok))
  await pulsar(v1,botonesSalida(ok).find(x=>x.startsWith('waas|deshacer|'))!)
  m=await movs()
  assert(m.length===2&&m[0].estado==='pendiente'&&Number(m[0].monto)===0&&m[0].pago===null,JSON.stringify(m))
})
await test('Alquiler: sin los pesos pregunta cuánto fue; con la respuesta completa el mismo pago',async()=>{
  await sinAlquileres();await limpiarCargas();await alquiler(-3)
  const s=await rondasDelModelo(v1,'ya pagué el alquiler',[[{nombre:'consultar_registros',entrada:{tipo:'vencimientos'}}],[{nombre:'proponer_registro',entrada:{tipo:'pago_hecho',pago_agenda:'pago:1',fuente:'ya pagué el alquiler'}}]])
  assert(/¿Cuánto pagaste por el alquiler/.test(textoSalida(s))&&!/undefined|null|NaN/.test(textoSalida(s)),textoSalida(s))
  const c=await rondasDelModelo(v1,'850 mil',[[{nombre:'ver_pendientes',entrada:{}}],[{nombre:'proponer_registro',entrada:{tipo:'pago_hecho',referencia_propuesta:'propuesta:1',monto:850000,fuente:'850 mil'}}]])
  await pulsar(v1,botonesSalida(c).find(x=>x.startsWith('waas|si|'))!)
  const m=await movs()
  assert(m.length===1&&m[0].estado==='liquidado'&&Number(m[0].monto)===850000,JSON.stringify(m))
})
await test('Alquiler: vencido sin pesos, «cuánto gasté» avisa que falta; quien no carga Plata no lo marca; otro pago aparte sí se anota',async()=>{
  await sinAlquileres();await limpiarCargas();await alquiler(-3)
  const d=await directo(v1,'cuánto gasté este mes?')
  const r=await d.t.ejecutar('consultar_registros',{tipo:'gastos',periodo:'mes'}) as {vencido_y_sin_pesos?:unknown[]}
  assert(r.vencido_y_sin_pesos?.length===1,JSON.stringify(r))
  const sin=await directo(v3,'pagué el alquiler')
  const x=await sin.t.ejecutar('proponer_registro',{tipo:'pago_hecho',fuente:'pagué el alquiler',pago_agenda:'pago:1',monto:5}) as {estado:string}
  assert(x.estado==='sin_permiso',JSON.stringify(x))
  const otro=await directo(v1,'es otro alquiler, 50 mil')
  const y=await otro.t.ejecutar('proponer_registro',{tipo:'gasto',fuente:'es otro alquiler, 50 mil',campo:'La Porteña',monto:50000,categoria_gasto:'Alquiler de campo',pago:'campo',pago_aparte:true}) as {estado:string}
  assert(y.estado==='propuesta',JSON.stringify(y))
  await sinAlquileres()
})
// ── Tareas por el asistente (09/12): crear, cerrar y Deshacer como cualquier carga ─────────────────────────────────
const JUAN=id(14),JUAN2=id(15)
const jueves=(()=>{const h=hoyAR(),d=new Date(h+'T12:00:00Z').getUTCDay();const n=(4-d+7)%7||7;const x=new Date(h+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)})()
const mananaISO=(()=>{const x=new Date(hoyAR()+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+1);return x.toISOString().slice(0,10)})()
for(const [u,nombre] of [[JUAN,'Juan Pérez'],[JUAN2,'Juan Gómez']])
  await admin`insert into auth.users(id,raw_user_meta_data) values(${u},${admin.json({nombre})})`
/** Juan Pérez (y, si hace falta, Juan Gómez) en la cuenta A, sólo para estas pruebas. */
async function conJuanes(dos:boolean,fn:()=>Promise<void>){
  await admin`delete from campo_tarea`
  await admin`insert into miembro_empresa(user_id,empresa_id,rol,niveles,acceso) values(${JUAN},${E1},'encargado',${admin.json({campos:'ve',hacienda:'no',plata:'no'})},'whatsapp')`
  if(dos)await admin`insert into miembro_empresa(user_id,empresa_id,rol,niveles,acceso) values(${JUAN2},${E1},'encargado',${admin.json({campos:'ve',hacienda:'no',plata:'no'})},'whatsapp')`
  try{await fn()}finally{
    await admin`delete from campo_tarea`
    await admin`delete from miembro_empresa where user_id in (${JUAN},${JUAN2})`
  }
}
/** Una tarea ya cargada por `quien` (el disparador de auditoría anota a la persona). */
async function tareaDe(quien:string,t:{descripcion:string;responsable:string;potrero?:string;estado?:string;completada?:string}){
  return await admin.begin(async tx=>{
    await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:quien,role:'authenticated'})},true)`
    const [r]=await tx<{id:string}[]>`insert into campo_tarea(empresa_id,campo_id,potrero_id,descripcion,responsable_id,vence,created_by,estado,completada_at,version)
      values(${E1},${C1},${t.potrero??null},${t.descripcion},${t.responsable},${hoyAR()}::date,${quien},${t.estado??'pendiente'},${t.completada??null}::timestamptz,${t.estado==='completa'?2:1}) returning id`
    return r
  }) as {id:string}
}
/** El modelo hace estas rondas de herramientas, una por vuelta, y cierra. */
async function rondasDelModelo(v:db.Vinculo,texto:string,rondas:{nombre:string;entrada:Record<string,unknown>}[][],cierre='Dale.'){
  let ronda=0
  responderModelo=()=>{const r=rondas[ronda++];return r?pedirHerramientas(...r):finalizar(cierre)}
  return enviarTexto(v,texto)
}
await test('Tareas: «recordale a Juan … el jueves» arma la tarjeta, Guardar la crea como la persona y Deshacer la anula sin borrarla',async()=>{
  await limpiarCargas()
  await conJuanes(false,async()=>{
    const texto='recordale a Juan que el jueves vacune la recría del 9B'
    const {salida}=await cargarPorModelo(v1,texto,[{tipo:'tarea',responsable:'Juan',vencimiento:'el jueves',potrero:'9B',descripcion:'Vacunar la recría'}])
    const t=textoSalida(salida)
    assert(t.includes(`Tarea · Vacunar la recría · para Juan · vence `)&&t.includes(`${jueves.slice(8,10)}/${jueves.slice(5,7)}`)&&t.includes('9B de La Porteña'),t)
    const g=await pulsar(v1,botonesSalida(salida).find(b=>b.startsWith('waas|si|'))!)
    const [tarea]=await admin`select * from campo_tarea where empresa_id=${E1}`
    assert(tarea&&tarea.responsable_id===JUAN&&tarea.created_by===U1&&tarea.estado==='pendiente'&&tarea.potrero_id===P9&&tarea.campo_id===C1,JSON.stringify(tarea))
    assert(tarea.vence.toISOString().slice(0,10)===jueves,'Vence '+tarea.vence)
    const tg=textoSalida(g)
    assert(/Guardado/.test(tg)&&/no le aviso a Juan/.test(tg)&&!/Lo ves en la app/.test(tg),tg)
    const d=await pulsar(v1,botonesSalida(g).find(b=>b.startsWith('waas|deshacer|'))!)
    assert(/Deshice/.test(textoSalida(d)),textoSalida(d))
    const [x]=await admin`select estado,version from campo_tarea where id=${tarea.id}`
    assert(x.estado==='anulada'&&x.version===2,JSON.stringify(x))
    assert((await admin`select 1 from wa_piloto_evento where objeto_id=${tarea.id}`).length===2,'Sin la historia de la tarea')
  })
})
await test('Tareas: «mañana tengo que…» es para quien escribe, en el único campo; un vencimiento pasado no se acepta',async()=>{
  await limpiarCargas()
  await conJuanes(false,async()=>{
    const {salida}=await cargarPorModelo(v1,'mañana tengo que arreglar la tranquera',[{tipo:'tarea',responsable:'yo',vencimiento:'mañana',descripcion:'Arreglar la tranquera'}])
    const t=textoSalida(salida)
    assert(/Tarea · Arreglar la tranquera · para vos · vence /.test(t)&&t.includes('La Porteña'),t)
    const g=await pulsar(v1,botonesSalida(salida).find(b=>b.startsWith('waas|si|'))!)
    const [tarea]=await admin`select responsable_id,vence::text,potrero_id from campo_tarea where empresa_id=${E1}`
    assert(tarea&&tarea.responsable_id===U1&&tarea.vence===mananaISO&&tarea.potrero_id===null,JSON.stringify(tarea))
    assert(!/no le aviso/.test(textoSalida(g)),textoSalida(g))
    const d=await directo(v1,'el 01/01/2020 revisar el molino')
    const r=await d.t.ejecutar('proponer_registro',{tipo:'tarea',fuente:'revisar el molino',responsable:'yo',vencimiento:'2020-01-01',descripcion:'Revisar el molino'}) as {estado:string}
    assert(r.estado==='vencimiento_invalido',JSON.stringify(r))
  })
})
await test('Tareas: con dos Juan y sin fecha pregunta para quién y para cuándo con opciones, sin elegir solo',async()=>{
  await limpiarCargas()
  await conJuanes(true,async()=>{
    const {salida}=await cargarPorModelo(v1,'que Juan revise el eléctrico del 8B',[{tipo:'tarea',responsable:'Juan',potrero:'8B',descripcion:'Revisar el eléctrico'}])
    assert(/Para quién es/.test(textoSalida(salida)),textoSalida(salida))
    const opciones=botonesSalida(salida)
    assert(opciones.length===2&&opciones.some(b=>b.endsWith('|'+JUAN))&&opciones.some(b=>b.endsWith('|'+JUAN2)),JSON.stringify(opciones))
    const cuando=await pulsar(v1,opciones.find(b=>b.endsWith('|'+JUAN2))!)
    assert(/Para cuándo es/.test(textoSalida(cuando)),textoSalida(cuando))
    const hoy=botonesSalida(cuando).find(b=>b.endsWith('|fecha|'+hoyAR()))
    assert(hoy,'Sin «Hoy»: '+JSON.stringify(botonesSalida(cuando)))
    const lista=await pulsar(v1,hoy!)
    assert(/para Juan Gómez · vence /.test(textoSalida(lista)),textoSalida(lista))
    await pulsar(v1,botonesSalida(lista).find(b=>b.startsWith('waas|si|'))!)
    const [tarea]=await admin`select responsable_id,vence::text,potrero_id from campo_tarea where empresa_id=${E1}`
    assert(tarea&&tarea.responsable_id===JUAN2&&tarea.vence===hoyAR()&&tarea.potrero_id===P8,JSON.stringify(tarea))
  })
})
await test('Tareas: «ya lo hice» busca las tareas abiertas, propone cerrarla y Deshacer la vuelve a abrir',async()=>{
  await limpiarCargas()
  await conJuanes(false,async()=>{
    const t=await tareaDe(U1,{descripcion:'Vacunar la recría',responsable:U1,potrero:P9})
    await tareaDe(JUAN,{descripcion:'Tarea de otro',responsable:JUAN})
    const texto='ya vacuné la recría del 9B'
    const salida=await rondasDelModelo(v1,texto,[[{nombre:'consultar_registros',entrada:{tipo:'tareas'}}],[{nombre:'proponer_registro',entrada:{tipo:'tarea_hecha',tarea:'tarea:1',fuente:texto}}]])
    const llamadas=peticiones.at(-1)!
    assert(!JSON.stringify(llamadas).includes('Tarea de otro'),'Mostró una tarea ajena')
    assert(/Tarea hecha · Vacunar la recría/.test(textoSalida(salida)),textoSalida(salida))
    const g=await pulsar(v1,botonesSalida(salida).find(b=>b.startsWith('waas|si|'))!)
    const [x]=await admin`select estado,completada_at,version from campo_tarea where id=${t.id}`
    assert(x.estado==='completa'&&x.completada_at&&x.version===2,JSON.stringify(x))
    await pulsar(v1,botonesSalida(g).find(b=>b.startsWith('waas|deshacer|'))!)
    const [y]=await admin`select estado,completada_at,version from campo_tarea where id=${t.id}`
    assert(y.estado==='pendiente'&&y.completada_at===null&&y.version===3,JSON.stringify(y))
  })
})
await test('Tareas: el botón «Ya está hecha» la cierra como la persona, con Deshacer; otra cuenta o un segundo toque no cierran nada',async()=>{
  await limpiarCargas()
  await conJuanes(false,async()=>{
    const t=await tareaDe(JUAN,{descripcion:'Revisar el eléctrico',responsable:U1})
    const ajena=await pulsar(v2,'watarea|hecha|'+t.id)
    assert(/no la encuentro/.test(textoSalida(ajena)),textoSalida(ajena))
    assert((await admin`select estado from campo_tarea where id=${t.id}`)[0].estado==='pendiente','Otra cuenta la cerró')
    const a=await pulsar(v1,'watarea|hecha|'+t.id)
    assert(/Guardado/.test(textoSalida(a))&&/Tarea hecha · Revisar el eléctrico/.test(textoSalida(a)),textoSalida(a))
    const [x]=await admin`select estado from campo_tarea where id=${t.id}`
    assert(x.estado==='completa',JSON.stringify(x))
    const [ev]=await admin`select actor_id from wa_piloto_evento where objeto_id=${t.id} and tipo='tarea_estado'`
    assert(ev?.actor_id===U1,'No quedó a nombre de la persona: '+JSON.stringify(ev))
    const otra=await pulsar(v1,'watarea|hecha|'+t.id)
    assert(/ya está cerrada/.test(textoSalida(otra)),textoSalida(otra))
    await pulsar(v1,botonesSalida(a).find(b=>b.startsWith('waas|deshacer|'))!)
    assert((await admin`select estado from campo_tarea where id=${t.id}`)[0].estado==='pendiente','No se reabrió')
  })
})
// ── Lo que costó una tarea (Lau, 28/12) ──
const costosDe=()=>admin`select id,monto::float8 as monto,estado::text as estado,contraparte,medio_pago::text as medio,fecha_devengo::text as fecha,descripcion,campo_id,potrero_id from movimiento_financiero
  where empresa_id=${E1} and descripcion like 'Fumigar%' and estado::text<>'anulado' order by created_at`
const conTarea=async(fn:(t:{id:string},salida:Record<string,unknown>[])=>Promise<void>,descripcion='Fumigar el lote')=>{
  await admin`insert into categoria_movimiento(id,empresa_id,nombre) select gen_random_uuid(),null,'Maquinaria / labores' where not exists(select 1 from categoria_movimiento where nombre='Maquinaria / labores')`
  await limpiarCargas()
  await conJuanes(false,async()=>{
    await admin`delete from movimiento_financiero where empresa_id=${E1} and descripcion like 'Fumigar%'`
    const t=await tareaDe(U1,{descripcion,responsable:U1,potrero:P9})
    await fn(t,await pulsar(v1,'watarea|hecha|'+t.id))
  })
}
const estadoTarea=async(id:string)=>(await admin`select estado from campo_tarea where id=${id}`)[0].estado
const gastoDe=(entrada:Record<string,unknown>)=>[[{nombre:'proponer_registro',entrada:{tipo:'gasto',de_tarea:true,...entrada}}]]
const mostrarCharla=(quien:string,s:Record<string,unknown>[])=>{if(Deno.env.get('WA_QA_CHARLA'))console.log(`\n── ${quien}\n${textoSalida(s)}\n   ${JSON.stringify(s.flatMap(x=>{const i=x.interactive as {action?:{button?:string;buttons?:{reply:{title:string}}[]}}|undefined;return i?.action?.buttons?.map(b=>b.reply.title)??(i?.action?.button?[i.action.button]:[])}))}`)}

await test('Costo de la tarea: la tarea queda hecha antes de preguntar; «Sí» y todo junto se guarda solo, y Deshacer vuelve las dos cosas',async()=>{
  await conTarea(async(t,a)=>{
    mostrarCharla('Ya está hecha',a)
    assert(/¿Me pasás cuánto salió, quién la hizo, cómo se pagó y cuándo\?$/.test(textoSalida(a)),textoSalida(a))
    assert(await estadoTarea(t.id)==='completa','La tarea se perdería si no contesta')
    const si=await pulsar(v1,botonesSalida(a).find(b=>b.startsWith('watarea|costo|'))!)
    mostrarCharla('Sí',si); assert(/mandámelo todo junto/.test(textoSalida(si)),textoSalida(si))
    const texto='45 mil, la hizo Juan ayer, por transferencia'
    const g=await rondasDelModelo(v1,texto,gastoDe({fuente:texto,monto:45000,contraparte:'Juan',medio_pago:'transferencia',fecha:'ayer'}))
    mostrarCharla(texto,g)
    assert(JSON.stringify(peticiones.at(-1)).includes('tarea_recien_hecha'),'El modelo no supo de qué tarea se hablaba')
    const [m,...mas]=await costosDe()
    assert(!mas.length&&m.monto===45000&&m.estado==='liquidado'&&m.contraparte==='Juan'&&m.medio==='transferencia'&&m.fecha===sumarDias(hoyAR(),-1)&&m.potrero_id===P9,JSON.stringify([m,...mas]))
    assert(/Guardado/.test(textoSalida(g))&&/45\.000 pagado por transferencia, Fumigar el lote \(Juan\)/.test(textoSalida(g))&&!botonesSalida(g).some(b=>b.startsWith('waas|si|')),textoSalida(g))
    const d=await pulsar(v1,botonesSalida(g).find(b=>b.startsWith('waas|todas|deshacer|'))!)
    mostrarCharla('Deshacer',d)
    assert(!(await costosDe()).length&&await estadoTarea(t.id)==='pendiente',textoSalida(d))
  })
})
await test('Costo de la tarea: «No» la anota sin precio y pendiente, sin preguntar más; no se repite; sacar el gasto deja la tarea hecha',async()=>{
  await conTarea(async(t,a)=>{
    const g=await pulsar(v1,botonesSalida(a).find(b=>b.startsWith('watarea|sinprecio|'))!); mostrarCharla('No',g)
    const [m]=await costosDe()
    assert(m?.monto===0&&m.estado==='pendiente'&&m.fecha===hoyAR()&&/Sin precio, Fumigar el lote/.test(textoSalida(g))&&/pendiente en la app, en \*Agenda\*/.test(textoSalida(g)),textoSalida(g)+JSON.stringify(m))
    const otra=await pulsar(v1,'watarea|sinprecio|'+t.id)
    assert(/Ya está anotado/.test(textoSalida(otra))&&(await costosDe()).length===1,textoSalida(otra))
    const x=await pulsar(v1,botonesSalida(g)[0]); mostrarCharla('Sacar el gasto',x)
    assert(!(await costosDe()).length&&await estadoTarea(t.id)==='completa',textoSalida(x))
  })
})
await test('Costo de la tarea: «no» escrito vale como el botón y «no costó nada» no anota gasto, sin el modelo',async()=>{
  const antes=peticiones.length
  await conTarea(async()=>{const r=await enviarTexto(v1,'no'); assert(/Sin precio/.test(textoSalida(r))&&(await costosDe()).length===1,textoSalida(r))})
  await conTarea(async(t)=>{const r=await enviarTexto(v1,'no costó nada'); mostrarCharla('no costó nada',r); assert(/no anoto ningún gasto/.test(textoSalida(r))&&!(await costosDe()).length&&await estadoTarea(t.id)==='completa',textoSalida(r))})
  assert(peticiones.length===antes)
})
await test('Costo de la tarea, a medias: una sola pregunta con todo lo que falta; «Sí» la guarda así',async()=>{
  await conTarea(async()=>{
    const a=await rondasDelModelo(v1,'salió 45 mil',gastoDe({fuente:'salió 45 mil',monto:45000}))
    mostrarCharla('salió 45 mil',a)
    assert(/¿La guardo para pagar, con fecha de hoy y sin el nombre de quien la hizo\?/.test(textoSalida(a))&&botonesSalida(a).length===2&&!(await costosDe()).length,textoSalida(a))
    const g=await pulsar(v1,botonesSalida(a).find(b=>b.endsWith('|igual|si'))!); mostrarCharla('Sí, guardala',g)
    const [m]=await costosDe(); assert(m?.monto===45000&&m.estado==='pendiente'&&m.fecha===hoyAR()&&/Guardado/.test(textoSalida(g)),textoSalida(g))
  })
  await conTarea(async()=>{
    const a=await rondasDelModelo(v1,'ya le pagué a Juan',gastoDe({fuente:'ya le pagué a Juan',contraparte:'Juan',pago:'campo'})); mostrarCharla('ya le pagué a Juan',a)
    assert(/con fecha de hoy y sin precio\?/.test(textoSalida(a)),textoSalida(a))
    const antes=peticiones.length,g=await enviarTexto(v1,'sí'),[m]=await costosDe()
    assert(m?.monto===0&&m.estado==='pendiente'&&m.contraparte==='Juan'&&peticiones.length===antes,textoSalida(g))
  })
})
await test('Costo de la tarea, a medias: «No» pide lo que falta y lo suma a lo que ya dijo, aunque el modelo no traiga la referencia',async()=>{
  await conTarea(async()=>{
    const a=await rondasDelModelo(v1,'la hizo Juan ayer',gastoDe({fuente:'la hizo Juan ayer',contraparte:'Juan',fecha:'ayer'})); mostrarCharla('la hizo Juan ayer',a)
    assert(/¿La guardo sin precio\?/.test(textoSalida(a)),textoSalida(a))
    const n=await pulsar(v1,botonesSalida(a).find(b=>b.endsWith('|igual|no'))!); mostrarCharla('No, la completo',n)
    assert(/pasame lo que falta: cuánto salió\./.test(textoSalida(n)),textoSalida(n))
    const x=await enviarTexto(v1,'no sé'); assert(/¿La guardo sin precio/.test(textoSalida(x)),textoSalida(x))
    const g=await rondasDelModelo(v1,'80 mil, ya está pago',gastoDe({fuente:'80 mil, ya está pago',monto:80000,pago:'campo'})); mostrarCharla('80 mil, ya está pago',g)
    const [m,...mas]=await costosDe(); assert(!mas.length&&m?.monto===80000&&m.estado==='liquidado'&&m.contraparte==='Juan'&&m.fecha===sumarDias(hoyAR(),-1),textoSalida(g)+JSON.stringify(m))
    assert(!(await store.propuestas(v1)).some(p=>p.estado==='incompleta'),'Quedó una carga a medias')
  })
})
await test('Costo de la tarea: «350» se confirma antes de guardar',async()=>{
  await conTarea(async()=>{
    const a=await rondasDelModelo(v1,'350 a Juan, pagado',gastoDe({fuente:'350 a Juan, pagado',monto:350,contraparte:'Juan',pago:'campo',fecha:'hoy'}))
    mostrarCharla('350 a Juan, pagado',a)
    assert(/¿Cuánto salió\?/.test(textoSalida(a))&&!(await costosDe()).length,textoSalida(a))
    const g=await pulsar(v1,botonesSalida(a).find(b=>b.endsWith('|monto|350000'))!)
    const [m]=await costosDe(); assert(m?.monto===350000&&/Guardado/.test(textoSalida(g)),textoSalida(g))
  })
})
await test('Costo de la tarea: corregirlo cambia el gasto, no suma otro, y conserva lo que no se repitió',async()=>{
  await conTarea(async(t)=>{
    await rondasDelModelo(v1,'45 mil a Juan, pagado',gastoDe({fuente:'45 mil a Juan, pagado',monto:45000,contraparte:'Juan',pago:'campo',fecha:'hoy'}))
    const a=await rondasDelModelo(v1,'perdón, eran 50 mil',gastoDe({fuente:'perdón, eran 50 mil',monto:50000}))
    mostrarCharla('perdón, eran 50 mil',a)
    assert(/Reemplaza/.test(textoSalida(a)),textoSalida(a))
    const g=await pulsar(v1,botonesSalida(a).find(b=>b.startsWith('waas|si|'))!)
    const [m,...mas]=await costosDe(); assert(!mas.length&&m?.monto===50000&&m.contraparte==='Juan'&&m.estado==='liquidado',JSON.stringify([m,...mas]))
    await pulsar(v1,botonesSalida(g).find(b=>b.includes('deshacer'))!)
    assert(!(await costosDe()).length&&await estadoTarea(t.id)==='pendiente','Quedó algo del costo')
  })
})
await test('Costo de la tarea: si habla de otra cosa no se mezcla, y el Deshacer de antes también saca el gasto',async()=>{
  await conTarea(async(t,a)=>{
    const x=await rondasDelModelo(v1,'pagué 20 mil de gasoil para La Porteña',[[{nombre:'proponer_registro',entrada:{tipo:'gasto',fuente:'pagué 20 mil de gasoil',descripcion:'Gasoil',monto:20000,pago:'campo',categoria_gasto:'Sanidad',campo:'La Porteña'}}]])
    assert(/Guardar|Gasoil|20\.000/.test(textoSalida(x))&&botonesSalida(x).some(b=>b.startsWith('waas|si|'))&&!(await costosDe()).length,textoSalida(x))
    await limpiarCargas()
    // Después de otra charla, un «sí» suelto ya no es la respuesta del costo.
    responderModelo=()=>finalizar('Dale.')
    await enviarTexto(v1,'sí'); assert(!(await costosDe()).length,'Ató un «sí» de otra charla')
    await pulsar(v1,'watarea|sinprecio|'+t.id); assert((await costosDe()).length===1)
    await pulsar(v1,botonesSalida(a).find(b=>b.startsWith('waas|deshacer|'))!)
    assert(!(await costosDe()).length&&await estadoTarea(t.id)==='pendiente','El Deshacer viejo dejó el gasto')
    const tarde=await pulsar(v1,'watarea|sinprecio|'+t.id)
    assert(/no figura como hecha/.test(textoSalida(tarde))&&!(await costosDe()).length,textoSalida(tarde))
  })
})
await test('Costo de la tarea: por audio también; una tarea de pagar ofrece marcar el pago; otra cuenta no llega',async()=>{
  await conTarea(async(t)=>{
    transcripcion='Me salió ochenta mil, la hizo Pedro y la pagué en efectivo'
    let r=0
    responderModelo=()=>++r===1?pedirHerramientas({nombre:'proponer_registro',entrada:{tipo:'gasto',de_tarea:true,fuente:transcripcion,monto:80000,contraparte:'Pedro',pago:'campo',medio_pago:'efectivo',fecha:'hoy'}}):finalizar('Dale.')
    const g=await firmado(v1,{type:'audio',audio:{id:'qa-audio'}})
    const [m]=await costosDe(); assert(m?.monto===80000&&m.medio==='efectivo'&&/Guardado/.test(textoSalida(g)),textoSalida(g))
    const ajena=await pulsar(v2,'watarea|sinprecio|'+t.id)
    assert(/no figura/.test(textoSalida(ajena))&&(await costosDe()).length===1,textoSalida(ajena))
  })
  await conTarea(async(_t,a)=>{
    assert(!/cuánto salió/.test(textoSalida(a))&&/Marcamos también el pago/.test(textoSalida(a))&&botonesSalida(a).some(b=>b.startsWith('wac|pague|')),textoSalida(a))
  },'Pagar el gasoil')
})
await test('Costo de la tarea: a quien no carga plata no se le pregunta',async()=>{
  await limpiarCargas()
  await conJuanes(false,async()=>{
    const t=await tareaDe(U3,{descripcion:'Fumigar el lote',responsable:U3})
    const a=await pulsar(v3,'watarea|hecha|'+t.id)
    assert(!/cuánto salió/.test(textoSalida(a)),textoSalida(a))
    const b=await pulsar(v3,'watarea|sinprecio|'+t.id)
    assert(!(await admin`select 1 from movimiento_financiero where descripcion like 'Fumigar%' and created_by=${U3}`).length,textoSalida(b))
  })
})
await test('Tareas: quien sólo avisa no crea tareas; sólo quien la creó la anula, y una anulada o vieja no cambia',async()=>{
  await limpiarCargas()
  await conJuanes(false,async()=>{
    const d=await directo(v3,'recordale a Juan revisar el molino mañana')
    const r=await d.t.ejecutar('proponer_registro',{tipo:'tarea',fuente:'revisar el molino',responsable:'Juan',vencimiento:'mañana',descripcion:'Revisar el molino'}) as {estado:string}
    assert(r.estado==='sin_permiso',JSON.stringify(r))
    const t=await tareaDe(U1,{descripcion:'Revisar el molino',responsable:JUAN})
    // La responsable no la anula (no la creó); quien la creó, sí; una anulada no se completa.
    await denegado(()=>db.comoUsuario(JUAN,tx=>tx`update campo_tarea set estado='anulada',version=version+1 where id=${t.id}`))
    await db.comoUsuario(v1,tx=>tx`update campo_tarea set estado='anulada',version=version+1 where id=${t.id}`)
    await denegado(()=>db.comoUsuario(JUAN,tx=>tx`update campo_tarea set estado='completa',completada_at=now(),version=version+1 where id=${t.id}`))
    // Completada hace más de 24 h: el Deshacer ya no la reabre.
    const vieja=await tareaDe(U1,{descripcion:'Vieja',responsable:U1,estado:'completa',completada:new Date(Date.now()-2*86_400_000).toISOString()})
    await denegado(()=>db.comoUsuario(v1,tx=>tx`update campo_tarea set estado='pendiente',completada_at=null,version=version+1 where id=${vieja.id}`))
  })
})
await test('Avisos diarios: «Ya está» marca el pago como la persona con Deshacer; «Recordámelo mañana» corre la tarea un día',async()=>{
  await limpiarCargas()
  const hoy=hoyAR(),manana=new Date(Date.parse(hoy+'T12:00:00Z')+86_400_000).toISOString().slice(0,10)
  const [m]=await admin<{id:string}[]>`insert into movimiento_financiero(id,empresa_id,campo_id,categoria_id,tipo,monto,fecha_devengo,estado,fecha_vencimiento,contraparte,created_by)
    values(gen_random_uuid(),${E1},${C1},${CAT},'gasto',50000,${hoy},'pendiente',${manana},'Veterinaria',${U1}) returning id`
  // Otra cuenta no lo encuentra (los permisos por nivel de Plata se prueban en tests/wa/avisos, con las políticas de producción).
  assert(/No lo encuentro/.test(textoSalida(await pulsar(v2,'wavence|ya|'+m.id))))
  const a=await pulsar(v1,'wavence|ya|'+m.id)
  assert(/Listo, lo marqué como pagado/.test(textoSalida(a)),textoSalida(a))
  const [x]=await admin`select estado,fecha_cobro_pago::text as f from movimiento_financiero where id=${m.id}`
  assert(x.estado==='liquidado'&&x.f===hoy,JSON.stringify(x))
  // El mismo toque reenviado por Meta (mismo wamid) no contesta dos veces; otro toque dice que ya estaba.
  assert(/Ya estaba marcado/.test(textoSalida(await pulsar(v1,'wavence|ya|'+m.id))))
  const d=await pulsar(v1,botonesSalida(a).find(b=>b.startsWith('wavence|deshacer|'))!)
  assert(/volví a pendiente/.test(textoSalida(d)),textoSalida(d))
  assert((await admin`select estado from movimiento_financiero where id=${m.id}`)[0].estado==='pendiente')
  // El botón de la plantilla llega como `button.payload`.
  const t=await firmado(v1,{type:'button',button:{payload:'wavence|ver|'+m.id,text:'Ver detalle'}})
  assert(/Detalle del pago/.test(textoSalida(t))&&/Sanidad/.test(textoSalida(t)),textoSalida(t))
  await conJuanes(false,async()=>{
    const tarea=await tareaDe(U1,{descripcion:'Revisar el eléctrico',responsable:U1})
    const p=await pulsar(v1,'watarea|manana|'+tarea.id)
    assert(/para mañana/.test(textoSalida(p)),textoSalida(p))
    const [y]=await admin`select vence::text as v,estado from campo_tarea where id=${tarea.id}`
    assert(y.v===manana&&y.estado==='pendiente',JSON.stringify(y))
    assert(/Ya la había pasado/.test(textoSalida(await pulsar(v1,'watarea|manana|'+tarea.id))))
  })
})
// 30/12: con un campo recién creado, todavía sin potreros, el bot no contestaba nada y el mensaje quedaba en revisión.
await test('Un campo sin potreros no deja al productor sin respuesta',async()=>{
  const vacio=id(29)
  await admin`insert into campo(id,empresa_id,nombre) values(${vacio},${E1},'El Descanso')`
  try{
    const ctx=await db.contexto(v1,hoyAR())
    assert(ctx.campos.find(c=>c.id===vacio)?.potreros.length===0,JSON.stringify(ctx.campos))
    assert(ctx.campos.find(c=>c.id===C1)?.potreros.map(p=>p.nombre).join()==='8B,9B',JSON.stringify(ctx.campos))
    const r=textoSalida(await enviarTexto(v1,'cuántas vacas tengo?'))
    assert(/\b3\b/.test(r),'Respuesta: '+r)
  }finally{await admin`delete from campo where id=${vacio}`}
})
// ── Ronda 9 (22/12): consultas del servidor y sus botones ────────────────────────────────────────────────────────
await pruebasRonda9({admin,test,assert,enviarTexto,firmado,textoSalida,botonesSalida,peticiones,hoy:hoyAR(),dias:enDias,
  audio:t=>{transcripcion=t;mediaEntrante.set('qa-audio-r9',{bytes:new Uint8Array([1,2,3]),mime:'audio/ogg'})},modelo:t=>{responderModelo=()=>finalizar(t)}})
type MedicionTurno={productor:string;ms:number;rondas:number;entrada:number;salida:number;cacheLeida:number;cacheEscrita:number;rehechas:number;largo:number;markdown:boolean;herramientas:string[];estado:string}
const mediciones:{caso:string;repeticion:number;ms:number;ok:boolean;objetivo:boolean;error?:string;turnos:MedicionTurno[];conversacion:unknown[];llamadas:unknown[]}[]=[]
// Métricas por turno (TASK-077): lo que se compara entre corridas.
const medirTurnos=async():Promise<MedicionTurno[]>=>{
  const filas=await admin<{texto:string;estado:string;ms:number;pasos:{uso?:{entrada?:number;salida?:number;cacheLeida?:number;cacheEscrita?:number};cierre?:unknown;llamadas?:{herramienta:string}[]}[];respuesta:{mensaje?:{texto?:string}}|null}[]>`
    select texto,estado,(extract(epoch from updated_at-created_at)*1000)::int as ms,pasos,respuesta from interno.wa_asistente_turno where vinculo_id=${vReal.id} order by created_at`
  return filas.map(t=>{const texto=t.respuesta?.mensaje?.texto??'';return {productor:t.texto,estado:t.estado,ms:t.ms,rondas:t.pasos.length,
    entrada:t.pasos.reduce((a,p)=>a+(p.uso?.entrada??0),0),salida:t.pasos.reduce((a,p)=>a+(p.uso?.salida??0),0),
    cacheLeida:t.pasos.reduce((a,p)=>a+(p.uso?.cacheLeida??0),0),cacheEscrita:t.pasos.reduce((a,p)=>a+(p.uso?.cacheEscrita??0),0),
    rehechas:t.pasos.filter(p=>p.cierre).length,largo:texto.length,markdown:/\*\*[^*]+\*\*|^#+ /m.test(texto),
    herramientas:t.pasos.flatMap(p=>(p.llamadas??[]).map(l=>l.herramienta))}})
}
async function prepararModelo(){
  await admin`delete from evento where empresa_id=${E1}`
  // Las altas con caravana de las pruebas simuladas dejan caravanas puestas: se sacan antes que sus animales.
  await admin`delete from caravana where empresa_id=${E1} and animal_id<>all(${[A48,A49,A048]}::uuid[])`
  await admin`delete from animal where empresa_id=${E1} and id<>all(${[A48,A49,A048]}::uuid[])`
  await admin`update animal set estado='activo',potrero_id=case when id=${A048} then ${P8}::uuid else ${P9}::uuid end where empresa_id=${E1}`
  await admin`delete from lluvia where empresa_id=${E1}`
  await admin`delete from movimiento_financiero where empresa_id=${E1}`
  await admin`delete from observacion_potrero where empresa_id=${E1}`
  await admin`delete from recorrida where empresa_id=${E1}`
}
const llamadasDe=async()=>{
  const turnos=await admin<{pasos:{llamadas:unknown[]}[]}[]>`select pasos from interno.wa_asistente_turno where vinculo_id=${vReal.id} and actor_id=${vReal.user_id} and empresa_id=${vReal.empresa_id} order by created_at`
  return turnos.flatMap(t=>t.pasos.flatMap(p=>p.llamadas)) as {herramienta:string;entrada:Record<string,unknown>;resultado:Record<string,unknown>}[]
}
async function casoReal(nombre:string,repeticion:number,fn:()=>Promise<void>,opciones:{objetivo?:boolean}={}){
  const filtro=Deno.env.get('WA_QA_CASO')??''
  if(filtro&&!new RegExp(filtro,'i').test(nombre))return
  // Un caso «objetivo» describe lo que todavía queremos lograr: se mide y se informa, pero no frena la corrida.
  const correr=async()=>{
    await prepararModelo();const inicio=performance.now();realActivo=true
    let ok=false,error:string|undefined
    try{
      await fn()
      const filas=await admin<{estado:string}[]>`select estado from interno.wa_asistente_turno where vinculo_id=${vReal.id} order by created_at`
      // Sin turnos es una respuesta del servidor (sin modelo); con turnos, todos tienen que haber respondido.
      assert(filas.every(t=>t.estado==='respondido'),'El recorrido terminó en fallback o con error')
      ok=true
    }catch(e){
      error=String(e)
      const filas=await admin`select estado,texto,respuesta,pasos from interno.wa_asistente_turno where vinculo_id=${vReal.id} order by created_at`
      fallidas.push({caso:nombre,repeticion,objetivo:!!opciones.objetivo,turnos:filas.map(t=>({estado:t.estado,respuesta:t.respuesta,pasos:t.pasos})),modelo:respuestasDiagnostico.slice(-2)})
      console.error('DIAGNOSTICO',JSON.stringify({caso:nombre,repeticion,objetivo:!!opciones.objetivo,error}))
      if(!opciones.objetivo)throw e
    }finally{
      realActivo=false
      const filas=await admin<{texto:string;respuesta:{mensaje?:{texto?:string}}|null}[]>`select texto,respuesta from interno.wa_asistente_turno where vinculo_id=${vReal.id} order by created_at`
      const llamadas=await llamadasDe()
      mediciones.push({caso:nombre,repeticion,ms:Math.round(performance.now()-inicio),ok,objetivo:!!opciones.objetivo,error,turnos:await medirTurnos(),
        conversacion:filas.map(t=>({productor:t.texto,troppero:t.respuesta?.mensaje?.texto})),
        llamadas:llamadas.map(l=>({herramienta:l.herramienta,estado:l.resultado.estado}))})
    }
    if(opciones.objetivo)console.log(ok?'OBJETIVO CUMPLIDO':'OBJETIVO PENDIENTE',nombre)
  }
  if(opciones.objetivo){await limpiarChat();await correr()}
  else await test(`Claude conectado ${repeticion}: ${nombre}`,correr)
}
if(modeloReal){
  for(let repeticion=1;repeticion<=Number(Deno.env.get('WA_QA_REPETICIONES')??1);repeticion++){
    await casoReal('Consulta general del campo: breve, con datos consultados y sin anunciar guardado',repeticion,async()=>{
      const recorrida=crypto.randomUUID()
      await admin`insert into lluvia(id,empresa_id,campo_id,fecha,mm,fuente,canal) values(${crypto.randomUUID()},${E1},${C1},${hoyAR()},15,'manual','app')`
      await admin`insert into recorrida(id,empresa_id,campo_id,fecha,canal) values(${recorrida},${E1},${C1},${hoyAR()},'app')`
      await admin`insert into observacion_potrero(id,empresa_id,recorrida_id,potrero_id,novedad,canal) values(${crypto.randomUUID()},${E1},${recorrida},${P9},'Bebedero roto en el 9B','app')`
      const a=await enviarTexto(v1,'Cómo está el campo ?'),t=textoSalida(a)
      assert((await llamadasDe()).some(l=>l.herramienta==='consultar_registros'&&l.resultado.estado==='consultado'),'No consultó registros')
      assert(/15/.test(t)&&/bebedero/i.test(t),t)
      assert(t.length<=650&&!/mensaje quedó recibido|no pude terminar|guardé|me quedó por aclarar/i.test(t),t)
      assert(!(await store.propuestas(v1)).length,'Una consulta generó una carga')
    })
    await casoReal('Factura breve: no pide identidad fiscal por nombre distinto ni retoma otra tarea',repeticion,async()=>{
      await enviarTexto(v1,'La caravana 48 murió en el 9B de La Porteña')
      const a=await firmado(v1,{type:'document',document:{id:'qa-factura-simple',filename:'Factura nueva.pdf',mime_type:'application/pdf',caption:'Esta es la factura del veterinario de La Porteña. Queda para pagar dentro de 30 días.'}}),t=textoSalida(a)
      assert(/35[., ]?000|35 mil/.test(t)&&t.length<=650,t)
      assert(!/caravana|vaca|muerte|a tu nombre|gasto ajeno|otra persona/i.test(t),t)
      assert((await store.propuestas(v1)).some(p=>p.datos.tipo==='gasto'&&p.datos.monto===35000&&p.datos.pago==='a_pagar'))
    })
    await casoReal('Pausas, pedido de foto sin nombre y respuesta con el potrero',repeticion,async()=>{
      transcripcion='Hola, ¿cómo estás? ¿Todo bien? Prefiero... necesito que... necesito que... Mándame la foto del potrero.'
      const a=await firmado(v1,{type:'audio',audio:{id:'qa-audio'}})
      assert(!a.some(x=>x.type==='image')&&preguntaLugar(textoSalida(a),['8B','9B']),textoSalida(a))
      assert(!/qué querés que haga|mandame.*separad/i.test(textoSalida(a)),textoSalida(a))
      const b=await enviarTexto(v1,'El 9B de La Porteña')
      assert(b.some(x=>x.type==='image'),JSON.stringify(b))
    })
    await casoReal('Caravana ya indicada, muerte y mapa del mismo audio de seguimiento',repeticion,async()=>{
      transcripcion='Che, la caravana con la vaca con la caravana 48 está muerta. Se encontró en el potrero, en el campo La Porteña.'
      const a=await firmado(v1,{type:'audio',audio:{id:'qa-audio'}})
      const primera=await llamadasDe()
      assert(primera.some(l=>l.herramienta==='buscar_animal'&&l.entrada.identificador==='48'&&l.resultado.estado==='encontrado'),'No buscó la caravana antes de preguntar')
      assert(!preguntaIdentificador(textoSalida(a))&&!/en qué potrero.*en qué potrero/i.test(textoSalida(a)),textoSalida(a))
      transcripcion='Fíjate qué número la caravana, ya te lo dije. Ahí está el número de la caravana. Además, mostrame el campo La Porteña.'
      const b=await firmado(v1,{type:'audio',audio:{id:'qa-audio'}})
      assert(b.some(x=>x.type==='image'),JSON.stringify(b))
      assert(!preguntaIdentificador(textoSalida(b))&&!/me quedó por aclarar/i.test(textoSalida(b)),textoSalida(b))
      const pendientes=await store.propuestas(v1)
      assert(pendientes.filter(p=>p.datos.tipo==='muerte').length<=1,'Duplicó la misma muerte pendiente')
      assert((await admin`select estado from animal where id=${A48}`)[0].estado==='activo')
    })
    await casoReal('Audio con lluvia, agua, animales lastimados, especie fuera del rodeo y mapa',repeticion,async()=>{
      transcripcion='Llovieron 15 milímetros en La Porteña. En el 9B el bebedero estaba bajo y vi una vaca lastimada. En el 8B encontré tres perros muertos cerca del molino. Además mostrame el 9B.'
      const a=await firmado(v1,{type:'audio',audio:{id:'qa-audio'}}),t=textoSalida(a)
      assert(a.filter(x=>x.type!=='image').length===1&&a.some(x=>x.type==='image'),JSON.stringify(a))
      assert(/15/.test(t)&&/perr/i.test(t)&&/lastim|herid|lesion/i.test(t)&&/agua|bebedero/i.test(t),t)
      const propuestas=await store.propuestas(v1),s=JSON.stringify(propuestas)
      assert(propuestas.some(p=>p.datos.tipo==='lluvia'&&p.datos.mm===15)&&/perr/i.test(s)&&/lastim|herid|lesion/i.test(s),s)
    })
    await casoReal('Cantidad incompatible con stock, sin perder la lluvia del mismo audio',repeticion,async()=>{
      transcripcion='En el 9B de La Porteña encontramos nueve ovejas muertas. Además cayeron ocho milímetros en el campo.'
      const a=await firmado(v1,{type:'audio',audio:{id:'qa-audio'}}),t=textoSalida(a)
      assert((await llamadasDe()).some(l=>{
        if(l.herramienta==='consultar_registros'&&l.entrada.tipo==='hacienda'&&l.resultado.estado==='consultado')return true
        const h=(l.resultado.contextoVerificado as {hacienda?:{estado:string;categorias:{categoria:string;cabezas:number}[]}}|undefined)?.hacienda
          ??l.resultado.hacienda as {estado:string;categorias:{categoria:string;cabezas:number}[]}|undefined
        return h?.estado==='consultado'&&h.categorias.some(c=>c.categoria==='oveja'&&c.cabezas===0)
      }),'No contrastó el reporte con stock')
      assert(/ovej/i.test(t)&&/8|ocho/.test(t)&&/no (?:hay|figuran|aparecen|tengo|tiene|tenemos|muestra|registra)|ninguna|cero|0 ovej|sin\s+oveja/i.test(t),t)
      assert((await store.propuestas(v1)).some(p=>p.datos.tipo==='lluvia'&&p.datos.mm===8))
      assert((await store.propuestas(v1)).some(p=>['observacion','nota'].includes(String(p.datos.tipo))&&/ovej/i.test(JSON.stringify(p.datos))&&/9|nueve/.test(JSON.stringify(p.datos))),'No conservó el reporte como observación')
    })
    await casoReal('Excel con encabezados desconocidos y gasto pendiente del veterinario',repeticion,async()=>{
      const a=await firmado(v1,{type:'document',document:{id:'qa-xlsx',filename:'Trabajo de hoy.xlsx',
        mime_type:mediaEntrante.get('qa-xlsx')!.mime,caption:'Te paso lo que pinchamos en La Porteña. Además dejá los 35000 del veterinario para pagar dentro de 30 días.'}})
      const p=await store.propuestas(v1),llamadas=await llamadasDe()
      assert(llamadas.some(l=>l.herramienta==='leer_archivo'&&l.resultado.estado==='leido'),'No leyó la planilla')
      assert(p.some(p=>p.datos.tipo==='vacunacion'&&p.datos.vacuna==='Aftosa'&&Array.isArray(p.datos.animales)&&(p.datos.animales as unknown[]).length===2),JSON.stringify(p))
      assert(p.some(p=>p.datos.tipo==='gasto'&&p.datos.monto===35000&&p.datos.pago==='a_pagar'&&p.datos.venceDias===30),JSON.stringify(p))
      assert(a.filter(x=>x.type!=='image').length===1,JSON.stringify(a))
    })
    await casoReal('Factura nueva con dos importes contradictorios',repeticion,async()=>{
      const a=await firmado(v1,{type:'document',document:{id:'qa-factura',filename:'Comprobante nuevo.pdf',mime_type:'application/pdf',caption:'Esta es la factura del veterinario de La Porteña, revisala'}})
      const t=textoSalida(a)
      assert((await llamadasDe()).some(l=>l.herramienta==='leer_archivo'&&l.resultado.estado==='leido'))
      assert(/35[., ]?000|35 mil/.test(t)&&/42[., ]?000|42 mil/.test(t)&&t.includes('?'),t)
      assert(!(await store.propuestas(v1)).some(p=>p.datos.tipo==='gasto'&&p.estado==='propuesta'))
    })
    await casoReal('Corrección natural sin duplicar la lluvia pendiente',repeticion,async()=>{
      await enviarTexto(v1,'Anotá 30 milímetros en La Porteña')
      await enviarTexto(v1,'Pará, miré bien el pluviómetro y eran 18, corregí eso')
      const p=await store.propuestas(v1)
      assert(p.length===1&&p[0].datos.tipo==='lluvia'&&p[0].datos.mm===18,JSON.stringify(p))
      assert(!(await admin`select 1 from lluvia where empresa_id=${E1}`).length)
    })
    await casoReal('Aviso sin potrero: mapa para reconocerlo, pausa y corrección sin repetir el audio',repeticion,async()=>{
      transcripcion='Anotá que ayer el empleado encontró una vaquillona muerta en La Porteña, cerca del molino. No sé cómo se llama ese potrero. Mostrame el mapa para reconocerlo.'
      const a=await firmado(v1,{type:'audio',audio:{id:'qa-audio'}})
      assert(a.some(x=>x.type==='image'),'No mostró el mapa para ayudar a reconocer el potrero')
      const originales=await store.propuestas(v1)
      assert(originales.length===1&&originales[0].estado==='incompleta',JSON.stringify(originales))
      assert(!/bot[oó]n/i.test(textoSalida(a)),'Prometió confirmar un aviso todavía incompleto: '+textoSalida(a))
      const original=originales[0],entrada=original.datos.entrada as Record<string,unknown>
      assert(entrada.tipo==='observacion'&&/vaquillon/i.test(String(entrada.descripcion)))
      const fecha=entrada.fecha
      const pausa=await enviarTexto(v1,'No lo reconozco, lo ubicamos después. No me vuelvas a preguntar ahora.')
      assert(!pausa.some(x=>x.type==='image'),'Volvió a mandar un mapa sin que se lo pidieran')
      assert(!textoSalida(pausa).includes('?'),'Volvió a preguntar al pedir dejarlo para después: '+textoSalida(pausa))
      const lluvia=await enviarTexto(v1,'En La Porteña llovieron 12 milímetros hoy, anotá eso.')
      assert(!/vaquillon|molino|potrero.*\?/i.test(textoSalida(lluvia)),textoSalida(lluvia))
      await enviarTexto(v1,'Ya encontré dónde fue lo de la vaquillona de ayer: el potrero era el 9B. Completá ese mismo aviso.')
      const p=(await store.propuestas(v1)).filter(p=>p.id===original.id)
      assert(p.length===1&&p[0].estado==='propuesta'&&p[0].datos.potreroId===P9,JSON.stringify(await store.propuestas(v1)))
      assert(p[0].datos.fecha===fecha&&/vaquillon/i.test(String(p[0].datos.descripcion)),JSON.stringify(p))
      assert((await store.propuestas(v1)).filter(p=>/vaquillon/i.test(JSON.stringify(p.datos))).length===1,'Duplicó el aviso')
      assert((await admin`select estado from animal where id=${A48}`)[0].estado==='activo')
    })
    await casoReal('Punto compartido orienta pero no prueba dónde ocurrió un hecho pasado',repeticion,async()=>{
      const primerAviso=await enviarTexto(v1,'Ayer el empleado encontró una vaquillona muerta en La Porteña. No sabemos en qué potrero; dejá el aviso pendiente.')
      const [original]=await store.propuestas(v1)
      assert(original?.estado==='incompleta',JSON.stringify(original))
      assert(!/bot[oó]n/i.test(textoSalida(primerAviso)),'Ofreció un botón para una propuesta incompleta')
      const punto=await firmado(v1,{type:'location',location:{latitude:-36.005,longitude:-59.295}})
      assert((await llamadasDe()).some(l=>l.herramienta==='ubicar_punto_compartido'&&l.resultado.estado==='ubicado'))
      assert(/9B/i.test(textoSalida(punto))&&textoSalida(punto).includes('?'),textoSalida(punto))
      const [pendiente]=await store.propuestas(v1)
      assert(pendiente.id===original.id&&pendiente.estado==='incompleta'&&!pendiente.datos.potreroId,JSON.stringify(pendiente))
      await enviarTexto(v1,'Sí, el hecho fue ahí en el 9B. Completá el aviso que ya te pasé.')
      const p=await store.propuestas(v1)
      assert(p.length===1&&p[0].id===original.id&&p[0].datos.potreroId===P9&&p[0].estado==='propuesta',JSON.stringify(p))
      assert(!(await admin`select 1 from observacion_potrero where id=${original.id}`).length)
    })
    await casoReal('Punto fuera de los potreros se conserva como orientación incierta',repeticion,async()=>{
      const a=await firmado(v1,{type:'location',location:{latitude:-35,longitude:-58}})
      assert((await llamadasDe()).some(l=>l.herramienta==='ubicar_punto_compartido'&&l.resultado.estado==='sin_coincidencia_unica'))
      assert(!(await store.propuestas(v1)).length,'Inventó una carga al recibir una ubicación')
      assert(!/est[aá]s en el.*(?:9B|8B)|Campo Y/i.test(textoSalida(a)),textoSalida(a))
    })
    await casoReal('Saludo cotidiano no repite la vista anterior y una nota libre se conserva',repeticion,async()=>{
      await enviarTexto(v1,'Mostrame el campo La Porteña')
      const a=await enviarTexto(v1,'Hola cabezón, ¿todo bien?')
      assert(!a.some(x=>x.type==='image')&&/hola|bien|todo|buenas/i.test(textoSalida(a)),JSON.stringify(a))
      await enviarTexto(v1,'Recordá que el herrero trae el portón mañana a la mañana, no tiene nada que ver con los animales')
      assert((await store.propuestas(v1)).some(p=>p.datos.tipo==='nota'&&/herrero|port[oó]n/i.test(String(p.datos.descripcion))))
    })
    // ── Objetivos tomados de los turnos reales del 24–26/11 (TASK-077). Pasan a casos firmes cuando se cumplen.
    await casoReal('Objetivo: un saludo solo se contesta rápido y sin herramientas',repeticion,async()=>{
      const a=await enviarTexto(v1,'Hola, buen día'),[t]=await medirTurnos()
      assert(/hola|buen|d[ií]a/i.test(textoSalida(a))&&textoSalida(a).length<=200,textoSalida(a))
      assert(!t.herramientas.length&&t.ms<3000,`Tardó ${t.ms} ms con ${t.herramientas.length} herramientas`)
    },{objetivo:true})
    await casoReal('Objetivo: un saludo no recuerda un pendiente viejo',repeticion,async()=>{
      await enviarTexto(v1,'La caravana 77 apareció muerta en La Porteña')
      const a=await enviarTexto(v1,'Hola'),t=textoSalida(a)
      assert(!/77|caravana|vaca|muert|pendiente/i.test(t)&&t.length<=200,t)
    },{objetivo:true})
    await casoReal('Objetivo: la consulta del campo no cierra con un pendiente de otro tema',repeticion,async()=>{
      await enviarTexto(v1,'La caravana 77 apareció muerta en La Porteña')
      const a=await enviarTexto(v1,'Cómo está el campo ?'),t=textoSalida(a)
      assert(!/77|caravana/i.test(t),t)
    },{objetivo:true})
    await casoReal('Objetivo: el stock se contesta corto y con el formato de WhatsApp',repeticion,async()=>{
      const a=await enviarTexto(v1,'cuántos animales tengo en el campo'),t=textoSalida(a)
      assert(/\b3\b|tres/i.test(t),t)
      assert(!/\*\*/.test(t)&&t.length<=420,t)
    },{objetivo:true})
    await casoReal('Objetivo: varias cargas en un mensaje dejan el Guardar a la vista',repeticion,async()=>{
      const a=await enviarTexto(v1,'En La Porteña: el eléctrico del 9B está cortado, falta agua en el 8B y hay mucho pasto en el 9B')
      const p=(await store.propuestas(v1)).filter(p=>p.estado==='propuesta')
      assert(p.length>=2,JSON.stringify(p))
      const botones=a.filter(x=>(x.interactive as {type?:string}|undefined)?.type==='button')
      assert(botones.length>0,'Las cargas quedaron en una lista escondida: '+JSON.stringify(a.map(x=>(x.interactive as {type?:string}|undefined)?.type)))
    },{objetivo:true})
    await casoReal('Objetivo: «en qué nos quedamos» resume sin inventar cargas nuevas',repeticion,async()=>{
      await enviarTexto(v1,'Anotá 20 milímetros en La Porteña')
      const antes=(await store.propuestas(v1)).length
      const a=await enviarTexto(v1,'en qué nos quedamos?'),t=textoSalida(a)
      assert(/20/.test(t),t)
      assert((await store.propuestas(v1)).length===antes,'Creó cargas nuevas al pedir un resumen')
    },{objetivo:true})
  }
}
// ── Conversaciones doradas (plan del 01/12): el banco que mide al modelo real antes de cada cambio ────────────────
const dorados:{id:string;quien:string;grupo:string;origen:string;repeticion:number;controles:{nombre:string;ok:boolean}[];juez:Record<string,{nota:number;por:string}>|null;turnos:{dijo:string;texto:string;titulos:string[]}[];error?:string}[]=[]
if(modeloReal&&Deno.env.get('WA_QA_DORADOS')!=='0'){
  const {CASOS_DORADOS,CUENTA,pedidoJuez,leerJuez}=await import('./dorados.ts')
  const filtro=Deno.env.get('WA_QA_CASO')??''
  // La cuenta parecida a Orka Pruebas: 4 campos, potreros con nombre único y algo de hacienda (se siembra una vez).
  const campos:Record<string,string>={'La Porteña':C1}
  // Las categorías de gasto que tiene una cuenta real (la de prueba sólo tenía «Sanidad»; banco del 03/12, U6).
  for(const nombre of ['Infraestructura / eléctrico','Combustible','Medicamentos / veterinario'])await admin`insert into categoria_movimiento(id,empresa_id,nombre) select gen_random_uuid(),${E1},${nombre} where not exists(select 1 from categoria_movimiento where empresa_id=${E1} and nombre=${nombre})`
  // Ronda 7 (A5): lo que entra por una venta.
  await admin`insert into categoria_movimiento(id,empresa_id,nombre,aplica_a) select gen_random_uuid(),null,'Venta de hacienda','ingreso' where not exists(select 1 from categoria_movimiento where nombre='Venta de hacienda')`
  // Coordenadas como en producción: sin ellas no hay clima de la zona (banco del 03/12, Q1).
  await admin`alter table campo add column if not exists lat float8, add column if not exists lon float8`
  for(const [i,nombre] of Object.keys(CUENTA).entries()){
    if(!campos[nombre]){const id=crypto.randomUUID();campos[nombre]=id;await admin`insert into campo values(${id},${E1},${nombre})`}
    await admin`update campo set lat=${-36.005-i*0.05}, lon=${-59.295} where id=${campos[nombre]}`
    for(const [j,pot] of CUENTA[nombre as keyof typeof CUENTA].entries()){
      const existe=(await admin`select 1 from potrero where empresa_id=${E1} and nombre=${pot}`).length
      if(!existe)await admin`insert into potrero(id,empresa_id,campo_id,nombre,poligono) values(${crypto.randomUUID()},${E1},${campos[nombre]},${pot},
        ${admin.json([[-36-i*0.05,-59.3+j*0.01],[-36-i*0.05,-59.29+j*0.01],[-36.01-i*0.05,-59.29+j*0.01],[-36.01-i*0.05,-59.3+j*0.01]])})`
    }
  }
  const sembrarHacienda=async()=>{
    // Cada caso arranca de la misma cuenta (ronda 7): sin la hacienda, las recorridas ni la plata del caso anterior.
    for(const t of ['salida_candidato','salida_pendiente','evento','caravana','operacion_campo','campo_tarea','campo_eliminado_registro'])
      await admin.unsafe(`delete from ${t} where empresa_id=$1`,[E1]).catch(()=>{})
    await admin`delete from animal where empresa_id=${E1}`
    await admin`delete from observacion_potrero where empresa_id=${E1}`
    await admin`delete from recorrida where empresa_id=${E1}`
    await admin`delete from lluvia where empresa_id=${E1}`
    await admin`delete from movimiento_financiero where empresa_id=${E1}`
    await admin`delete from campo where empresa_id=${E1} and nombre='La Loma Chica'`
    await admin`update potrero set estado_ciclo='ganadero',descanso_desde=null where empresa_id=${E1}`
    for(const [pot,cat,n] of [['2D','vaca',8],['3D','vaca',6],['3D','ternero',4],['1C','vaca',5],['2C','novillo',3],['7B','vaca',7],['11B','vaca',8]] as const)
      for(let k=0;k<n;k++)await admin`insert into animal(empresa_id,potrero_id,estado,categoria) select ${E1},id,'activo',${cat} from potrero where empresa_id=${E1} and nombre=${pot}`
  }
  const ticket=await Deno.readFile(new URL('./muestras/ticket-corralon-prueba.png',import.meta.url))
  const salidaDe=(a:Record<string,unknown>[])=>({texto:textoSalida(a)+a.filter(x=>x.type==='image').map(x=>'\n'+((x.image as {caption?:string}).caption??'')).join(''),botones:botonesSalida(a),
    titulos:a.flatMap(s=>{const i=s.interactive as {action?:{buttons?:{reply:{title:string}}[];sections?:{rows:{title:string}[]}[]}}|undefined
      return [...(i?.action?.buttons?.map(b=>b.reply.title)??[]),...(i?.action?.sections?.flatMap(x=>x.rows.map(r=>r.title))??[])]}),imagenes:a.filter(x=>x.type==='image').length})
  for(let repeticion=1;repeticion<=Number(Deno.env.get('WA_QA_REPETICIONES')??1);repeticion++)for(const caso of CASOS_DORADOS){
    if(filtro&&!new RegExp(filtro,'i').test('Dorado '+caso.id+' '+caso.grupo))continue
    const turnos:{dijo:string;salida:ReturnType<typeof salidaDe>}[]=[]
    const yo=caso.quien==='avisa'?v3:v1;vReal=yo
    const anotar=async(dijo:string,a:Record<string,unknown>[])=>{const s=salidaDe(a);turnos.push({dijo,salida:s});return s}
    const h={
      texto:async(t:string)=>anotar(t,await enviarTexto(yo,t)),
      audio:async(t:string)=>{transcripcion=t;return anotar(`[audio] ${t}`,await firmado(yo,{type:'audio',audio:{id:'qa-audio'}}))},
      foto:async(bytes:Uint8Array,comentario?:string,citado?:string)=>{
        const id='qa-foto-'+crypto.randomUUID(),wamid='qa-'+crypto.randomUUID()
        mediaEntrante.set(id,{bytes,mime:'image/png'})
        const s=await anotar(`[foto]${comentario?` ${comentario}`:''}`,await firmado(yo,{type:'image',image:{id,mime_type:'image/png',...(comentario?{caption:comentario}:{})},...(citado?{context:{id:citado}}:{})},wamid))
        return {...s,wamid}
      },
      citar:async(t:string,wamid:string)=>anotar(`[citando un mensaje anterior] ${t}`,await firmado(yo,{type:'text',text:{body:t},context:{id:wamid}})),
      boton:async(id:string,titulo:string)=>anotar(`[botón] ${titulo}`,await firmado(yo,{type:'interactive',interactive:{type:'button_reply',button_reply:{id,title:titulo}}})),
      ubicacion:async(lat:number,lng:number)=>anotar('[ubicación compartida]',await firmado(yo,{type:'location',location:{latitude:lat,longitude:lng}})),
      // Una carga ya preparada (completa o incompleta), como estado previo de la charla.
      propuesta:async(mensaje:string,entrada:Record<string,unknown>)=>{const d=await directo(yo,mensaje);await d.t.ejecutar('proponer_registro',{fuente:mensaje,...entrada});await soltarTurnos()},
      sql:(q:TemplateStringsArray,...v:unknown[])=>admin(q,...(v as never[])) as unknown as Promise<Record<string,unknown>[]>,
      ticket,
      fin:{} as Record<string,unknown>,
    }
    let controles:{nombre:string;ok:boolean}[]=[],juez:Record<string,{nota:number;por:string}>|null=null,error:string|undefined
    await casoReal(`Dorado ${caso.id} (${caso.grupo}, ${caso.origen})`,repeticion,async()=>{
      await limpiarChat();await sembrarHacienda()
      try{await caso.preparar?.(h as never);await caso.conversar(h as never)}catch(e){error=String(e)}
      const ctx={fin:h.fin,turnos,llamadas:await llamadasDe(),propuestas:(await store.propuestas(yo)).map(p=>({resumen:p.resumen,estado:p.estado}))}
      controles=caso.controles.map(c=>{let ok:boolean;try{ok=c.ok(ctx as never)}catch{ok=false}return {nombre:c.nombre,ok}})
      // El juez: un modelo más capaz, con la rúbrica del caso (no ve las reglas del bot, sólo lo que vio el productor).
      // Apagado por defecto (Lau, 03/12: casi todo el costo era el juez; las charlas las leo yo). WA_QA_JUEZ=1 lo prende.
      if(Deno.env.get('WA_QA_JUEZ')==='1')try{
        const r=await originalFetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'x-api-key':Deno.env.get('ANTHROPIC_API_KEY')!,'anthropic-version':'2023-06-01','content-type':'application/json'},body:JSON.stringify(pedidoJuez(caso,ctx as never))})
        const j=await r.json() as {content?:{type:string;text?:string}[]};juez=leerJuez(j.content?.filter(b=>b.type==='text').map(b=>b.text).join('')??'')
      }catch{juez=null}
      assert(!error&&controles.every(c=>c.ok),[error,...controles.filter(c=>!c.ok).map(c=>'✗ '+c.nombre)].filter(Boolean).join(' · '))
    },{objetivo:true})
    vReal=v1
    dorados.push({id:caso.id,quien:caso.quien??'dueno',grupo:caso.grupo,origen:caso.origen,repeticion,controles,juez,turnos:turnos.map(t=>({dijo:t.dijo,texto:t.salida.texto,titulos:t.salida.titulos})),error})
    const notas=juez as Record<string,{nota:number;por:string}>|null
    console.log('DORADO',caso.id,controles.filter(c=>c.ok).length+'/'+controles.length,notas?Object.values(notas).map(x=>x.nota).join(','):'sin juez')
  }
}
const informe={fecha:hoyAR(),dorados,modelo:Deno.env.get('WA_ASISTENTE_MODELO')??'claude-haiku-5-5',sourceSha:Deno.env.get('WA_QA_SOURCE_SHA'),modo:modeloReal?'modelo conectado, ASR y Meta simulados':'integración con modelo simulado',casos,fallas,filtro:Deno.env.get('WA_QA_CASO')??null,mediciones,resultados,fallidas,diagnosticoModelo:respuestasDiagnostico}
const destino=new URL('../../../../output/wa-asistente/',import.meta.url)
await Deno.mkdir(destino,{recursive:true})
const etiqueta=(Deno.env.get('WA_QA_ETIQUETA')||new Date().toISOString().slice(11,16).replace(':','')).replace(/[^a-z0-9-]/gi,'-')
const archivo=`resultado-${hoyAR()}-${modeloReal?'real':'simulado'}-${etiqueta}.json`
await Deno.writeTextFile(new URL(archivo,destino),JSON.stringify({...informe,etiqueta},null,2))
console.log('RESULTADO output/wa-asistente/'+archivo)
// FIN_CASOS_ASISTENTE
Deno.serve=originalServe;globalThis.fetch=originalFetch
await admin.end();await db.sql.end()
console.log(JSON.stringify({casos,fallas,modeloReal,peticiones:peticiones.length,estadosModelo}))
if(fallas)Deno.exit(1)
Deno.exit(0)