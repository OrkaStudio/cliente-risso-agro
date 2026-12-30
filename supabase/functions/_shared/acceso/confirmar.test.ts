import { describe, expect, it } from 'vitest'
import { cuandoFue, leerMensajeAcceso, MENSAJE_CAMBIAR, MENSAJE_INVITACION, MENSAJE_VOLVER, esToken, estadoPedido, formaDe, freno, leerBotonConfirmar, mensajeDelToque, nombreSeguro, payloadBoton, payloadConfirmar, type PlantillaMeta, sha256, tokenNuevo, TOPES } from './confirmar.ts'
import { contrasenaFacil, faltaEnContrasena } from './contrasena.ts'

const ID = '0b3f7c1e-6a55-4d0c-9a10-1f2e3d4c5b6a'
const plantilla = (x: Partial<PlantillaMeta> = {}, cuerpo = 'Alguien puso este número en Troppero. ¿Sos vos?', botones = ['Sí, soy yo', 'No fui yo']): PlantillaMeta => ({
  name: 'confirmar_numero_v1', status: 'APPROVED', language: 'es_AR', category: 'UTILITY',
  components: [{ type: 'BODY', text: cuerpo }, { type: 'BUTTONS', buttons: botones.map((text) => ({ type: 'QUICK_REPLY', text })) }], ...x,
})

describe('el botón', () => {
  it('va y vuelve, y no se confunde con los otros botones del bot', () => {
    expect(leerBotonConfirmar(payloadBoton('si', ID))).toEqual({ si: true, id: ID })
    expect(leerBotonConfirmar(payloadBoton('no', ID))).toEqual({ si: false, id: ID })
    for (const p of [undefined, '', 'waapp|abrir', 'confcel|si|', `confcel|quizas|${ID}`, `confcel|si|${ID}|x`, 'Sí, soy yo']) expect(leerBotonConfirmar(p)).toBeNull()
  })
})

describe('la plantilla, como la aprobó Meta', () => {
  it('toma el idioma, si nombra a la persona y el orden de los botones', () => {
    expect(formaDe([plantilla()], 'confirmar_numero_v1')).toEqual({ idioma: 'es_AR', variables: [], orden: ['si', 'no'], boton: 'Sí, soy yo' })
    expect(formaDe([plantilla({ language: 'es' }, 'Hola {{1}}, ¿sos vos?', ['No fui yo', 'Si, soy yo'])], 'confirmar_numero_v1')).toEqual({ idioma: 'es', variables: ['1'], orden: ['no', 'si'], boton: 'Si, soy yo' })
    expect(formaDe([plantilla({ language: 'es' }), plantilla()], 'confirmar_numero_v1')?.idioma).toBe('es_AR')
  })
  it('un solo botón, con quién y cuándo (util_alta_cuenta_v1)', () => {
    const f = formaDe([plantilla({}, 'Recibimos tu pedido:\n{{1}}\n{{2}}', ['Activar mi cuenta'])], 'confirmar_numero_v1')!
    expect(f).toEqual({ idioma: 'es_AR', variables: ['1', '2'], orden: ['si'], boton: 'Activar mi cuenta' })
    const cuando = new Date('2026-12-22T21:30:00Z')
    expect(cuandoFue(cuando)).toBe('22/12 a las 18:30')
    const c = (payloadConfirmar('5492240000001', 'x', f, ID, { nombre: 'Juan Pérez', cuando }) as { template: { components: unknown[] } }).template.components
    expect(c).toEqual([
      { type: 'body', parameters: [{ type: 'text', text: 'Juan Pérez' }, { type: 'text', text: '22/12 a las 18:30' }] },
      { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `confcel|si|${ID}` }] },
    ])
    const n = payloadConfirmar('5492240000001', 'x', { ...f, variables: ['nombre', 'fecha'] }, ID, { nombre: '', cuando }) as { template: { components: { parameters: unknown[] }[] } }
    expect(n.template.components[0]!.parameters[0]).toEqual({ type: 'text', parameter_name: 'nombre', text: 'Vos' })
  })
  it('sin aprobar, con otro nombre o con otra forma no se manda', () => {
    for (const t of [
      plantilla({ status: 'PENDING' }), plantilla({ name: 'otra' }), plantilla({ language: 'en_US' }),
      plantilla({}, '{{1}}, {{2}} y {{3}}'), plantilla({}, 'x', []), plantilla({}, 'x', ['Aceptar', 'Cancelar']), plantilla({}, 'x', ['Siempre', 'Nosotros']),
    ]) expect(formaDe([t], 'confirmar_numero_v1')).toBeNull()
  })
  it('cada botón lleva su respuesta aunque Meta los tenga al revés', () => {
    const p = payloadConfirmar('5492240000001', 'confirmar_numero_v1', { idioma: 'es', variables: ['1'], orden: ['no', 'si'], boton: 'Sí' }, ID, { nombre: 'Ana', cuando: new Date() }) as { template: { language: { code: string }; components: { type: string; index?: string; parameters: { payload?: string; text?: string }[] }[] } }
    expect(p.template.language.code).toBe('es')
    expect(p.template.components.map((c) => c.parameters[0]!.text ?? c.parameters[0]!.payload)).toEqual(['Ana', `confcel|no|${ID}`, `confcel|si|${ID}`])
  })
})

