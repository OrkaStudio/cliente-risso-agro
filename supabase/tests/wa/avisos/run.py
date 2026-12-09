"""Postgres descartable exclusivo de los avisos diarios; nunca usa producción ni la base local compartida (54322)."""
import os,shutil,subprocess,time
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[3]
name='troppero-wa-avisos-qa';port='55448'
cached=[c for pat in ('linux-x64-glibc','darwin-arm64','darwin-x64') for c in Path.home().glob('.npm/_npx/*/node_modules/@deno/'+pat+'/deno')]
deno=shutil.which('deno') or (str(max(cached,key=lambda c:tuple(int(x) for x in subprocess.run([str(c),'--version'],capture_output=True,text=True).stdout.split()[1].split('.')))) if cached else None)
assert deno,'Deno no disponible'
assert not subprocess.check_output(['docker','ps','-a','--filter','name=^/'+name+'$','--format','{{.Names}}'],text=True).strip(),'No sobrescribir un contenedor existente'
subprocess.run(['docker','run','--rm','-d','--name',name,'-e','POSTGRES_PASSWORD=qa_local_only','-p','127.0.0.1:'+port+':5432','postgres:16'],check=True,stdout=subprocess.DEVNULL)
def sql(text):subprocess.run(['docker','exec','-i',name,'psql','-U','postgres','-v','ON_ERROR_STOP=1'],input=text,text=True,check=True,stdout=subprocess.DEVNULL)
try:
    for _ in range(30):
        if subprocess.run(['docker','exec',name,'pg_isready','-U','postgres'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0:break
        time.sleep(1)
    else:raise RuntimeError('Postgres no arrancó')
    m=root/'supabase/migrations'
    for f in [here.parent/'esquema.sql',here.parent/'piloto/esquema-extra.sql',m/'20261015120000_whatsapp_piloto_productores.sql',
              m/'20261209120000_tareas_del_asistente.sql',here/'esquema-avisos.sql',m/'20261210120000_avisos_diarios.sql']:sql(f.read_text())
    env=dict(os.environ,SUPABASE_DB_URL='postgres://postgres:qa_local_only@127.0.0.1:'+port+'/postgres',WA_QA_AVISOS_LOCAL_DB='1',TZ='UTC')
    subprocess.run([deno,'run','--check','--no-config','--no-lock','--node-modules-dir=none','--allow-env','--allow-net=127.0.0.1:'+port,'--allow-read',str(here/'db.test.ts')],env=env,check=True)
finally:
    subprocess.run(['docker','rm','-f',name],check=True,stdout=subprocess.DEVNULL)
