// Acceso a la base del bot.
//
// Dos modos, a propósito:
// · Tablas del bot (wa_vinculo, wa_mensaje, captura): como dueño, sin RLS.
// · Datos del productor (lluvia, gastos, hacienda...): SIEMPRE con
//   `comoUsuario`, que abre una transacción con el rol `authenticated` y los
//   claims del usuario vinculado. Rige RLS igual que en la app y created_by
//   queda con su id. Nunca con la clave de servicio.

import postgres from 'npm:postgres@3.4.5'
import { finDeMes, sumarDias,hoyAR } from '../_shared/wa/texto.ts'
import { empresaEnPiloto } from '../_shared/wa/servicios.ts'
import { cargaSeccion, nivelDe, nivelesDe, tieneSeccion, veSeccion, type Niveles, type Seccion } from '../_shared/wa/permisos.ts'
import type { Agua, Borrador, Campo, CampoEliminado, Categoria, Contexto, Cuenta, PendienteCuenta, Electrico, InfraNueva, Pasto, Pendiente, PendienteInfra, PendienteMortandad, PendienteTurno } from '../_shared/wa/tipos.ts'
import type { PotreroDibujado } from '../_shared/wa/resolver.ts'
import type { FilaHacienda, FilaVencimiento } from '../_shared/wa/respuestas.ts'
import type { PeriodoSemana, SemanaCampo } from '../_shared/wa/semanal.ts'
import { climaSemana, puntoCampo } from '../_shared/wa/clima-semana.ts'
import type { ElementoMapa, MapaCampo } from '../_shared/wa/mapa.ts'

// Pooler en modo transacción: sin prepared statements.
// DB_URL_LOCAL sólo se carga en las pruebas locales: Deno no resuelve «supabase_db_…», el nombre que pone la CLI.
export const sql = postgres(Deno.env.get('DB_URL_LOCAL') || Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 4, idle_timeout: 20 })
type Tx = postgres.TransactionSql

export type Vinculo = {
  id: string
  telefono: string
  user_id: string
  /**
   * La cuenta de la conversación (varias cuentas, 14/11). Con una sola cuenta,
   * ésa. Con varias, la de lo que está abierto o la que eligió para el mensaje
   * de ahora: lo nuevo nunca se carga acá sin preguntar.
   */
  empresa_id: string
  pendiente: Pendiente | PendienteInfra | PendienteMortandad | PendienteTurno | PendienteCuenta | null
  pendiente_at: string | null
  /** Está en más de una cuenta. */
  varias?: boolean
  /** Con varias: el nombre de la cuenta de la conversación, que va arriba de cada respuesta. */
  cuenta?: string | null
}

/**
 * El vínculo del número. Vale mientras la persona esté en alguna cuenta. Si
 * la cuenta de la conversación ya no es suya (lo sacaron, o la cuenta se dio de
 * baja), lo abierto se descarta y queda en otra suya; con varias, igual se
 * pregunta la cuenta de lo próximo que mande.
 */
export async function vinculoDe(telefono: string): Promise<Vinculo | null> {
  return await sql.begin(async (tx) => {
    const [v] = await tx<Omit<Vinculo, 'varias'>[]>`
      select v.id, v.telefono, v.user_id, v.empresa_id, v.pendiente, v.pendiente_at
      from wa_vinculo v
      where v.telefono = ${telefono} and v.activo
      for update`
    if (!v) return null
    const cuentas = cuentasDelBot(await consultaCuentas(tx, v.user_id) as unknown as CuentaConUso[])
    if (!cuentas.length) return null
    let vinculo: Vinculo = { ...v, varias: cuentas.length > 1 }
    if (!cuentas.some((c) => c.id === v.empresa_id)) {
      // Lo abierto era de esa cuenta y se va con ella. Lo que espera que diga la
      // cuenta no es de ninguna: queda (sin lo de la cuenta perdida) para avisarle.
      const pendiente = v.pendiente?.tipo === 'cuenta' ? { ...v.pendiente, anterior: null } : null
      await tx`update wa_vinculo set empresa_id = ${cuentas[0]!.id},
        pendiente = ${pendiente ? tx.json(pendiente as unknown as postgres.JSONValue) : null},
        pendiente_at = case when ${Boolean(pendiente)} then pendiente_at else null end where id = ${v.id}`
      vinculo = { ...vinculo, empresa_id: cuentas[0]!.id, pendiente, pendiente_at: pendiente ? v.pendiente_at : null }
    }
    return vinculo
  }) as Vinculo | null
}

type CuentaConUso = Cuenta & { usa: boolean }

// Sus membresías, por nombre, y si en cada una puede hacer algo por WhatsApp.
const consultaCuentas = (q: Tx | typeof sql, userId: string) => q`
  select e.id, e.nombre,
    (m.rol = 'dueno' or exists (select 1 from jsonb_each_text(coalesce(nullif(to_jsonb(m)->'niveles','null'::jsonb), '{}'::jsonb)) j where j.value <> 'no')) as usa
  from miembro_empresa m join empresa e on e.id = m.empresa_id
  where m.user_id = ${userId} order by lower(e.nombre), e.id`

/**
 * Las cuentas del bot: aquellas donde puede hacer algo por WhatsApp. Una donde
 * el dueño le puso «No ve» en todo no se ofrece (no podría cargar ni consultar
 * nada); si es la única, queda (el bot le dice qué no tiene habilitado).
 */
function cuentasDelBot(todas: CuentaConUso[]): Cuenta[] {
  const usa = todas.filter((c) => c.usa)
  return (usa.length ? usa : todas).map(({ id, nombre }) => ({ id, nombre }))
}

/** Sus cuentas en el bot, por nombre. */
export async function cuentasDe(userId: string): Promise<Cuenta[]> {
  return cuentasDelBot(await consultaCuentas(sql, userId) as unknown as CuentaConUso[])
}

/**
 * Eligió la cuenta del mensaje: la conversación pasa a esa cuenta, con lo que
 * queda abierto (lo de antes si es la misma, nada si es otra), y el mensaje
 * queda registrado en ella. Sólo si sigue siendo suya.
 */
export async function pasarALaCuenta(v: Vinculo, empresaId: string, mensajeIds: string[], pendiente: Vinculo['pendiente']): Promise<boolean> {
  return await sql.begin(async (tx) => {
    const [r] = await tx`update wa_vinculo w set empresa_id = ${empresaId},
        pendiente = ${pendiente ? tx.json(pendiente as unknown as postgres.JSONValue) : null},
        pendiente_at = case when ${Boolean(pendiente)} then now() else null end
      where w.id = ${v.id} and w.user_id = ${v.user_id} and w.activo
        and exists (select 1 from miembro_empresa m where m.user_id = w.user_id and m.empresa_id = ${empresaId})
      returning id`
    if (!r) return false
    if (mensajeIds.length) await tx`update wa_mensaje set empresa_id = ${empresaId} where id = any(${mensajeIds}::uuid[]) and vinculo_id = ${v.id}`
    return true
  }) as boolean
}

/** La cuenta está pausada por el cobro (COB-01): terminó la prueba sin suscribirse o no se pagó. */
export async function cuentaPausada(empresaId: string): Promise<boolean> {
  const [r] = await sql<{ pausada: boolean }[]>`select interno.estado_de_cuenta(${empresaId}::uuid) = 'pausada' as pausada`
  return r?.pausada === true
}

/** ¿Este número es de quien paga la cuenta? */
export async function esDueno(v: Vinculo): Promise<boolean> {
  const [r] = await sql`select 1 from miembro_empresa where empresa_id = ${v.empresa_id}::uuid and user_id = ${v.user_id}::uuid and rol = 'dueno'`
  return r !== undefined
}

/** true la primera vez del día que se le dice a este número que la cuenta está pausada (COB-04). */
export async function avisarCuentaPausadaHoy(v: Vinculo): Promise<boolean> {
  const [r] = await sql<{ avisar: boolean }[]>`select interno.avisar_cuenta_pausada_hoy(${v.id}::uuid, ${v.empresa_id}::uuid) as avisar`
  return r?.avisar === true
}

/** El mensaje que sigue lo abierto queda registrado en la cuenta de la conversación. */
export async function mensajeEnLaCuenta(v: Vinculo, mensajeId: string): Promise<void> {
  await sql`update wa_mensaje set empresa_id = ${v.empresa_id} where id = ${mensajeId} and vinculo_id = ${v.id} and empresa_id is null`
}

/**
 * La cuenta con que se registra un mensaje. Con varias cuentas, lo que llega se
 * registra sin cuenta hasta saber de cuál es (lo pasa `pasarALaCuenta` o
 * `mensajeEnLaCuenta`); lo que sale, en la cuenta en que se contestó.
 */
function cuentaDelRegistro(v: Vinculo | null): string | null {
  if (!v) return null
  if (v.varias && !v.cuenta) return null
  return v.empresa_id
}

// Sólo desde un mensaje firmado por Meta. La invitación aceptada ya verificó
// el número en Auth y delegó el canal. Un vínculo inactivo requiere revisión.
export async function vincularAccesoWhatsapp(telefono: string): Promise<Vinculo | null> {
  if (!/^\d{8,15}$/.test(telefono)) return null
  const [v] = await sql<Vinculo[]>`
    with elegible as (
      select u.id as user_id, m.empresa_id
      from auth.users u join miembro_empresa m on m.user_id=u.id
      where u.phone_confirmed_at is not null and u.phone in (${telefono}, ${'+' + telefono})
        and to_jsonb(m)->>'acceso'='whatsapp'
        and (select count(*) from miembro_empresa otras where otras.user_id=u.id)=1
        and not exists (select 1 from wa_vinculo previo where previo.telefono=${telefono} or previo.user_id=u.id)
      for share of u,m
    )
    insert into wa_vinculo(telefono,user_id,empresa_id)
    select ${telefono}, user_id, empresa_id from elegible where (select count(*) from elegible)=1
    on conflict do nothing
    returning id,telefono,user_id,empresa_id,pendiente,pendiente_at`
  return v ?? await vinculoDe(telefono)
}

/**
 * Los niveles vigentes del vínculo en su cuenta; undefined si el vínculo ya no
 * está activo o la persona dejó de ser miembro. Con `bloquear`, la fila queda
 * tomada hasta el final de la transacción: el dueño no la cambia en el medio.
 */
export async function nivelesVinculados(v: Vinculo, tx: Tx | typeof sql = sql, bloquear = false): Promise<Niveles | undefined> {
  const [m] = await tx<{ rol: string; niveles: Niveles }[]>`select m.rol, to_jsonb(m)->'niveles' as niveles
    from wa_vinculo w join miembro_empresa m on m.user_id=w.user_id and m.empresa_id=w.empresa_id
    where w.id=${v.id} and w.telefono=${v.telefono} and w.user_id=${v.user_id} and w.empresa_id=${v.empresa_id} and w.activo
    ${bloquear ? tx`for share of w,m` : tx``}`
  return m ? nivelesDe(m) : undefined
}

/**
 * El permiso se revisa también al guardar (Fran, 17/11): si el dueño lo sacó
 * entre la propuesta y el botón, no se guarda. RLS ya frena lluvia, gastos y
 * recorridas; las notas libres van a `captura`, que no tiene RLS.
 */
export async function exigirCarga(tx: Tx, v: Vinculo, seccion: Seccion): Promise<void> {
  const n = await nivelesVinculados(v, tx, true)
  if (n === undefined || !cargaSeccion(n, seccion)) throw new Error('Permiso de carga revocado')
}

