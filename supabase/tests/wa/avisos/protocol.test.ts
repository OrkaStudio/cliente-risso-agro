// Ejecuta el handler real sin abrir puerto y sin red: método, token, piloto apagado, horario y cuentas habilitadas.
const originalServe = Deno.serve
let handler: (request: Request) => Promise<Response>
Deno.serve = ((...args: unknown[]) => { handler = args.at(-1) as typeof handler; return {} }) as unknown as typeof Deno.serve
Deno.env.set('SUPABASE_DB_URL', 'postgres://qa:qa@127.0.0.1:55448/postgres')
const TOKEN = 'qa_local_test_token_de_32_caracteres_o_mas'
Deno.env.set('WA_AVISOS_JOB_TOKEN', TOKEN)
Deno.env.set('WA_AVISOS_DIARIOS_ENABLED', 'false')
await import('../../../functions/wa-avisos-diarios/index.ts')
Deno.serve = originalServe
let casos = 0
async function check(method: string, auth: string | null, expected: number, status?: string) {
  casos++
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (auth) headers.Authorization = auth
  const r = await handler(new Request('http://127.0.0.1/avisos', { method, headers, body: method === 'POST' ? JSON.stringify({ empresa: 'ajena', hora: 9 }) : undefined }))
  if (r.status !== expected) throw Error(`${method}: ${r.status} != ${expected}`)
  if (status && (await r.json()).status !== status) throw Error('Estado de respuesta inesperado')
}
await check('GET', null, 405)
await check('POST', null, 401)
await check('POST', 'Bearer ' + TOKEN.slice(0, -1) + 'x', 401)
await check('POST', 'Bearer ' + TOKEN, 200, 'desactivado')
const RealDate = Date
Deno.env.set('WA_AVISOS_DIARIOS_ENABLED', 'true')
globalThis.Date = class extends RealDate { constructor() { super('2026-12-10T15:00:00Z') } } as unknown as DateConstructor
await check('POST', 'Bearer ' + TOKEN, 200, 'fuera_de_horario')
globalThis.Date = class extends RealDate { constructor() { super('2026-12-10T12:00:00Z') } } as unknown as DateConstructor
Deno.env.set('WA_AVISOS_DIARIOS_EMPRESAS', ' , no-es-un-id')
await check('POST', 'Bearer ' + TOKEN, 200, 'sin_cuentas')
globalThis.Date = RealDate
console.log(JSON.stringify({ cases: casos, result: 'PASS', network_calls: 0 }))
