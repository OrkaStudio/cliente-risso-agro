#!/usr/bin/env bash
# Conecta los avisos de Troppero con un canal de Slack. Se corre una sola vez, con el link del canal copiado.
# El link es una clave: no se muestra ni queda en el historial o en un archivo.
set -euo pipefail
export LC_ALL=en_US.UTF-8 # si no, las tildes se copian mal
link="$(pbpaste | tr -d '[:space:]')"
if ! [[ "$link" =~ ^https://hooks\.slack\.com/services/[A-Za-z0-9/]+$ ]]; then
  echo 'Lo que está copiado no es el link de Slack (empieza con https://hooks.slack.com/services/). Copialo y volvé a correr esto.'; exit 1
fi
printf '%s' "$link" | gh secret set SLACK_AVISOS --repo OrkaStudio/cliente-risso-agro >/dev/null
echo '1 de 2 · El control de afuera ya tiene el canal.'
# Con --con-controles va también la migración de la vigilancia: todo o nada, en un solo pegado.
raiz="$(cd "$(dirname "$0")/.." && pwd)"
{
  echo 'begin;'
  if [[ "${1:-}" == '--con-controles' ]]; then
    cat "$raiz/supabase/migrations/20261230200000_vigilancia.sql"
    echo "insert into supabase_migrations.schema_migrations (version, name) values ('20261230200000', 'vigilancia');"
  fi
  cat <<SQL
do \$\$
declare v uuid;
begin
  select id into v from vault.secrets where name = 'slack_alertas_webhook';
  if v is null then perform vault.create_secret('$link', 'slack_alertas_webhook'); else perform vault.update_secret(v, '$link'); end if;
  perform interno.avisar_slack('👋 Conectado. Acá van a llegar los avisos de Troppero.');
end \$\$;
commit;
SQL
} | pbcopy
echo '2 de 2 · Falta tu parte: se abre Supabase. Pegá (Cmd+V) y tocá Run. Tiene que llegar un saludo a #avisos.'
echo 'Después copiá cualquier otra cosa: lo que quedó copiado tiene la clave.'
open 'https://supabase.com/dashboard/project/voippiczkxbxsreiqiqu/sql/new'