/** Guarda el mensaje entrante. null = ya estaba (Meta lo reenvió): no se procesa de nuevo. */
export async function guardarEntrante(m: {
  wamid: string
  telefono: string
  tipo: string
  cuerpo: unknown
  vinculo: Vinculo | null
}): Promise<string | null> {
  return await sql.begin(async tx => {
  const [r] = await tx<{ id: string }[]>`
    insert into wa_mensaje (wamid, direccion, telefono, vinculo_id, empresa_id, tipo, cuerpo)
    values (${m.wamid}, 'entrante', ${m.telefono}, ${m.vinculo?.id ?? null}, ${cuentaDelRegistro(m.vinculo)},
            ${m.tipo}, ${sql.json({ ...(m.cuerpo as Record<string,postgres.JSONValue>),troppero_origen:m.vinculo?{
              actor_id:m.vinculo.user_id,vinculo_id:m.vinculo.id,
            }:null } as postgres.JSONValue)})
    on conflict (wamid) do nothing
    returning id`
  if (r && m.vinculo && Deno.env.get('WA_QUEUE_ENABLED') === 'true' && empresaEnPiloto(Deno.env.get('WA_PILOT_TENANTS'),m.vinculo.empresa_id))
    await tx`insert into interno.wa_cola(mensaje_id,vinculo_id) values(${r.id},${m.vinculo.id})`
  return r?.id ?? null
  }) as string | null
}

export async function guardarSaliente(m: {
  wamid: string
  telefono: string
  vinculo: Vinculo | null
  cuerpo: unknown
}): Promise<void> {
  const tipo = (m.cuerpo as { type?: string }).type ?? 'text'
  await sql`
    insert into wa_mensaje (wamid, direccion, telefono, vinculo_id, empresa_id, tipo, cuerpo, estado, estado_at)
    values (${m.wamid}, 'saliente', ${m.telefono}, ${m.vinculo?.id ?? null}, ${cuentaDelRegistro(m.vinculo)},
            ${tipo}, ${sql.json(m.cuerpo as postgres.JSONValue)}, 'sent', now())
    on conflict (wamid) do nothing`
}

export async function actualizarEstado(wamid: string, estado: string, error: unknown): Promise<void> {
  await sql`
    update wa_mensaje set estado = ${estado}, estado_at = now(),
      error = ${error ? sql.json(error as postgres.JSONValue) : null}
    where wamid = ${wamid}`
}

export async function guardarPendiente(vinculoId: string, p: Vinculo['pendiente']): Promise<void> {
  await sql`
    update wa_vinculo set pendiente = ${p ? sql.json(p as unknown as postgres.JSONValue) : null},
      pendiente_at = ${p ? sql`now()` : null}
    where id = ${vinculoId}`
}

/** La aclaración del usuario puede referirse al último PDF recibido en su chat. */
export async function pdfAnterior(v: Vinculo, mensajeId: string): Promise<{ id: string; media: string } | null> {
  const [r] = await sql<{ id: string; tipo: string; id_media: string | null }[]>`
    select anterior.id, anterior.tipo, anterior.cuerpo #>> '{document,id}' as id_media
    from wa_mensaje actual join wa_mensaje anterior
      on anterior.vinculo_id = actual.vinculo_id and anterior.empresa_id = actual.empresa_id
    where actual.id = ${mensajeId} and actual.vinculo_id = ${v.id} and actual.empresa_id = ${v.empresa_id}
      and anterior.direccion = 'entrante' and anterior.created_at < actual.created_at
      and anterior.created_at >= actual.created_at - interval '15 minutes'
    order by anterior.created_at desc limit 1`
  return r?.tipo === 'document' && r.id_media ? { id: r.id, media: r.id_media } : null
}

/** La fecha relativa del mensaje no cambia si el procesamiento cruza medianoche. */
export async function fechaDeEntrada(v:Vinculo,mensajeId:string):Promise<string>{
  // Sin cuenta todavía: quien está en varias y no dijo de cuál es (varias cuentas, 14/11).
  const [r]=await sql<{created_at:string}[]>`select created_at::text from wa_mensaje where id=${mensajeId} and vinculo_id=${v.id} and (empresa_id=${v.empresa_id} or empresa_id is null) and direccion='entrante'`
  if(!r)throw Error('Mensaje no disponible para este vínculo')
  return hoyAR(new Date(r.created_at))
}

export type MensajeReciente = { autor: 'productor' | 'tropero'; texto: string }

export async function conversacionReciente(v: Vinculo, mensajeId: string, incluirRespuestas = true): Promise<MensajeReciente[]> {
  const filas = await sql<MensajeReciente[]>`
    select case when m.direccion='entrante' then 'productor' else 'tropero' end as autor, contenido.texto
    from wa_mensaje entrada join wa_mensaje m
      on m.vinculo_id=entrada.vinculo_id and m.empresa_id=entrada.empresa_id and m.telefono=entrada.telefono
    cross join lateral (
      select left(coalesce(m.cuerpo #>> '{text,body}', m.cuerpo #>> '{interactive,body,text}',
        m.cuerpo #>> '{document,caption}', (
          select c.texto from captura c where c.mensaje_id=m.id and c.entrada='audio'
            and c.user_id=${v.user_id} and c.empresa_id=m.empresa_id and c.texto is not null
          order by c.created_at, c.id limit 1
        )),300) as texto
    ) contenido
    where entrada.id=${mensajeId} and entrada.direccion='entrante' and entrada.vinculo_id=${v.id}
      and entrada.empresa_id=${v.empresa_id} and entrada.telefono=${v.telefono}
      and m.created_at < entrada.created_at and m.created_at >= entrada.created_at - interval '24 hours'
      and (${incluirRespuestas} or m.direccion='entrante')
      and m.tipo in ('text','audio','document','interactive')
      and nullif(trim(contenido.texto),'') is not null
    order by m.created_at desc, m.id desc limit 8`
  return filas.reverse()
}

/** Contexto de la consulta de lluvia más reciente de este número. */
export async function ultimaConsultaLluvia(v: Vinculo): Promise<{ campoId: string | null } | null> {
  const recientes = await sql<{ tipo: string; campoId: string | null }[]>`
    select c.propuesta->>'tipo' as tipo, c.propuesta->>'campoId' as "campoId"
    from captura c join wa_mensaje m on m.id = c.mensaje_id and m.empresa_id = c.empresa_id
    where m.vinculo_id = ${v.id} and m.direccion = 'entrante'
      and c.user_id = ${v.user_id} and c.empresa_id = ${v.empresa_id}
      and c.estado = 'respondida' and left(c.propuesta->>'tipo', 9) = 'consulta_'
      and c.updated_at > now() - interval '15 minutes'
    order by c.updated_at desc fetch first 1 row with ties`
  const [consulta] = recientes
  return consulta?.tipo === 'consulta_lluvia'
    && recientes.every(r => r.tipo === consulta.tipo && r.campoId === consulta.campoId)
    ? { campoId: consulta.campoId }
    : null
}

// ── Capturas ───────────────────────────────────────────────────────────

export async function crearCaptura(c: {
  vinculo: Vinculo
  mensajeId: string
  entrada: 'texto' | 'audio' | 'foto' | 'boton'
  texto: string | null
}): Promise<string> {
  const [r] = await sql<{ id: string }[]>`
    insert into captura (empresa_id, user_id, mensaje_id, entrada, texto)
    values (${c.vinculo.empresa_id}, ${c.vinculo.user_id}, ${c.mensajeId}, ${c.entrada}, ${c.texto})
    returning id`
  return r.id
}

export type CambioCaptura = {
  estado?: string
  interpretacion?: unknown
  interpretadoPor?: string
  propuesta?: unknown
  escritoTabla?: string
  escritoId?: string
  notas?: string[]
  tokensEntrada?: number
  tokensSalida?: number
}

export async function actualizarCaptura(id: string, c: CambioCaptura, tx?: Tx, vinculo?: Vinculo): Promise<void> {
  const conexion = tx ?? sql
  const j = (v: unknown) => (v === undefined ? null : conexion.json(v as postgres.JSONValue))
  const alcance = vinculo ? conexion`and user_id = ${vinculo.user_id} and empresa_id = ${vinculo.empresa_id}` : conexion``
  const [r] = await conexion`
    update captura set
      estado = coalesce(${c.estado ?? null}::estado_captura, estado),
      interpretacion = coalesce(${j(c.interpretacion)}, interpretacion),
      interpretado_por = coalesce(${c.interpretadoPor ?? null}, interpretado_por),
      propuesta = coalesce(${j(c.propuesta)}, propuesta),
      escrito_tabla = coalesce(${c.escritoTabla ?? null}, escrito_tabla),
      escrito_id = coalesce(${c.escritoId ?? null}::uuid, escrito_id),
      notas = notas || ${conexion.array(c.notas ?? [])}::text[],
      tokens_entrada = coalesce(tokens_entrada, 0) + ${c.tokensEntrada ?? 0},
      tokens_salida = coalesce(tokens_salida, 0) + ${c.tokensSalida ?? 0},
      updated_at = now()
    where id = ${id} ${alcance} returning id`
  if (vinculo && !r) throw new Error('Captura fuera del vínculo')
}

/** Mueve el turno y su captura activa en la misma transacción. */
export async function reemplazarPendiente(
  v: Vinculo, esperado: Vinculo['pendiente'], nuevo: Vinculo['pendiente'],
  capturas: { id: string; cambio: CambioCaptura }[] = [],
): Promise<boolean> {
  return await sql.begin(async tx => {
    const [r] = await tx`update wa_vinculo w set pendiente = ${nuevo ? tx.json(nuevo as unknown as postgres.JSONValue) : null},
        pendiente_at = case when ${Boolean(nuevo)} then now() else null end
      where w.id = ${v.id} and w.user_id = ${v.user_id} and w.empresa_id = ${v.empresa_id} and w.activo
        and w.pendiente is not distinct from ${esperado ? tx.json(esperado as unknown as postgres.JSONValue) : null}::jsonb
        and exists (select 1 from miembro_empresa m where m.user_id = w.user_id and m.empresa_id = w.empresa_id)
      returning id`
    if (!r) return false
    for (const c of capturas) await actualizarCaptura(c.id, c.cambio, tx, v)
    return true
  }) as boolean
}

/** Toma la versión vigente una sola vez antes de confirmar. */
export async function tomarPropuesta(v: Vinculo, id: string, pendiente: Pendiente | PendienteTurno, siguiente: Vinculo['pendiente'] = null): Promise<boolean> {
  const actual = pendiente.tipo === 'turno' ? pendiente.pasos[0]?.pendiente : pendiente
  if (actual?.capturaId !== id) return false
  return await sql.begin(async tx => {
    const [vigente] = await tx`select id from wa_vinculo w where w.id = ${v.id}
      and w.user_id = ${v.user_id} and w.empresa_id = ${v.empresa_id} and w.activo
      and w.pendiente = ${tx.json(pendiente as unknown as postgres.JSONValue)}
      and exists (select 1 from miembro_empresa m where m.user_id = w.user_id and m.empresa_id = w.empresa_id)
      for update`
    if (!vigente) return false
    if (actual.borrador.tipo === 'nota') await exigirCarga(tx, v, actual.borrador.seccionNota ?? 'campos')
    const esNota = actual.borrador.tipo === 'nota'
    const [captura] = await tx`update captura set estado = 'confirmada', updated_at = now(),
      escrito_tabla = case when ${esNota} then 'captura' else escrito_tabla end,
      escrito_id = case when ${esNota} then id else escrito_id end
      where id = ${id} and empresa_id = ${v.empresa_id} and user_id = ${v.user_id}
      and estado = 'propuesta' returning id`
    if (!captura) return false
    const nuevo = siguiente ? tx.json(siguiente as unknown as postgres.JSONValue) : null
    await tx`update wa_vinculo set pendiente = ${nuevo}, pendiente_at = case when ${Boolean(siguiente)} then now() else null end where id = ${v.id}`
    return true
  }) as boolean
}

export async function estadoCaptura(id: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  const [r] = await sql<{ estado: string }[]>`select estado from captura where id = ${id}`
  return r?.estado ?? null
}

// ── Como el usuario ────────────────────────────────────────────────────

