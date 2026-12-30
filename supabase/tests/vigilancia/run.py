"""Prueba de la vigilancia (20261230200000) en una base aparte, con servicios y Slack de mentira.
No toca la base local compartida ni sale a internet: python3 supabase/tests/vigilancia/run.py
"""
import json, re, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

aqui = Path(__file__).parent
raiz = aqui.parents[2]
NOMBRE, IMAGEN = 'troppero-prueba-vigilancia', 'public.ecr.aws/supabase/postgres:17.11.0.002'
slack, pedidos = [], []
SANO = {'/ingreso': (400, '{"error_code":"invalid_credentials"}'), '/registro': (200, '{"estado":"vencido"}'), '/bot': (403, 'forbidden'), '/web': (200, '<div id="root">')}
contesta = dict(SANO)

class H(BaseHTTPRequestHandler):
    def do_POST(self):
        cuerpo = self.rfile.read(int(self.headers.get('content-length') or 0)).decode()
        if self.path == '/slack': slack.append(json.loads(cuerpo)['text']); return self.sale(200, 'ok')
        pedidos.append(self.path); self.sale(*contesta.get(self.path, (404, '')))
    def do_GET(self): pedidos.append(self.path); self.sale(*contesta.get(self.path, (404, '')))
    def sale(self, estado, texto):
        self.send_response(estado); self.send_header('content-length', str(len(texto.encode()))); self.end_headers(); self.wfile.write(texto.encode())
    def log_message(self, *a): pass

servidor = ThreadingHTTPServer(('0.0.0.0', 0), H)
threading.Thread(target=servidor.serve_forever, daemon=True).start()
BASE = f'http://host.docker.internal:{servidor.server_port}'

def sql(q, usuario='supabase_admin'):
    r = subprocess.run(['docker', 'exec', '-i', NOMBRE, 'psql', '-U', usuario, '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'], input=q, text=True, capture_output=True)
    if r.returncode: raise SystemExit(r.stderr[:2000])
    return r.stdout.strip()

def minuto():
    """Pasa un minuto: corre la vigilancia y espera a que vuelvan los pedidos."""
    sql("update interno.vigilancia_control set pedido_at=pedido_at-interval '1 minute'; select interno.vigilar()")
    for _ in range(50):
        time.sleep(.1)
        if sql("select (select count(*) from net.http_request_queue)+(select count(*) from interno.vigilancia_control c where pedido_id is not null and not exists(select 1 from net._http_response r where r.id=c.pedido_id))") == '0': break
    time.sleep(.15)

n = 0
def ok(que, cond, ver=None):
    global n; n += 1
    print(('  bien  ' if cond else '  MAL   ') + que)
    if not cond: print('        ', ver); fallas.append(que)
fallas = []
def nuevos():
    r = list(slack); slack.clear(); return r
def error(sesion=1, pantalla='/registro', detalle='boom', tipo='accion', codigo=None):
    d = json.dumps({'tipo': tipo, 'pantalla': pantalla, 'detalle': detalle, 'codigo': codigo, 'dispositivo': 'movil', 'sesion': f'00000000-0000-4000-8000-{sesion:012d}'}).replace("'", "''")
    return f"select public.avisar_error_app('{d}');"

