import { describe, expect, it } from 'vitest'
import {
  avisoTareas, avisoVencimientos, claveEnvio, coincideForma, deshacerVigente, enHorarioDeAvisos, fechasDelAviso, FORMA, horaAR,
  leerBotonTarea, leerBotonVencimiento, leToca, plantillaDelEnvio, preferencia, puedeRecibir, variablesEn, type Vencimiento,
} from './avisos-diarios.ts'

const ID = '11111111-1111-4111-8111-111111111111'
const ID2 = '22222222-2222-4222-8222-222222222222'
const ENVIO = '33333333-3333-4333-8333-333333333333'
const dueno = { rol: 'dueno', niveles: null }
const anota = { rol: 'encargado', niveles: { plata: 'carga' as const } }
const mira = { rol: 'encargado', niveles: { plata: 've' as const, campos: 'carga' as const } }
const manda = { rol: 'encargado', niveles: { plata: 'solo_manda' as const } }

describe('preferencias', () => {
  it('sin fila: pagos, cobros, tareas y urgente prendidos; repite y resumen apagados; a las 9', () => {
    expect(preferencia([], 'pagos')).toEqual({ activo: true, hora: 9 })
    expect(preferencia([], 'cobros')).toEqual({ activo: true, hora: 9 })
    expect(preferencia([], 'tareas')).toEqual({ activo: true, hora: 9 })
    expect(preferencia([], 'urgente')).toEqual({ activo: true, hora: 9 })
    expect(preferencia([], 'repite')).toEqual({ activo: false, hora: 9 })
    expect(preferencia([], 'resumen')).toEqual({ activo: false, hora: 9 })
  })
  it('lo elegido manda, tipo por tipo', () => {
    const filas = [{ tipo: 'pagos', activo: false, hora: 9 }, { tipo: 'tareas', activo: true, hora: 7 }]
    expect(preferencia(filas, 'pagos').activo).toBe(false)
    expect(preferencia(filas, 'cobros')).toEqual({ activo: true, hora: 9 })
    expect(preferencia(filas, 'tareas')).toEqual({ activo: true, hora: 7 })
  })
})

describe('quién recibe qué', () => {
  it('pagos y cobros: el dueño y Plata «Anota»; no quien sólo mira o sólo manda', () => {
    for (const t of ['pagos', 'cobros', 'pagos_hoy', 'cobros_hoy'] as const) {
      expect(puedeRecibir(t, dueno)).toBe(true)
      expect(puedeRecibir(t, anota)).toBe(true)
      expect(puedeRecibir(t, mira)).toBe(false)
      expect(puedeRecibir(t, manda)).toBe(false)
      expect(puedeRecibir(t, { rol: 'encargado', niveles: undefined })).toBe(false)
    }
  })
  it('tareas: cualquiera (la consulta trae sólo las suyas, como responsable)', () => {
    expect(puedeRecibir('tareas', mira)).toBe(true)
    expect(puedeRecibir('tareas', manda)).toBe(true)
  })
  it('le toca sólo a su hora y con el aviso prendido; el segundo aviso de «hoy» sigue la preferencia de pagos', () => {
    const pref = [{ tipo: 'pagos', activo: true, hora: 8 }, { tipo: 'cobros', activo: false, hora: 9 }]
    expect(leToca('pagos', { preferencias: pref, hora: 8, miembro: dueno })).toBe(true)
    expect(leToca('pagos', { preferencias: pref, hora: 9, miembro: dueno })).toBe(false)
    expect(leToca('pagos_hoy', { preferencias: pref, hora: 8, miembro: dueno })).toBe(true)
    expect(leToca('cobros', { preferencias: pref, hora: 9, miembro: dueno })).toBe(false)
    expect(leToca('tareas', { preferencias: pref, hora: 9, miembro: mira })).toBe(true)
    expect(leToca('tareas', { preferencias: pref, hora: 10, miembro: mira })).toBe(false)
    expect(leToca('pagos', { preferencias: pref, hora: 8, miembro: mira })).toBe(false)
  })
})

