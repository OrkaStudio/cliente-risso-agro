"""Pruebas del asistente en Postgres descartable. Nunca usa la base productiva."""
import argparse,hashlib,json,os,re,shutil,subprocess,time
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--modelo-real',action='store_true')
p.add_argument('--repeticiones',type=int,default=1)
p.add_argument('--caso',default='')
p.add_argument('--juez',action='store_true',help='Califica con un juez LLM (Opus): cuesta más que el bot')
p.add_argument('--etiqueta',default='',help='Nombre de la corrida, p. ej. base o prompt-v2 (TASK-077)')
a=p.parse_args()
if not 1<=a.repeticiones<=5:p.error('Repeticiones entre 1 y 5')
if a.modelo_real and not os.environ.get('ANTHROPIC_API_KEY'):p.error('Configurar clave QA por variable, sin pegarla en el chat')
here=Path(__file__).resolve().parent
root=here.parents[3]
name='tropero-wa-asistente-20261123';port='55443'
cached=[c for pat in ('linux-x64-glibc','darwin-arm64','darwin-x64') for c in Path.home().glob('.npm/_npx/*/node_modules/@deno/'+pat+'/deno')]
deno=shutil.which('deno') or (str(max(cached,key=lambda c:tuple(int(x) for x in subprocess.run([str(c),'--version'],capture_output=True,text=True).stdout.split()[1].split('.')))) if cached else None)
assert deno,'Deno no disponible'
assert not subprocess.check_output(['docker','ps','-a','--filter','name=^/'+name+'$','--format','{{.Names}}'],text=True).strip(),'No tocar un contenedor preexistente'
subprocess.run(['docker','run','--rm','-d','--name',name,'-e','POSTGRES_PASSWORD=qa_asistente_only','-p','127.0.0.1:'+port+':5432','postgres:16'],check=True,stdout=subprocess.DEVNULL)
def sql(text):subprocess.run(['docker','exec','-i',name,'psql','-U','postgres','-v','ON_ERROR_STOP=1'],input=text,text=True,check=True,stdout=subprocess.DEVNULL)
try:
    for _ in range(30):
        if subprocess.run(['docker','exec',name,'pg_isready','-U','postgres'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0:break
        time.sleep(1)
    else:raise RuntimeError('Postgres local no arrancó')
    for f in [here.parent/'esquema.sql',here.parent/'piloto/esquema-extra.sql',root/'supabase/migrations/20261015120000_whatsapp_piloto_productores.sql',root/'supabase/migrations/20261015200000_infraestructura_carga_whatsapp.sql',root/'supabase/migrations/20261209120000_tareas_del_asistente.sql',here/'esquema-extra.sql',root/'supabase/migrations/20261123120000_whatsapp_asistente.sql']:sql(f.read_text())
    for nombre,archivo in [('dar_baja_animal','20260607214019_hacienda_rpcs.sql'),('mover_animales','20260712190000_mover_animales.sql'),('animal_por_caravana','20261012130000_caravanas_visibles_e_identificar.sql'),('asignar_caravanas','20261019130000_caravanas_planilla_chips_y_altas.sql'),('deshacer_caravanas','20261019130000_caravanas_planilla_chips_y_altas.sql')]:
        fuente=(root/'supabase/migrations'/archivo).read_text()
        funcion=re.search(r'create or replace function '+nombre+r'\([\s\S]*?\$\$;',fuente)
        assert funcion,nombre
        sql(funcion.group(0))
    # Salidas por cantidad (muerte y venta sin caravana), entera como en producción (tanda 1 del plan del 03/12).
    sql((root/'supabase/migrations/20261014120000_salidas_sin_identificar.sql').read_text()+"\ngrant select,insert,update on salida_pendiente,salida_candidato to authenticated;\ngrant select on v_composicion_potrero,v_stock_potrero,v_salidas_sin_identificar,v_posibles_salida to authenticated;\nalter table salida_pendiente add column if not exists canal text not null default 'app', add column if not exists created_by uuid default auth.uid();")
    # Canal por sesión (ronda 7): lo que el bot carga en Hacienda queda «whatsapp».
    sql((root/'supabase/migrations/20261204120000_canal_por_sesion.sql').read_text())
    # El resumen semanal (sólo sus tablas) y los avisos diarios (10/12): preferencias, turnos y «Recordámelo mañana».
    sql((root/'supabase/migrations/20261013010000_whatsapp_resumen_semanal.sql').read_text()+'''
alter table interno.wa_resumen_config add column empresa_id uuid;
alter table interno.wa_resumen_config drop constraint wa_resumen_config_pkey;
alter table interno.wa_resumen_config add primary key (vinculo_id, empresa_id);''')
    sql((root/'supabase/migrations/20261210120000_avisos_diarios.sql').read_text())
    # crear_animales_masivo v2 (la de producción: con fecha, contexto e idempotencia; plan del 03/12).
    v2=(root/'supabase/migrations/20260729182135_operacion_campo_idempotencia_y_alta_con_fecha.sql').read_text()
    sql(re.search(r'create table if not exists public\.operacion_campo[\s\S]*?\);',v2).group(0))
    sql(re.search(r'create function public\.crear_animales_masivo\([\s\S]*?\$function\$;',v2).group(0))
    # Ronda 9: marcas de los avisos, rastro de lo anulado, series de pagos y lo sembrado, como en producción.
    sql((root/'supabase/migrations/20260819150000_marca_de_senal_del_potrero.sql').read_text()+'''
alter table marca_senal add column canal text not null default 'app';
grant select,insert,update,delete on marca_senal to authenticated;
grant update on potrero to authenticated;
alter table movimiento_financiero add column if not exists serie_id uuid;
alter table potrero add column if not exists cultivo text, add column if not exists hectareas numeric, add column if not exists variedad text, add column if not exists fecha_siembra date;
alter table observacion_potrero add column if not exists cultivo text;''')
    sql((root/'supabase/migrations/20261211180000_movimiento_anulado_rastro.sql').read_text())
    # Ronda 9: quién marcó un pago y poder volver una tarea a su fecha.
    sql((root/'supabase/migrations/20261224110000_quien_marco_y_pasar_tarea.sql').read_text())
    # Con qué se pagó (28/12, el costo de una tarea).
    sql("create type medio_pago as enum ('efectivo','transferencia','cheque','mercadopago','otro'); alter table movimiento_financiero add column medio_pago medio_pago;")
    # 30/12: un conteo guarda qué se contó y cuántos había.
    sql((root/'supabase/migrations/20261230140000_conteo_de_cuantos.sql').read_text())
    env=dict(os.environ,SUPABASE_DB_URL='postgres://postgres:qa_asistente_only@127.0.0.1:'+port+'/postgres',
        SUPABASE_URL='https://qa.invalid',SUPABASE_SERVICE_ROLE_KEY='qa_service_only',WA_QA_ASISTENTE='1',
        WA_QA_MODELO_REAL='1' if a.modelo_real else '0',WA_QA_REPETICIONES=str(a.repeticiones),WA_QA_CASO=a.caso,WA_QA_ETIQUETA=a.etiqueta,WA_QA_JUEZ='1' if a.juez else '0')
    def snapshot():
        files=sorted((root/'supabase/functions').rglob('*.ts'))+[root/'supabase/migrations/20261123120000_whatsapp_asistente.sql']
        return hashlib.sha256(json.dumps([(str(f.relative_to(root)),hashlib.sha256(f.read_bytes()).hexdigest()) for f in files]).encode()).hexdigest()
    fingerprint=snapshot()
    env['WA_QA_SOURCE_SHA']=fingerprint
    red='127.0.0.1:'+port+(',api.anthropic.com:443' if a.modelo_real else '')
    subprocess.run([deno,'run','--check','--no-config','--no-lock','--node-modules-dir=none','--allow-env','--allow-read','--allow-write','--allow-net='+red,str(here/'integracion.ts')],env=env,check=True)
    assert snapshot()==fingerprint,'El código cambió durante la prueba; repetir antes de acreditar el resultado'
finally:subprocess.run(['docker','rm','-f',name],stdout=subprocess.DEVNULL,check=True)