/**
 * Con el vínculo, la transacción va además con su cuenta (`x-troppero-cuenta`,
 * varias cuentas 14/11): la base ve y carga sólo en ésa, como en la app. Con un
 * id suelto (aceptar una invitación), sin cuenta. Con `carga`, antes de nada se
 * revisa que siga pudiendo cargar en esa sección.
 */
export async function comoUsuario<T>(quien: string | Pick<Vinculo, 'user_id' | 'empresa_id'>, fn: (tx: Tx) => Promise<T>, carga?: Seccion): Promise<T> {
  return (await sql.begin(async (tx) => {
    if (carga) {
      if (typeof quien === 'string' || !('id' in quien)) throw new Error('Una carga necesita el vínculo completo')
      await exigirCarga(tx, quien as Vinculo, carga)
    }
    await comoEl(tx, quien)
    return fn(tx)
  })) as T
}

/** Para las transacciones que arman otros módulos (la planilla de vacunación): como el usuario, en su cuenta. */
export const usarCuentaVinculada = (tx: Tx, v: Pick<Vinculo, 'user_id' | 'empresa_id'>) => comoEl(tx, v)

async function comoEl(tx: Tx, quien: string | Pick<Vinculo, 'user_id' | 'empresa_id'>): Promise<void> {
  const userId = typeof quien === 'string' ? quien : quien.user_id
  await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: 'authenticated' })}, true)`
  if (typeof quien !== 'string')
    await tx`select set_config('request.headers', ${JSON.stringify({ 'x-troppero-cuenta': quien.empresa_id })}, true)`
  // Lo que se escribe desde acá entra por WhatsApp: la base lo anota (quién marcó un pago y por dónde, 24/12).
  await tx`select set_config('troppero.canal', 'whatsapp', true)`
  await tx.unsafe('set local role authenticated')
}

const ROL_TEXTO: Record<string, string> = { dueno: 'Dueño', encargado: 'Encargado', peon: 'Peón', vet: 'Veterinario', contador: 'Contador' }

/**
 * Lo que la base sabe de la semana, para el resumen (`armarResumen`). Un snapshot consistente, como el usuario y con sus
 * permisos: lo que no ve ni se consulta. Lee registros de la app y de WhatsApp por igual.
 */
export async function datosSemana(v: Vinculo, periodo: PeriodoSemana, fetcher: typeof fetch = fetch): Promise<SemanaCampo> {
  const { desde, hasta, corte } = periodo
  const base = await sql.begin('isolation level repeatable read read only', async tx => {
    await comoEl(tx, v)
    const [empresa] = await tx<{ nombre: string }[]>`select nombre from empresa where id=${v.empresa_id}
      and exists(select 1 from miembro_empresa where user_id=${v.user_id} and empresa_id=${v.empresa_id})`
    if (!empresa) throw new Error('El vínculo no tiene acceso a esta empresa')
    const [m] = await tx<{ rol: string; niveles: Niveles }[]>`select m.rol, to_jsonb(m)->'niveles' as niveles from miembro_empresa m where user_id=${v.user_id} and empresa_id=${v.empresa_id}`
    const niveles: Niveles = m ? nivelesDe(m) : {}
    const ve = { campos: veSeccion(niveles, 'campos'), hacienda: veSeccion(niveles, 'hacienda'), plata: veSeccion(niveles, 'plata') }

    const campos = await tx<{ nombre: string; contorno: unknown; lat: number | null; lon: number | null }[]>`select nombre, to_jsonb(c)->'contorno' as contorno,
      (to_jsonb(c)->>'lat')::float8 as lat, (to_jsonb(c)->>'lon')::float8 as lon from campo c where empresa_id=${v.empresa_id} order by nombre`

    // Hacienda al empezar y al cerrar la semana, por campo y categoría. La base guarda el estado de hoy: se vuelve atrás
    // con los eventos (las altas posteriores no estaban, las bajas posteriores sí, y un movimiento posterior lo deja en su origen).
    const hacienda = ve.hacienda ? await tx<SemanaCampo['hacienda']>`
      with a as (select a.id, a.estado::text estado, a.categoria::text categoria, c.nombre campo from animal a
          left join potrero p on p.id=a.potrero_id left join campo c on c.id=p.campo_id where a.empresa_id=${v.empresa_id}),
        ev as (select e.animal_id, e.tipo::text tipo, e.fecha, e.created_at, e.datos from evento e
          where e.empresa_id=${v.empresa_id} and e.fecha>=${desde}::date and e.tipo in ('alta','baja','movimiento')),
        mv as (select ev.animal_id, ev.fecha, ev.created_at, c.nombre origen from ev
          join potrero p on p.id=(ev.datos->>'potrero_origen_id')::uuid join campo c on c.id=p.campo_id where ev.tipo='movimiento'),
        x as (select a.*,
          (select origen from mv where mv.animal_id=a.id order by fecha, created_at limit 1) o_ini,
          (select origen from mv where mv.animal_id=a.id and mv.fecha>${hasta}::date order by fecha, created_at limit 1) o_fin,
          not exists(select 1 from ev where ev.animal_id=a.id and ev.tipo='alta' and ev.fecha>${hasta}::date)
            and (a.estado='activo' or exists(select 1 from ev where ev.animal_id=a.id and ev.tipo='baja' and ev.fecha>${hasta}::date)) vivo_fin,
          not exists(select 1 from ev where ev.animal_id=a.id and ev.tipo='alta')
            and (a.estado='activo' or exists(select 1 from ev where ev.animal_id=a.id and ev.tipo='baja')) vivo_ini
          from a)
      select campo, categoria, sum(cabezas)::int cabezas, sum(antes)::int antes from (
        select coalesce(o_fin, campo) campo, categoria, 1 cabezas, 0 antes from x where vivo_fin
        union all select coalesce(o_ini, campo), categoria, 0, 1 from x where vivo_ini) t
      group by 1,2 order by 1,2` : []

    // Altas, bajas y movimientos de la semana. El campo es el de origen del movimiento si lo hay; si no, donde está el animal.
    const eventos = ve.hacienda ? await tx<SemanaCampo['eventos']>`select ev.tipo::text tipo, ev.datos->>'motivo' motivo, a.categoria::text categoria,
        coalesce(co.nombre, ev.datos->>'campo_eliminado', ca.nombre) campo, cd.nombre destino, ev.fecha::text fecha, count(*)::int n
      from evento ev join animal a on a.id=ev.animal_id
      left join potrero pa on pa.id=a.potrero_id left join campo ca on ca.id=pa.campo_id
      left join potrero po on po.id=(ev.datos->>'potrero_origen_id')::uuid left join campo co on co.id=po.campo_id
      left join potrero pd on pd.id=(ev.datos->>'potrero_destino_id')::uuid left join campo cd on cd.id=pd.campo_id
      where ev.empresa_id=${v.empresa_id} and ev.tipo in ('alta','baja','movimiento') and ev.fecha between ${desde}::date and ${hasta}::date
      group by 1,2,3,4,5,6 order by 6,1` : []

    const cobrosVenta = ve.plata ? await tx<SemanaCampo['cobrosVenta']>`select m.fecha_devengo::text fecha, coalesce(ca.nombre,m.campo_eliminado||' (eliminado)') campo, m.estado='liquidado' cobrado
      from movimiento_financiero m join categoria_movimiento c on c.id=m.categoria_id left join campo ca on ca.id=m.campo_id
      where m.empresa_id=${v.empresa_id} and m.tipo='ingreso' and m.estado<>'anulado' and c.nombre='Venta de hacienda'
      and m.fecha_devengo between ${desde}::date - 3 and ${hasta}::date + 7` : []

    // Sólo lo que se pagó o se cobró, el día en que se movió la plata: lo pendiente sumado acá decía «gastaste» de más (ronda 9, B5).
    const plata = ve.plata ? await tx<SemanaCampo['plata']>`select m.tipo::text tipo, m.monto::float8 monto, m.descripcion, m.contraparte,
        c.nombre categoria, coalesce(m.fecha_cobro_pago,m.fecha_devengo)::text fecha
      from movimiento_financiero m left join categoria_movimiento c on c.id=m.categoria_id
      where m.empresa_id=${v.empresa_id} and m.estado='liquidado' and coalesce(m.fecha_cobro_pago,m.fecha_devengo) between ${desde}::date and ${hasta}::date
      order by m.monto desc` : []
    const [plataAntes] = ve.plata ? await tx<SemanaCampo['plataAntes'][]>`select
        coalesce(sum(monto) filter (where tipo='ingreso'),0)::float8 ingresos, coalesce(sum(monto) filter (where tipo='gasto'),0)::float8 gastos
      from movimiento_financiero where empresa_id=${v.empresa_id} and estado='liquidado'
      and coalesce(fecha_cobro_pago,fecha_devengo) between ${desde}::date - 7 and ${hasta}::date - 7` /* los mismos días de la semana anterior */ : [{ ingresos: 0, gastos: 0 }]
    // Lo pendiente que ya venció y lo que vence en los próximos 30 días.
    const pendientes = ve.plata ? await tx<SemanaCampo['pendientes']>`select m.id::text, m.tipo::text tipo, m.monto::float8 monto, m.descripcion,
        m.contraparte, c.nombre categoria, m.fecha_devengo::text fecha, coalesce(m.fecha_vencimiento, m.fecha_devengo)::text vence
      from movimiento_financiero m left join categoria_movimiento c on c.id=m.categoria_id
      where m.empresa_id=${v.empresa_id} and m.estado='pendiente' and coalesce(m.fecha_vencimiento, m.fecha_devengo) <= ${corte}::date + 30
      order by 8, m.id` : []

    const tareas = ve.campos ? await tx<SemanaCampo['tareas']>`select t.id::text, t.descripcion, ca.nombre campo, t.vence::text vence
      from campo_tarea t left join campo ca on ca.id=t.campo_id
      where t.empresa_id=${v.empresa_id} and t.estado='pendiente' and t.vence < ${corte}::date order by t.vence` : []
    const lluviaManual = ve.campos ? await tx<SemanaCampo['lluviaManual']>`select c.nombre as campo,count(*)::int as mediciones,sum(l.mm)::float8 as mm
      from lluvia l join campo c on c.id=l.campo_id where l.empresa_id=${v.empresa_id}
      and l.fecha between ${desde}::date and ${hasta}::date and l.fuente='manual' group by c.id,c.nombre order by c.nombre` : []

    // Quién anotó: todo lo cargado en la semana (hora argentina), por persona y por dónde.
    const desdeTs = `${desde}T00:00:00-03:00`, hastaTs = `${sumarDias(hasta, 1)}T00:00:00-03:00`
    const cargas = await tx<{ uid: string; canal: string; n: number }[]>`select created_by::text uid,
        case when canal='whatsapp' then 'whatsapp' else 'app' end canal, count(*)::int n from (
        select created_by, canal from evento where empresa_id=${v.empresa_id} and created_at>=${desdeTs}::timestamptz and created_at<${hastaTs}::timestamptz
        union all select created_by, canal from movimiento_financiero where empresa_id=${v.empresa_id} and created_at>=${desdeTs}::timestamptz and created_at<${hastaTs}::timestamptz
        union all select created_by, canal from lluvia where empresa_id=${v.empresa_id} and created_at>=${desdeTs}::timestamptz and created_at<${hastaTs}::timestamptz
        union all select created_by, canal from recorrida where empresa_id=${v.empresa_id} and created_at>=${desdeTs}::timestamptz and created_at<${hastaTs}::timestamptz
        union all select created_by, null from campo_tarea where empresa_id=${v.empresa_id} and created_at>=${desdeTs}::timestamptz and created_at<${hastaTs}::timestamptz
      ) t where created_by is not null group by 1,2`
    return { empresa: empresa.nombre, ve, campos, hacienda, eventos, cobrosVenta, plata, plataAntes, pendientes, tareas, lluviaManual, cargas }
  })

  // Nombres y puestos fuera de la transacción del usuario (auth.users no se lee con su rol).
  const ids = [...new Set(base.cargas.map((c) => c.uid))]
  const personas = ids.length ? await sql<{ id: string; nombre: string | null; rol: string | null }[]>`
    select u.id::text, nullif(trim(u.raw_user_meta_data->>'nombre'), '') nombre, m.rol
    from auth.users u left join miembro_empresa m on m.user_id=u.id and m.empresa_id=${v.empresa_id} where u.id = any(${ids}::uuid[])` : []
  const quien = new Map(personas.map((p) => [p.id, p]))
  const cargas = base.cargas.map((c) => {
    const p = quien.get(c.uid)
    return { nombre: p?.nombre ?? 'Alguien del equipo', rol: p?.rol ? ROL_TEXTO[p.rol] ?? p.rol : null, canal: c.canal as 'whatsapp' | 'app', n: c.n }
  })

  // La lluvia de la zona: los días son los del campo con más hacienda (o el primero ubicado); el total, de todos.
  let clima: SemanaCampo['clima'] = null, climaCampo: string | null = null
  const lluviaCampos: NonNullable<SemanaCampo['lluviaCampos']> = []
  if (base.ve.campos) {
    const cab = new Map<string, number>()
    for (const h of base.hacienda) if (h.campo) cab.set(h.campo, (cab.get(h.campo) ?? 0) + h.cabezas)
    const ubicados = [...base.campos].sort((a, b) => (cab.get(b.nombre) ?? 0) - (cab.get(a.nombre) ?? 0)).map((c) => ({ campo: c.nombre, punto: puntoCampo(c) }))
      .filter((c): c is { campo: string; punto: NonNullable<typeof c.punto> } => !!c.punto)
    const hoy = periodo.hoy ?? corte
    const hora = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
    // De a 10 a la vez, como «¿cuánto llovió?»: con muchos campos no se satura el servicio del clima.
    for (let i = 0; i < ubicados.length; i += 10) {
      const xs = await Promise.all(ubicados.slice(i, i + 10).map(async (c) => ({ campo: c.campo, k: await climaSemana(c.punto, corte, fetcher, periodo.modo ? { desde, hasta, hoy, hora } : undefined) })))
      for (const { campo, k } of xs) if (k) {
        if (!clima) { clima = k; climaCampo = campo }
        lluviaCampos.push({ campo, mm: k.semana.reduce((a, x) => a + x, 0) })
      }
    }
  }
  return {
    empresa: base.empresa, periodo, ve: base.ve, campos: base.campos.map((c) => c.nombre), hacienda: base.hacienda, eventos: base.eventos,
    cobrosVenta: base.cobrosVenta, plata: base.plata, plataAntes: base.plataAntes, pendientes: base.pendientes, tareas: base.tareas,
    cargas, lluviaManual: base.lluviaManual, clima, climaCampo, lluviaCampos,
  }
}

export async function contexto(v: Vinculo, hoy: string): Promise<Contexto & { categoriasOcr: { id: string; nombre: string; grupo: string | null; aplica_a: string | null }[] }> {
  const [u] = await sql<{ nombre: string | null }[]>`
    select nullif(trim(raw_user_meta_data->>'nombre'), '') as nombre from auth.users where id = ${v.user_id}`
  return comoUsuario(v, async (tx) => {
    const filas = await tx<{ campo_id: string; campo: string; potrero_id: string | null; potrero: string | null }[]>`
      select c.id as campo_id, c.nombre as campo, p.id as potrero_id, p.nombre as potrero
      from campo c left join potrero p on p.campo_id = c.id
      where c.empresa_id = ${v.empresa_id}
      order by c.nombre, p.nombre`
    const campos: Campo[] = []
    for (const f of filas) {
      let c = campos.find((x) => x.id === f.campo_id)
      if (!c) campos.push((c = { id: f.campo_id, nombre: f.campo, potreros: [] }))
      if (f.potrero_id) c.potreros.push({ id: f.potrero_id, nombre: f.potrero! })
    }
    for (const c of campos) c.potreros.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))
    const eliminados = await tx<CampoEliminado[]>`
      select nombre, (eliminado_at at time zone 'America/Argentina/Buenos_Aires')::date::text as fecha, animales, pagado, pendiente
      from campo_eliminado_registro where empresa_id = ${v.empresa_id} order by eliminado_at desc limit 100`
    const cats = await tx<{ id: string; nombre: string; grupo: string | null; aplica_a: string | null }[]>`
      select id, nombre, grupo::text, aplica_a::text from categoria_movimiento
      where (empresa_id is null or empresa_id = ${v.empresa_id})
      order by empresa_id nulls first, nombre`
    const categoriasGasto: Categoria[] = cats
      .filter((c) => c.aplica_a === null || c.aplica_a === 'gasto')
      .map((c) => ({ id: c.id, nombre: c.nombre }))
    const [m] = await tx<{ rol: string; niveles: Niveles }[]>`
      select m.rol, to_jsonb(m)->'niveles' as niveles from miembro_empresa m where user_id = ${v.user_id} and empresa_id = ${v.empresa_id}`
    return { hoy, nombre: u?.nombre ?? null, campos, eliminados: [...eliminados], categoriasGasto, categoriasOcr: cats, niveles: m ? nivelesDe(m) : {} }
  })
}

/**
 * Los campos y potreros de todas sus cuentas: sólo para entender mejor un audio
 * antes de saber de qué cuenta es (los nombres ayudan a transcribir). Nada de
 * esto se usa para cargar ni para contestar.
 */
export async function camposDeTodas(userId: string): Promise<Campo[]> {
  // De a una cuenta (la base no deja ver varias en un mismo pedido).
  const campos: Campo[] = []
  for (const c of await cuentasDe(userId)) {
    const filas = await comoUsuario({ user_id: userId, empresa_id: c.id }, (tx) => tx<{ campo_id: string; campo: string; potrero_id: string | null; potrero: string | null }[]>`
      select c.id as campo_id, c.nombre as campo, p.id as potrero_id, p.nombre as potrero
      from campo c left join potrero p on p.campo_id = c.id order by c.nombre, p.nombre`)
    for (const f of filas) {
      let campo = campos.find((x) => x.id === f.campo_id)
      if (!campo) campos.push((campo = { id: f.campo_id, nombre: f.campo, potreros: [] }))
      if (f.potrero_id) campo.potreros.push({ id: f.potrero_id, nombre: f.potrero! })
    }
  }
  return campos
}

export type TablaCarga = 'lluvia' | 'movimiento_financiero' | 'observacion_potrero'

/** Comprueba el ID concreto con RLS y dentro de la empresa del vínculo. */
export function verificarCarga(v: Vinculo, tabla: TablaCarga, id: string): Promise<boolean> {
  return comoUsuario(v, async (tx) => {
    const filas = tabla === 'lluvia'
      ? await tx`select id from lluvia where id = ${id} and empresa_id = ${v.empresa_id}`
      : tabla === 'observacion_potrero'
      ? await tx`select id from observacion_potrero where id = ${id} and empresa_id = ${v.empresa_id}`
      : await tx`select id from movimiento_financiero where id = ${id} and empresa_id = ${v.empresa_id}`
    return filas.length === 1
  })
}

/** Una captura confirmada puede estar todavía escribiendo; su estado solo no prueba la carga. */
export async function verificarCargaDeCaptura(v: Vinculo, id: string): Promise<boolean | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  const [c] = await sql<{ escrito_tabla: string | null; escrito_id: string | null }[]>`
    select escrito_tabla, escrito_id from captura
    where id = ${id} and empresa_id = ${v.empresa_id} and user_id = ${v.user_id}`
  const tablas: string[] = ['lluvia', 'movimiento_financiero', 'observacion_potrero']
  if (c?.escrito_tabla === 'captura' && c.escrito_id === id) {
    const [nota] = await sql`select 1 from captura where id=${id} and empresa_id=${v.empresa_id} and user_id=${v.user_id}
      and estado='confirmada' and propuesta->>'tipo'='nota'`
    return Boolean(nota)
  }
  if (!c?.escrito_id || !c.escrito_tabla || !tablas.includes(c.escrito_tabla)) return null
  return verificarCarga(v, c.escrito_tabla as TablaCarga, c.escrito_id)
}

// ── Escrituras ─────────────────────────────────────────────────────────

export function escribirLluvia(v: Vinculo, b: Borrador, id: string): Promise<string> {
  return comoUsuario(v, async (tx) => {
    const campo = await tx`select 1 from campo where id=${b.campoId!} and empresa_id=${v.empresa_id}`
    if(campo.length!==1)throw new Error('Campo ajeno a la empresa')
    const [r] = await tx<{ id: string }[]>`
      insert into lluvia (id, empresa_id, campo_id, fecha, mm, fuente, canal)
      values (${id}, ${v.empresa_id}, ${b.campoId!}, ${b.fecha!}, ${b.mm!}, 'manual', 'whatsapp')
      returning id`
    return r.id
  }, 'campos')
}

/** `quien`: el nombre de quien lo pagó, si lo pagó la persona (no hay reintegros: Lau, 01/12). */
export function escribirGasto(v: Vinculo, b: Borrador, comprobanteUrl: string | null, id: string, quien: string | null = null): Promise<string> {
  const lineas = (b.ivaLineas ?? []).filter((l) => l.neto || l.iva)
  const neto = lineas.reduce((s, l) => s + (l.neto || 0), 0)
  const iva = lineas.reduce((s, l) => s + (l.iva || 0), 0)
  return comoUsuario(v, async (tx) => {
    const campo = await tx`select 1 from campo where id=${b.campoId!} and empresa_id=${v.empresa_id}`
    const categoria = await tx`select 1 from categoria_movimiento where id=${b.categoriaId!} and (empresa_id is null or empresa_id=${v.empresa_id})`
    if(campo.length!==1 || categoria.length!==1)throw new Error('Campo o categoría ajenos a la empresa')
    // Pagado (por el campo o por quien escribe): liquidado con su fecha de pago, y si lo pagó la persona, se anota quién.
    // Hay que pagarlo: pendiente con su vencimiento (la deuda con la contraparte), en la Agenda del dueño.
    const pendiente = b.pago === 'a_pagar'
    const vence = pendiente ? sumarDias(b.fecha!, b.venceDias ?? 0) : null
    const contraparte = b.contraparte ?? null
    const descripcion = b.pago === 'yo' && quien ? `${b.descripcion ? `${b.descripcion} · ` : ''}Pagó ${quien}` : (b.descripcion ?? null)
    await tx`
      insert into movimiento_financiero (
        id, empresa_id, tipo, categoria_id, campo_id, monto, fecha_devengo, fecha_cobro_pago,
        estado, descripcion, contraparte, cuit_contraparte, comprobante_tipo, comprobante_url,
        neto_total, iva_total, canal, fecha_vencimiento)
      values (
        ${id}, ${v.empresa_id}, 'gasto', ${b.categoriaId!}, ${b.campoId!}, ${b.monto!}, ${b.fecha!}, ${pendiente ? null : b.fecha!},
        ${pendiente ? 'pendiente' : 'liquidado'}, ${descripcion}, ${contraparte}, ${b.cuit ?? null},
        ${b.comprobanteTipo ?? null}, ${comprobanteUrl},
        ${lineas.length ? neto : null}, ${lineas.length ? iva : null}, 'whatsapp', ${vence})`
    for (const [i, l] of lineas.entries()) {
      await tx`
        insert into movimiento_iva_linea (empresa_id, movimiento_id, concepto, neto, alicuota, iva, orden, canal)
        values (${v.empresa_id}, ${id}, ${l.concepto ?? null}, ${l.neto || 0}, ${l.alicuota}, ${l.iva || 0}, ${i}, 'whatsapp')`
    }
    return id
  }, 'plata')
}

/** Sube la foto al bucket privado, con el mismo path que usa la app. */
export async function subirComprobante(empresaId: string, movimientoId: string, bytes: Uint8Array, mime: string): Promise<string> {
  const path = `${empresaId}/${movimientoId}.jpg`
  const clave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/storage/v1/object/comprobantes/${path}`, {
    method: 'POST',
    headers: {
      // La plataforma puede dar la clave nueva (sb_secret_…), que no es un JWT:
      // sólo en Authorization, Storage la rechaza ("Invalid Compact JWS"). Con
      // `apikey` el gateway la cambia por un JWT de servicio. Sirve para las dos.
      apikey: clave,
      Authorization: `Bearer ${clave}`,
      'Content-Type': mime,
      'x-upsert': 'true',
    },
    body: bytes as Uint8Array<ArrayBuffer>,
  })
  if (!res.ok) throw new Error(`Storage ${res.status}: ${await res.text()}`)
  return path
}