describe('quien ya tiene cuenta nos escribe', () => {
  it('reconoce el mensaje entero, escrito como salga', () => {
    for (const t of [MENSAJE_VOLVER, 'quiero volver a entrar a troppero.', ' Me olvidé la contraseña ', 'olvidé mi clave']) expect(leerMensajeAcceso(t), t).toBe('recuperar')
    expect(leerMensajeAcceso(MENSAJE_INVITACION)).toBe('invitacion')
  })
  it('no se mete con lo que se le dice al bot', () => {
    for (const t of [undefined, '', 'Hola, me sumaron a Troppero.', 'quiero volver a entrar las vacas al 3', 'me olvidé la contraseña del galpón, anotalo', 'aceptar invitación']) expect(leerMensajeAcceso(t)).toBeNull()
  })
})

describe('topes', () => {
  const libre = { segundosDelUltimo: null, numero24h: 0, origen1h: 0, total24h: 0, minutosDesdeNo: null }
  it('deja pasar el primero y pide esperar un minuto entre uno y otro', () => {
    expect(freno(libre)).toBeNull()
    expect(freno({ ...libre, segundosDelUltimo: 12.4 })).toEqual({ estado: 'esperar', segundos: 48 })
    expect(freno({ ...libre, segundosDelUltimo: 60 })).toBeNull()
  })
  it('frena por número, por conexión, por día y después de «No fui yo»', () => {
    expect(freno({ ...libre, numero24h: TOPES.porNumero })).toEqual({ estado: 'limite' })
    expect(freno({ ...libre, origen1h: TOPES.porOrigen })).toEqual({ estado: 'limite' })
    expect(freno({ ...libre, total24h: TOPES.porDia })).toEqual({ estado: 'limite' })
    expect(freno({ ...libre, minutosDesdeNo: 5 })).toEqual({ estado: 'limite' })
    expect(freno({ ...libre, minutosDesdeNo: 61 })).toBeNull()
  })
})

describe('el nombre que viaja en el mensaje', () => {
  it('sólo letras: no sirve para mandarle un link a otro', () => {
    expect(nombreSeguro("  José  D'Angelo-Núñez ")).toBe("José D'Angelo-Núñez")
    expect(nombreSeguro('Ganaste! entrá a http://x.co/9')).not.toMatch(/[:/.\d!]/)
    expect(nombreSeguro('a'.repeat(90))).toHaveLength(40)
    expect(nombreSeguro(undefined)).toBe('')
  })
})