describe('fechas y horas en Argentina', () => {
  it('la hora es la de Buenos Aires (UTC-3), no la del servidor', () => {
    expect(horaAR(new Date('2026-12-10T12:00:00Z'))).toBe(9)
    expect(horaAR(new Date('2026-12-10T10:00:00Z'))).toBe(7)
    expect(horaAR(new Date('2026-12-10T13:59:00Z'))).toBe(10)
    expect(horaAR(new Date('2026-12-10T02:30:00Z'))).toBe(23)
  })
  it('el horario de avisos es de 7 a 10', () => {
    expect(enHorarioDeAvisos(new Date('2026-12-10T09:59:00Z'))).toBe(false)
    expect(enHorarioDeAvisos(new Date('2026-12-10T10:00:00Z'))).toBe(true)
    expect(enHorarioDeAvisos(new Date('2026-12-10T13:50:00Z'))).toBe(true)
    expect(enHorarioDeAvisos(new Date('2026-12-10T14:00:00Z'))).toBe(false)
  })
  it('mañana cruza fin de mes y de año; de madrugada UTC todavía es el día anterior en Argentina', () => {
    expect(fechasDelAviso(new Date('2026-11-30T12:00:00Z'))).toEqual({ hoy: '2026-11-30', manana: '2026-12-01' })
    expect(fechasDelAviso(new Date('2026-12-31T12:00:00Z'))).toEqual({ hoy: '2026-12-31', manana: '2027-01-01' })
    expect(fechasDelAviso(new Date('2027-02-28T12:00:00Z'))).toEqual({ hoy: '2027-02-28', manana: '2027-03-01' })
    expect(fechasDelAviso(new Date('2026-12-01T02:00:00Z'))).toEqual({ hoy: '2026-11-30', manana: '2026-12-01' })
  })
  it('Deshacer vale hoy y ayer, con la fecha que puso el bot', () => {
    expect(deshacerVigente('2026-12-10', '2026-12-10')).toBe(true)
    expect(deshacerVigente('2026-11-30', '2026-12-01')).toBe(true)
    expect(deshacerVigente('2026-11-29', '2026-12-01')).toBe(false)
    expect(deshacerVigente('2026-12-11', '2026-12-10')).toBe(false)
  })
})

describe('idempotencia', () => {
  it('una clave por persona, cuenta, tipo y día', () => {
    const a = claveEnvio('v1', 'e1', 'pagos', '2026-12-10')
    expect(claveEnvio('v1', 'e1', 'pagos', '2026-12-10')).toBe(a)
    expect(new Set([a, claveEnvio('v1', 'e1', 'cobros', '2026-12-10'), claveEnvio('v1', 'e2', 'pagos', '2026-12-10'),
      claveEnvio('v1', 'e1', 'pagos', '2026-12-11'), claveEnvio('v2', 'e1', 'pagos', '2026-12-10')]).size).toBe(5)
  })
})

const mov = (x: Partial<Vencimiento>): Vencimiento => ({ id: ID, monto: 50000, contraparte: 'Veterinaria San Martín', descripcion: null, categoria: 'Sanidad', fecha: '2026-12-10', ...x })