// ── Lecturas para las respuestas ───────────────────────────────────────

/** mm medidos (manual) en el mes de `hasta`, hasta ese día; y lo mismo un año antes. */
export function lluviaMes(v: Vinculo, campoId: string | null, hasta: string, soloDia = false) {
  const desde = soloDia ? hasta : `${hasta.slice(0, 7)}-01`
  const antDesde = `${Number(hasta.slice(0, 4)) - 1}${hasta.slice(4, 7)}-01`
  const antDia = Math.min(Number(hasta.slice(8)), Number(finDeMes(antDesde).slice(8)))
  const antHasta = `${antDesde.slice(0, 8)}${String(antDia).padStart(2, '0')}`
  return comoUsuario(v, (tx) =>
    tx<{ campo_id: string; campo: string; mes_mm: number; mes_mediciones: number; ant_mm: number | null }[]>`
      select c.id as campo_id, c.nombre as campo,
        coalesce(sum(l.mm) filter (where l.fecha between ${desde} and ${hasta}), 0)::float8 as mes_mm,
        (count(l.id) filter (where l.fecha between ${desde} and ${hasta}))::int as mes_mediciones,
        (sum(l.mm) filter (where l.fecha between ${antDesde} and ${antHasta}))::float8 as ant_mm
      from campo c
      left join lluvia l on l.campo_id = c.id and l.fuente = 'manual'
      where c.empresa_id = ${v.empresa_id} and (${campoId}::uuid is null or c.id = ${campoId})
      group by c.id, c.nombre
      order by c.nombre`,
  )
}

