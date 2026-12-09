-- APLICAR SÓLO TRAS AUTORIZACIÓN: con la migración 20261210120000_avisos_diarios aplicada, wa-avisos-diarios
-- publicada y el token cargado en Edge Secrets (WA_AVISOS_JOB_TOKEN) y en Vault (wa_avisos_job_token, el mismo valor).
-- Cada 10 minutos de 10:00 a 13:50 UTC = 07:00 a 10:50 Argentina. Cada persona recibe lo suyo en la hora que eligió
-- (7, 8, 9 o 10; 9 por defecto); las corridas siguientes de esa hora sólo retoman una preparación fallida o trabada.
-- Lo enviado, lo que se está enviando o lo incierto nunca se repite solo (interno.wa_aviso_envio, uno por día y tipo).
select cron.schedule('wa-avisos-diarios', '*/10 10-13 * * *', $job$
  select net.http_post(
    url := 'https://voippiczkxbxsreiqiqu.supabase.co/functions/v1/wa-avisos-diarios',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'wa_avisos_job_token')),
    body := '{}'::jsonb, timeout_milliseconds := 120000
  )
$job$);

-- Para suspender: select cron.unschedule('wa-avisos-diarios');  (o WA_AVISOS_DIARIOS_ENABLED distinto de true)