describe('aviso de pagos y cobros', () => {
  it('uno: a quién, monto y fecha; botones con su id', () => {
    const a = avisoVencimientos('pagos', [mov({})], { nombre: 'Lau', envioId: ENVIO })
    expect(a.variables).toEqual(['Lau', 'Veterinaria San Martín', '$50.000', 'jueves 10/12'])
    expect(a.encabezado).toEqual([])
    expect(a.botones).toEqual([`wavence|ya|${ID}`, `wavence|manana|${ID}`, `wavence|ver|${ID}`])
    expect(a.mensaje.botones?.map((b) => b.titulo)).toEqual(['Ya está', 'Avisame mañana', 'Ver detalle'])
    expect(a.mensaje.texto).toContain('*Recordatorio de pago*')
    expect(a.mensaje.texto).toContain('te recuerdo lo que se paga mañana')
    expect(a.mensaje.texto).toContain('¿Ya está pago?')
    expect(a.mensaje.texto).not.toMatch(/tenés que/i)
  })
  it('varios: un solo mensaje, «3 pagos» y el total; los botones llevan el aviso, no los ids', () => {
    const a = avisoVencimientos('pagos', [mov({}), mov({ id: ID2, monto: 40000, contraparte: null, descripcion: 'Gasoil' }), mov({ id: ENVIO, monto: 30000.5, contraparte: null, categoria: 'Varios' })], { nombre: 'Lau', envioId: ENVIO })
    expect(a.variables).toEqual(['Lau', '3 pagos', '$120.000,50 en total', 'jueves 10/12'])
    expect(a.botones).toEqual([`wavence|ya|g:${ENVIO}`, `wavence|manana|g:${ENVIO}`, `wavence|ver|g:${ENVIO}`])
    expect(a.mensaje.texto).toContain('• Gasoil · $40.000')
    expect(a.mensaje.texto).toContain('• Varios · $30.000,50')
  })
  it('cobros: otra palabra y otro ícono', () => {
    const a = avisoVencimientos('cobros', [mov({ contraparte: 'Frigorífico' })], { nombre: '', envioId: ENVIO })
    expect(a.mensaje.texto).toContain('*Recordatorio de cobro*')
    expect(a.mensaje.texto).toContain('Hola 👋, te recuerdo lo que se cobra mañana')
    expect(a.mensaje.texto).toContain('💰 $50.000')
    expect(a.mensaje.texto).toContain('¿Ya está cobrado?')
  })
  it('el segundo aviso (el día del vencimiento) dice «hoy» y no ofrece otro «Avisame mañana»', () => {
    const a = avisoVencimientos('pagos_hoy', [mov({})], { nombre: 'Lau', envioId: ENVIO })
    expect(a.mensaje.texto).toContain('lo que se paga hoy')
    expect(a.botones).toEqual([`wavence|ya|${ID}`, `wavence|ver|${ID}`])
    expect(plantillaDelEnvio('pagos_hoy')).toBeNull()
  })
  it('sin nada no se arma', () => {
    expect(() => avisoVencimientos('pagos', [], { nombre: '', envioId: ENVIO })).toThrow()
  })
})

describe('recordatorio de tareas', () => {
  it('una: fecha en el encabezado; nombre, campo y tarea en el cuerpo', () => {
    const a = avisoTareas([{ id: ID, descripcion: 'Vacunar la recría', campo: 'La Porteña', potrero: '7B' }], { nombre: 'Juan', envioId: ENVIO, hoy: '2026-12-10' })
    expect(a.encabezado).toEqual(['10/12'])
    expect(a.variables).toEqual(['Juan', 'La Porteña', 'Vacunar la recría (7B)'])
    expect(a.botones).toEqual([`watarea|hecha|${ID}`, `watarea|manana|${ID}`])
    expect(a.mensaje.texto).toContain('Pendiente para hoy en La Porteña')
  })
  it('varias en dos campos: «2 tareas» en «tus campos», con la lista', () => {
    const a = avisoTareas([{ id: ID, descripcion: 'A', campo: 'X', potrero: null }, { id: ID2, descripcion: 'B', campo: 'Y', potrero: null }], { nombre: 'Juan', envioId: ENVIO, hoy: '2026-12-10' })
    expect(a.variables).toEqual(['Juan', 'tus campos', '2 tareas'])
    expect(a.botones[0]).toBe(`watarea|hecha|g:${ENVIO}`)
    expect(a.mensaje.texto).toContain('• A · X')
  })
})

describe('botones', () => {
  it('lee los de vencimientos y rechaza lo raro', () => {
    expect(leerBotonVencimiento(`wavence|ya|${ID}`)).toEqual({ accion: 'ya', ref: ID, grupo: false })
    expect(leerBotonVencimiento(`wavence|manana|g:${ENVIO}`)).toEqual({ accion: 'manana', ref: ENVIO, grupo: true })
    expect(leerBotonVencimiento(`wavence|deshacer|${ID}|2026-12-10`)).toEqual({ accion: 'deshacer', ref: ID, grupo: false, fecha: '2026-12-10' })
    expect(leerBotonVencimiento(`wavence|deshacer|${ID}`)).toBeNull()
    expect(leerBotonVencimiento(`wavence|deshacer|g:${ID}|2026-12-10`)).toBeNull()
    expect(leerBotonVencimiento(`wavence|borrar|${ID}`)).toBeNull()
    expect(leerBotonVencimiento('wavence|ya|1 or 1=1')).toBeNull()
  })
  it('lee los de tareas', () => {
    expect(leerBotonTarea(`watarea|hecha|${ID}`)).toEqual({ accion: 'hecha', ref: ID, grupo: false })
    expect(leerBotonTarea(`watarea|manana|g:${ENVIO}`)).toEqual({ accion: 'manana', ref: ENVIO, grupo: true })
    expect(leerBotonTarea(`watarea|anular|${ID}`)).toBeNull()
  })
})