/** Devuelve cada fuente por separado. Un cero registrado se conserva como tal. */
export function lluviaPeriodo(v: Vinculo, campoId: string | null, desde: string, hasta: string) {
  return comoUsuario(v, tx =>
    tx<{ campo: string; medida: number | null; estimada: number | null; dias_estimados: number }[]>`
      select c.nombre as campo,
        sum(l.mm) filter (where l.fuente = 'manual')::float8 as medida,
        sum(l.mm) filter (where l.fuente = 'open_meteo')::float8 as estimada,
        count(distinct l.fecha) filter (where l.fuente = 'open_meteo')::int as dias_estimados
      from campo c
      left join lluvia l on l.campo_id = c.id and l.empresa_id = c.empresa_id
        and l.fecha between ${desde} and ${hasta}
      where c.empresa_id = ${v.empresa_id} and (${campoId}::uuid is null or c.id = ${campoId})
      group by c.id, c.nombre order by c.nombre`
  )
}

/** Total de la categoría en el mes de `fecha` (el del gasto, no el de hoy). */
export async function gastoMes(v: Vinculo, categoriaId: string, fecha: string) {
  const desde = `${fecha.slice(0, 7)}-01`
  const [r] = await comoUsuario(v, (tx) =>
    tx<{ total: number; cantidad: number }[]>`
      select coalesce(sum(monto), 0)::float8 as total, count(*)::int as cantidad
      from movimiento_financiero
      where empresa_id = ${v.empresa_id} and categoria_id = ${categoriaId} and tipo = 'gasto'
        and estado <> 'anulado'
        and fecha_devengo >= ${desde}::date and fecha_devengo < (${desde}::date + interval '1 month')`,
  )
  return r
}

export function hacienda(v: Vinculo, b: Borrador): Promise<FilaHacienda[]> {
  return comoUsuario(v, (tx) =>
    tx<FilaHacienda[]>`
      select c.nombre as campo, p.nombre as potrero, a.categoria::text as categoria, sum(a.cabezas)::int as cabezas
      from v_composicion_potrero a join potrero p on p.id = a.potrero_id join campo c on c.id = p.campo_id
      where a.empresa_id = ${v.empresa_id}
        and (${b.campoId ?? null}::uuid is null or c.id = ${b.campoId ?? null})
        and (${b.potreroId ?? null}::uuid is null or p.id = ${b.potreroId ?? null})
      group by c.nombre, p.nombre, a.categoria`,
  )
}

export async function vencimientos(v: Vinculo, hoy: string, dias: number): Promise<{ hasta: string; filas: FilaVencimiento[] }> {
  const hasta = sumarDias(hoy, dias)
  const filas = await comoUsuario(v, (tx) =>
    tx<FilaVencimiento[]>`
      select m.fecha_vencimiento::text as fecha, m.tipo::text as tipo, m.monto::float8 as monto,
             m.descripcion, m.contraparte, cat.nombre as categoria
      from movimiento_financiero m left join categoria_movimiento cat on cat.id = m.categoria_id
      where m.empresa_id = ${v.empresa_id} and m.estado = 'pendiente'
        and m.fecha_vencimiento is not null and m.fecha_vencimiento <= ${hasta}
      order by m.fecha_vencimiento, m.id`,
  )
  return { hasta, filas }
}

/** Cuándo llegó cada animal al potrero: su último movimiento (o su alta). */
export function diasEnPotrero(v: Vinculo, potreroId: string) {
  return comoUsuario(v, (tx) =>
    tx<{ desde: string; cabezas: number }[]>`
      select coalesce(ult.fecha, a.created_at::date)::text as desde, count(*)::int as cabezas
      from animal a
      left join lateral (
        select max(e.fecha)::date as fecha from evento e
        where e.animal_id = a.id and e.tipo in ('movimiento', 'alta')
      ) ult on true
      where a.empresa_id = ${v.empresa_id} and a.potrero_id = ${potreroId} and a.estado = 'activo'
      group by 1`,
  )
}

// ── Recorrida ──────────────────────────────────────────────────────────

/** Una observación lista para escribir: el id se elige antes, como en lluvia y gastos. */
export type ObsEscrita = {
  id: string
  potreroId: string
  campoId: string
  agua: Agua | null
  pasto: Pasto | null
  electrico: Electrico | null
  conteo: number | null
  novedad: string | null
}

/**
 * Las mismas reglas que la app (src/features/campo/recorrida/api.ts): una
 * recorrida por campo y día, y una observación por potrero en esa recorrida. Si
 * el potrero ya tenía observación hoy, se completa: lo nuevo pisa los estados
 * que dijo y la novedad se suma. Devuelve el id de cada observación.
 */
export function escribirRecorrida(v: Vinculo, hoy: string, obs: ObsEscrita[]): Promise<string[]> {
  return comoUsuario(v, async (tx) => {
    const filas=await tx<{id:string;campo_id:string}[]>`select p.id,p.campo_id from potrero p join campo c on c.id=p.campo_id
      where p.empresa_id=${v.empresa_id} and c.empresa_id=${v.empresa_id} and p.id=any(${sql.array(obs.map(o=>o.potreroId))}::uuid[])`
    const campos=new Map(filas.map(p=>[p.id,p.campo_id]))
    if(obs.some(o=>campos.get(o.potreroId)!==o.campoId))throw new Error('Potrero ajeno al campo o empresa')
    // Dos capturas diferentes pueden confirmar a la vez. Serializar los campos
    // en un orden fijo evita duplicados entre bots y bloqueos cruzados.
    for (const campoId of [...new Set(obs.map((o) => o.campoId))].sort())
      await tx`select pg_advisory_xact_lock(hashtextextended(${`${v.empresa_id}|${campoId}|${hoy}`}, 0))`
    const recorridas = new Map<string, string>()
    const ids: string[] = []
    for (const o of obs) {
      let rec = recorridas.get(o.campoId)
      if (!rec) {
        const [r] = await tx<{ id: string }[]>`
          select id from recorrida
          where empresa_id = ${v.empresa_id} and campo_id = ${o.campoId} and fecha = ${hoy}
          order by created_at limit 1`
        rec = r?.id ?? (await tx<{ id: string }[]>`
          insert into recorrida (empresa_id, campo_id, fecha, canal) values (${v.empresa_id}, ${o.campoId}, ${hoy}, 'whatsapp')
          returning id`)[0].id
        recorridas.set(o.campoId, rec)
      }
      const [prev] = await tx<{ id: string; novedad: string | null }[]>`
        select id, novedad from observacion_potrero
        where recorrida_id = ${rec} and potrero_id = ${o.potreroId}
        order by created_at limit 1`
      if (prev) {
        const novedad = !o.novedad
          ? prev.novedad
          : !prev.novedad || prev.novedad === o.novedad
          ? o.novedad
          : prev.novedad.includes(o.novedad) ? prev.novedad : `${prev.novedad} · ${o.novedad}`
        await tx`
          update observacion_potrero set
            agua = coalesce(${o.agua}::agua_estado, agua),
            pasto = coalesce(${o.pasto}::pasto_estado, pasto),
            electrico = coalesce(${o.electrico}::electrico_estado, electrico),
            conteo = coalesce(${o.conteo}::int, conteo),
            conteo_categoria = case when ${o.conteo}::int is null then conteo_categoria end,
            novedad = ${novedad}
          where id = ${prev.id}`
        ids.push(prev.id)
      } else {
        await tx`
          insert into observacion_potrero (id, empresa_id, recorrida_id, potrero_id, agua, pasto, electrico, conteo, novedad, canal)
          values (${o.id}, ${v.empresa_id}, ${rec}, ${o.potreroId}, ${o.agua}::agua_estado, ${o.pasto}::pasto_estado,
            ${o.electrico}::electrico_estado, ${o.conteo}::int, ${o.novedad}, 'whatsapp')`
        ids.push(o.id)
      }
    }
    return ids
  }, 'campos')
}

// ── Consultas nuevas: datos del productor bajo el mismo RLS ──────────────

export function resumenRecorrida(v: Vinculo, fecha: string, campoId: string | null) {
  return comoUsuario(v, (tx) => tx<{ campo: string; recorridos: number; total: number; pendientes: string[] }[]>`
    select c.nombre as campo, count(p.id)::int as total,
      count(p.id) filter (where exists (select 1 from observacion_potrero o join recorrida r on r.id=o.recorrida_id
        where o.potrero_id=p.id and r.fecha=${fecha} and r.empresa_id=${v.empresa_id}))::int as recorridos,
      coalesce(array_agg(p.nombre order by p.nombre) filter (where p.id is not null and not exists
        (select 1 from observacion_potrero o join recorrida r on r.id=o.recorrida_id
         where o.potrero_id=p.id and r.fecha=${fecha} and r.empresa_id=${v.empresa_id})), '{}'::text[]) as pendientes
    from campo c left join potrero p on p.campo_id=c.id
    where c.empresa_id=${v.empresa_id} and (${campoId}::uuid is null or c.id=${campoId})
    group by c.id,c.nombre order by c.nombre`)
}

