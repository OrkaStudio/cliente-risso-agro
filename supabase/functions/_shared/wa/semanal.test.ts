import { describe, it, expect, vi } from 'vitest'
import { comandoSemanal, ejecutarEnvioSemana, horaSemanal, horarioSemanal, periodoSemana, variablesSemana, type EnvioSemanaDeps } from './semanal'
import { archivoResumen, armarResumen, botonesResumen, cruzarVentas, leyendaResumen, repetidos, textoResumen } from './semanal-resumen'
import { lineaPendiente } from './texto'
import { leerClima } from './clima-semana'
import { semanaOrkaPruebas } from './__fixtures__/semana-orka-pruebas'
import { payloadDocumento } from '../../wa-webhook/meta'

const deps = (): EnvioSemanaDeps => ({ reclamar:vi.fn(async()=>true),preparar:vi.fn(async()=>{}),listoParaEnviar:vi.fn(async()=>true),
  marcarEnviando:vi.fn(async()=>true),enviar:vi.fn(async()=>'wamid.real'),guardarEnviado:vi.fn(async()=>{}),fallo:vi.fn(async()=>{}) })

describe('semana y horario de Argentina',()=>{
  it('sábado a las 09:00 resume los siete días sábado-viernes',()=>{
    expect(periodoSemana(new Date('2026-10-17T12:00:00Z'))).toEqual({desde:'2026-10-10',hasta:'2026-10-16',corte:'2026-10-17',vencimientosHasta:'2026-10-23'})
  })
  it('antes de medianoche AR no toma el día UTC siguiente',()=>{
    expect(periodoSemana(new Date('2026-10-17T02:30:00Z')).corte).toBe('2026-10-16')
  })
  it('cruza mes y año sin perder siete días',()=>{
    expect(periodoSemana(new Date('2027-01-02T12:00:00Z')).desde).toBe('2026-12-26')
  })
  it('lunes 06:59 aún no envía',()=>expect(horarioSemanal(new Date('2026-10-19T09:59:59Z'))).toBe(false))
  it('lunes 08:59 ya está en la ventana (a las 8 para quien eligió 8 hs)',()=>expect(horaSemanal(new Date('2026-10-19T11:59:59Z'))).toBe(8))
  it('lunes 09:00 comienza el envío',()=>expect(horarioSemanal(new Date('2026-10-19T12:00:00Z'))).toBe(true))
  it('lunes 09:50 permite reintento de preparación',()=>expect(horarioSemanal(new Date('2026-10-19T12:50:00Z'))).toBe(true))
  it('lunes 11:00 y otros días no envía',()=>{
    expect(horarioSemanal(new Date('2026-10-19T14:00:00Z'))).toBe(false)
    expect(horarioSemanal(new Date('2026-10-17T12:00:00Z'))).toBe(false)
  })
  it('el lunes cubre de lunes a domingo de la semana anterior',()=>{
    expect(periodoSemana(new Date('2026-10-19T12:00:00Z'))).toEqual({desde:'2026-10-12',hasta:'2026-10-18',corte:'2026-10-19',vencimientosHasta:'2026-10-25'})
  })
})
describe('comandos explícitos del resumen',()=>{
  for (const [text,expected] of [['Activame el resumen semanal','activar'],['desactivar resumen','desactivar'],['Desactivar resumen.','desactivar'],['quiero recibir resumen semanal','activar'],
    ['desactivar resumen semanal','desactivar'],['no quiero recibir el resumen semanal','desactivar']] as const)
    it(text,()=>expect(comandoSemanal(text)).toBe(expected))
  it('no confunde cancelar una carga ni una novedad que menciona el resumen',()=>{
    expect(comandoSemanal('cancelar')).toBe(null)
    expect(comandoSemanal('En el resumen semanal me falta el potrero 5')).toBe(null)
  })
})
describe('el resumen con la semana real de Orka Pruebas (7 al 13/12)',()=>{
  const r=()=>armarResumen(semanaOrkaPruebas())
  it('tapa fija: título, rango y los tres números',()=>{
    expect(r().rango).toBe('Del 7 al 13 de diciembre')
    expect(r().panel).toEqual({lluvia:51,lluviaDonde:null,vacunos:207,pendientes:3,anotadas:semanaOrkaPruebas().cargas.reduce((a,c)=>a+c.n,0)})
    expect(r().proximo).toBe('lunes 21 de diciembre')
  })
  it('lluvia de la zona con la semana anterior y el pronóstico',()=>{
    const l=r().lluvia!
    expect(l.titulo).toBe('Llovieron 51 mm.')
    expect(l.bajada).toContain('La semana anterior, 5 mm.')
    expect(l.nota).toBe('Para esta semana se esperan **42 mm**, sobre todo el jueves.')
  })
  it('hacienda al cierre, con lo que entró, salió y murió',()=>{
    const h=r().hacienda!
    expect(h.titulo).toBe('Tenés 207 vacunos.')
    expect(h.lineas).toEqual(['Entraron 34 y vendiste 24.'])
    expect(h.mal).toBe('Murieron 2 toros en Toimil.')
    expect([h.hembras,h.machos]).toEqual([158,49])
    expect(h.otras).toBe('Además: 12 ovinos.')
  })
  it('por campo: el cambio contra el lunes y los campos vacíos nombrados',()=>{
    const c=r().hacienda!.campos!
    expect(c.filas.map(f=>[f.nombre,f.n,f.cambio])).toEqual([['La Porteña',141,-19],['Toimil',34,4],['Los Pampas',19,6],['Prueba2',11,11],['Prueba',2,2]])
    expect(c.sin).toBe('Don Gilberto y La Cubana: sin hacienda.')
  })
  it('la plata cuenta el cobro como la venta que fue',()=>{
    const p=r().plata!
    expect([p.titulo,p.bajada]).toEqual(['Cobraste 7 vacas.','Es la venta del 7/12.'])
    expect([p.entro,p.gasto,p.gastoAntes]).toEqual([9_800_000,440_000,24_375_000])
  })
  it('pendientes: ventas sin cobro, la factura cargada dos veces y la tarea vencida',()=>{
    expect(r().pendientes!.items.map(({titulo,detalle})=>({titulo,detalle}))).toEqual([
      {titulo:'¿Cobraste estas 2 ventas?',detalle:'3 vaquillonas el 7/12 y 14 vacas el 9/12. No tienen cobro anotado.'},
      {titulo:'Pago cargado dos veces',detalle:'Veterinaria El Ombu, $275 mil del 27/11. Si es un error, pagás $275 mil menos.'},
      {titulo:'Fumigar quedó sin hacer.',detalle:'Don Gilberto. Vencía el sábado 12/12.'},
    ])
  })
  it('lo que viene y lo atrasado',()=>{
    const {viene,atrasado}=r()
    expect(viene!.titulo).toBe('El viernes pagás $3,25 M.')
    expect(viene!.hito).toEqual({dia:'Vie',num:18,que:'Camioneta',detalle:'Cuota 6 de 6'})
    expect(viene!.resto).toBe('Hasta el 13 de enero hay **4 pagos más por $711 mil** y ningún cobro anotado.')
    expect(atrasado).toEqual({titulo:'Tenés plata atrasada.',bajada:'Debés más de lo que te deben. Lo más viejo es del 6 de agosto.',debes:71_060_000,teDeben:47_900_000})
  })
  it('ningún título pasa de un renglón',()=>{
    const x=r()
    for (const t of [x.lluvia!.titulo,x.hacienda!.titulo,x.plata!.titulo,x.pendientes!.titulo,x.viene!.titulo,x.atrasado!.titulo]) expect(t.length).toBeLessThanOrEqual(26)
  })
})
describe('lo que aparece sólo si pasa',()=>{
  it('un alquiler sin monto se dice en kilos y no suma pesos inventados (Lau, 21/12)',()=>{
    const s=semanaOrkaPruebas();s.tareas=[];s.eventos=[];s.cobrosVenta=[]
    const alq={...s.pendientes[0],tipo:'gasto' as const,monto:0,contraparte:null,categoria:'Alquiler de campo',descripcion:'Alquiler La Loma · 70 kg de novillo · hasta 20/12/2027 (cuota 1/4)'}
    s.pendientes=[{...alq,vence:s.periodo.corte}]
    expect(armarResumen(s).viene!.titulo).toBe('Hoy pagás el alquiler.')
    // Vencido y sin monto: no puede decir «Estás al día».
    s.pendientes=[{...alq,vence:'2026-08-06'}]
    const r=armarResumen(s)
    expect(r.viene!.alDia).toBeUndefined()
    expect(r.atrasado).toEqual({titulo:'Tenés un pago atrasado.',bajada:'Alquiler La Loma: debés 70 kg de novillo desde el 6 de agosto. Cuando lo pagues, mandame cuánto fue en pesos.',debes:0,teDeben:0})
  })
  it('semana sin nada que vencer ni atrasos: un solo bloque «al día»',()=>{
    const s=semanaOrkaPruebas();s.pendientes=[];s.tareas=[];s.eventos=[];s.cobrosVenta=[]
    const r=armarResumen(s)
    expect(r.viene).toEqual({titulo:'Estás al día.',alDia:true,hito:null,resto:'Esta semana no vence nada y no hay plata atrasada.'})
    expect(r.atrasado).toBeNull();expect(r.pendientes).toBeNull();expect(r.panel.pendientes).toBe(0)
  })
  it('sin clima: la lluvia sale sólo con el pluviómetro, o no sale',()=>{
    const s=semanaOrkaPruebas();s.clima=null
    expect(armarResumen(s).lluvia).toBeNull()
    s.lluviaManual=[{campo:'Toimil',mm:30,mediciones:1}]
    expect(armarResumen(s).lluvia!.titulo).toBe('Anotaste 30 mm.')
  })
  it('un solo campo: se nombra y no hay lista por campo',()=>{
    const s=semanaOrkaPruebas();s.campos=['La Porteña'];s.hacienda=s.hacienda.map(h=>({...h,campo:'La Porteña'}))
    const h=armarResumen(s).hacienda!
    expect(h.lineas[0]).toBe('Todos en La Porteña.');expect(h.campos).toBeNull()
  })
  it('hasta 6 campos van todos en filas; con más, el resto dice qué es',()=>{
    const s=semanaOrkaPruebas();s.hacienda.push({campo:'Don Gilberto',categoria:'vaca',cabezas:2,antes:2})
    const c=armarResumen(s).hacienda!.campos!
    expect(c.filas.map(f=>f.nombre)).toContain('Don Gilberto');expect(c.resto).toBeNull();expect(c.sin).toBe('La Cubana: sin hacienda.')
    s.campos.push('Extra');s.hacienda.push({campo:'Extra',categoria:'vaca',cabezas:1,antes:1},{campo:'La Cubana',categoria:'vaca',cabezas:3,antes:3})
    expect(armarResumen(s).hacienda!.campos!.resto).toBe('Y 3 campos más, con 5 vacunos entre todos.')
  })
  it('pedido un jueves, el próximo resumen sigue siendo el lunes',()=>{
    const s=semanaOrkaPruebas();s.periodo={desde:'2026-12-10',hasta:'2026-12-16',corte:'2026-12-17',vencimientosHasta:'2026-12-23'}
    expect(armarResumen(s).proximo).toBe('lunes 21 de diciembre')
  })
  it('1.000 animales se leen igual: los textos no crecen con el tamaño',()=>{
    const s=semanaOrkaPruebas();s.hacienda=s.hacienda.map(h=>({...h,cabezas:h.cabezas*10,antes:h.antes*10}))
    expect(armarResumen(s).hacienda!.titulo).toBe('Tenés 2.070 vacunos.')
  })
  it('varias personas: cada una con su puesto, hasta cuatro y el resto junto',()=>{
    const s=semanaOrkaPruebas()
    s.cargas=['Ana','Beto','Caro','Dani','Eli'].map((nombre,i)=>({nombre,rol:'Peón',canal:'whatsapp' as const,n:10-i}))
    const g=armarResumen(s).gente
    expect(g.bajada).toBe('Todo esto salió de lo que cargaron entre 5 personas.')
    expect(g.personas.map(p=>p.puesto)).toEqual(['Peón','Peón','Peón','Peón']);expect(g.mas).toBe('Y 1 persona más con 6.')
  })
  it('una venta cobrada dentro de los 7 días no queda pendiente',()=>{
    const s=semanaOrkaPruebas();s.cobrosVenta.push({fecha:'2026-12-12',campo:'La Porteña'})
    expect(cruzarVentas(s).sin.map(v=>[v.fecha,v.n])).toEqual([['2026-12-07',2],['2026-12-07',1]])
  })
  it('la misma factura con otra descripción cuenta como repetida; cuotas de fechas distintas no',()=>{
    expect(repetidos(semanaOrkaPruebas().pendientes).map(g=>g.length)).toEqual([2])
  })
})
describe('si el PDF falla, el mismo resumen en texto',()=>{
  it('lleva lo mismo, con negritas de WhatsApp y sin marcas sueltas',()=>{
    const t=textoResumen(armarResumen(semanaOrkaPruebas()))
    for (const x of ['*Resumen semanal · Orka Pruebas*','*Llovieron 51 mm.*','se esperan *42 mm*','*Tenés 207 vacunos.*','Murieron 2 toros en Toimil.','• La Porteña: 141 (−19)','*Cobraste 7 vacas.*','• ¿Cobraste estas 2 ventas?','Vie 18: Camioneta, Cuota 6 de 6.','*Tenés plata atrasada.*','El próximo resumen te llega el lunes 21 de diciembre.'])
      expect(t).toContain(x)
    expect(t).not.toContain('**')
  })
})
describe('lluvia de la zona',()=>{
  const time=Array.from({length:22},(_,i)=>`2026-12-${String(i).padStart(2,'0')}`).map((_,i)=>{const d=new Date(Date.UTC(2026,10,30+i));return d.toISOString().slice(0,10)})
  it('separa la semana anterior, la semana y el pronóstico',()=>{
    const mm=time.map((_,i)=>i)
    const c=leerClima({time,mm},'2026-12-14')!
    expect(c.semana).toEqual([7,8,9,10,11,12,13]);expect(c.antes).toBe(0+1+2+3+4+5+6);expect(c.pronostico).toEqual([14,15,16,17,18,19,20])
  })
  it('un día faltante deja la lluvia sin dato, no en cero',()=>{
    const mm=time.map((_,i)=>i===10?null:1)
    expect(leerClima({time,mm},'2026-12-14')).toBeNull()
  })
})
describe('documento de Meta',()=>{
  it('el pedido del usuario usa documento privado por media ID',()=>{
    const p=payloadDocumento('549000','media-id','resumen.pdf','Tu resumen')
    expect(p.type).toBe('document');expect(p.document).toEqual({id:'media-id',filename:'resumen.pdf',caption:'Tu resumen'})
  })
  it('el envío automático usa plantilla con encabezado DOCUMENT',()=>{
    const p=payloadDocumento('549000','media-id','resumen.pdf','','tropero_resumen_semanal')
    expect(p.type).toBe('template')
    expect(p.template).toEqual({name:'tropero_resumen_semanal',language:{code:'es_AR'},components:[{type:'header',parameters:[{type:'document',document:{id:'media-id',filename:'resumen.pdf'}}]}]})
  })
  it('util_resumen_semanal_v1 lleva campo y fechas en el cuerpo, sin saltos de línea',()=>{
    const vars=variablesSemana('La  Porteña\n',periodoSemana(new Date('2026-12-08T12:00:00Z')))
    expect(vars).toEqual(['La  Porteña\n','01/12','07/12'])
    const p=payloadDocumento('549000','media-id','resumen.pdf','','util_resumen_semanal_v1',vars)
    expect((p.template as {components:unknown[]}).components[1]).toEqual({type:'body',parameters:[{type:'text',text:'La Porteña'},{type:'text',text:'01/12'},{type:'text',text:'07/12'}]})
  })
})
describe('envío sin duplicar',()=>{
  it('una ejecución ya reclamada no envía nada',async()=>{
    const d=deps();d.reclamar=vi.fn(async()=>false)
    expect(await ejecutarEnvioSemana(d)).toBe('ocupado');expect(d.enviar).not.toHaveBeenCalled()
  })
  it('guarda wamid tras enviar una sola vez',async()=>{
    const d=deps();expect(await ejecutarEnvioSemana(d)).toBe('enviado')
    expect(d.enviar).toHaveBeenCalledTimes(1);expect(d.guardarEnviado).toHaveBeenCalledWith('wamid.real')
  })
  it('una falla de PDF/media queda como preparación reintentable',async()=>{
    const d=deps();d.preparar=vi.fn(async()=>{throw Error('pdf')})
    expect(await ejecutarEnvioSemana(d)).toBe('fallo');expect(d.enviar).not.toHaveBeenCalled();expect(d.fallo).toHaveBeenCalledWith('preparacion',expect.any(Error))
  })
  it('baja durante preparación evita el envío',async()=>{
    const d=deps();d.listoParaEnviar=vi.fn(async()=>false)
    expect(await ejecutarEnvioSemana(d)).toBe('baja');expect(d.enviar).not.toHaveBeenCalled()
  })
  it('si se pierde el turno o hay baja al marcar el envío no entrega el documento',async()=>{
    const d=deps();d.marcarEnviando=vi.fn(async()=>false)
    expect(await ejecutarEnvioSemana(d)).toBe('baja');expect(d.enviar).not.toHaveBeenCalled()
  })
  it('un timeout al enviar no habilita repetición automática',async()=>{
    const d=deps();d.enviar=vi.fn(async()=>{throw Error('network timeout')})
    expect(await ejecutarEnvioSemana(d)).toBe('fallo');expect(d.fallo).toHaveBeenCalledWith('envio',expect.any(Error))
  })
  it('si se pierde la confirmación de registro tras enviar el resultado sigue incierto',async()=>{
    const d=deps();d.guardarEnviado=vi.fn(async()=>{throw Error('db')})
    expect(await ejecutarEnvioSemana(d)).toBe('fallo');expect(d.enviar).toHaveBeenCalledTimes(1);expect(d.fallo).toHaveBeenCalledWith('envio',expect.any(Error))
  })
})

