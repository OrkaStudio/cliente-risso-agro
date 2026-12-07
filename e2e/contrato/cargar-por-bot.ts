// Contrato de punta a punta (TASK-080, Fase 1): carga en la base LOCAL lo que guarda el bot, con su mismo código
// (ejecutarPropuesta: canal WhatsApp, consecuencias y todo), sin pasar por el modelo. Después Playwright mira cada
// pantalla de la app. Sólo corre contra Supabase local (127.0.0.1): nunca contra producción.
import * as db from '../../supabase/functions/wa-webhook/db.ts'
import { ejecutarPropuesta } from '../../supabase/functions/wa-webhook/asistente-operaciones.ts'
import type { PropuestaAsistente } from '../../supabase/functions/wa-webhook/asistente-store.ts'
import { hoyAR } from '../../supabase/functions/_shared/wa/texto.ts'

const url = Deno.env.get('SUPABASE_DB_URL') ?? ''
if (!/@(127\.0\.0\.1|localhost):54322\//.test(url)) throw new Error('El contrato sólo corre contra Supabase local')

const EMPRESA = 'e2e00000-0000-4000-8000-0000000000e1'
const DUENO = 'e2e00000-0000-4000-8000-000000000001'
const CAMPO = 'e2e00000-0000-4000-8000-0000000000c2'
const marca = Deno.args[0] ?? `C${Date.now().toString(36)}`
const hoy = hoyAR()

const [potrero] = await db.sql<{ id: string; nombre: string }[]>`select id,nombre from potrero where campo_id=${CAMPO} order by nombre limit 1`
const cat = async (nombre: string) => (await db.sql<{ id: string }[]>`select id from categoria_movimiento where empresa_id is null and nombre=${nombre}`)[0].id
const v: db.Vinculo = { id: crypto.randomUUID(), telefono: '5492240000001', user_id: DUENO, empresa_id: EMPRESA, pendiente: null, pendiente_at: null }

const prop = (datos: Record<string, unknown>, resumen: string): PropuestaAsistente => ({
  id: crypto.randomUUID(), revision: crypto.randomUUID(), captura_id: crypto.randomUUID(), seccion: 'hacienda' as never,
  datos: { fecha: hoy, ...datos }, resumen, estado: 'propuesta', resultado: null,
})
const cargar = async (nombre: string, p: PropuestaAsistente) => {
  try {
    const r = await db.comoUsuario(v, (tx) => ejecutarPropuesta(tx, v, p))
    return { nombre, ok: true, id: p.id, tabla: r.tabla }
  } catch (e) {
    return { nombre, ok: false, error: String((e as Error).message ?? e) }
  }
}

const base = { campoId: CAMPO, potreroId: potrero.id }
const resultados = [
  // Entran 6 vacas con la marca en la ficha, para que la venta y la muerte salgan de ellas.
  await cargar('alta', prop({ tipo: 'alta', ...base, categoria: 'vaca', cantidad: 6, notaFicha: `Entraron por el contrato ${marca}` }, `Alta de 6 vacas · ${potrero.nombre}`)),
  // Como en A1: se pidió vender 10 y se vendieron 2 («Vender las 2»). La descripción quedó la de la propuesta original.
  await cargar('venta', prop({ tipo: 'salida', ...base, motivo: 'venta', categoria: 'vaca', cantidad: 2, descripcion: 'Venta de 10 vacas' }, `Venta de 2 vacas · ${potrero.nombre}`)),
  await cargar('muerte', prop({ tipo: 'salida', ...base, motivo: 'muerte', categoria: 'vaca', cantidad: 1, descripcion: `Murió una vaca ${marca}` }, `Murió 1 vaca · ${potrero.nombre}`)),
  await cargar('recorrida', prop({ tipo: 'observacion', ...base, electrico: 'cortado', descripcion: `eléctrico cortado ${marca}` }, `Eléctrico cortado · ${potrero.nombre}`)),
  await cargar('lluvia', prop({ tipo: 'lluvia', campoId: CAMPO, mm: 17 }, 'Lluvia de 17 mm')),
  await cargar('gasto', prop({ tipo: 'gasto', campoId: CAMPO, categoriaId: await cat('Combustible'), monto: 45000, pago: 'campo', descripcion: `Gasoil ${marca}` }, 'Gasto $ 45.000')),
  await cargar('deuda', prop({ tipo: 'gasto', campoId: CAMPO, categoriaId: await cat('Maquinaria / labores'), monto: 120000, pago: 'a_pagar', venceDias: 10, contraparte: 'Contratista', descripcion: `Siembra ${marca}` }, 'Deuda $ 120.000')),
  await cargar('cobro', prop({ tipo: 'ingreso', campoId: CAMPO, categoriaId: await cat('Venta de hacienda'), monto: 900000, cobro: 'cobrado', descripcion: `Venta de las vacas ${marca}` }, 'Cobro $ 900.000')),
  await cargar('a_cobrar', prop({ tipo: 'ingreso', campoId: CAMPO, categoriaId: await cat('Venta de hacienda'), monto: 300000, cobro: 'a_cobrar', venceDias: 7, contraparte: 'Consignataria', descripcion: `Saldo venta ${marca}` }, 'A cobrar $ 300.000')),
]
console.log(JSON.stringify({ marca, hoy, empresa: EMPRESA, campo: CAMPO, potrero, resultados }))
await db.sql.end()
