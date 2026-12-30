#!/usr/bin/env bash
# Conecta los avisos de Troppero con un canal de Slack. Se corre una sola vez, con el link del canal copiado.
# El link es una clave: no se muestra, no queda en el historial ni en ningún archivo.
set -euo pipefail
PROYECTO=voippiczkxbxsreiqiqu
REPO=OrkaStudio/cliente-risso-agro
link="$(pbpaste | tr -d '[:space:]')"
case "$link" in
  https://hooks.slack.com/services/*) ;;
  *) echo 'Lo que está copiado no es el link de Slack (empieza con https://hooks.slack.com/services/). Copialo y volvé a correr esto.'; exit 1 ;;
esac
export SUPABASE_ACCESS_TOKEN="${SUPABASE_ACCESS_TOKEN:-$(cat "$HOME/.supabase-troppero-token")}"
cola="$(openssl rand -hex 32)"

tmp="$(mktemp -d)"; chmod 700 "$tmp"; trap 'rm -rf "$tmp"' EXIT
printf 'WA_SLACK_AVISOS=%s\nWA_QUEUE_JOB_TOKEN=%s\n' "$link" "$cola" > "$tmp/claves"
(cd "$tmp" && npx -y supabase secrets set --env-file claves --project-ref "$PROYECTO" >/dev/null)
echo '1 de 3 · El bot ya tiene el canal.'
printf '%s' "$link" | gh secret set SLACK_AVISOS --repo "$REPO" >/dev/null
echo '2 de 3 · El control de afuera también.'

pbcopy <<SQL
do \$\$
declare k record; v uuid;
begin
  for k in select * from (values ('slack_alertas_webhook', '$link'), ('wa_queue_job_token', '$cola')) x(nombre, valor) loop
    select id into v from vault.secrets where name = k.nombre;
    if v is null then perform vault.create_secret(k.valor, k.nombre); else perform vault.update_secret(v, k.valor); end if;
  end loop;
  perform net.http_post(url := '$link', body := '{"text": "👋 Conectado. Acá van a llegar los avisos de Troppero."}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb);
end \$\$;
SQL
echo '3 de 3 · Falta tu parte: se abre el editor de Supabase. Pegá (Cmd+V) y tocá Run. Tiene que llegar un saludo al canal.'
echo 'Después copiá cualquier otra cosa: lo que quedó copiado es una clave.'
open "https://supabase.com/dashboard/project/$PROYECTO/sql/new"