describe('el mensaje que acompaña al PDF',()=>{
  it('dice lo principal y el archivo tiene un nombre legible',()=>{
    const r=armarResumen(semanaOrkaPruebas())
    expect(leyendaResumen(r)).toBe(`📊 *Tu semana, del 7 al 13 de diciembre*

🐄 219 animales: 207 vacunos y 12 ovinos
📅 Vencido: debés $71.060.000 y te deben $47.900.000

*Para revisar*
• 2 ventas sin el cobro anotado
• Una factura cargada dos veces: Veterinaria El Ombu, $275 mil
• Fumigar en Don Gilberto, vencida el 12/12

Adentro del PDF está el detalle.`)
    expect(archivoResumen('Orka Pruebas','2026-12-10','2026-12-16')).toBe('Resumen semanal Orka Pruebas, 10 al 16 dic.pdf')
    expect(archivoResumen('Risso / Agro','2026-12-28','2027-01-03')).toBe('Resumen semanal Risso Agro, 28 dic al 3 ene.pdf')
  })
})

describe('cargas sin terminar, legibles',()=>{
  it('nunca «$ ?» ni puntos sueltos',()=>{
    expect(lineaPendiente('$ 20.000.000 a cobrar, Venta de hacienda · La Porteña · 09/12')).toBe('• Venta de hacienda en La Porteña, 09/12: $20.000.000 a cobrar')
    expect(lineaPendiente('$ ? a cobrar, Venta de hacienda · La Porteña · 09/12')).toBe('• Venta de hacienda en La Porteña, 09/12: a cobrar, falta el monto')
    expect(lineaPendiente('monto por indicar, cobrado, Venta de hacienda · La Porteña · 07/12')).toBe('• Venta de hacienda en La Porteña, 07/12: cobrado, falta el monto')
    expect(lineaPendiente('Lluvia de 12 mm · Toimil · 15/12')).toBe('• Lluvia de 12 mm en Toimil, 15/12')
    expect(lineaPendiente('Tarea: arreglar el molino · 15/12')).toBe('• Tarea: arreglar el molino del 15/12')
  })
})