export type UltimaObservacion = { fecha: string; campo: string; potrero: string; agua: Agua | null; pasto: Pasto | null; electrico: Electrico | null; conteo: number | null; novedad: string | null }
export async function ultimaObservacion(v: Vinculo, potreroId: string): Promise<UltimaObservacion | null> {
  const filas = await comoUsuario(v, (tx) => tx<UltimaObservacion[]>`
    select r.fecha::text,c.nombre as campo,p.nombre as potrero,o.agua,o.pasto,o.electrico,o.conteo,o.novedad
    from observacion_potrero o join recorrida r on r.id=o.recorrida_id join potrero p on p.id=o.potrero_id join campo c on c.id=r.campo_id
    where o.empresa_id=${v.empresa_id} and p.id=${potreroId}
    order by r.fecha desc,o.created_at desc,o.id desc limit 1`)
  return filas[0] ?? null
}

export function novedades(v: Vinculo, desde: string, hasta: string, campoId: string | null) {
  return comoUsuario(v, (tx) => tx<{ fecha: string; campo: string; potrero: string; novedad: string }[]>`
    select r.fecha::text,c.nombre as campo,p.nombre as potrero,o.novedad
    from observacion_potrero o join recorrida r on r.id=o.recorrida_id join potrero p on p.id=o.potrero_id join campo c on c.id=r.campo_id
    where o.empresa_id=${v.empresa_id} and r.fecha between ${desde} and ${hasta}
      and nullif(trim(o.novedad),'') is not null and (${campoId}::uuid is null or c.id=${campoId})
    order by r.fecha desc,o.created_at desc,o.id desc limit 11`)
}

// left join: la plata guardada de un campo eliminado sigue contando, con su nombre (23/12).
export function resumenGastos(v: Vinculo, desde: string, hasta: string, campoId: string | null, categoriaId: string | null) {
  return comoUsuario(v, (tx) => tx<{ campo: string; categoria: string; cantidad: number; total: number; pendiente: number }[]>`
    select coalesce(c.nombre,m.campo_eliminado||' (eliminado)') as campo,coalesce(cat.nombre,'Sin categoría') as categoria,count(*)::int as cantidad,sum(m.monto)::float8 as total,
      coalesce(sum(m.monto) filter (where m.estado::text='pendiente'),0)::float8 as pendiente
    from movimiento_financiero m left join campo c on c.id=m.campo_id left join categoria_movimiento cat on cat.id=m.categoria_id
    where m.empresa_id=${v.empresa_id} and m.tipo='gasto' and m.estado<>'anulado' and m.monto>0
      and m.fecha_devengo between ${desde} and ${hasta}
      and (${campoId}::uuid is null or m.campo_id=${campoId}) and (${categoriaId}::uuid is null or m.categoria_id=${categoriaId})
    group by 1,cat.nombre order by 1,cat.nombre`)
}

export type CargaReciente = { fecha: string; tipo: string; campo: string; cantidad: number | null; contenido?: string | null }
/** Una captura confirmada sólo se muestra cuando el registro concreto sigue existiendo. */
export async function cargasRecientes(v: Vinculo, campoId: string | null, niveles?: Niveles) {
  // Cada uno ve lo suyo, y sólo de las secciones donde ve o manda.
  // null es el dueño: no confundirlo con «sin dato» (undefined = ya no es miembro, nada).
  const vigentes = niveles !== undefined ? niveles : await nivelesVinculados(v)
  const n: Niveles = vigentes === undefined ? {} : vigentes
  const campos = tieneSeccion(n, 'campos')
  const plata = tieneSeccion(n, 'plata')
  const hacienda = tieneSeccion(n, 'hacienda')
  return comoUsuario(v, (tx) => tx<CargaReciente[]>`
    select x.fecha,x.tipo,x.campo,x.cantidad,x.contenido from (
      select cap.created_at, l.fecha::text as fecha,'lluvia' as tipo,c.nombre as campo,l.mm::float8 as cantidad,null::text as contenido
      from captura cap join lluvia l on cap.escrito_tabla='lluvia' and l.id=cap.escrito_id and l.empresa_id=cap.empresa_id join campo c on c.id=l.campo_id
      where ${campos} and cap.empresa_id=${v.empresa_id} and cap.user_id=${v.user_id} and cap.estado='confirmada' and (${campoId}::uuid is null or c.id=${campoId})
      union all
      select cap.created_at,m.fecha_devengo::text,'gasto',coalesce(c.nombre,m.campo_eliminado||' (eliminado)'),m.monto::float8,null::text
      from captura cap join movimiento_financiero m on cap.escrito_tabla='movimiento_financiero' and m.id=cap.escrito_id and m.empresa_id=cap.empresa_id left join campo c on c.id=m.campo_id
      where ${plata} and cap.empresa_id=${v.empresa_id} and cap.user_id=${v.user_id} and cap.estado='confirmada' and m.estado<>'anulado' and (${campoId}::uuid is null or c.id=${campoId})
      union all
      select cap.created_at,r.fecha::text,'recorrida',c.nombre,null::float8,null::text
      from captura cap join observacion_potrero o on cap.escrito_tabla='observacion_potrero' and o.id=cap.escrito_id and o.empresa_id=cap.empresa_id join recorrida r on r.id=o.recorrida_id join campo c on c.id=r.campo_id
      where ${campos} and cap.empresa_id=${v.empresa_id} and cap.user_id=${v.user_id} and cap.estado='confirmada' and (${campoId}::uuid is null or c.id=${campoId})
      union all
      select cap.created_at,coalesce(cap.propuesta->>'fecha',cap.created_at::date::text),'nota',coalesce(c.nombre,'Sin campo indicado'),null::float8,
        cap.propuesta->>'descripcion'
      from captura cap left join campo c on c.id=nullif(cap.propuesta->>'campoId','')::uuid and c.empresa_id=cap.empresa_id
      where cap.empresa_id=${v.empresa_id} and cap.user_id=${v.user_id} and cap.estado='confirmada'
        and cap.escrito_tabla='captura' and cap.escrito_id=cap.id and cap.propuesta->>'tipo'='nota'
        and ((coalesce(cap.propuesta->>'seccionNota','campos')='campos' and ${campos})
          or (cap.propuesta->>'seccionNota'='hacienda' and ${hacienda})
          or (cap.propuesta->>'seccionNota'='plata' and ${plata}))
        and (${campoId}::uuid is null or c.id=${campoId})
    ) x order by x.created_at desc limit 5`)
}

/** Después de un error: ¿cada potrero quedó hoy con lo que dijo? Un update no deja un id propio para buscar. */
export function verificarRecorrida(v: Vinculo, hoy: string, obs: ObsEscrita[]): Promise<boolean> {
  return comoUsuario(v, async (tx) => {
    for (const o of obs) {
      const filas = await tx`
        select 1 from observacion_potrero op join recorrida r on r.id = op.recorrida_id
        where r.empresa_id = ${v.empresa_id} and r.campo_id = ${o.campoId} and r.fecha = ${hoy}
          and op.potrero_id = ${o.potreroId}
          and (${o.agua}::agua_estado is null or op.agua = ${o.agua}::agua_estado)
          and (${o.pasto}::pasto_estado is null or op.pasto = ${o.pasto}::pasto_estado)
          and (${o.electrico}::electrico_estado is null or op.electrico = ${o.electrico}::electrico_estado)
          and (${o.conteo}::int is null or op.conteo = ${o.conteo}::int)
          and (${o.novedad}::text is null or position(${o.novedad}::text in coalesce(op.novedad, '')) > 0)
        limit 1`
      if (!filas.length) return false
    }
    return true
  })
}

/** Cuántos potreros de cada campo tienen observación hoy, sobre el total. */
export function avanceRecorrida(v: Vinculo, hoy: string, campoIds: string[]) {
  return comoUsuario(v, async (tx) => {
    const filas: { campo: string; recorridos: number; total: number }[] = []
    for (const id of campoIds) {
      const [f] = await tx<{ campo: string; recorridos: number; total: number }[]>`
        select c.nombre as campo,
          (select count(distinct op.potrero_id)::int from observacion_potrero op join recorrida r on r.id = op.recorrida_id
            where r.campo_id = c.id and r.fecha = ${hoy}) as recorridos,
          (select count(*)::int from potrero p where p.campo_id = c.id) as total
        from campo c where c.id = ${id} and c.empresa_id = ${v.empresa_id}`
      if (f) filas.push(f)
    }
    return filas
  })
}

/** El campo que este usuario recorre hoy, si tiene recorrida hoy en uno solo: desempata "el 5". */
export async function campoRecorridoHoy(v: Vinculo, hoy: string): Promise<string | null> {
  const filas = await comoUsuario(v, (tx) => tx<{ campo_id: string }[]>`
    select distinct campo_id from recorrida
    where empresa_id = ${v.empresa_id} and fecha = ${hoy} and created_by = ${v.user_id}`)
  return filas.length === 1 ? filas[0].campo_id : null
}

/** Los potreros con dibujo, para ubicar al que comparte su ubicación. */
export async function potrerosDibujados(v: Vinculo): Promise<PotreroDibujado[]> {
  const filas = await comoUsuario(v, (tx) => tx<{ id: string; nombre: string; campo_id: string; campo: string; poligono: unknown }[]>`
    select p.id, p.nombre, c.id as campo_id, c.nombre as campo, p.poligono
    from potrero p join campo c on c.id = p.campo_id
    where c.empresa_id = ${v.empresa_id} and p.poligono is not null`)
  return filas.map((f) => ({
    id: f.id,
    nombre: f.nombre,
    campoId: f.campo_id,
    campo: f.campo,
    poligono: (Array.isArray(f.poligono) ? f.poligono : [])
      .filter((x): x is [number, number] => Array.isArray(x) && typeof x[0] === 'number' && typeof x[1] === 'number'),
  }))
}

/** Campo y polígonos con el rol del usuario, y acotados a la empresa del vínculo. */
export function datosMapa(v: Vinculo, campoId: string, mostrarHacienda = true): Promise<MapaCampo | null> {
  return comoUsuario(v, async tx => {
    // `otras_partes`: los polígonos del campo además del contorno, cuando tiene varias partes separadas.
    const [campo] = await tx<{ id: string; nombre: string; contorno: unknown; otrasPartes: unknown; hectareas: number | null }[]>`select c.id,c.nombre,to_jsonb(c)->'contorno' as contorno,coalesce(to_jsonb(c)->'otras_partes','[]'::jsonb) as "otrasPartes",(to_jsonb(c)->>'hectareas')::float8 as hectareas from campo c where c.id=${campoId} and c.empresa_id=${v.empresa_id}
      and exists(select 1 from miembro_empresa where user_id=${v.user_id} and empresa_id=${v.empresa_id})`
    if (!campo) return null
    // Cabezas activas (vista con security_invoker: respeta RLS) y la última recorrida de cada potrero.
    const potreros = await tx<MapaCampo['potreros']>`select p.id,p.nombre,p.poligono,(to_jsonb(p)->>'hectareas')::float8 as hectareas,to_jsonb(p)->>'estado_ciclo' as "estadoCiclo",
        case when ${mostrarHacienda} then coalesce((select s.cabezas from v_stock_potrero s where s.potrero_id=p.id and s.empresa_id=${v.empresa_id}),0)::int end as cabezas,
        (select max(r.fecha)::text from observacion_potrero o join recorrida r on r.id=o.recorrida_id
          where o.potrero_id=p.id and r.empresa_id=${v.empresa_id}) as "ultimaRecorrida",
        (select jsonb_build_object('fecha',r.fecha::text,'agua',o.agua::text,'electrico',o.electrico::text,'novedad',o.novedad)
          from observacion_potrero o join recorrida r on r.id=o.recorrida_id
          where o.potrero_id=p.id and o.empresa_id=${v.empresa_id} and r.empresa_id=${v.empresa_id}
          order by r.fecha desc,o.created_at desc,o.id desc limit 1) as "ultimaObservacion"
      from potrero p join campo c on c.id=p.campo_id
      where c.id=${campo.id} and c.empresa_id=${v.empresa_id} and p.empresa_id=${v.empresa_id} order by p.nombre`
    if (!mostrarHacienda) for (const p of potreros) delete p.cabezas
    else {
      // Qué hay en cada potrero, para la lista debajo del croquis (TASK-077: «mostrarle los animales que tiene en cada potrero»).
      const cats = await tx<{ potrero_id: string; categoria: string; cabezas: number }[]>`select a.potrero_id, a.categoria::text as categoria, count(*)::int as cabezas
        from animal a join potrero p on p.id = a.potrero_id
        where p.campo_id = ${campo.id} and a.empresa_id = ${v.empresa_id} and a.estado = 'activo'
        group by a.potrero_id, a.categoria order by count(*) desc, a.categoria`
      for (const p of potreros) p.categorias = cats.filter((c) => c.potrero_id === p.id).map(({ categoria, cabezas }) => ({ categoria, cabezas }))
    }
    // Un campo que todavía no usa recorridas no se llena de «nunca».
    if (!potreros.some(p => p.ultimaRecorrida)) for (const p of potreros) delete p.ultimaRecorrida
    const infra = await tx<{ id: string; tipo: ElementoMapa['tipo']; apodo: string | null; lat: number; lng: number; linea: [number, number][] | null }[]>`
      select id, tipo::text as tipo, apodo, lat, lng, linea from infraestructura
      where campo_id=${campo.id} and empresa_id=${v.empresa_id}
        and tipo::text in ('molino','tanque','bebedero','energizador','tranquera','electrico') order by created_at limit 150`
    return { ...campo, potreros, infraestructura: infra.map(i => ({ id: i.id, tipo: i.tipo, nombre: i.tipo, apodo: i.apodo, punto: [i.lat, i.lng] as [number, number], linea: i.linea })) }
  })
}

