import type postgres from 'npm:postgres@3.4.5'
import type { Vinculo } from './db.ts'
import type { PropuestaAsistente, Tx } from './asistente-store.ts'
import { esFecha, hoyAR, norm, sumarDias } from '../_shared/wa/texto.ts'

const campoValido=async(tx:Tx,v:Vinculo,id:unknown)=>{
  if (typeof id!=='string') throw Error('Falta identificar el campo')
  const filas=await tx`select id from campo where id=${id} and empresa_id=${v.empresa_id} for share`
  if (filas.length!==1) throw Error('El campo ya no está disponible')
  return id
}
const potreroValido=async(tx:Tx,v:Vinculo,id:unknown,campo?:unknown)=>{
  if (typeof id!=='string') throw Error('Falta identificar el potrero')
  const [p]=await tx<{id:string;campo_id:string}[]>`select id,campo_id from potrero where id=${id} and empresa_id=${v.empresa_id} for share`
  if (!p||(campo!=null&&p.campo_id!==campo)) throw Error('El potrero ya no coincide con la propuesta')
  return p
}

/** Revalidar las fichas que la persona revisó, no sólo los IDs. */
async function animalesValidos(tx:Tx,v:Vinculo,datos:Record<string,unknown>) {
  const fichas=datos.animales as {id:string;identificador:string;potreroId:string|null}[]|undefined
  if (!Array.isArray(fichas)||!fichas.length||fichas.length>2000) throw Error('Falta identificar animales')
  const ids=fichas.map(a=>a.id)
  if (new Set(ids).size!==ids.length) throw Error('Hay animales repetidos')
  const filas=await tx<{id:string;potrero_id:string|null;estado:string}[]>`select id,potrero_id,estado::text
    from animal where empresa_id=${v.empresa_id} and id=any(${ids}::uuid[]) order by id for update`
  if (filas.length!==fichas.length||filas.some(a=>a.estado!=='activo'||a.potrero_id!==fichas.find(f=>f.id===a.id)?.potreroId))
    throw Error('Cambió el estado o la ubicación de un animal; revisá una propuesta nueva')
  const caravanas=await tx<{animal_id:string;numero_visual:string|null;numero_rfid:string|null}[]>`
    select animal_id,numero_visual,numero_rfid from caravana where empresa_id=${v.empresa_id}
      and animal_id=any(${ids}::uuid[]) and vigente for share`
  if (fichas.some(f=>!caravanas.some(c=>c.animal_id===f.id&&(c.numero_visual===f.identificador||c.numero_rfid===f.identificador))))
    throw Error('Cambió la caravana de un animal; revisá una propuesta nueva')
  return ids
}

const PLURAL_SALIDA:Record<string,string>={vaca:'vacas',vaquillona:'vaquillonas',ternero:'terneros',ternera:'terneras',novillo:'novillos',novillito:'novillitos',toro:'toros',oveja:'ovejas',cordero:'corderos',cordera:'corderas',carnero:'carneros',capon:'capones'}
/**
 * La nota que queda en la ficha de cada animal de una salida (ronda 8, A1: «dice venta de 10 vacas, lo cual está mal»:
 * se pidieron 10, había 7 y se vendieron las 7). La descripción del pedido original puede traer otra cantidad; si nombra
 * un número que no es el que salió, se usa la que arman los datos finales.
 */
