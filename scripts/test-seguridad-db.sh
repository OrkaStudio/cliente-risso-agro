#!/usr/bin/env bash
set -euo pipefail

repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
port=${TROPPERO_TEST_DB_PORT:-55442}
if [[ ! "$port" =~ ^[0-9]{1,5}$ ]] || (( 10#$port < 1024 || 10#$port > 65535 )); then
  printf 'TROPPERO_TEST_DB_PORT debe ser un puerto entre 1024 y 65535.\n' >&2
  exit 1
fi

workdir=$(mktemp -d /tmp/troppero-seguridad.XXXXXXXX)
project_id="troppero-seguridad-$(basename "$workdir" | cut -d. -f2 | tr '[:upper:]' '[:lower:]')"
cleanup() {
  supabase stop --project-id "$project_id" --no-backup --workdir "$workdir" >/dev/null || true
  rm -rf -- "$workdir"
}
trap cleanup EXIT

mkdir "$workdir/supabase"
cp -R "$repo/supabase/migrations" "$workdir/supabase/"
# Usar la configuración del repo con un proyecto nuevo y sin la semilla de desarrollo.
sed -E \
  -e "s/^project_id = .*/project_id = \"$project_id\"/" \
  -e "/^\[db\]/,/^\[/ s/^port = [0-9]+$/port = $((10#$port))/" \
  -e '/^\[db.seed\]/,/^\[/ s/^enabled = true$/enabled = false/' \
  -e '/^\[auth.hook.send_sms\]/,/^\[/ s/^enabled = true$/enabled = false/' \
  "$repo/supabase/config.toml" > "$workdir/supabase/config.toml"

supabase db start --workdir "$workdir"

tests=(
  rls_aislamiento_multitenant.sql
  permisos_por_nivel.sql
  varias_cuentas.sql
  acceso_quitado.sql
  permisos_tablas_del_bot.sql
)
for test in "${tests[@]}"; do
  printf '\nPrueba de seguridad: %s\n' "$test"
  docker exec -i "supabase_db_$project_id" \
    psql -X --quiet --username postgres --dbname postgres -v ON_ERROR_STOP=1 \
    < "$repo/supabase/tests/$test"
done
printf '\nPasaron %s pruebas SQL de seguridad.\n' "${#tests[@]}"