describe('forma de la plantilla en Meta', () => {
  const pago = { status: 'APPROVED', language: 'es_AR', components: [
    { type: 'HEADER', format: 'TEXT', text: 'Recordatorio de pago' },
    { type: 'BODY', text: 'Hola 👋 {{1}}, te recuerdo lo que se paga mañana:\n*{{2}}*\n💸 {{3}}\n📅 {{4}}\n¿Ya está pago?' },
    { type: 'BUTTONS', buttons: [{}, {}, {}] }] }
  it('cuenta las variables', () => {
    expect(variablesEn('Hola {{1}} y {{ 2 }} y {{1}}')).toBe(2)
    expect(variablesEn(undefined)).toBe(0)
  })
  it('aprobada, es_AR y con la forma esperada', () => {
    expect(coincideForma(pago, FORMA.pago)).toBe(true)
    expect(coincideForma({ ...pago, status: 'PENDING' }, FORMA.pago)).toBe(false)
    expect(coincideForma({ ...pago, language: 'es' }, FORMA.pago)).toBe(false)
    expect(coincideForma({ ...pago, components: pago.components.slice(0, 2) }, FORMA.pago)).toBe(false)
    expect(coincideForma(pago, FORMA.recordatorio)).toBe(false)
  })
  it('el recordatorio lleva la fecha en el encabezado', () => {
    const r = { status: 'APPROVED', language: 'es_AR', components: [{ type: 'HEADER', format: 'TEXT', text: 'Recordatorio · {{1}}' },
      { type: 'BODY', text: 'Hola {{1}} 👋 Pendiente para hoy en {{2}}:\n*{{3}}*\n¿Ya lo hiciste?' }, { type: 'BUTTONS', buttons: [{}, {}] }] }
    expect(coincideForma(r, FORMA.recordatorio)).toBe(true)
  })
  it('el resumen semanal sólo pide el documento en el encabezado (como antes)', () => {
    expect(coincideForma({ status: 'APPROVED', language: 'es_AR', components: [{ type: 'HEADER', format: 'DOCUMENT' }] }, { formatoEncabezado: 'DOCUMENT' })).toBe(true)
    expect(coincideForma({ status: 'APPROVED', language: 'es_AR', components: [{ type: 'HEADER', format: 'TEXT' }] }, { formatoEncabezado: 'DOCUMENT' })).toBe(false)
  })
})

describe('sin monto: el alquiler en kilos (Lau, 21/12: nunca un monto puesto por nosotros)', () => {
  const alquiler: Vencimiento = { id: ID, monto: 0, contraparte: null, descripcion: 'Alquiler La Loma · 70 kg de novillo · hasta 20/12/2027 (cuota 1/4)', categoria: 'Alquiler de campo', fecha: '2026-12-22' }
  it('uno solo: dice los kilos, sin pesos', () => {
    const a = avisoVencimientos('pagos', [alquiler], { nombre: 'Lau', envioId: ENVIO })
    expect(a.variables.slice(1, 3)).toEqual(['Alquiler La Loma', '70 kg de novillo'])
    expect(a.mensaje.texto).not.toContain('$')
  })
  it('con otros: el total lleva los kilos al lado', () => {
    const a = avisoVencimientos('pagos', [{ ...alquiler, id: ID2, monto: 120_000, descripcion: 'Gasoil' }, alquiler], { nombre: '', envioId: ENVIO })
    expect(a.mensaje.texto).toContain('$120.000 y 70 kg de novillo en total')
    expect(a.mensaje.texto).toContain('• Alquiler La Loma · 70 kg')
  })
})
