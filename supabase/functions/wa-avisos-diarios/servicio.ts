// Una corrida de los avisos diarios: a cada persona, lo que le toca a su hora, una vez por día y tipo.
// El envío (Meta) entra por `Envio` para que el banco lo simule sin red.
import type { Vinculo } from '../wa-webhook/db.ts'
import * as store from './store.ts'
import { avisoTareas, avisoVencimientos, fechasDelAviso, horaAR, leToca, plantillaDelEnvio, TIPOS_ENVIO,
  type AvisoArmado, type TipoEnvio } from '../_shared/wa/avisos-diarios.ts'
import { ejecutarEnvioSemana } from '../_shared/wa/semanal.ts'

export type Envio = {
  /** Escribió en las últimas 24 h: va como texto libre. */
  enVentana: (v: Vinculo) => Promise<boolean>
  enviarTexto: (v: Vinculo, a: AvisoArmado) => Promise<string>
  enviarPlantilla: (v: Vinculo, nombre: string, a: AvisoArmado) => Promise<string>
  /** El nombre de la plantilla configurada y aprobada con la forma esperada; null si no hay (se saltea y queda en el log). */
  plantilla: (cual: 'pago' | 'cobro' | 'recordatorio') => Promise<string | null>
}
export type Resultado = { vinculo_id: string; empresa_id: string; tipo: TipoEnvio; resultado: 'enviado' | 'ocupado' | 'baja' | 'fallo' | 'sin_plantilla' | 'sin_ventana'; como?: 'texto' | 'plantilla'; cantidad: number }

export async function correrAvisos(ahora: Date, empresas: string[], envio: Envio): Promise<Resultado[]> {
  const hora = horaAR(ahora), { hoy, manana } = fechasDelAviso(ahora)
  const resultados: Resultado[] = []
  for (const c of await store.candidatos(empresas)) {
    const v = c.vinculo
    let ventana: boolean | null = null
    let nombre: string | null = null
    for (const tipo of TIPOS_ENVIO) {
      if (!leToca(tipo, { preferencias: c.preferencias, hora, miembro: c })) continue
      try {
        const items = tipo === 'tareas' ? await store.tareas(v, hoy) : await store.vencimientos(v, tipo, tipo.endsWith('_hoy') ? hoy : manana)
        if (!items.length) continue
        const base = { vinculo_id: v.id, empresa_id: v.empresa_id, tipo, cantidad: items.length }
        ventana ??= await envio.enVentana(v)
        // Fuera de las 24 h hace falta la plantilla aprobada. Lo de «hoy» (el segundo aviso) no tiene plantilla propia:
        // la de pago dice «mañana». Se saltea y queda en el log.
        let plantilla: string | null = null
        if (!ventana) {
          const cual = plantillaDelEnvio(tipo)
          if (!cual) { resultados.push({ ...base, resultado: 'sin_ventana' }); console.log('wa-avisos', JSON.stringify({ ...base, resultado: 'sin_ventana' })); continue }
          plantilla = await envio.plantilla(cual)
          if (!plantilla) { resultados.push({ ...base, resultado: 'sin_plantilla' }); console.warn('wa-avisos', JSON.stringify({ ...base, resultado: 'sin_plantilla', plantilla: cual })); continue }
        }
        nombre ??= await store.nombre(v)
        let turno: { id: string; lease: string } | null = null
        let aviso: AvisoArmado | null = null
        const como = plantilla ? 'plantilla' as const : 'texto' as const
        const r = await ejecutarEnvioSemana({
          reclamar: async () => { turno = await store.reclamar(v, tipo, hoy, items.map((x) => x.id)); return Boolean(turno) },
          preparar: async () => {
            aviso = tipo === 'tareas' ? avisoTareas(items as Parameters<typeof avisoTareas>[0], { nombre: nombre ?? '', envioId: turno!.id, hoy })
              : avisoVencimientos(tipo, items as Parameters<typeof avisoVencimientos>[1], { nombre: nombre ?? '', envioId: turno!.id })
            // En la plantilla la variable del nombre no puede ir vacía: queda el de la cuenta.
            if (plantilla && !nombre) aviso.variables[0] = v.cuenta ?? 'de Troppero'
          },
          listoParaEnviar: async () => true,
          marcarEnviando: () => store.marcarEnviando(v, turno!.id, turno!.lease),
          enviar: () => (plantilla ? envio.enviarPlantilla(v, plantilla, aviso!) : envio.enviarTexto(v, aviso!)),
          guardarEnviado: (wamid) => store.estado(turno!.id, turno!.lease, 'enviado', { wamid, como }),
          fallo: async (fase, e) => {
            console.error('wa-avisos fallo', JSON.stringify({ ...base, fase }), e instanceof Error ? e.message : e)
            if (turno) await store.estado(turno.id, turno.lease, fase === 'envio' ? 'incierto' : 'error_preparacion', {
              error: fase === 'envio' ? 'Resultado de entrega no confirmado; revisar Meta antes de repetir.' : 'Fallo al preparar el aviso; reintento limitado.' })
          },
        })
        resultados.push({ ...base, resultado: r, ...(r === 'enviado' ? { como } : {}) })
      } catch (e) {
        // Una persona que falla no frena a las demás.
        console.error('wa-avisos', JSON.stringify({ vinculo_id: v.id, empresa_id: v.empresa_id, tipo }), e instanceof Error ? e.message : e)
        resultados.push({ vinculo_id: v.id, empresa_id: v.empresa_id, tipo, resultado: 'fallo', cantidad: 0 })
      }
    }
  }
  return resultados
}