describe('lo que ve la pantalla que espera', () => {
  const p = { usada: false, no: false, si: false, claveVencida: false, vencido: false }
  it('sigue el recorrido', () => {
    expect(estadoPedido(p)).toBe('esperando')
    expect(estadoPedido({ ...p, vencido: true })).toBe('vencido')
    expect(estadoPedido({ ...p, si: true, vencido: true })).toBe('tocado')
    expect(estadoPedido({ ...p, si: true, claveVencida: true })).toBe('vencido')
    expect(estadoPedido({ ...p, si: true, no: true })).toBe('rechazado')
    expect(estadoPedido({ ...p, si: true, usada: true, claveVencida: true })).toBe('listo')
  })
})

describe('lo que contesta el bot', () => {
  it('sólo el «Sí» lleva el link, en un botón que entra en lo que admite WhatsApp', () => {
    const si = mensajeDelToque({ tipo: 'link', url: 'https://app/x', app: 'https://app', cambio: false })
    expect(si.enlace).toEqual({ titulo: 'Elegir mi contraseña', url: 'https://app/x' })
    expect([...si.enlace!.titulo].length).toBeLessThanOrEqual(20)
    expect(si.texto).not.toContain('https://')
    expect(si.imagen).toBe('https://app/wa/elegir-contrasena.jpg')
    const cambio = mensajeDelToque({ tipo: 'link', url: 'https://app/x', app: 'https://app', cambio: true })
    expect([cambio.enlace!.titulo, cambio.imagen]).toEqual(['Cambiar contraseña', 'https://app/wa/cambiar-contrasena.jpg'])
    expect(leerMensajeAcceso(MENSAJE_CAMBIAR)).toBe('recuperar')
    expect(leerMensajeAcceso('quiero cambiar mi contraseña')).toBe('recuperar')
    expect(leerMensajeAcceso('quiero cambiar la tranquera')).toBeNull()
    // Meta corta el pie a las 60.
    expect([...si.pie!].length).toBeLessThanOrEqual(60)
    for (const tipo of ['no', 'vencido', 'ajeno'] as const) expect(mensajeDelToque({ tipo }).enlace).toBeUndefined()
  })
})

describe('el link', () => {
  it('es al azar y se guarda sólo su huella', async () => {
    const a = tokenNuevo()
    expect(esToken(a)).toBe(true)
    expect(a).not.toBe(tokenNuevo())
    expect(await sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(esToken(ID)).toBe(false)
  })
})

describe('qué contraseña sirve', () => {
  it('pide una mayúscula, no símbolos', () => {
    for (const c of ['La vaca overa', 'tranquera Azul', 'MolinoViejo', 'Campo-nuevo-1', 'Ñandú2241x']) expect(faltaEnContrasena(c, '+5492241558820'), c).toBeNull()
    for (const c of ['la vaca overa', 'molino-viejo-1', 'ñandú2241x']) expect(faltaEnContrasena(c), c).toBe('Le falta una mayúscula.')
  })
  it('frena las que se prueban primero', () => {
    for (const c of ['12345678', '87654321', '1234567890', 'aaaaaaaa', '12121212', 'troppero', 'Troppero1', 'contraseña', 'Contraseña123!', 'password', 'campo2026']) expect(contrasenaFacil(c), c).toBe(true)
  })
  it('ni su propio celular, entero o el final', () => {
    for (const c of ['Tel2241558820', 'T5492241558820', 'T41558820']) expect(faltaEnContrasena(c, '+5492241558820'), c).toContain('celular')
    expect(faltaEnContrasena('Molino 2241', '+5492241558820')).toBeNull()
  })
  it('largo: de 8 letras a lo que guarda Supabase', () => {
    expect(faltaEnContrasena('molino7')).toContain('al menos 8')
    expect(faltaEnContrasena('La vaca '.repeat(10))).toContain('demasiado larga')
  })
})