/** La persona pidió cargar algo hace poco (15 min) y todavía no lo dijo: después de guardar o descartar se le vuelve a preguntar. */
export async function veniaACargar(v: Vinculo, mensajeId: string): Promise<boolean> {
  const [r] = await sql<{ t: string | null }[]>`select coalesce(cuerpo #>> '{text,body}', cuerpo #>> '{interactive,button_reply,title}') as t from wa_mensaje
    where vinculo_id=${v.id} and empresa_id=${v.empresa_id} and direccion='entrante' and id<>${mensajeId}
      and created_at >= now() - interval '15 minutes' order by created_at desc limit 1`
  return /\b(cargar algo|quiero cargar)\b/i.test(r?.t ?? '')
}

/** Lo último que dijo el bot (hasta 2 h antes) y el botón que se había tocado, si lo anterior fue un botón. */
export async function ultimoIntercambio(v: Vinculo, mensajeId: string): Promise<{ dicho: string; boton: string | null } | null> {
  const [r] = await sql<{ dicho: string | null; boton: string | null }[]>`select coalesce(s.cuerpo #>> '{interactive,body,text}', s.cuerpo #>> '{text,body}') as dicho,
      (select coalesce(e.cuerpo #>> '{interactive,button_reply,id}', e.cuerpo #>> '{interactive,list_reply,id}', e.cuerpo #>> '{button,payload}') from wa_mensaje e
        where e.vinculo_id = ${v.id} and e.empresa_id = ${v.empresa_id} and e.direccion = 'entrante' and e.id <> actual.id and e.created_at <= s.created_at order by e.created_at desc limit 1) as boton
    from wa_mensaje s join wa_mensaje actual on actual.id = ${mensajeId}
    where s.vinculo_id = ${v.id} and s.empresa_id = ${v.empresa_id} and s.direccion = 'saliente'
      and s.created_at <= actual.created_at and s.created_at >= actual.created_at - interval '2 hours' order by s.created_at desc limit 1`
  return r?.dicho ? { dicho: r.dicho, boton: r.boton } : null
}

/** El archivo de WhatsApp de un mapa idéntico mandado en esta cuenta hace menos de 29 días (Meta lo guarda 30). */
export async function mediaMapaReciente(v: Vinculo, hash: string): Promise<string | null> {
  const [r] = await sql<{ media: string }[]>`select cuerpo->'image'->>'id' as media from wa_mensaje
    where empresa_id=${v.empresa_id} and direccion='saliente' and tipo='image' and cuerpo->'tropero_mapa'->>'hash'=${hash}
    and cuerpo->'image'->>'id' is not null and created_at >= now() - interval '29 days'
    order by created_at desc limit 1`
  return r?.media ?? null
}

/** Referencia elegida por el usuario, registrada sólo tras enviar el mapa; no GPS. */
export async function campoMapaReciente(v: Vinculo): Promise<string | null> {
  const [r] = await sql<{ campo_id: string }[]>`select cuerpo->'tropero_mapa'->>'campo_id' as campo_id from wa_mensaje
    where vinculo_id=${v.id} and empresa_id=${v.empresa_id} and direccion='saliente' and tipo='image'
    and cuerpo->'tropero_mapa'->>'campo_id' is not null and created_at >= now() - interval '12 hours'
    order by created_at desc limit 1`
  return r?.campo_id ?? null
}

export async function mapaEnviadoParaCaptura(v: Vinculo, capturaId: string, campoId: string): Promise<boolean> {
  const filas = await sql`select id from wa_mensaje where vinculo_id=${v.id} and empresa_id=${v.empresa_id} and direccion='saliente' and tipo='image'
    and cuerpo->'tropero_mapa'->>'captura_id'=${capturaId} and cuerpo->'tropero_mapa'->>'campo_id'=${campoId} limit 1`
  return filas.length > 0
}

// ── Infraestructura cargada desde WhatsApp ──────────────────────────────

export type InfraGuardada = { id: string; campo_id: string; tipo: InfraNueva['tipo']; apodo: string | null; lat: number; lng: number; linea: [number, number][] | null }

/** Lo cargado de la empresa, para resolver «el tanque del 9B» y avisar duplicados. */
export function infraDeEmpresa(v: Vinculo): Promise<InfraGuardada[]> {
  return comoUsuario(v, (tx) => tx<InfraGuardada[]>`
    select id, campo_id, tipo::text as tipo, apodo, lat, lng, linea from infraestructura
    where empresa_id = ${v.empresa_id} and tipo::text in ('molino','tanque','bebedero','energizador','tranquera','electrico')
    order by created_at limit 500`)
}

/** Como el usuario: RLS y el disparador de la migración rechazan otra empresa o un campo ajeno. */
export function guardarInfra(v: Vinculo, e: InfraNueva): Promise<string> {
  return comoUsuario(v, async (tx) => {
    const [r] = await tx<{ id: string }[]>`
      insert into infraestructura (empresa_id, campo_id, tipo, apodo, lat, lng, linea, canal)
      values (${v.empresa_id}, ${e.campoId}, ${e.tipo}::public.tipo_infraestructura, ${e.apodo}, ${e.lat}, ${e.lng},
        ${e.linea ? sql.json(e.linea as postgres.JSONValue) : null}, 'whatsapp')
      returning id`
    return r.id
  })
}

export function borrarInfra(v: Vinculo, id: string): Promise<boolean> {
  return comoUsuario(v, async (tx) => (await tx`delete from infraestructura where id = ${id} and empresa_id = ${v.empresa_id} returning id`).length === 1)
}

type PropuestaInfra = (InfraNueva & { carga: 'infraestructura' }) | { carga: 'infraestructura_baja'; id: string; nombre: string }
export type ResultadoInfra = 'guardada' | 'borrada' | 'ya_guardada' | 'ya_borrada' | 'no_existe' | 'incierta' | 'vieja'

/** La propuesta y el dato se confirman juntos. El bloqueo serializa incluso dos
 * instancias del webhook; una excepción revierte ambos y deja reintentar.
 * El rol técnico sólo administra captura/pendiente: el inventario usa RLS. */
export function confirmarInfra(v: Vinculo, capturaId: string, accion: 'guardar' | 'borrar'): Promise<ResultadoInfra> {
  return operarInfra(v, capturaId, accion, true)
}
export function resultadoInfra(v: Vinculo, capturaId: string, accion: 'guardar' | 'borrar'): Promise<ResultadoInfra> {
  return operarInfra(v, capturaId, accion, false)
}
async function operarInfra(v: Vinculo, capturaId: string, accion: 'guardar' | 'borrar', ejecutar: boolean): Promise<ResultadoInfra> {
  if (!/^[0-9a-f-]{36}$/i.test(capturaId)) return 'vieja'
  return await sql.begin(async tx => {
    const [c] = await tx<{ estado: string; escrito_tabla: string | null; escrito_id: string | null; propuesta: PropuestaInfra }[]>`
      select c.estado,c.escrito_tabla,c.escrito_id,c.propuesta from captura c join wa_mensaje m on m.id=c.mensaje_id
      where c.id=${capturaId} and c.user_id=${v.user_id} and c.empresa_id=${v.empresa_id}
        and m.vinculo_id=${v.id} and m.empresa_id=${v.empresa_id} for update of c`
    if (!c || c.propuesta?.carga !== (accion === 'guardar' ? 'infraestructura' : 'infraestructura_baja')) return 'vieja'
    if (c.estado !== 'propuesta' && c.estado !== 'confirmada') return 'vieja'
    // Guardar pide cargar Campos; borrar, «Ve y carga» (como permisoInfra). Se revisa al guardar.
    const niveles = await nivelesVinculados(v, tx, true)
    const puede = niveles !== undefined && (accion === 'borrar' ? nivelDe(niveles, 'campos') === 'carga' : cargaSeccion(niveles, 'campos'))
    if (!puede) throw new Error('Permiso de infraestructura revocado')
    await comoEl(tx, v)
    if (c.estado === 'confirmada') {
      // Las versiones anteriores podían marcar confirmada antes de escribir.
      // No adivinar éxito ni repetir una operación cuyo resultado no consta.
      if (c.escrito_tabla !== 'infraestructura' || !c.escrito_id) return 'incierta'
      const existe = await tx`select id from infraestructura where id=${c.escrito_id} and empresa_id=${v.empresa_id}`
      if (accion === 'guardar') return existe.length ? 'ya_guardada' : 'incierta'
      return !existe.length && c.propuesta.carga === 'infraestructura_baja' && c.escrito_id === c.propuesta.id ? 'ya_borrada' : 'incierta'
    }
    if (!ejecutar) return 'vieja'
    let escritoId: string, resultado: ResultadoInfra
    if (c.propuesta.carga === 'infraestructura') {
      const e = c.propuesta
      const [r] = await tx<{ id: string }[]>`insert into infraestructura (empresa_id,campo_id,tipo,apodo,lat,lng,linea,canal)
        values (${v.empresa_id},${e.campoId},${e.tipo}::public.tipo_infraestructura,${e.apodo},${e.lat},${e.lng},
          ${e.linea ? sql.json(e.linea as postgres.JSONValue) : null},'whatsapp') returning id`
      escritoId = r.id; resultado = 'guardada'
    } else {
      escritoId = c.propuesta.id
      const eliminada = await tx`delete from infraestructura where id=${escritoId} and empresa_id=${v.empresa_id} returning id`
      resultado = eliminada.length ? 'borrada' : 'no_existe'
    }
    await tx.unsafe('reset role')
    await tx`update captura set estado=${resultado === 'no_existe' ? 'error' : 'confirmada'}::estado_captura,
      escrito_tabla='infraestructura',escrito_id=${escritoId},updated_at=now() where id=${capturaId}`
    // No borrar una propuesta distinta que haya llegado mientras se confirmaba.
    await tx`update wa_vinculo set pendiente=null,pendiente_at=null where id=${v.id} and empresa_id=${v.empresa_id}
      and pendiente->>'capturaId'=${capturaId}`
    return resultado
  }) as ResultadoInfra
}


