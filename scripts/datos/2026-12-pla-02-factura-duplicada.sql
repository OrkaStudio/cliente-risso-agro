-- =============================================================================
-- PLA-02 (TRO-6) · Una factura quedó cargada dos veces
-- =============================================================================
--
-- QUÉ HACE
--   En la cuenta de Risso Agro hay dos pagos de $275.400 del 27/12/2026 que
--   parecen la misma factura:
--     · «Vacuna antiaftosa 138 d…»   (tiene el detalle de la compra)
--     · «Factura B 0004-00002217»    (tiene el número de factura)
--   Plata los suma como dos («−$550.800 · 2 pagos»).
--   Este script deja el que tiene el número de factura, le pasa el detalle del
--   otro (y los datos que le falten) y ANULA el otro. No borra nada: anular es
--   lo mismo que hace la app con «Anular» (estado = 'anulado' y revisado_at),
--   así el movimiento deja de contar pero queda el rastro.
--
-- NO ESTÁ APLICADO
--   Este archivo no es una migración ni va en seed.sql. Nadie lo corrió.
--   Lo corre Fran, a mano, en el editor SQL de Supabase (producción), cuando
--   esté confirmado lo de abajo.
--
-- ANTES DE CORRERLO
--   1. Confirmar con el cliente que es UNA sola factura cargada dos veces y no
--      dos cuotas (o dos compras) del mismo monto. Si son dos cuotas, NO se
--      corre: se corrigen los textos para que lo digan.
--   2. Correr sólo la PARTE 1 (el SELECT) y mirar que salgan exactamente los dos
--      movimientos de arriba, con la misma empresa, el mismo monto y la misma
--      fecha. Si tienen serie_id, son cuotas de una serie: parar y preguntar.
--   3. Recién ahí correr la PARTE 2. Por defecto termina en ROLLBACK (no cambia
--      nada, sólo muestra cómo quedaría). Para que quede, cambiar el ROLLBACK
--      del final por COMMIT, a mano, y correrla de nuevo.
--
-- NOTAS
--   · Usa sólo columnas que hoy están en main. Si ya se aplicó la migración de
--     PLA-05 (PR #18, columnas anulado_at / anulado_por), su trigger anota sola
--     la fecha de anulación; anulado_por queda vacío porque desde el editor SQL
--     no hay usuario de la app.
--   · La categoría no se toca: si las dos son distintas, el SELECT lo muestra y
--     hay que decidir a mano cuál va antes de correr la PARTE 2.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- PARTE 1 · Ver los candidatos (sólo lee, no cambia nada)
-- -----------------------------------------------------------------------------
select
  m.id,
  e.nombre                as empresa,
  c.nombre                as campo,
  m.tipo,
  m.estado,
  m.monto,
  m.fecha_devengo,
  m.fecha_vencimiento,
  m.fecha_cobro_pago,
  m.descripcion,
  cat.nombre              as categoria,
  m.contraparte,
  m.cuit_contraparte,
  m.comprobante_tipo,
  m.comprobante_url,
  m.medio_pago,
  m.serie_id,             -- si no es null, es una cuota de una serie: parar
  m.canal,
  m.created_at,
  m.created_by
from public.movimiento_financiero m
join public.empresa e                     on e.id = m.empresa_id
join public.campo c                       on c.id = m.campo_id
left join public.categoria_movimiento cat on cat.id = m.categoria_id
where e.nombre ilike 'Risso Agro%'
  and m.monto = 275400
  and '2026-12-27' in (m.fecha_devengo, m.fecha_vencimiento, m.fecha_cobro_pago)
  and (m.descripcion ilike '%antiaftosa%' or m.descripcion ilike '%0004-00002217%')
order by m.created_at;
-- Si no sale nada, probar sacando la línea de la descripción, o con la fecha
-- 2025-12-27, por si el 27/12 de la auditoría era el del año pasado.


-- -----------------------------------------------------------------------------
-- PARTE 2 · La corrección (termina en ROLLBACK: cambiar a COMMIT a mano)
-- -----------------------------------------------------------------------------
begin;

-- Los dos movimientos, con el mismo filtro de la PARTE 1 (sin los anulados).
create temp table pla02_candidatos on commit drop as
select m.*
from public.movimiento_financiero m
join public.empresa e on e.id = m.empresa_id
where e.nombre ilike 'Risso Agro%'
  and m.estado <> 'anulado'
  and m.monto = 275400
  and '2026-12-27' in (m.fecha_devengo, m.fecha_vencimiento, m.fecha_cobro_pago)
  and (m.descripcion ilike '%antiaftosa%' or m.descripcion ilike '%0004-00002217%');

-- Frena si no son exactamente los dos que esperamos.
do $$
declare
  n_total    int;
  n_factura  int;
  n_detalle  int;
  n_empresas int;
  n_serie    int;
begin
  select count(*),
         count(*) filter (where descripcion ilike '%0004-00002217%'),
         count(*) filter (where descripcion ilike '%antiaftosa%' and descripcion not ilike '%0004-00002217%'),
         count(distinct empresa_id),
         count(*) filter (where serie_id is not null)
    into n_total, n_factura, n_detalle, n_empresas, n_serie
    from pla02_candidatos;

  if n_total <> 2 or n_factura <> 1 or n_detalle <> 1 then
    raise exception 'PLA-02: se esperaban 2 movimientos (1 con la factura y 1 con el detalle) y hay % (factura: %, detalle: %). No se cambia nada.', n_total, n_factura, n_detalle;
  end if;
  if n_empresas <> 1 then
    raise exception 'PLA-02: los dos movimientos son de empresas distintas. No se cambia nada.';
  end if;
  if n_serie > 0 then
    raise exception 'PLA-02: alguno es cuota de una serie (serie_id). Confirmar con el cliente antes. No se cambia nada.';
  end if;
  if (select count(distinct tipo) from pla02_candidatos) <> 1 then
    raise exception 'PLA-02: uno es ingreso y el otro gasto. No se cambia nada.';
  end if;
end $$;

-- 1) Al que queda (el que tiene el número de factura) se le pasa el detalle del
--    otro y los datos que le falten. Lo que ya tiene no se pisa.
update public.movimiento_financiero q
set descripcion      = case
                         when o.descripcion is null or q.descripcion ilike '%' || o.descripcion || '%' then q.descripcion
                         else o.descripcion || ' · ' || q.descripcion
                       end,
    contraparte      = coalesce(q.contraparte, o.contraparte),
    cuit_contraparte = coalesce(q.cuit_contraparte, o.cuit_contraparte),
    comprobante_tipo = coalesce(q.comprobante_tipo, o.comprobante_tipo),
    comprobante_url  = coalesce(q.comprobante_url, o.comprobante_url),
    neto_total       = coalesce(q.neto_total, o.neto_total),
    iva_total        = coalesce(q.iva_total, o.iva_total),
    medio_pago       = coalesce(q.medio_pago, o.medio_pago),
    potrero_id       = coalesce(q.potrero_id, o.potrero_id),
    animal_id        = coalesce(q.animal_id, o.animal_id),
    actividad        = coalesce(q.actividad, o.actividad),
    audio_url        = coalesce(q.audio_url, o.audio_url),
    updated_at       = now()
from pla02_candidatos o
where q.id = (select id from pla02_candidatos where descripcion ilike '%0004-00002217%')
  and o.id = (select id from pla02_candidatos where descripcion not ilike '%0004-00002217%');

-- 2) El otro se anula, igual que el botón «Anular» de la app. Nunca DELETE.
update public.movimiento_financiero
set estado      = 'anulado',
    revisado_at = now()
where id = (select id from pla02_candidatos where descripcion not ilike '%0004-00002217%');

-- Cómo quedaría: uno con la factura y el detalle, y el otro anulado.
select m.id, m.estado, m.monto, m.fecha_vencimiento, m.fecha_cobro_pago, m.descripcion,
       m.contraparte, m.comprobante_tipo, m.revisado_at
from public.movimiento_financiero m
where m.id in (select id from pla02_candidatos)
order by m.estado;

-- Por defecto no queda nada. Para aplicarlo: cambiar ROLLBACK por COMMIT a mano.
rollback;
