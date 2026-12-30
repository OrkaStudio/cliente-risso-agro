// El teléfono de prueba (sólo local): hace de Meta para probar los mensajes sin mandar nada de verdad.
//
//   node e2e/telefono.mjs            → http://localhost:5190 muestra los chats y sus botones se pueden tocar.
//
// La función y el bot le mandan los mensajes a él si supabase/functions/.env tiene:
//   WA_GRAPH_URL=http://host.docker.internal:5190/graph   WA_TOKEN=local   WA_PHONE_NUMBER_ID=1
//   WA_BUSINESS_ACCOUNT_ID=1   WA_PLANTILLA_ALTA=util_alta_cuenta_v1    WA_APP_SECRET=local   APP_URL=http://localhost:5173
//   DB_URL_LOCAL=postgresql://postgres:postgres@db:5432/postgres
// Al tocar un botón le avisa al bot firmado con WA_APP_SECRET, igual que Meta.
import { createHmac, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

const PUERTO = Number(process.env.TELEFONO_PUERTO ?? 5190)
const BOT = process.env.TELEFONO_BOT ?? 'http://127.0.0.1:54321/functions/v1/wa-webhook'
const SECRETO = process.env.WA_APP_SECRET ?? 'local'
// La que aprobó Meta (28/12).
const plantilla = (name, cuerpo, pie, boton) => ({
  name, status: 'APPROVED', language: 'es_AR', category: 'UTILITY',
  components: [{ type: 'HEADER', format: 'TEXT', text: 'Tu cuenta en Troppero' }, { type: 'BODY', text: cuerpo }, { type: 'FOOTER', text: pie }, { type: 'BUTTONS', buttons: [{ type: 'QUICK_REPLY', text: boton }] }],
})
const PLANTILLAS = [
  plantilla('util_alta_cuenta_v1', 'Hola 👋 Recibimos tu pedido para crear una cuenta en Troppero:\n\n👤 {{1}}\n📅 {{2}}\n\nFalta un solo paso: activarla.', 'Si no la pediste, no toques el botón.', 'Activar mi cuenta'),
]
/** @type {{ id: string, tel: string, mio?: boolean, texto: string, botones: { texto: string, payload?: string, url?: string }[] }[]} */
const mensajes = []

function recibir(c) {
  const m = { id: `wamid.local.${randomUUID()}`, tel: String(c.to), texto: '', botones: [] }
  if (c.type === 'template') {
    const p = PLANTILLAS.find((x) => x.name === c.template.name), de = (t) => p.components.find((x) => x.type === t)
    const valores = c.template.components.find((x) => x.type === 'body')?.parameters ?? []
    m.texto = de('BODY').text.replace(/\{\{(\d)\}\}/g, (_, n) => valores[n - 1].text)
    m.botones = c.template.components.filter((x) => x.type === 'button').map((x) => ({ texto: de('BUTTONS').buttons[Number(x.index)].text, payload: x.parameters[0].payload }))
  } else if (c.interactive?.type === 'cta_url') {
    m.texto = c.interactive.body.text
    m.botones = [{ texto: c.interactive.action.parameters.display_text, url: c.interactive.action.parameters.url }]
  } else m.texto = c.text?.body ?? c.interactive?.body?.text ?? `(${c.type})`
  mensajes.push(m)
  return m.id
}

async function tocar(id, i, desde) {
  const m = mensajes.find((x) => x.id === id), b = m?.botones[i]
  if (!b?.payload) return 400
  const from = desde ?? m.tel
  mensajes.push({ id: randomUUID(), tel: from, mio: true, texto: b.texto, botones: [] })
  return avisar({ from, type: 'button', button: { payload: b.payload, text: b.texto }, context: { id } })
}

/** La persona le escribe a Troppero. */
function escribir(tel, texto) {
  mensajes.push({ id: randomUUID(), tel, mio: true, texto, botones: [] })
  return avisar({ from: tel, type: 'text', text: { body: texto } })
}

/** Le avisa al bot, firmado como Meta. */
async function avisar(m) {
  const cuerpo = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: `wamid.local.${randomUUID()}`, timestamp: String(Math.floor(Date.now() / 1000)), ...m }] } }] }] })
  const firma = `sha256=${createHmac('sha256', SECRETO).update(cuerpo).digest('hex')}`
  const r = await fetch(BOT, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': firma }, body: cuerpo })
  return r.status
}