describe('el alquiler en kilos en el resumen (22/12)',()=>{
  const periodo = periodoSemana(new Date('2026-12-21T15:00:00-03:00'))
  const alq = (vence: string, cuota: number) => ({ id:'a'+cuota, tipo:'gasto' as const, monto:0, descripcion:`Alquiler La Loma · 70 kg de novillo (1/ha por mes) · hasta 30/11/2027 (cuota ${cuota}/12)`, contraparte:null, categoria:'Alquiler de campo', fecha:vence, vence })
  const semana = (pendientes: ReturnType<typeof alq>[]) => armarResumen({ ...semanaOrkaPruebas(), periodo, ve:undefined, pendientes, plata:[] })
  it('atrasado sólo en kilos: sin «$0», qué es, cuánto y desde cuándo',()=>{
    const r = semana([alq('2026-12-10',1)])
    expect(r.atrasado).toEqual({ titulo:'Tenés un pago atrasado.', bajada:'Alquiler La Loma: debés 70 kg de novillo desde el 10 de diciembre. Cuando lo pagues, mandame cuánto fue en pesos.', debes:0, teDeben:0 })
    expect(textoResumen(r)).not.toContain('$0. Te deben')
  })
  it('atrasado en pesos y en kilos: los kilos van en palabras, al lado',()=>{
    const r = semana([alq('2026-12-10',1), { ...alq('2026-12-05',9), id:'p', monto:350000, descripcion:'Veterinaria' }])
    expect(r.atrasado?.debes).toBe(350000)
    expect(r.atrasado?.bajada).toBe('Lo más viejo es del 5 de diciembre. Además debés 70 kg de novillo.')
  })
  it('vence esta semana: el nombre arriba y lo pactado abajo, sin el contrato',()=>{
    const r = semana([alq(periodo.corte,2)])
    expect(r.viene?.titulo).toBe('Hoy pagás el alquiler.')
    expect(r.viene?.hito).toMatchObject({ que:'La Loma', detalle:'70 kg de novillo' })
  })
})