export function notaDeSalida(descripcion:string,motivo:string,categoria:string,cantidad:number):string{
  const cuantos=`${cantidad} ${cantidad===1?categoria:(PLURAL_SALIDA[categoria]??categoria+'s')}`
  const armada=motivo==='venta'?`Venta de ${cuantos}`:cantidad===1?`Murió 1 ${categoria}`:`Murieron ${cuantos}`
  const d=descripcion.trim()
  if(!d)return armada
  const numeros=[...d.matchAll(/\d+/g)].map(m=>Number(m[0]))
  return numeros.some(n=>n!==cantidad)?armada:d
}
export async function ejecutarOperacion(tx:Tx,v:Vinculo,p:PropuestaAsistente) {
  const d=p.datos,tipo=d.tipo,fecha=d.fecha
  if (typeof fecha!=='string'||!esFecha(fecha)||(tipo!=='nota'&&fecha>hoyAR())) throw Error('Revisá la fecha de la propuesta')
  const descripcion=typeof d.descripcion==='string'?d.descripcion:''
  if (!['nota','observacion','lluvia','gasto','ingreso','muerte','salida','movimiento','alta','vacunacion','tarea','tarea_hecha','pago_hecho'].includes(String(tipo))) throw Error('Operación no disponible')
  // Tareas (09/12): se escriben como la persona; la RLS y el disparador de 20261209120000 deciden quién puede.
  if (tipo==='tarea') {
    const campo=await campoValido(tx,v,d.campoId)
    const potrero=typeof d.potreroId==='string'?(await potreroValido(tx,v,d.potreroId,campo)).id:null
    if (!esFecha(d.vence)||d.vence<fecha) throw Error('Revisá para cuándo es la tarea')
    if (typeof d.responsableId!=='string') throw Error('Falta para quién es la tarea')
    const texto=descripcion.trim()
    if (!texto||texto.length>1000) throw Error('Revisá qué hay que hacer')
    const [t]=await tx<{id:string}[]>`insert into campo_tarea(id,empresa_id,campo_id,potrero_id,descripcion,responsable_id,vence)
      values(${p.id},${v.empresa_id},${campo},${potrero},${texto},${d.responsableId},${d.vence}::date) returning id`
    return {tabla:'campo_tarea',id:t.id,detalle:p.resumen,reversas:[{tipo:'anular_tarea',id:t.id}] as Reversa[]}
  }
  if (tipo==='tarea_hecha') {
    if (typeof d.tareaId!=='string') throw Error('Falta la tarea')
    const [t]=await tx<{estado:string}[]>`select estado from campo_tarea where id=${d.tareaId} and empresa_id=${v.empresa_id} for update`
    if (!t||!['pendiente','aceptada'].includes(t.estado)) throw Error('La tarea ya está cerrada o no está disponible')
    const filas=await tx`update campo_tarea set estado='completa',completada_at=now(),version=version+1
      where id=${d.tareaId} and empresa_id=${v.empresa_id} returning id`
    if (filas.length!==1) throw Error('No se pudo cerrar la tarea')
    return {tabla:'campo_tarea',id:d.tareaId,detalle:p.resumen,reversas:[{tipo:'reabrir_tarea',id:d.tareaId,estado:t.estado}] as Reversa[]}
  }
  // Cierra un pago o cobro de la Agenda con los pesos que dijo la persona (el alquiler en kilos no los trae). No crea otro movimiento.
  if (tipo==='pago_hecho') {
    const pago=d.pago as {id?:unknown}|undefined
    if (typeof pago?.id!=='string') throw Error('Falta el pago')
    if (typeof d.monto!=='number'||!Number.isFinite(d.monto)||d.monto<=0||d.monto>1e12) throw Error('Revisá el monto')
    const [m]=await tx<{estado:string;monto:number}[]>`select estado::text as estado,monto::float8 as monto from movimiento_financiero where id=${pago.id} and empresa_id=${v.empresa_id} for update`
    if (!m||m.estado!=='pendiente') throw Error('Ese pago ya no está pendiente')
    const filas=await tx`update movimiento_financiero set estado='liquidado',fecha_cobro_pago=${fecha}::date,monto=${d.monto}
      where id=${pago.id} and empresa_id=${v.empresa_id} and estado='pendiente' returning id`
    if (filas.length!==1) throw Error('No se pudo marcar el pago')
    return {tabla:'movimiento_financiero',id:pago.id,detalle:p.resumen,reversas:[{tipo:'pago_pendiente',id:pago.id,monto:m.monto}] as Reversa[]}
  }
  if (tipo==='salida') {
    const potrero=await potreroValido(tx,v,d.potreroId,d.campoId)
    if (!['muerte','venta'].includes(String(d.motivo))||typeof d.cantidad!=='number') throw Error('Revisá la salida')
    const [r]=await tx<{r:{salida_id:string;salieron:number}}[]>`select salida_por_cantidad(p_empresa_id:=${v.empresa_id},p_potrero_id:=${potrero.id},
      p_items:=${tx.json([{categoria:d.categoria,cantidad:d.cantidad}] as postgres.JSONValue)}::jsonb,p_motivo:=${String(d.motivo)},p_fecha:=${fecha}::date,p_nota:=${notaDeSalida(descripcion,String(d.motivo),String(d.categoria),d.cantidad)}) as r`
    return {tabla:'salida_pendiente',id:r.r.salida_id,detalle:p.resumen,reversas:[{tipo:'salida',salidaId:r.r.salida_id}] as Reversa[]}
  }
  if (tipo==='nota') return {tabla:'captura',id:p.captura_id,detalle:p.resumen,reversas:[] as Reversa[]}
  if (tipo==='lluvia') {
    const campo=await campoValido(tx,v,d.campoId)
    if (typeof d.mm!=='number'||!Number.isFinite(d.mm)||d.mm<0||d.mm>2000) throw Error('Revisá los milímetros')
    await tx`insert into lluvia(id,empresa_id,campo_id,fecha,mm,fuente,canal)
      values(${p.id},${v.empresa_id},${campo},${fecha},${d.mm},'manual','whatsapp')`
    return {tabla:'lluvia',id:p.id,detalle:p.resumen,reversas:[{tipo:'borrar',tabla:'lluvia',id:p.id}] as Reversa[]}
  }
  if (tipo==='gasto') {
    const campo=await campoValido(tx,v,d.campoId)
    const cat=typeof d.categoriaId==='string'?d.categoriaId:null
    if (!cat||(await tx`select 1 from categoria_movimiento where id=${cat} and (empresa_id is null or empresa_id=${v.empresa_id})`).length!==1)
      throw Error('Revisá la categoría')
    // Sin precio (lo que costó una tarea y todavía no se sabe): en 0 y a pagar, como el alquiler en kilos.
    const sinPrecio=d.sinPrecio===true&&d.monto===0&&d.pago==='a_pagar'
    if (typeof d.monto!=='number'||!Number.isFinite(d.monto)||(d.monto<=0&&!sinPrecio)||d.monto>1e12) throw Error('Revisá el monto')
    if (!['campo','yo','a_pagar'].includes(String(d.pago))) throw Error('Falta aclarar si se pagó')
    // Lau, 01/12: «no hay reintegros, hay gastos o ganancia; si algo se pagó va a gastos, de última se carga quién lo pagó;
    // si todavía no se le pagó, hay una deuda con el veterinario». Pagado (por el campo o por quien escribe) = liquidado;
    // a pagar = pendiente con su vencimiento, la deuda con la contraparte.
    const pendiente=d.pago==='a_pagar',dias=Number(d.venceDias??0)
    if (!Number.isSafeInteger(dias)||dias<0||dias>3650) throw Error('Revisá el vencimiento')
    const vencimiento=pendiente?sumarDias(fecha,dias):null
    const contraparte=typeof d.contraparte==='string'?d.contraparte:null
    const pagadoPor=d.pago==='yo'&&typeof d.pagadoPor==='string'&&d.pagadoPor.trim()?` · Pagó ${d.pagadoPor.trim()}`:''
    const potrero=typeof d.potreroId==='string'?(await potreroValido(tx,v,d.potreroId,d.campoId)).id:null
    // Corregir lo que costó una tarea cambia ese gasto: el de antes se anula acá mismo, no quedan los dos.
    if (typeof d.reemplaza==='string') await tx`update movimiento_financiero set estado='anulado' where id=${d.reemplaza} and empresa_id=${v.empresa_id} and estado<>'anulado'`
    await tx`insert into movimiento_financiero(id,empresa_id,tipo,campo_id,potrero_id,categoria_id,monto,fecha_devengo,fecha_cobro_pago,estado,
      descripcion,contraparte,canal,fecha_vencimiento,medio_pago)
      values(${p.id},${v.empresa_id},'gasto',${campo},${potrero},${cat},${d.monto},${fecha},${pendiente?null:fecha},${pendiente?'pendiente':'liquidado'},
        ${descripcion+pagadoPor},${contraparte},'whatsapp',${vencimiento},${typeof d.medioPago==='string'?d.medioPago:null}::medio_pago)`
    return {tabla:'movimiento_financiero',id:p.id,detalle:p.resumen,reversas:[{tipo:'anular_mov',id:p.id}] as Reversa[]}
  }
  // Lo que entra (ronda 7, A5: «el bot debería preguntar si quiere avisar una fecha de cobro o anotar la plata»):
  // cobrado = liquidado en la fecha; a cobrar = pendiente con la fecha en que se cobra, que se ve en Agenda.
  if (tipo==='ingreso') {
    const campo=await campoValido(tx,v,d.campoId)
    const cat=typeof d.categoriaId==='string'?d.categoriaId:null
    if (!cat||(await tx`select 1 from categoria_movimiento where id=${cat} and (empresa_id is null or empresa_id=${v.empresa_id})`).length!==1)
      throw Error('Revisá la categoría')
    if (typeof d.monto!=='number'||!Number.isFinite(d.monto)||d.monto<=0||d.monto>1e12) throw Error('Revisá el monto')
    if (!['cobrado','a_cobrar'].includes(String(d.cobro))) throw Error('Falta aclarar si se cobró')
    const pendiente=d.cobro==='a_cobrar',dias=Number(d.venceDias??0)
    if (!Number.isSafeInteger(dias)||dias<0||dias>3650) throw Error('Revisá la fecha de cobro')
    await tx`insert into movimiento_financiero(id,empresa_id,tipo,campo_id,categoria_id,monto,fecha_devengo,fecha_cobro_pago,estado,
      descripcion,contraparte,canal,fecha_vencimiento)
      values(${p.id},${v.empresa_id},'ingreso',${campo},${cat},${d.monto},${fecha},${pendiente?null:fecha},${pendiente?'pendiente':'liquidado'},
        ${descripcion},${typeof d.contraparte==='string'?d.contraparte:null},'whatsapp',${pendiente?sumarDias(fecha,dias):null})`
    return {tabla:'movimiento_financiero',id:p.id,detalle:p.resumen,reversas:[{tipo:'anular_mov',id:p.id}] as Reversa[]}
  }
  if (tipo==='observacion') {
    const potrero=await potreroValido(tx,v,d.potreroId,d.campoId)
    await tx`select pg_advisory_xact_lock(hashtextextended(${v.empresa_id+'|'+potrero.campo_id+'|'+fecha},0))`
    let [r]=await tx<{id:string}[]>`select id from recorrida where empresa_id=${v.empresa_id} and campo_id=${potrero.campo_id}
      and fecha=${fecha} order by created_at limit 1`
    if (!r) [r]=await tx<{id:string}[]>`insert into recorrida(empresa_id,campo_id,fecha,canal)
      values(${v.empresa_id},${potrero.campo_id},${fecha},'whatsapp') returning id`
    const [previa]=await tx<{id:string;novedad:string|null;agua:string|null;pasto:string|null;electrico:string|null;conteo:number|null;conteo_categoria:string|null;conteo_de:number|null}[]>`select id,novedad,agua::text,pasto::text,electrico::text,conteo,conteo_categoria::text,conteo_de from observacion_potrero
      where empresa_id=${v.empresa_id} and recorrida_id=${r.id} and potrero_id=${potrero.id} order by created_at limit 1 for update`
    if (previa) {
      const novedad=!previa.novedad||previa.novedad===descripcion?descripcion:previa.novedad.includes(descripcion)?previa.novedad:previa.novedad+' · '+descripcion
      await tx`update observacion_potrero set agua=coalesce(${d.agua as string??null}::agua_estado,agua),
        pasto=coalesce(${d.pasto as string??null}::pasto_estado,pasto),electrico=coalesce(${d.electrico as string??null}::electrico_estado,electrico),
        conteo=coalesce(${d.conteo as number??null}::integer,conteo),
        conteo_categoria=case when ${d.conteo as number??null}::integer is null then conteo_categoria else ${d.conteoCategoria as string??null}::categoria_animal end,novedad=${novedad} where id=${previa.id}`
      return {tabla:'observacion_potrero',id:previa.id,detalle:p.resumen,reversas:[{tipo:'observacion_previa',id:previa.id,antes:{agua:previa.agua,pasto:previa.pasto,electrico:previa.electrico,conteo:previa.conteo,conteo_categoria:previa.conteo_categoria,conteo_de:previa.conteo_de,novedad:previa.novedad}}] as Reversa[]}
    }
    await tx`insert into observacion_potrero(id,empresa_id,recorrida_id,potrero_id,agua,pasto,electrico,conteo,conteo_categoria,novedad,canal)
      values(${p.id},${v.empresa_id},${r.id},${potrero.id},${d.agua as string??null}::agua_estado,${d.pasto as string??null}::pasto_estado,
        ${d.electrico as string??null}::electrico_estado,${d.conteo as number??null}::integer,${d.conteoCategoria as string??null}::categoria_animal,${descripcion},'whatsapp')`
    return {tabla:'observacion_potrero',id:p.id,detalle:p.resumen,reversas:[{tipo:'borrar',tabla:'observacion_potrero',id:p.id}] as Reversa[]}
  }
  if (tipo==='alta') {
    await potreroValido(tx,v,d.potreroId,d.campoId)
    if (fecha!==hoyAR()||typeof d.cantidad!=='number'||!Number.isSafeInteger(d.cantidad)||d.cantidad<1||d.cantidad>2000)
      throw Error('Revisá cantidad y fecha del alta')
    // Ronda 4 (D2): con caravanas, cada animal entra con la suya (la misma función que la planilla de la app).
    const caravanas=Array.isArray(d.caravanas)?(d.caravanas as string[]):[]
    if (caravanas.length) {
      if (caravanas.length!==d.cantidad) throw Error('Las caravanas no coinciden con la cantidad')
      const altas=caravanas.map(c=>({categoria:d.categoria,potrero_id:d.potreroId,visual:c,rfid:null,nacimiento:null,raza:null}))
      const lote=crypto.randomUUID()
      const [r]=await tx<{r:{altas:number}}[]>`select asignar_caravanas(p_empresa_id:=${v.empresa_id},p_lote:=${lote}::uuid,
        p_filas:='[]'::jsonb,p_chips:='[]'::jsonb,p_altas:=${tx.json(altas as postgres.JSONValue)}::jsonb) as r`
      if (r.r.altas!==caravanas.length) throw Error('El resultado del alta no coincide')
      // La función de la planilla marca el origen «planilla»; por WhatsApp se dice de dónde vino (ronda 5, C1).
      await tx`update animal set origen='WhatsApp' where empresa_id=${v.empresa_id} and id in
        (select animal_id from evento where empresa_id=${v.empresa_id} and tipo='alta' and datos->>'lote'=${lote})`
      await notaEnLaFicha(tx,v,d,fecha,tx`select animal_id from evento where empresa_id=${v.empresa_id} and tipo='alta' and datos->>'lote'=${lote}`)
      return {tabla:'interno.wa_asistente_propuesta',id:p.id,detalle:p.resumen,reversas:[{tipo:'deshacer_caravanas',lote}] as Reversa[]}
    }
    const items=[{categoria:d.categoria,cantidad:d.cantidad}]
    const [r]=await tx<{cantidad:number}[]>`select crear_animales_masivo(p_empresa_id:=${v.empresa_id},p_potrero_id:=${d.potreroId as string},
      p_origen:='WhatsApp',p_items:=${tx.json(items as postgres.JSONValue)}::jsonb,p_contexto:=${tx.json({propuesta:p.id} as postgres.JSONValue)}::jsonb) as cantidad`
    if (r.cantidad!==d.cantidad) throw Error('El resultado del alta no coincide')
    await notaEnLaFicha(tx,v,d,fecha,tx`select animal_id from evento where empresa_id=${v.empresa_id} and tipo='alta' and datos->>'propuesta'=${p.id}`)
    return {tabla:'interno.wa_asistente_propuesta',id:p.id,detalle:p.resumen,reversas:[{tipo:'alta',propuesta:p.id}] as Reversa[]}
  }
  const ids=await animalesValidos(tx,v,d)
  if (tipo==='muerte') {
    if (ids.length!==1) throw Error('Falta identificar un único animal')
    await tx`select dar_baja_animal(p_animal_id:=${ids[0]},p_estado:='muerto',p_motivo:=${descripcion},p_fecha:=${fecha}::date)`
    return {tabla:'animal',id:ids[0],detalle:p.resumen,reversas:[{tipo:'revivir',animalId:ids[0]}] as Reversa[]}
  }
  if (tipo==='movimiento') {
    const destino=await potreroValido(tx,v,d.destinoId)
    const fichas=d.animales as {id:string;potreroId:string|null}[]
    const grupos:Record<string,string[]>={}
    for(const f of fichas)if(f.potreroId)(grupos[f.potreroId]??=[]).push(f.id)
    await tx`select mover_animales(p_empresa_id:=${v.empresa_id},p_potrero_destino:=${destino.id},p_animal_ids:=${ids}::uuid[])`
    return {tabla:'animal',id:ids[0],detalle:p.resumen,reversas:[{tipo:'volver',grupos}] as Reversa[]}
  }
  if (tipo==='vacunacion') {
    if (typeof d.vacuna!=='string'||!d.vacuna.trim()) throw Error('Falta la vacuna')
    await tx`select pg_advisory_xact_lock(hashtextextended(${v.empresa_id+':vacunacion:'+fecha},0))`
    const datos={tratamiento:d.vacuna,aplicacion:'vacunacion',vacuna_normalizada:norm(d.vacuna),origen:'whatsapp',propuesta_asistente:p.id}
    const escritos=await tx<{id:string}[]>`insert into evento(empresa_id,animal_id,tipo,fecha,nota,datos)
      select ${v.empresa_id},a.id,'sanidad',${fecha}::date,${'Vacunación: '+d.vacuna},${tx.json(datos)}
      from animal a where a.id=any(${ids}::uuid[]) and a.empresa_id=${v.empresa_id} and not exists(
        select 1 from evento e where e.empresa_id=${v.empresa_id} and e.animal_id=a.id and e.tipo='sanidad'
          and e.fecha=${fecha}::date and e.datos->>'vacuna_normalizada'=${norm(d.vacuna)}) returning id`
    let eventoId=escritos[0]?.id
    if(!eventoId){
      const [previo]=await tx<{id:string}[]>`select id from evento where empresa_id=${v.empresa_id} and animal_id=any(${ids}::uuid[])
        and tipo='sanidad' and fecha=${fecha}::date and datos->>'vacuna_normalizada'=${norm(d.vacuna)} order by id limit 1`
      if(!previo)throw Error('No se pudo verificar el registro sanitario coincidente')
      eventoId=previo.id
    }
    return {tabla:'evento',id:eventoId,detalle:p.resumen+(escritos.length<ids.length?' Los registros sanitarios coincidentes no se duplicaron.':''),
      reversas:[{tipo:'nota_deshace',ids:escritos.length?ids:[],texto:`Se deshizo la vacunación (${d.vacuna}) cargada por WhatsApp`}] as Reversa[]}
  }
  throw Error('Operación no disponible')
}
// ── Planes: la operación principal y sus consecuencias, en la misma transacción (plan del 03/12) ─────────────────────
// Lau: «el bot no está hecho para dejar avisos en Troppero, está para manejar Troppero». Un hecho trae lo que implica
// (sumar el animal, sacar el potrero de descanso, anotarlo en su ficha) y todo se guarda con un solo «Guardar».
// Cada paso deja cómo revertirse, para el «Deshacer».
export type Reversa = { tipo: string; [k: string]: unknown }
export type Consecuencia = { tipo: 'estado_potrero'; potreroId: string; estado: string } | { tipo: 'observacion'; [k: string]: unknown }

