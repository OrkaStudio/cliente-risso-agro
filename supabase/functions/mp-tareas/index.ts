// Edge function: mp-tareas (TASK-083, 24/12)
//
// Lo del cobro que no depende de que alguien toque algo. La llama pg_cron cada 10 minutos con su token:
// · guarda el dólar de la última hora;
// · vuelve a mirar los avisos de Mercado Pago que no se pudieron procesar;
// · corta las suscripciones que sobran (baja, pagó el año, tarjeta vieja) y cierra links sin usar;
// · fija el monto en pesos de los cobros de los próximos 3 días.
//
// Secretos: MP_ACCESS_TOKEN y MP_TAREAS_JOB_TOKEN.
import { asegurarCotizacion } from '../_shared/cobro/cotizacion.ts'
import { base, cancelarLasQueSobran, cerrarLinksViejos, fijarMontos, reintentarAvisos } from '../_shared/cobro/mp.ts'
import { secretoValido } from '../_shared/wa/servicios.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })
  if (!secretoValido(Deno.env.get('MP_TAREAS_JOB_TOKEN'), req.headers.get('authorization')?.replace(/^Bearer /, '') ?? null)) return new Response('forbidden', { status: 401 })
  const sql = base(), token = Deno.env.get('MP_ACCESS_TOKEN')
  try {
    // El dólar se guarda aunque falte la clave: la pantalla de Plan muestra los precios en pesos con él.
    await asegurarCotizacion(sql)
    if (!token) return Response.json({ status: 'sin clave de Mercado Pago' })
    return Response.json({
      status: 'ok',
      reintentados: await reintentarAvisos(sql, token),
      cancelados: await cancelarLasQueSobran(sql, token),
      cerrados: await cerrarLinksViejos(sql, token),
      fijados: await fijarMontos(sql, token),
    })
  } catch (e) {
    console.error('mp-tareas', e instanceof Error ? e.message : e)
    return Response.json({ error: 'tareas no completadas' }, { status: 500 })
  }
})