if subprocess.check_output(['docker', 'ps', '-aq', '--filter', f'name=^/{NOMBRE}$'], text=True).strip(): raise SystemExit('Ya hay una prueba corriendo; no se toca')
subprocess.run(['docker', 'run', '--rm', '-d', '--name', NOMBRE, '--add-host', 'host.docker.internal:host-gateway', '-e', 'POSTGRES_PASSWORD=solo_local', IMAGEN], check=True, stdout=subprocess.DEVNULL)
try:
    for _ in range(120):
        r = subprocess.run(['docker', 'exec', NOMBRE, 'psql', '-h', '127.0.0.1', '-U', 'supabase_admin', '-d', 'postgres', '-qAtc', "select to_regclass('vault.secrets') is not null and to_regclass('auth.users') is not null"], capture_output=True, text=True, env={'PATH': __import__('os').environ['PATH']})
        r2 = subprocess.run(['docker', 'inspect', '-f', '{{.State.Health.Status}}', NOMBRE], capture_output=True, text=True)
        if r2.stdout.strip() == 'healthy': break
        time.sleep(.5)
    sql((aqui / 'base.sql').read_text())
    sql((raiz / 'supabase/migrations/20260926130000_whatsapp_salud_alertas.sql').read_text())
    sql((raiz / 'supabase/migrations/20261230200000_vigilancia.sql').read_text())
    sql("select cron.unschedule(jobid) from cron.job")
    for c in ('ingreso', 'registro', 'bot', 'web'): sql(f"update interno.vigilancia_control set url='{BASE}/{c}' where control='{c}'")

    print('Sin el link de Slack')
    sql('select interno.vigilar()'); time.sleep(.5)
    ok('no prueba nada (una base local no le pega a producción)', pedidos == [], pedidos)
    ok('el control de afuera ve que no corre', sql('select public.vigilancia_viva()') == 'f')
    sql(f"select vault.create_secret('{BASE}/slack','slack_alertas_webhook')")

    print('Todo sano')
    for _ in range(12): minuto()
    ok('no avisa', nuevos() == []); ok('prueba cada 5 minutos, no cada uno', pedidos.count('/ingreso') in (2, 3), pedidos.count('/ingreso'))
    ok('el control de afuera ve que corre', sql('select public.vigilancia_viva()') == 't')

    print('La caída del 30/12: ingreso por teléfono apagado')
    contesta['/ingreso'] = (400, '{"error_code":"phone_provider_disabled"}')
    tardo = 0; av = []
    while not av and tardo < 10: minuto(); tardo += 1; av = nuevos()
    ok(f'avisa, tardó {tardo} minutos', len(av) == 1 and tardo <= 8 and 'No se puede entrar a la app' in av[0] and 'apagado en Supabase' in av[0], av)
    ejemplo_caida = av[0] if av else ''
    for _ in range(5): minuto()
    ok('no repite mientras sigue caído', nuevos() == [])
    contesta.update(SANO); minuto(); minuto(); av = nuevos()
    ok('avisa que volvió', len(av) == 1 and av[0].startswith('🟢 *Ya se puede entrar'), av); ejemplo_vuelta = av[0] if av else ''

    print('Un tropiezo de una sola vez')
    for _ in range(5): minuto()
    sql("update interno.vigilancia_control set pedido_at=pedido_at-interval '5 minutes' where control='bot'"); contesta['/bot'] = (503, 'x'); minuto(); contesta['/bot'] = SANO['/bot']
    for _ in range(4): minuto()
    ok('no molesta', nuevos() == [])
    contesta['/web'] = (500, 'x'); contesta['/bot'] = (429, 'x')
    for _ in range(9): minuto()
    av = nuevos(); ok('la web caída avisa; «muchos pedidos» en el bot no', len(av) == 1 and 'La app no abre' in av[0], av)
    contesta.update(SANO); minuto(); minuto(); nuevos()

    print('Errores de la app')
    sql('set role anon;' + error(1, '/registro', 'No anduvo "Juan Pérez" 2241', 'acceso', '500')); minuto(); av = nuevos()
    ok('sin sesión llega y dice dónde', len(av) == 1 and 'Crear cuenta' in av[0], av); ejemplo_error = av[0] if av else ''
    ok('en Slack no va el detalle', av and 'Juan' not in av[0] and '2241' not in av[0], av)
    sql(error(1, '/registro', 'No anduvo "Ana Gómez" 9999', 'acceso', '500') + error(2, '/registro', 'No anduvo "Otro" 1', 'acceso', '500')); minuto()
    ok('el mismo error con otros datos no repite', nuevos() == [])
    sql(''.join(error(i, '/registro', 'No anduvo "X" 1', 'acceso', '500') for i in range(3, 7))); minuto(); av = nuevos()
    ok('si ahora le pasa a 5 veces más gente, sí', len(av) == 1 and '6 personas' in av[0], av)
    sql(error(9, '/invitacion/secreto', 'otro') + error(9, '/login/elegir/abcdefg?x=1', 'otro2')); g = sql("select string_agg(pantalla, ' ' order by id) from interno.app_error where detalle like 'otro%'")
    ok('no guarda el código de la invitación ni el link', g == '/invitacion/… /login/elegir/…', g); minuto(); nuevos()
    sql(''.join(error(50, '/x', f'bucle {"a" * i}') for i in range(1, 60))); c = sql("select count(*) from interno.app_error where detalle like 'bucle%'")
    ok('un navegador no manda más de 20 por hora', c == '20', c)
    sql("select public.avisar_error_app('{\"tipo\":\"accion\",\"detalle\":\"x\",\"sesion\":\"no-es-un-id\"}'); select public.avisar_error_app('[]'); select public.avisar_error_app(null)")
    ok('con basura no falla', True); sql("insert into interno.app_error_aviso select distinct huella, now(), 99 from interno.app_error on conflict do nothing"); nuevos()
    for t in ('interno.app_error', 'interno.vigilancia_control'):
        r = subprocess.run(['docker', 'exec', '-i', NOMBRE, 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-qAt'], input=f'set role anon; select * from {t}', text=True, capture_output=True); ok(f'la app no puede leer {t}', 'permission denied' in r.stderr, r.stderr)
    r = subprocess.run(['docker', 'exec', '-i', NOMBRE, 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-qAt'], input='grant usage on schema interno to anon; set role anon; select interno.vigilar(); select interno.avisar_slack($$hola$$); select interno.revisar_salud_wa(); select interno.despertar_cola()', text=True, capture_output=True)
    ok('ni mandar a Slack ni correr los controles', r.stderr.count('permission denied') == 4, r.stderr)

    print('El bot')
    v = sql("insert into public.wa_vinculo default values returning id")
    m = sql(f"insert into public.wa_mensaje(wamid,direccion,telefono,vinculo_id,created_at) values('a','entrante','5492241000000','{v}',now()-interval '6 minutes') returning id")
    f = sql(f"insert into public.wa_mensaje(wamid,direccion,telefono,estado,error,created_at) values('b','saliente','5492241111111','failed','{{\"code\":131047,\"message\":\"a 5492241111111\"}}',now()-interval '20 minutes') returning id")
    sql("insert into interno.wa_alerta(tipo,referencia,texto) values('sin_respuesta','vieja','El bot no contestó: Fulano')")
    sql('select interno.revisar_salud_wa(); select interno.revisar_salud_wa()'); time.sleep(1); av = nuevos()
    ok('sin contestar y sin entregar: un aviso cada uno, con el número del mensaje', len(av) == 2 and any(m in a for a in av) and any(f in a and '131047' in a for a in av), av)
    ok('sin teléfonos ni nombres', not re.search(r'549\d|Fulano', ' '.join(av)), av); ejemplo_bot = next((a for a in av if m in a), '')

    print('Mensajes trabados')
    sql(f"insert into interno.wa_cola values('{m}','pendiente',null)")
    sql("do $x$ begin execute replace(pg_get_functiondef('interno.despertar_cola'::regproc),'https://voippiczkxbxsreiqiqu.supabase.co/functions/v1/wa-webhook','" + BASE + "/cola'); end $x$")
    pedidos.clear(); sql('select interno.despertar_cola()'); time.sleep(.6); ok('sin la clave no hace nada', pedidos == [], pedidos)
    sql("select vault.create_secret('clave-de-prueba','wa_queue_job_token'); select interno.despertar_cola()"); time.sleep(.8); ok('con la clave despierta al bot', pedidos == ['/cola?job=queue'], pedidos)
    pedidos.clear(); sql("update interno.wa_cola set estado='completo'; select interno.despertar_cola()"); time.sleep(.6); ok('sin nada trabado no lo molesta', pedidos == [], pedidos)
    print('\n--- Así llegan ---')
    for e in (ejemplo_caida, ejemplo_vuelta, ejemplo_error, ejemplo_bot): print(e + '\n')
finally:
    subprocess.run(['docker', 'rm', '-f', NOMBRE], stdout=subprocess.DEVNULL)
print(f'{n - len(fallas)}/{n}')
raise SystemExit(1 if fallas else 0)