describe('ronda 9: el mensaje se adapta a cada cuenta (24/12)',()=>{
  const semanas=[{id:'wasem|2026-12-07|x',titulo:'Semana pasada'},{id:'wasem|elegir|x',titulo:'Elegir semana'}]
  const id='00000000-0000-4000-8000-000000000001'
  const s=(x:Partial<ReturnType<typeof semanaOrkaPruebas>>={})=>({...semanaOrkaPruebas(),...x})
  it('cada cosa para revisar trae su botón, sin títulos repetidos ni más de tres',()=>{
    const rep=(n:number)=>({id:'p'+n,misma:true,veces:2,gasto:true,quien:'Veterinaria El Ombu',monto:275_400,fecha:'2026-11-27',pagada:false})
    const r=armarResumen(s({eventos:[],repetidos:[rep(1),rep(2)],tareas:[{id,descripcion:'Fumigar',campo:'Don Gilberto',vence:'2026-12-12'}]}))
    expect(botonesResumen(r,semanas)).toEqual([{id:'wac|dup|p1',titulo:'Ver la factura'},{id:'watarea|ver|'+id,titulo:'Ver la tarea'},semanas[0]])
    for(const b of botonesResumen(r,semanas))expect([...b.titulo].length).toBeLessThanOrEqual(20)
  })
  it('lo que alguien ya dijo que son pagos distintos no vuelve a aparecer',()=>{
    expect(leyendaResumen(armarResumen(s({repetidos:[]})))).not.toContain('dos veces')
  })
  it('sin Plata ni Hacienda: la lluvia dice dónde, y el aviso trae el potrero',()=>{
    const r=armarResumen(s({ve:{campos:true,hacienda:false,plata:false},hacienda:[],plata:[],pendientes:[],eventos:[],tareas:[],climaCampo:'La Porteña',
      lluviaCampos:[{campo:'La Porteña',mm:8},{campo:'La Cubana',mm:12},{campo:'Toimil',mm:0}],avisos:[{potreroId:id,potrero:'7B',campo:'La Porteña',texto:'bebedero bajo',hace:1}]}))
    expect(leyendaResumen(r)).toBe('📊 *Tu semana, del 7 al 13 de diciembre*\n\n🌧️ Donde más llovió: La Cubana, 12 mm\n\n*Para revisar*\n• 7B de La Porteña: bebedero bajo\n\nAdentro del PDF está el detalle.')
    expect(botonesResumen(r,semanas)[0]).toEqual({id:'wac|potrero|'+id,titulo:'Ver el 7B'})
    expect(r.panel.lluviaDonde).toBe('La Porteña')
    expect(r.lluvia!.bajada).toContain('En La Porteña.');expect(r.lluvia!.bajada).toContain('En La Cubana, 12 mm. En Toimil no llovió.')
    expect(r.lluvia!.nota).toContain('en La Porteña')
  })
  it('la lluvia según los campos: uno solo no se nombra; todos iguales, ninguno o alguno sin ubicar se dicen',()=>{
    const l=(x:object)=>armarResumen(s(x)).leyenda.lluvia
    expect(l({campos:['La Porteña'],climaCampo:'La Porteña',lluviaCampos:[{campo:'La Porteña',mm:51}]})).toBe('🌧️ Llovieron 51 mm')
    const dos=(a:number,b:number)=>({campos:['A','B'],climaCampo:'A',lluviaCampos:[{campo:'A',mm:a},{campo:'B',mm:b}]})
    expect(l(dos(9,9))).toBe('🌧️ Llovieron 9 mm en todos tus campos')
    expect(l(dos(0,0))).toBe('☀️ No llovió en ningún campo')
    expect(l({campos:['A','B','C'],climaCampo:'A',lluviaCampos:[{campo:'A',mm:0},{campo:'B',mm:0}]})).toBe('☀️ No llovió en A y B')
    expect(l({campos:['A','B'],climaCampo:'A',lluviaCampos:[{campo:'A',mm:7}]})).toBe('🌧️ En A llovieron 7 mm')
    expect(l({campos:['A','B'],clima:null,lluviaCampos:[]})).toBeNull()
  })
  it('un cobro de venta anotado pero sin cobrar no dice «Cobraste»',()=>{
    const b=semanaOrkaPruebas(),r=armarResumen({...b,plata:[],cobrosVenta:b.cobrosVenta.map(c=>({...c,cobrado:false}))})
    expect(r.plata!.titulo).toBe('Sin pagos ni cobros.')
  })
  it('una cuenta de un campo, al día y recién empezada: corto y sin inventar',()=>{
    const r=armarResumen(s({campos:['El Solo'],hacienda:[],plata:[],pendientes:[],eventos:[],tareas:[],cobrosVenta:[],clima:null}))
    expect(leyendaResumen(r)).toBe('📊 *Tu semana, del 7 al 13 de diciembre*\n\n✅ No quedó nada para revisar\n\nAdentro del PDF está el detalle.')
    expect(botonesResumen(r,semanas)).toEqual(semanas)
  })
})
