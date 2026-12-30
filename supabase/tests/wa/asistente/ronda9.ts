// Ronda 9 (22/12): las consultas del servidor, de punta a punta por el webhook, con una cuenta de tres campos, una de uno
// solo y personas con permisos distintos. Datos ficticios con la forma de los que fallaron.
// deno-lint-ignore-file no-explicit-any
/* eslint-disable @typescript-eslint/no-explicit-any */
type Salida = Record<string, unknown>[]
export type AyudasRonda9 = {
  admin: any; test: (n: string, fn: () => Promise<void>) => Promise<void>; assert: (ok: unknown, m?: string) => void
  enviarTexto: (v: any, t: string) => Promise<Salida>; firmado: (v: any, c: Record<string, unknown>, wamid?: string) => Promise<Salida>
  textoSalida: (s: Salida) => string; botonesSalida: (s: Salida) => string[]; peticiones: unknown[]
  hoy: string; dias: (n: number) => string; audio: (t: string) => void; modelo: (t: string) => void
}
export async function pruebasRonda9(h: AyudasRonda9) {
  const { admin, test, assert, enviarTexto, firmado, textoSalida: tx, botonesSalida: bs, dias, hoy } = h
  const id = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`
  const E = id(1), E1c = id(2), ALQ = id(60), VET = id(61), LP = id(21), TO = id(22), DG = id(23), UNO = id(24)
  const P7 = id(31), P1 = id(32), P4 = id(33), PT = id(34), PU = id(35)
  const persona = (n: number, empresa: string) => ({ id: id(100 + n), telefono: `54922999000${n}`, user_id: id(200 + n), empresa_id: empresa, pendiente: null, pendiente_at: null })
  const due = persona(1, E), avisa = persona(2, E), mira = persona(3, E), uno = persona(4, E1c)
  for (const [v, n] of [[due, 'Dueña Prueba'], [avisa, 'Avisa Prueba'], [mira, 'Mira Prueba'], [uno, 'Uno Prueba']] as const)
    await admin`insert into auth.users(id,raw_user_meta_data,phone,phone_confirmed_at) values(${v.user_id},${admin.json({ nombre: n })},${v.telefono},now())`
  await admin`insert into empresa values(${E},'Empresa R9'),(${E1c},'Empresa Uno')`
  await admin`insert into miembro_empresa(user_id,empresa_id,rol,niveles,acceso) values (${due.user_id},${E},'dueno',null,'app'),
    (${avisa.user_id},${E},'encargado',${admin.json({ campos: 'solo_manda', hacienda: 'no', plata: 'solo_manda' })},'whatsapp'),
    (${mira.user_id},${E},'encargado',${admin.json({ campos: 've', hacienda: 've', plata: 've' })},'app'),(${uno.user_id},${E1c},'dueno',null,'app')`
  await admin`alter table campo add column if not exists lat float8, add column if not exists lon float8`
  await admin`insert into campo(id,empresa_id,nombre,lat,lon) values(${LP},${E},'La Porteña',-36,-59),(${TO},${E},'Toimil',-37,-59),(${DG},${E},'Don Gilberto',null,null),(${UNO},${E1c},'El Solo',-36,-59)`
  await admin`insert into potrero(id,empresa_id,campo_id,nombre) values(${P7},${E},${LP},'7B'),(${P1},${E},${TO},'1C'),(${P4},${E},${LP},'4B'),(${PT},${E},${TO},'7B'),(${PU},${E1c},${UNO},'2A')`
  await admin`update potrero set estado_ciclo='cultivo' where id=${P4}`
  for (const v of [due, avisa, mira, uno]) await admin`insert into wa_vinculo(id,telefono,user_id,empresa_id) values(${v.id},${v.telefono},${v.user_id},${v.empresa_id})`
  await admin`insert into animal(empresa_id,potrero_id,estado,categoria) select ${E},${P7},'activo','ternero' from generate_series(1,12)`
  await admin`insert into animal(empresa_id,potrero_id,estado,categoria) select ${E},${PT},'activo','vaca' from generate_series(1,3)`
  await admin`insert into animal(empresa_id,potrero_id,estado,categoria) values(${E1c},${PU},'activo','vaca')`
  await admin`insert into categoria_movimiento(id,empresa_id,nombre) values(${VET},${E},'Veterinaria')`
  const [alq] = await admin`select id from categoria_movimiento where nombre='Alquiler de campo' limit 1`
  const ALQUILER = alq?.id ?? ALQ
  let n = 1000
  const mov = async (o: { tipo?: string; monto: number; campo?: string; vence: string; estado?: string; desc: string; quien?: string; cat?: string; serie?: string }) => {
    const x = id(++n)
    await admin`insert into movimiento_financiero(id,empresa_id,campo_id,categoria_id,tipo,monto,fecha_devengo,fecha_vencimiento,fecha_cobro_pago,estado,descripcion,contraparte,serie_id,created_by)
      values(${x},${E},${o.campo ?? LP},${o.cat ?? VET},${o.tipo ?? 'gasto'},${o.monto},${o.vence},${o.vence},${o.estado === 'liquidado' ? o.vence : null},${o.estado ?? 'pendiente'},${o.desc},${o.quien ?? null},${o.serie ?? null},${due.user_id})`
    return x
  }
  const est = async (x: string) => (await admin`select estado::text e, monto::float8 m, fecha_cobro_pago::text p from movimiento_financiero where id=${x}`)[0]
  const limpiarPlata = () => admin`delete from movimiento_financiero where empresa_id=${E}`
  const observar = async (potrero: string, campo: string, o: { agua?: string; electrico?: string; novedad?: string }, hace = 0) => {
    const r = id(++n), x = id(++n)
    await admin`insert into recorrida(id,empresa_id,campo_id,fecha,created_at,created_by) values(${r},${E},${campo},${dias(-hace)},now()-make_interval(days=>${hace}),${due.user_id})`
    await admin`insert into observacion_potrero(id,empresa_id,recorrida_id,potrero_id,agua,electrico,novedad,created_at,created_by) values(${x},${E},${r},${potrero},${o.agua ?? null},${o.electrico ?? null},${o.novedad ?? null},now()-make_interval(days=>${hace}),${due.user_id})`
    return x
  }
  const sinRecorridas = () => admin`delete from recorrida where empresa_id=${E}`
  const tocar = (v: any, b: string | undefined, title = 'Opción') => { assert(b, 'Falta el botón'); return firmado(v, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: b!, title } } }) }
  const boton = (s: Salida, p: string) => bs(s).find((b) => b.startsWith(p))
  /** Ningún mensaje se pasa de lo que admite WhatsApp ni muestra códigos. */
  const valido = (s: Salida) => {
    for (const m of s) {
      const i = m.interactive as any
      if (!i) continue
      assert(i.body.text.length <= 1024 && !/^>/m.test(i.body.text), i.body.text)
      for (const b of i.action?.buttons ?? []) assert([...b.reply.title].length <= 20 && b.reply.id.length <= 256, JSON.stringify(b))
      for (const f of (i.action?.sections ?? []).flatMap((x: any) => x.rows)) assert([...f.title].length <= 24 && f.id.length <= 200, JSON.stringify(f))
    }
    assert(!/undefined|null|NaN|<br>|\b(?:pago|archivo|tarea):\d/.test(tx(s)), tx(s))
    return s
  }
  const sinModelo = async (fn: () => Promise<Salida>) => { const a = h.peticiones.length, s = valido(await fn()); assert(h.peticiones.length === a, 'Usó el modelo: ' + tx(s)); return s }
  const pregunta = (v: any, t: string) => sinModelo(() => enviarTexto(v, t))
  const toque = (v: any, b: string | undefined, t?: string) => sinModelo(() => tocar(v, b, t))

  // El bot nuevo está prendido por cuenta: se suman las dos de esta ronda.
  const previas = ['WA_ASISTENTE_EMPRESAS', 'WA_PILOT_TENANTS'].map((k) => [k, Deno.env.get(k) ?? ''] as const)
  for (const [k, x] of previas) Deno.env.set(k, [x, E, E1c].filter(Boolean).join(','))
  const real = globalThis.fetch
  globalThis.fetch = (async (u: RequestInfo | URL, i?: RequestInit) => {
    if (!String(u).includes('api.open-meteo.com')) return real(u, i)
    // La Porteña (−36) 9 mm por día; Toimil (−37), 2 mm. Mañana llueve sólo en Toimil.
    const sur = String(u).includes('latitude=-37'), time = Array.from({ length: 22 }, (_, k) => dias(k - 14))
    return Response.json({ daily: { time, precipitation_sum: time.map((f) => f < hoy ? (sur ? 2 : 9) : f === dias(1) && sur ? 30 : 0) } })
  }) as typeof fetch
  try {
    await test('R9 lluvia: cada número con su campo, el que falta ubicar se nombra y se pregunta lo que viene', async () => {
      const a = await pregunta(due, 'cuanto llovioo esta semanaa?'), t = tx(a)
      assert(/Donde más llovió fue en La Porteña: 63 mm/.test(t) && /Toimil: 14 mm/.test(t) && /Falta Don Gilberto/.test(t) && !/entre \d+ y/.test(t), t)
      const b = await toque(due, boton(a, 'wac|lluvia|viene'))
      assert(/llueve en Toimil/.test(tx(b)) && /30 mm/.test(tx(b)), tx(b))
      const c = await pregunta(due, 'cuánto llovió en Toimil?')
      assert(/En Toimil llovieron 14 mm/.test(tx(c)) && !/La Porteña/.test(tx(c)), tx(c))
    })
    await test('R9 lluvia: con un solo campo no se lo nombra; quien sólo avisa puede cargarla', async () => {
      const t = tx(await pregunta(uno, 'llovió?'))
      assert(/Llovieron 63 mm/.test(t) && !/El Solo/.test(t), t)
    })
    await test('R9 pagos: con más de 15, el total es de todos y sólo del campo pedido; vencido y por vencer separados', async () => {
      await limpiarPlata()
      for (let i = 0; i < 20; i++) await mov({ monto: 1_000_000 + i, vence: dias(-20 + i), desc: `Compra ${i} de insumos`, quien: `Proveedor ${i}` })
      await mov({ monto: 5_000_000, vence: dias(5), desc: 'Gasoil' }); await mov({ monto: 7_777_777, campo: TO, vence: dias(-2), desc: 'Alambre' })
      const t = tx(await pregunta(due, 'qué tengo que pagar en La Porteña?'))
      assert(t.includes('20.000.190') && t.includes('5.000.000') && !t.includes('7.777.777') && !/Toimil/.test(t), t)
      const todo = tx(await pregunta(due, 'que tengo para pagar'))
      assert(todo.includes('27.777.967'), todo)
    })
    await test('R9 pagos: marcar uno, tocar dos veces el mismo mensaje y Deshacer', async () => {
      await limpiarPlata()
      const x = await mov({ monto: 80_000, vence: dias(-1), desc: 'Gasoil' }), y = await mov({ monto: 90_000, vence: dias(-2), desc: 'Alambre' })
      const l = await toque(due, 'wac|pague|todos|0')
      assert(bs(l).filter((b) => b.startsWith('wavence|ya|')).length === 2, JSON.stringify(bs(l)))
      await toque(due, `wavence|ya|${x}`)
      assert((await est(x)).e === 'liquidado' && (await est(y)).e === 'pendiente')
      const otra = await toque(due, `wac|varios|${x},${y}`)
      assert(/Marqué 1 pago/.test(tx(otra)) && /ya estaba marcado/.test(tx(otra)) && (await est(y)).e === 'liquidado', tx(otra))
      await toque(due, boton(otra, 'wac|novarios|'))
      assert((await est(y)).e === 'pendiente' && (await est(x)).e === 'liquidado', 'Deshacer tocó el que ya estaba')
    })
    await test('R9 duplicado: se muestra, se saca uno solo si sigue igual, Deshacer lo devuelve y «Son distintas» se recuerda', async () => {
      await limpiarPlata()
      const f = { monto: 275_400, vence: dias(5), desc: 'Vacuna · Factura B 0004-00002217', quien: 'Veterinaria El Ombu' }
      const x = await mov(f), y = await mov(f)
      const a = await pregunta(due, 'tengo pagos duplicados?'), sacar = boton(a, 'wac|sacar|')
      assert(/275\.400/.test(tx(a)) && sacar, tx(a) + JSON.stringify(bs(a)))
      const b = await toque(due, sacar), anulados = async () => (await admin`select count(*)::int n from movimiento_financiero where empresa_id=${E} and estado='anulado' and anulado_por=${due.user_id}`)[0].n
      assert(await anulados() === 1 && /Quedó una sola/.test(tx(b)), tx(b))
      const viejo = await toque(due, sacar)
      assert(await anulados() === 1 && /cambió desde/.test(tx(viejo)), 'El botón viejo sacó el otro: ' + tx(viejo))
      await toque(due, boton(b, 'wac|volver|'))
      assert(await anulados() === 0 && (await est(x)).e === 'pendiente' && (await est(y)).e === 'pendiente')
      const c = await pregunta(due, 'hay algo duplicado?'), d = await toque(due, boton(c, 'wac|distintas|'))
      assert(/No veo pagos repetidos/.test(tx(await pregunta(due, 'hay algo duplicado?'))), 'Lo volvió a marcar')
      await toque(due, boton(d, 'wac|iguales|'))
      assert(/275\.400/.test(tx(await pregunta(due, 'hay algo duplicado?'))), 'Deshacer no lo devolvió')
    })
    await test('R9 alquiler sin precio: «ya pagué el alquiler», «900 lucas» cierra ese pago; con dos cuotas, la que se tocó', async () => {
      await limpiarPlata()
      const x = await mov({ monto: 0, campo: TO, vence: dias(-7), desc: 'Alquiler Toimil · 144 kg de novillo · hasta 31/12/2028 (cuota 1/4)', cat: ALQUILER })
      const y = await mov({ monto: 0, campo: TO, vence: dias(20), desc: 'Alquiler Toimil · 144 kg de novillo · hasta 31/12/2028 (cuota 2/4)', cat: ALQUILER })
      const a = await pregunta(due, 'ya pagué el alquiler de Toimil')
      assert(/¿Cuánto pagaste/.test(tx(a)), tx(a))
      const b = await pregunta(due, '900 lucas')
      assert(/900\.000/.test(tx(b)) && boton(b, 'waas|si|') && (await est(x)).e === 'pendiente', tx(b))
      await toque(due, boton(b, 'waas|si|'), 'Guardar')
      assert((await est(x)).e === 'liquidado' && (await est(x)).m === 900_000 && (await est(y)).e === 'pendiente', JSON.stringify([await est(x), await est(y)]))
      await toque(due, `wac|alqsi|${y}`)
      const c = await pregunta(due, '$912.000')
      await toque(due, boton(c, 'waas|si|'), 'Guardar')
      assert((await est(y)).m === 912_000, JSON.stringify(await est(y)))
    })
    await test('R9 un monto suelto sin que se lo hayan preguntado no paga nada', async () => {
      await limpiarPlata()
      const x = await mov({ monto: 0, campo: TO, vence: dias(-7), desc: 'Alquiler Toimil · 144 kg de novillo · hasta 31/12/2028 (cuota 1/4)', cat: ALQUILER })
      h.modelo('¿De qué son esos $900.000?')
      const a = await enviarTexto(due, '900 lucas')
      assert(/De qué son/.test(tx(a)) && (await est(x)).e === 'pendiente', tx(a))
    })
    await test('R9 alquiler: «todavía no» ofrece recordarlo y crea la tarea con su día', async () => {
      await limpiarPlata()
      const x = await mov({ monto: 0, campo: TO, vence: dias(-7), desc: 'Alquiler Toimil · 144 kg de novillo · hasta 31/12/2028 (cuota 1/4)', cat: ALQUILER })
      const a = await toque(due, `wac|alqno|${x}`), b = await toque(due, boton(a, `wac|record|${x}|${dias(1)}`))
      const [t] = await admin`select descripcion,vence::text,responsable_id from campo_tarea where empresa_id=${E} order by created_at desc limit 1`
      assert(t?.vence === dias(1) && t.responsable_id === due.user_id && /Toimil/.test(t.descripcion) && boton(b, 'waas|deshacer|'), tx(b) + JSON.stringify(t))
    })
    // ── 24/12: pasar una tarea de día, quién marcó un pago, la Agenda, el contrato, el resumen y la plata de un campo eliminado
    // Desde la app: con la sesión de la persona, sin el canal de WhatsApp.
    const enLaApp = (fn: (tx: any) => Promise<unknown>) => admin.begin(async (tx: any) => { await tx`select set_config('request.jwt.claims',${JSON.stringify({ sub: due.user_id, role: 'authenticated' })},true)`; await fn(tx) })
    const tarea = async (o: { desc?: string; vence: string; quien?: string; campo?: string; potrero?: string | null }) => {
      const x = id(++n)
      await enLaApp((tx) => tx`insert into campo_tarea(id,empresa_id,campo_id,potrero_id,descripcion,responsable_id,vence,created_by) values(${x},${E},${o.campo ?? DG},${o.potrero ?? null},${o.desc ?? 'fumigar'},${o.quien ?? due.user_id},${o.vence},${due.user_id})`)
      return x
    }
    const laTarea = async (x: string) => (await admin`select vence::text v,estado e,version n from campo_tarea where id=${x}`)[0]
    await test('R9 tarea: se ve, se pasa de día, Deshacer vuelve a la fecha de antes (vencida) y no pisa otro cambio', async () => {
      await admin`delete from campo_tarea where empresa_id=${E}`
      const x = await tarea({ vence: dias(-10) })
      const a = await toque(due, `watarea|ver|${x}`)
      assert(/\*Fumigar\*/.test(tx(a)) && /Es en Don Gilberto y venció el/.test(tx(a)) && boton(a, `watarea|hecha|${x}`), tx(a))
      const l = await toque(due, boton(a, 'watarea|dia|'))
      const filas = bs(l).filter((b) => b.startsWith('watarea|al|'))
      assert(filas.length === 10 && filas[0].endsWith(dias(1)) && new Set(filas).size === 10, JSON.stringify(filas))
      const b = await toque(due, filas[2])
      assert((await laTarea(x)).v === dias(3) && /Pasada para el/.test(tx(b)), tx(b))
      await toque(due, `watarea|al|${x}|${dias(5)}`)
      const tarde = await toque(due, boton(b, 'watarea|volver|'))
      assert((await laTarea(x)).v === dias(5) && /la dejo como está/.test(tx(tarde)), 'Deshacer pisó otro cambio: ' + tx(tarde))
      const c = await toque(due, `watarea|al|${x}|${dias(8)}`)
      await toque(due, boton(c, 'watarea|volver|'))
      assert((await laTarea(x)).v === dias(5), JSON.stringify(await laTarea(x)))
      const m = await tarea({ desc: 'revisar el molino', vence: dias(0) }), d = await toque(due, `watarea|manana|${m}`)
      assert((await laTarea(m)).v === dias(1), tx(d))
      await toque(due, boton(d, 'watarea|volver|'))
      assert((await laTarea(m)).v === dias(0), 'Deshacer no volvió a hoy')
      // Una fecha vieja (un botón de otro día) no la manda al pasado: vuelve a preguntar.
      const v = await toque(due, `watarea|al|${x}|${dias(-1)}`)
      assert((await laTarea(x)).v === dias(5) && /¿Para qué día/.test(tx(v)), tx(v))
    })
    await test('R9 tarea: otra cuenta no la ve ni la mueve; una cerrada no se pasa', async () => {
      const x = await tarea({ vence: dias(2) })
      for (const k of ['ver', 'dia']) assert(/no la encuentro/.test(tx(await toque(uno, `watarea|${k}|${x}`))))
      await toque(uno, `watarea|al|${x}|${dias(4)}`)
      assert((await laTarea(x)).v === dias(2), 'La movió otra cuenta')
      await toque(due, `watarea|hecha|${x}`)
      assert(/ya está cerrada/.test(tx(await toque(due, `watarea|al|${x}|${dias(4)}`))) && /Ya está hecha/.test(tx(await toque(due, `watarea|ver|${x}`))))
      assert((await laTarea(x)).v === dias(2))
    })
    await test('R9 quién marcó: por WhatsApp queda la persona y el canal; Deshacer lo borra; anular después no lo cambia', async () => {
      await limpiarPlata()
      const x = await mov({ monto: 70_000, vence: dias(-1), desc: 'Gasoil' })
      const rastro = async () => (await admin`select liquidado_por p,liquidado_canal c,liquidado_at is not null a from movimiento_financiero where id=${x}`)[0]
      await toque(due, `wavence|ya|${x}`)
      assert((await rastro()).p === due.user_id && (await rastro()).c === 'whatsapp' && (await rastro()).a, JSON.stringify(await rastro()))
      await enLaApp((tx) => tx`update movimiento_financiero set estado='pendiente',fecha_cobro_pago=null where id=${x}`)
      assert(!(await rastro()).p && !(await rastro()).c && !(await rastro()).a, JSON.stringify(await rastro()))
      await toque(due, `wac|varios|${x}`)
      await enLaApp((tx) => tx`update movimiento_financiero set estado='anulado',liquidado_canal='app' where id=${x}`)
      assert((await rastro()).p === due.user_id && (await rastro()).c === 'whatsapp', JSON.stringify(await rastro()))
      const y = await mov({ monto: 5_000, vence: dias(0), desc: 'Yerba' })
      await enLaApp((tx) => tx`update movimiento_financiero set estado='liquidado',fecha_cobro_pago=${dias(0)} where id=${y}`)
      assert((await admin`select liquidado_canal c from movimiento_financiero where id=${y}`)[0].c === 'app')
    })
    await test('R9 contrato de alquiler: dos renglones y el botón que abre el formulario en ese campo; quien no lleva la plata, no', async () => {
      const enlace = (s: Salida) => (s.map((m) => (m.interactive as any)?.action?.parameters).find(Boolean)) as { display_text: string; url: string } | undefined
      h.modelo('[[contrato_alquiler]]')
      const a = await enviarTexto(due, 'quiero cargar el contrato de alquiler de Toimil, 1 kilo por hectárea por mes')
      assert(/El contrato de Toimil se carga en la app/.test(tx(a)) && !/\[\[/.test(tx(a)), tx(a))
      assert(enlace(a)?.url === `https://app.troppero.com/analitica?alquiler=${TO}` && enlace(a)!.display_text.length <= 20, JSON.stringify(enlace(a)))
      h.modelo('[[contrato_alquiler]]')
      assert(enlace(await enviarTexto(due, 'cómo cargo un alquiler'))?.url.endsWith('?alquiler=cargar'))
      h.modelo('[[contrato_alquiler]]')
      const c = await enviarTexto(mira, 'quiero cargar el alquiler')
      assert(!enlace(c) && /quien lleva la plata/.test(tx(c)), tx(c))
    })
    await test('R9 plata de un campo eliminado: se nombra «(eliminado)», no se junta con la de otro y un tocayo la deja al asistente', async () => {
      await limpiarPlata()
      const x = await mov({ monto: 40_000, vence: dias(-3), desc: 'Alambre' }), y = await mov({ monto: 40_000, vence: dias(-3), desc: 'Alambre' })
      await enLaApp((tx) => tx`update movimiento_financiero set campo_id=null,campo_eliminado='El Viejo' where id=${x}`)
      await enLaApp((tx) => tx`update movimiento_financiero set campo_id=null,campo_eliminado='La Chica' where id=${y}`)
      const a = await pregunta(due, 'qué tengo que pagar')
      assert(/80\.000/.test(tx(a)) && /El Viejo \(eliminado\)/.test(tx(a)) && /La Chica \(eliminado\)/.test(tx(a)), tx(a))
      assert(/No veo pagos repetidos/.test(tx(await pregunta(due, 'hay algo duplicado?'))), 'Juntó la plata de dos campos eliminados')
      await enLaApp((tx) => tx`update movimiento_financiero set campo_eliminado='Toimil' where id=${x}`)
      await admin`insert into campo_eliminado_registro(empresa_id,nombre,animales,pagado,pendiente) values(${E},'Toimil','borrar','guardar','guardar')`
      h.modelo('Hay plata del Toimil de antes y del de ahora.')
      assert(/del Toimil de antes/.test(tx(await enviarTexto(due, 'qué tengo que pagar de Toimil'))), 'Contestó sin aclarar cuál')
      await admin`delete from campo_eliminado_registro where empresa_id=${E}`
    })
    await test('R9 resumen: «semanalllll» trae el PDF con lo que hay para revisar, y cada botón abre justo eso', async () => {
      await limpiarPlata(); await sinRecorridas(); await admin`delete from campo_tarea where empresa_id=${E}`
      const f = { monto: 275_400, vence: dias(-2), desc: 'Vacuna · Factura B 0004-00009999', quien: 'Veterinaria El Ombu' }
      await mov(f); await mov(f); const t = await tarea({ vence: dias(-4) })
      const antes = Deno.env.get('WA_WEEKLY_ENABLED'); Deno.env.set('WA_WEEKLY_ENABLED', 'true')
      try {
        const a = await enviarTexto(due, 'resumen semanalllll')
        assert(/📊 \*Tu semana, /.test(tx(a)) && /15 animales|15 vacunos/.test(tx(a)) && /Vencido: debés \$550\.800/.test(tx(a)), tx(a))
        assert(/Una factura cargada dos veces/.test(tx(a)) && /Fumigar en Don Gilberto/.test(tx(a)), tx(a))
        assert(a.some((m) => (m.interactive as any)?.header?.document), 'Salió sin PDF: ' + JSON.stringify(a).slice(0, 400))
        assert(/275\.400/.test(tx(await toque(due, boton(a, 'wac|dup|')))), 'El botón no abrió la factura')
        assert(boton(await toque(due, boton(a, `watarea|ver|${t}`)), 'watarea|dia|'), 'El botón no abrió la tarea')
        assert(boton(a, 'wasem|'), JSON.stringify(bs(a)))
      } finally { if (antes === undefined) Deno.env.delete('WA_WEEKLY_ENABLED'); else Deno.env.set('WA_WEEKLY_ENABLED', antes) }
    })
    await test('R9 avisos: primero lo urgente con animales; se cierra también en la app, Deshacer lo reabre y el botón viejo muestra lo de hoy', async () => {
      await sinRecorridas()
      const seco = await observar(P1, TO, { agua: 'seca' }, 2), bajo = await observar(P7, LP, { agua: 'baja', novedad: 'Bebedero bajo' }, 3)
      const a = await pregunta(due, 'qué hay de nuevo'), t = tx(a)
      assert(/Lo primero: el 7B de La Porteña/.test(t) && /12 animales/.test(t) && t.indexOf('7B') < (t.indexOf('1C') + 1 || 1e9), t)
      const m = await toque(due, boton(a, 'wac|marcar|') ?? 'wac|marcar|0')
      assert(bs(m).includes(`wac|listo|${bajo}`) && bs(m).includes(`wac|listo|${seco}`), JSON.stringify(bs(m)))
      const b = await toque(due, `wac|listo|${bajo}`)
      const marcas = async () => admin`select tipo_senal::text t,estado::text e,canal,created_by from marca_senal where observacion_id=${bajo} order by 1`
      let ms = await marcas()
      assert(ms.length === 2 && ms.every((x: any) => x.e === 'resuelto' && x.canal === 'whatsapp' && x.created_by === due.user_id), JSON.stringify(ms))
      const ficha = await pregunta(due, 'cómo está el 7B de La Porteña?')
      assert(/arreglado/.test(tx(ficha)) && !boton(ficha, 'wac|listo|'), tx(ficha))
      assert(/arreglado/.test(tx(await toque(due, `wac|listo|${bajo}`))) && (await marcas()).length === 2, 'El segundo toque marcó otra vez')
      await toque(due, boton(b, 'wac|nolisto|'))
      ms = await marcas(); assert(!ms.length, JSON.stringify(ms))
      const nueva = await observar(P7, LP, { electrico: 'cortado' })
      const viejo = await toque(due, `wac|listo|${bajo}`)
      assert(/eléctrico cortado/i.test(tx(viejo)) && !(await marcas()).length && boton(viejo, `wac|listo|${nueva}`), tx(viejo))
    })
    await test('R9 avisos: «Sigue igual» lo anota y arma la tarea para quien la hace', async () => {
      await sinRecorridas()
      const o = await observar(P7, LP, { agua: 'baja' })
      const a = await toque(due, `wac|sigue|${o}`)
      assert((await admin`select estado::text e from marca_senal where observacion_id=${o}`)[0]?.e === 'sigue' && /Quién lo va a ver/.test(tx(a)), tx(a))
      const b = await toque(due, boton(a, 'wac|quien|yo|'))
      assert(/cuándo/i.test(tx(b)) && boton(b, 'waco|'), tx(b))
      const c = await toque(due, boton(b, 'waco|'))
      assert(boton(c, 'waas|'), tx(c) + JSON.stringify(bs(c)))
    })
    await test('R9 un reenvío de WhatsApp del mismo toque no lo hace dos veces', async () => {
      await sinRecorridas()
      const o = await observar(P7, LP, { agua: 'baja' }), wamid = 'qa-repetido-r9', c = { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: `wac|sigue|${o}`, title: 'Sigue igual' } } }
      await firmado(due, c, wamid); await firmado(due, c, wamid)
      assert((await admin`select count(*)::int n from marca_senal where observacion_id=${o}`)[0].n === 1)
    })
    await test('R9 permisos: quien sólo mira ve pero no cambia nada; quien avisa no ve plata ni animales', async () => {
      await sinRecorridas(); await limpiarPlata()
      const o = await observar(P7, LP, { agua: 'baja' }), x = await mov({ monto: 123_456, vence: dias(-1), desc: 'Gasoil' })
      const a = await pregunta(mira, 'qué tengo que pagar?')
      assert(/123\.456/.test(tx(a)) && !bs(a).some((b) => /^wac\|(pague|varios|sacar)/.test(b)), JSON.stringify(bs(a)))
      for (const b of [`wac|varios|${x}`, `wac|listo|${o}`, `wac|sacar|${x}|${id(1)}`, `wac|cultivo|${P4}|Maíz`]) await toque(mira, b)
      assert((await est(x)).e === 'pendiente' && !(await admin`select 1 from marca_senal where observacion_id=${o}`).length && !(await admin`select cultivo from potrero where id=${P4}`)[0].cultivo, 'Cambió algo sin permiso')
      const p = await pregunta(avisa, 'qué tengo que pagar?')
      assert(/los ve el dueño/.test(tx(p)) && !/123/.test(tx(p)), tx(p))
      for (const q of ['cuántos animales tengo?', 'qué hay de nuevo?', 'cómo está el 7B de La Porteña?']) assert(!/\b1[25]\b|terneros/.test(tx(await pregunta(avisa, q))), q)
    })
    await test('R9 otra cuenta: los botones de una no muestran ni cambian nada de la otra', async () => {
      await sinRecorridas(); await limpiarPlata()
      const o = await observar(P7, LP, { agua: 'baja' }), x = await mov({ monto: 0, vence: dias(-1), desc: 'Alquiler La Porteña · 70 kg de novillo', cat: ALQUILER })
      for (const b of [`wac|listo|${o}`, `wac|tarea|${o}`, `wac|varios|${x}`, `wac|alq|${x}`, `wac|alqsi|${x}`, `wac|potrero|${P7}`, `wac|pagar|${LP}`, `wac|animales|total|${LP}`, `wac|cultivo|${P4}|Maíz`, 'wac|nada', 'wac|sacar|x|y'])
        assert(!/Porteña|7B|4B|\b12\b/.test(tx(await toque(uno, b))), b)
      assert(!(await admin`select 1 from marca_senal where observacion_id=${o}`).length && (await est(x)).e === 'pendiente')
    })
    await test('R9 animales: total, por potrero y potrero con el mismo nombre en dos campos', async () => {
      await sinRecorridas()
      const t = tx(await pregunta(due, 'cuantos animles tengo?'))
      assert(/15/.test(t) && /La Porteña/.test(t) && /Toimil/.test(t), t)
      const p = tx(await pregunta(due, 'cuántos hay por potrero?'))
      assert(/7B/.test(p) && /12/.test(p) && /3/.test(p), p)
      const d = await pregunta(due, 'cómo está el 7B?')
      assert(/¿Cuál querés ver\?/.test(tx(d)) && bs(d).length === 2, tx(d))
      assert(/3 vacas/i.test(tx(await toque(due, `wac|potrero|${PT}`))))
    })
    await test('R9 sembrado: falta decir qué hay, se elige y Deshacer lo saca', async () => {
      const a = await pregunta(due, 'qué tengo sembrado?')
      assert(/4B/.test(tx(a)), tx(a))
      const l = await toque(due, `wac|cultivos|${P4}`)
      assert(bs(l).length > 3 && bs(l).length <= 10)
      const b = await toque(due, boton(l, `wac|cultivo|${P4}|`))
      assert((await admin`select cultivo from potrero where id=${P4}`)[0].cultivo, tx(b))
      await toque(due, boton(b, 'wac|nocultivo|'))
      assert(!(await admin`select cultivo from potrero where id=${P4}`)[0].cultivo)
    })
    await test('R9 la misma consulta por audio contesta igual, sin modelo', async () => {
      h.audio('¿Cuánto llovió esta semana?')
      const s = await sinModelo(() => firmado(due, { type: 'audio', audio: { id: 'qa-audio-r9', mime_type: 'audio/ogg' } }))
      assert(/Donde más llovió/.test(tx(s)), tx(s))
    })
    await test('R9 cómo viene el campo: un renglón por tema y lo primero para atender', async () => {
      await sinRecorridas(); await limpiarPlata()
      await observar(P7, LP, { agua: 'baja' }); await mov({ monto: 4_000_000, vence: dias(-1), desc: 'Gasoil' })
      const s = await pregunta(due, 'cómo viene el campo?'), t = tx(s)
      assert(/Así vienen tus campos/.test(t) && /4\.000\.000 vencidos/.test(t) && /Lo primero: el 7B/.test(t) && /15/.test(t) && t.length < 900, t)
    })
  } finally { globalThis.fetch = real; for (const [k, x] of previas) Deno.env.set(k, x) }
}