const PAGINA = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Teléfono de prueba</title>
<style>body{margin:0;font:15px system-ui;background:#efe7dd;color:#222}h1{font-size:15px;margin:0;padding:14px 18px;background:#1f6f5c;color:#fff}main{max-width:460px;margin:auto;padding:14px}
h2{font-size:13px;color:#666;text-align:center;margin:18px 0 8px}.m{background:#fff;border-radius:12px;padding:10px 12px;margin:8px 40px 8px 0;white-space:pre-line}.mio{background:#d9f7cf;margin:8px 0 8px 120px}
button,a.b{display:block;width:100%;box-sizing:border-box;margin-top:8px;padding:10px;border:0;border-top:1px solid #eee;background:none;color:#0a7c66;font:600 15px system-ui;text-align:center;text-decoration:none;cursor:pointer}</style>
<h1>Teléfono de prueba · nada de esto sale a WhatsApp</h1><main></main><script>
const main=document.querySelector('main');let antes='';
async function ver(){const ms=await (await fetch('/mensajes')).json(),s=JSON.stringify(ms);if(s===antes)return;antes=s;main.replaceChildren();
if(!ms.length)main.append(Object.assign(document.createElement('h2'),{textContent:'Todavía no llegó ningún mensaje.'}));
for(const tel of [...new Set(ms.map(m=>m.tel))]){main.append(Object.assign(document.createElement('h2'),{textContent:'+'+tel}));
for(const m of ms.filter(x=>x.tel===tel)){const d=Object.assign(document.createElement('div'),{className:'m'+(m.mio?' mio':''),textContent:m.texto});
m.botones.forEach((b,i)=>{if(b.url)d.append(Object.assign(document.createElement('a'),{className:'b',href:b.url,target:'_blank',textContent:b.texto}));
else d.append(Object.assign(document.createElement('button'),{textContent:b.texto,onclick:()=>fetch('/tocar',{method:'POST',body:JSON.stringify({id:m.id,i})})}))});main.append(d)}}scrollTo(0,1e6)}
ver();setInterval(ver,1000)</script>`

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const json = (v, s = 200) => (res.writeHead(s, { 'content-type': 'application/json' }), res.end(JSON.stringify(v)))
  let crudo = ''
  for await (const t of req) crudo += t
  try {
    if (url.pathname.startsWith('/graph/')) {
      if (url.pathname.endsWith('/message_templates')) return json({ data: PLANTILLAS.filter((p) => p.name === url.searchParams.get('name')) })
      const c = JSON.parse(crudo || '{}')
      return json(c.status === 'read' ? { success: true } : { messages: [{ id: recibir(c) }] })
    }
    if (url.pathname === '/mensajes') return json(mensajes.filter((m) => !url.searchParams.get('tel') || m.tel === url.searchParams.get('tel')))
    if (url.pathname === '/tocar' && req.method === 'POST') {
      const { id, i, desde } = JSON.parse(crudo)
      return json({ bot: await tocar(id, i, desde) })
    }
    if (url.pathname === '/escribir' && req.method === 'POST') {
      const { tel, texto } = JSON.parse(crudo)
      return json({ bot: await escribir(tel, texto) })
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGINA)
  } catch (e) {
    json({ error: String(e) }, 500)
  }
}).listen(PUERTO, () => console.log(`Teléfono de prueba en http://localhost:${PUERTO}`))