// ── Vincular solo (permisos, 14/11) ────────────────────────────────────────
//
// Antes cada número se vinculaba a mano. Ahora, si escribe un número que:
//  · ya tiene cuenta verificada (entró con el código de WhatsApp) y es de una
//    empresa: se vincula a esa cuenta;
//  · tiene una invitación «Sólo por WhatsApp» vigente: se le crea la cuenta,
//    acepta la invitación y se vincula.
// Meta firma el mensaje: que escriba desde ese número prueba que es suyo.
// Detrás de WA_AUTOVINCULO (apagado hasta que Lau lo active).

export type Autovinculo = { vinculo: Vinculo; nuevo: boolean; empresa: string; nombre: string | null; cuentas: Cuenta[] }

export async function autovincular(telefono: string): Promise<Autovinculo | null> {
  if (Deno.env.get('WA_AUTOVINCULO') !== 'true') return null
  const tel = telefono.replace(/\D/g, '')
  // 1) Una cuenta verificada con ese número (en una o varias empresas: un veterinario que atiende varios campos).
  const [u] = await sql<{ user_id: string; nombre: string | null }[]>`
    select u.id as user_id, nullif(trim(u.raw_user_meta_data->>'nombre'), '') as nombre
    from auth.users u
    where u.phone = ${tel} and u.phone_confirmed_at is not null
      and exists (select 1 from miembro_empresa m where m.user_id = u.id)`
  if (u) {
    const cuentas = await cuentasDe(u.user_id)
    // La cuenta con que queda es sólo un punto de partida: con varias, lo primero que mande se pregunta.
    const vinculo = await crearVinculo(tel, u.user_id, cuentas[0]!.id)
    return { vinculo: { ...vinculo, varias: cuentas.length > 1 }, nuevo: false, empresa: cuentas[0]!.nombre, nombre: u.nombre, cuentas }
  }
  // 2) Una invitación «Sólo por WhatsApp» vigente para ese número.
  const [inv] = await sql<{ token: string; nombre: string; empresa: string }[]>`
    select i.token, i.nombre, e.nombre as empresa from invitacion i join empresa e on e.id = i.empresa_id
    where i.celular = ${tel} and i.acceso = 'whatsapp' and i.aceptada_at is null and i.rechazada_at is null and i.vence_at > now()
    order by i.creada_at desc limit 1`
  if (!inv) return null
  const partes = inv.nombre.trim().split(/\s+/)
  // Puede que el número ya tenga cuenta (entró a la app) pero en ninguna empresa todavía.
  const [existente] = await sql<{ id: string }[]>`select id from auth.users where phone = ${tel}`
  const userId = existente?.id ?? await crearCuenta(tel, { nombre: partes.slice(0, -1).join(' ') || inv.nombre, apellido: partes.length > 1 ? partes.at(-1)! : '' })
  const empresaId = await comoUsuario(userId, async (tx) => (await tx<{ id: string }[]>`select public.aceptar_invitacion(${inv.token}) as id`)[0]!.id)
  const cuentas = await cuentasDe(userId)
  return { vinculo: { ...await crearVinculo(tel, userId, empresaId), varias: cuentas.length > 1 }, nuevo: !existente, empresa: inv.empresa, nombre: partes[0] ?? null, cuentas }
}

// ── Invitaciones de otra cuenta (varias cuentas, 14/11) ────────────────────
//
// Quien ya usa el bot y otro campo lo invita «Sólo por WhatsApp»: el bot se lo
// ofrece (como mucho una vez por día) con Aceptar / No, gracias. Nada cambia
// sin que toque uno.

export type InvitacionPendiente = { id: string; token: string; empresa: string; invita: string | null; niveles: Record<string, string> }

export async function invitacionParaOfrecer(v: Vinculo): Promise<InvitacionPendiente | null> {
  const [i] = await sql<InvitacionPendiente[]>`
    select i.id, i.token, e.nombre as empresa, nullif(trim(u.raw_user_meta_data->>'nombre'), '') as invita, i.niveles
    from invitacion i join empresa e on e.id = i.empresa_id left join auth.users u on u.id = i.invitado_por
    where i.celular = ${v.telefono.replace(/\D/g, '')} and i.acceso = 'whatsapp'
      and i.aceptada_at is null and i.rechazada_at is null and i.vence_at > now()
      and (i.preguntada_at is null or i.preguntada_at < now() - interval '24 hours')
      and not exists (select 1 from miembro_empresa m where m.user_id = ${v.user_id} and m.empresa_id = i.empresa_id)
    order by i.creada_at limit 1`
  return i ?? null
}

export async function invitacionOfrecida(id: string): Promise<void> {
  await sql`update invitacion set preguntada_at = now() where id = ${id}`
}

/** Acepta o rechaza como la persona (la base comprueba que la invitación es para su número). */
export async function responderInvitacion(v: Vinculo, token: string, acepta: boolean): Promise<{ empresa: string } | null> {
  const [inv] = await sql<{ empresa: string; aceptada: boolean; rechazada: boolean }[]>`
    select e.nombre as empresa, i.aceptada_at is not null as aceptada, i.rechazada_at is not null as rechazada
    from invitacion i join empresa e on e.id = i.empresa_id
    where i.token = ${token} and i.celular = ${v.telefono.replace(/\D/g, '')}`
  if (!inv || inv.aceptada || inv.rechazada) return null
  await comoUsuario(v.user_id, async (tx) => {
    if (acepta) await tx`select public.aceptar_invitacion(${token})`
    else await tx`select public.rechazar_invitacion(${token})`
  })
  return { empresa: inv.empresa }
}

async function crearVinculo(telefono: string, userId: string, empresaId: string): Promise<Vinculo> {
  const [v] = await sql<Vinculo[]>`
    insert into wa_vinculo (telefono, user_id, empresa_id, activo, vinculado_at)
    values (${telefono}, ${userId}, ${empresaId}, true, now())
    returning id, telefono, user_id, empresa_id, pendiente, pendiente_at`
  return v!
}

/** La cuenta del invitado: sólo identidad (Auth admin); sus datos los escribe siempre como él. */
async function crearCuenta(telefono: string, meta: { nombre: string; apellido: string }): Promise<string> {
  const clave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: clave, Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: telefono, phone_confirm: true, user_metadata: { ...meta, celular: `+${telefono}` } }),
  })
  if (!res.ok) throw new Error(`No se pudo crear la cuenta (${res.status})`)
  const u = (await res.json()) as { id: string }
  return u.id
}

/**
 * Las cargas que el último mensaje del bot (de los últimos 30 min) ofreció guardar con botones: un «sí» o «guardalas»
 * escrito a esa pregunta las guarda igual que el botón (ronda 3, E3). Devuelve marcas `id.revision` (completas o cortas).
 */
export async function propuestasOfrecidas(v: Vinculo): Promise<string[]> {
  const [r] = await sql<{ cuerpo: Record<string, unknown> }[]>`select cuerpo from wa_mensaje
    where vinculo_id=${v.id} and direccion='saliente' and created_at >= now() - interval '30 minutes' order by created_at desc limit 1`
  const accion = (r?.cuerpo as { interactive?: { action?: { buttons?: { reply?: { id?: string } }[] } } } | undefined)?.interactive?.action
  const ids = (accion?.buttons ?? []).map((b) => b.reply?.id ?? '')
  for (const id of ids) {
    const uno = id.match(/^waas\|si\|([0-9a-f-]{36})\|([0-9a-f-]{36})$/i)
    if (uno) return [`${uno[1]}.${uno[2]}`]
    const todas = id.match(/^waas\|todas\|si\|([0-9a-f.,]{17,})$/i)
    if (todas) return todas[1].split(',')
  }
  return []
}

/** Las cargas que la persona dejó «para después» en el último día: no frenan lo nuevo (ronda 3, E2). */
export async function propuestasPospuestas(v: Vinculo): Promise<Set<string>> {
  const filas = await sql<{ id: string }[]>`select coalesce(cuerpo #>> '{interactive,button_reply,id}', '') as id from wa_mensaje
    where vinculo_id=${v.id} and direccion='entrante' and created_at >= now() - interval '1 day'
      and coalesce(cuerpo #>> '{interactive,button_reply,id}', '') like 'waas|%luego|%'`
  const marcas = new Set<string>()
  for (const f of filas) {
    const partes = f.id.split('|')
    if (partes[1] === 'luego') marcas.add(partes[2].slice(0, 8))
    if (partes[1] === 'todas' && partes[2] === 'luego') for (const t of partes[3].split(',')) marcas.add(t.slice(0, 8))
  }
  return marcas
}

/**
 * El mensaje que la persona citó al responder (el `context.id` de Meta). Lau, ronda 5: «debemos hacer que entienda
 * cuando una persona selecciona un mensaje pasado». Sólo de esta misma charla.
 */
export async function mensajeCitado(v: Vinculo, wamid: string): Promise<{ id: string; quien: 'productor' | 'troppero'; tipo: string; texto: string | null; fecha: string } | null> {
  const [r] = await sql<{ id: string; direccion: string; tipo: string; texto: string | null; fecha: string }[]>`select id, direccion, tipo,
      left(coalesce(cuerpo #>> '{text,body}', cuerpo #>> '{interactive,body,text}', cuerpo #>> '{image,caption}', cuerpo #>> '{document,caption}',
        cuerpo #>> '{document,filename}', cuerpo #>> '{interactive,button_reply,title}'), 1500) as texto,
      to_char(created_at at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI') as fecha
    from wa_mensaje where wamid = ${wamid} and vinculo_id = ${v.id} limit 1`
  return r ? { id: r.id, quien: r.direccion === 'entrante' ? 'productor' : 'troppero', tipo: r.tipo, texto: r.texto, fecha: r.fecha } : null
}

/** La última pregunta del bot en los últimos 30 min, con sus opciones: a qué está respondiendo la persona. */
export async function preguntaAbierta(v: Vinculo, mensajeId: string): Promise<{ texto: string; opciones: string[] } | null> {
  const [r] = await sql<{ cuerpo: Record<string, unknown> }[]>`select s.cuerpo from wa_mensaje s join wa_mensaje actual on actual.id = ${mensajeId}
    where s.vinculo_id = ${v.id} and s.direccion = 'saliente' and s.created_at < actual.created_at and s.created_at >= actual.created_at - interval '30 minutes'
    order by s.created_at desc limit 1`
  const c = r?.cuerpo as { text?: { body?: string }; interactive?: { body?: { text?: string }; action?: { buttons?: { reply?: { title?: string } }[]; sections?: { rows?: { title?: string }[] }[] } } } | undefined
  const texto = c?.text?.body ?? c?.interactive?.body?.text ?? ''
  if (!/\?\s*$/.test(texto.trim()) && !c?.interactive) return null
  const opciones = [...(c?.interactive?.action?.buttons?.map((b) => b.reply?.title ?? '') ?? []), ...(c?.interactive?.action?.sections?.flatMap((x) => x.rows?.map((y) => y.title ?? '') ?? []) ?? [])].filter(Boolean)
  return texto ? { texto: texto.slice(0, 600), opciones } : null
}

/**
 * Si la persona ya tocó otra opción del mismo mensaje del bot, cuál fue. Dos toques seguidos sobre la misma pregunta
 * se pisaban y la primera respuesta se perdía (ronda 5, 13:27: «Hoy 01/12» y «Otra fecha» con 2 s de diferencia).
 */
export async function opcionYaElegida(v: Vinculo, contextoWamid: string, mensajeId: string): Promise<string | null> {
  const [r] = await sql<{ titulo: string | null }[]>`select coalesce(e.cuerpo #>> '{interactive,button_reply,title}', e.cuerpo #>> '{interactive,list_reply,title}') as titulo
    from wa_mensaje e join wa_mensaje actual on actual.id = ${mensajeId}
    where e.vinculo_id = ${v.id} and e.direccion = 'entrante' and e.id <> actual.id and e.created_at <= actual.created_at
      and e.cuerpo #>> '{context,id}' = ${contextoWamid} and e.cuerpo ? 'interactive'
    order by e.created_at limit 1`
  return r?.titulo ?? null
}