export async function ejecutarPropuesta(tx:Tx,v:Vinculo,p:PropuestaAsistente) {
  await marcarCanal(tx)
  const r=await ejecutarOperacion(tx,v,p)
  const reversas:Reversa[]=[...(r.reversas??[])]
  for (const c of (p.datos.consecuencias as Consecuencia[]|undefined)??[]) reversas.push(...await ejecutarConsecuencia(tx,v,p,c))
  return {...r,reversas}
}

/**
 * Las funciones de Hacienda (alta masiva, salida por cantidad, baja, mover, caravanas) escriben con el canal por defecto,
 * «app». Lo que entra por el bot se marca «whatsapp» al insertar (ronda 7, A1/A4: la ficha no decía desde dónde se
 * cargó). `evento` es de sólo agregar: no se corrige después; lo fija el disparador de 20261204120000_canal_por_sesion.
 */
export async function marcarCanal(tx:Tx){
  await tx`select set_config('troppero.canal','whatsapp',true)`
}

async function ejecutarConsecuencia(tx:Tx,v:Vinculo,p:PropuestaAsistente,c:Consecuencia):Promise<Reversa[]> {
  if (c.tipo==='estado_potrero') {
    if (!['ganadero','descanso'].includes(c.estado)) throw Error('Estado de potrero no disponible')
    const [antes]=await tx<{estado:string|null;desde:string|null}[]>`select estado_ciclo::text as estado,descanso_desde::text as desde from potrero
      where id=${c.potreroId} and empresa_id=${v.empresa_id} for update`
    if (!antes||antes.estado===c.estado) return []
    const fecha=typeof p.datos.fecha==='string'?p.datos.fecha:hoyAR()
    const filas=await tx`update potrero set estado_ciclo=${c.estado}::estado_ciclo_potrero,descanso_desde=${c.estado==='descanso'?fecha:null}::date
      where id=${c.potreroId} and empresa_id=${v.empresa_id} returning id`
    if (filas.length!==1) throw Error('No se pudo cambiar el estado del potrero')
    return [{tipo:'estado_potrero',potreroId:c.potreroId,antes:antes.estado,descansoAntes:antes.desde}]
  }
  if (c.tipo==='observacion') {
    const r=await ejecutarOperacion(tx,v,{...p,datos:c as Record<string,unknown>})
    return r.reversas??[]
  }
  throw Error('Consecuencia no disponible')
}

/** Lo que dijo de los animales del alta («rengueando») queda en su ficha (plan del 03/12, B1). */
async function notaEnLaFicha(tx:Tx,v:Vinculo,d:Record<string,unknown>,fecha:string,animales:PromiseLike<readonly unknown[]>) {
  const nota=typeof d.notaFicha==='string'?d.notaFicha.trim():''
  if (!nota) return
  const ids=(await animales as unknown as {animal_id:string}[]).map(a=>a.animal_id)
  if (!ids.length) return
  await tx`insert into evento(empresa_id,animal_id,tipo,fecha,nota,datos)
    select ${v.empresa_id},id,'nota',${fecha}::date,${nota},${tx.json({origen:'whatsapp'})} from animal where id=any(${ids}::uuid[]) and empresa_id=${v.empresa_id}`
}

/** Deshacer: cada paso al revés, en orden inverso, en una transacción. */
export async function aplicarReversas(tx:Tx,v:Vinculo,reversas:Reversa[]) {
  await marcarCanal(tx)
  for (const r of [...reversas].reverse()) {
    if (r.tipo==='borrar'&&['lluvia','observacion_potrero'].includes(String(r.tabla)))
      await tx`delete from ${tx(String(r.tabla))} where id=${String(r.id)} and empresa_id=${v.empresa_id}`
    else if (r.tipo==='anular_mov') await tx`update movimiento_financiero set estado='anulado' where id=${String(r.id)} and empresa_id=${v.empresa_id}`
    // Vuelve a la Agenda como estaba: con su monto, o sin pesos si estaba en kilos.
    else if (r.tipo==='pago_pendiente') {
      const f=await tx`update movimiento_financiero set estado='pendiente',fecha_cobro_pago=null,monto=${Number(r.monto)}
        where id=${String(r.id)} and empresa_id=${v.empresa_id} and estado='liquidado' returning id`
      if (f.length!==1) throw Error('El pago ya cambió')
    }
    else if (r.tipo==='observacion_previa') {
      const a=r.antes as {agua:string|null;pasto:string|null;electrico:string|null;conteo:number|null;conteo_categoria?:string|null;conteo_de?:number|null;novedad:string|null}
      await tx`update observacion_potrero set agua=${a.agua}::agua_estado,pasto=${a.pasto}::pasto_estado,electrico=${a.electrico}::electrico_estado,
        conteo=${a.conteo}::integer,conteo_categoria=${a.conteo_categoria??null}::categoria_animal,novedad=${a.novedad} where id=${String(r.id)} and empresa_id=${v.empresa_id}`
      // Aparte: al cambiar el conteo la base vuelve a contar, y acá vale lo que había aquella vez.
      await tx`update observacion_potrero set conteo_de=${a.conteo_de??null}::integer where id=${String(r.id)} and empresa_id=${v.empresa_id}`
    }
    else if (r.tipo==='deshacer_caravanas') await tx`select deshacer_caravanas(p_lote:=${String(r.lote)}::uuid)`
    else if (r.tipo==='alta') {
      const ids=(await tx<{animal_id:string}[]>`select animal_id from evento where empresa_id=${v.empresa_id} and tipo='alta' and datos->>'propuesta'=${String(r.propuesta)}`).map(x=>x.animal_id)
      await tx`update animal set estado='corregido' where id=any(${ids}::uuid[]) and empresa_id=${v.empresa_id} and estado='activo'`
      await tx`insert into evento(empresa_id,animal_id,tipo,fecha,nota,datos) select ${v.empresa_id},id,'nota',current_date,'Se deshizo el alta cargada por WhatsApp',${tx.json({deshace:true})}
        from animal where id=any(${ids}::uuid[]) and empresa_id=${v.empresa_id}`
    }
    else if (r.tipo==='revivir') {
      await tx`update animal set estado='activo' where id=${String(r.animalId)} and empresa_id=${v.empresa_id}`
      await tx`insert into evento(empresa_id,animal_id,tipo,fecha,nota,datos) values(${v.empresa_id},${String(r.animalId)},'nota',current_date,'Se deshizo la baja cargada por WhatsApp',${tx.json({deshace:true,vuelve_al_rodeo:true})})`
    }
    else if (r.tipo==='volver') for (const [potrero,ids] of Object.entries(r.grupos as Record<string,string[]>))
      await tx`select mover_animales(p_empresa_id:=${v.empresa_id},p_potrero_destino:=${potrero}::uuid,p_animal_ids:=${ids}::uuid[])`
    else if (r.tipo==='salida') await tx`select anular_salida(p_salida_id:=${String(r.salidaId)}::uuid)`
    // Una tarea creada por error queda anulada (no se borra: queda su historia). Si ya la cerraron, no se toca.
    else if (r.tipo==='anular_tarea') {
      const f=await tx`update campo_tarea set estado='anulada',version=version+1 where id=${String(r.id)} and empresa_id=${v.empresa_id}
        and estado in ('pendiente','aceptada') returning id`
      if (f.length!==1) throw Error('La tarea ya cambió')
    }
    else if (r.tipo==='reabrir_tarea') {
      const estado=r.estado==='aceptada'?'aceptada':'pendiente'
      const f=await tx`update campo_tarea set estado=${estado},completada_at=null,version=version+1 where id=${String(r.id)} and empresa_id=${v.empresa_id}
        and estado='completa' returning id`
      if (f.length!==1) throw Error('La tarea ya cambió')
    }
    else if (r.tipo==='estado_potrero') await tx`update potrero set estado_ciclo=${String(r.antes)}::estado_ciclo_potrero,descanso_desde=${(r.descansoAntes as string|null)??null}::date
      where id=${String(r.potreroId)} and empresa_id=${v.empresa_id}`
    else if (r.tipo==='nota_deshace'&&(r.ids as string[]).length)
      await tx`insert into evento(empresa_id,animal_id,tipo,fecha,nota,datos) select ${v.empresa_id},id,'nota',current_date,${String(r.texto)},${tx.json({deshace:true})}
        from animal where id=any(${r.ids as string[]}::uuid[]) and empresa_id=${v.empresa_id}`
    else throw Error('No se puede deshacer un paso: '+r.tipo)
  }
}
