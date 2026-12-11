import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Aviso } from '@/components/tropero/aviso'
import { BotonPrincipal } from '@/components/tropero/boton'
import { CampoTexto } from '@/components/tropero/campo-texto'
import { Grupo, PanelLateral } from '@/components/tropero/panel-lateral'
import { useAccion } from '@/components/tropero/use-accion'
import { CampoFecha } from '@/components/ui/campo-fecha'
import { useNombres } from '@/features/empresa/use-nombres'
import { nombreRol } from '@/features/empresa/secciones'
import { useMapa } from '@/features/mapa/api'
import { hoyLocal } from '@/lib/fecha'
import { NoSalioTarea, crearTarea } from './hooks'
import { filaDeTarea, MAX_DESCRIPCION_TAREA } from './tareas'

const SEL = 'h-12 w-full rounded-2xl border-[1.5px] border-borde bg-superficie px-[18px] text-[16px] text-texto outline-none focus:border-principal'

/**
 * Anotar una tarea desde la app (AGE-01, auditoría del 7/12): «Algo que vence» sólo ofrecía pagos y cobros, y las
 * tareas del campo sólo se podían pedir por WhatsApp. Qué hay que hacer, para cuándo, en qué campo (y potrero, si va)
 * y quién la hace. Queda en la Agenda el día que vence y en el Inicio de quien la tiene a cargo, igual que las del bot.
 *
 * Desde la Agenda arranca con el campo elegido en la barra; desde un potrero, con ese campo y ese potrero.
 */
export function AnotarTarea({
  empresaId,
  abierto,
  onCerrar,
  campoInicial,
  potreroInicial,
}: {
  empresaId: string
  abierto: boolean
  onCerrar: () => void
  campoInicial?: string | null
  potreroInicial?: string | null
}) {
  const qc = useQueryClient()
  const mapa = useMapa(empresaId || undefined)
  const { personas, yo } = useNombres()
  const campos = mapa.data ?? []

  const [descripcion, setDescripcion] = useState('')
  const [vence, setVence] = useState(() => hoyLocal())
  const [campoId, setCampoId] = useState<string | null>(null)
  const [potreroId, setPotreroId] = useState<string | null>(null)
  const [responsableId, setResponsableId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Cada vez que se abre arranca de cero, con el campo (y el potrero) de donde se abrió y a cargo de quien la anota.
  const [abiertoAntes, setAbiertoAntes] = useState(false)
  if (abierto !== abiertoAntes) {
    setAbiertoAntes(abierto)
    if (abierto) {
      setDescripcion('')
      setVence(hoyLocal())
      setCampoId(campoInicial ?? (campos.length === 1 ? campos[0]!.id : null))
      setPotreroId(potreroInicial ?? null)
      setResponsableId(yo)
      setError(null)
    }
  }
  // Con un solo campo no hay nada que elegir (el mapa puede llegar después de abrir).
  const campo = campos.find((c) => c.id === (campoId ?? (campos.length === 1 ? campos[0]!.id : null))) ?? null
  const potreros = campo?.potreros ?? []
  // Quien la anota primero; después el resto por nombre.
  const gente = [...personas].sort((a, b) => (a.id === yo ? -1 : b.id === yo ? 1 : a.nombre.localeCompare(b.nombre)))

  async function guardar() {
    setError(null)
    const borrador = { descripcion, vence, campoId: campo?.id ?? null, potreroId, responsableId }
    const r = filaDeTarea(borrador, potreros.map((p) => p.id))
    if (!r.ok) {
      setError(r.falta)
      return 'falta' as const
    }
    if (!yo) return 'falta' as const
    try {
      await crearTarea(empresaId, borrador, potreros.map((p) => p.id), yo)
    } catch (e) {
      if (e instanceof NoSalioTarea) setError(e.queHacer)
      throw e
    }
    void qc.invalidateQueries({ queryKey: ['tareas'] })
    const quien = gente.find((p) => p.id === responsableId)
    const donde = potreros.find((p) => p.id === potreroId)?.nombre ?? campo?.nombre
    return () => toast.success('Listo: tarea anotada', { description: [r.fila.descripcion, quien && quien.id !== yo ? quien.nombre : null, donde].filter(Boolean).join(' · ') })
  }
  const accion = useAccion(guardar, { alTerminar: onCerrar })

  return (
    <PanelLateral
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Anotar una tarea"
      bajada="Queda en la Agenda el día que vence y en el Inicio de quien la hace."
      pie={
        <BotonPrincipal icono="Siguiente" accion={accion} disabled={accion.estado === 'reposo' && !descripcion.trim()}>
          Anotar la tarea
        </BotonPrincipal>
      }
    >
      <CampoTexto
        etiqueta="¿Qué hay que hacer?"
        value={descripcion}
        onChange={(e) => setDescripcion(e.target.value)}
        placeholder="Vacunar la recría, arreglar el bebedero…"
        maxLength={MAX_DESCRIPCION_TAREA}
        autoComplete="off"
        autoFocus
      />

      <Grupo titulo="¿Para cuándo?">
        <CampoFecha value={vence} onChange={setVence} ariaLabel="Para cuándo" />
      </Grupo>

      {campos.length > 1 && (
        <label className="mt-6 flex flex-col gap-[7px]">
          <span className="text-[14px] font-semibold text-texto">¿En qué campo?</span>
          <select
            className={SEL}
            value={campo?.id ?? ''}
            onChange={(e) => {
              setCampoId(e.target.value || null)
              setPotreroId(null)
            }}
          >
            {!campo && <option value="">Elegí el campo</option>}
            {campos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
      )}

      {campo && potreros.length > 0 && (
        <label className="mt-6 flex flex-col gap-[7px]">
          <span className="text-[14px] font-semibold text-texto">¿En qué potrero? · opcional</span>
          <select className={SEL} value={potreroId ?? ''} onChange={(e) => setPotreroId(e.target.value || null)}>
            <option value="">En todo {campo.nombre}</option>
            {potreros.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="mt-6 flex flex-col gap-[7px]">
        <span className="text-[14px] font-semibold text-texto">¿Quién la hace?</span>
        <select className={SEL} value={responsableId ?? ''} onChange={(e) => setResponsableId(e.target.value || null)}>
          {!responsableId && <option value="">Elegí a alguien</option>}
          {gente.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id === yo ? `${p.nombre} (vos)` : p.rol === 'dueno' ? p.nombre : `${p.nombre} (${nombreRol(p.rol).toLowerCase()})`}
            </option>
          ))}
        </select>
      </label>

      {error && (
        <div className="mt-6">
          <Aviso tipo="problema" titulo="No se pudo anotar">
            {error}
          </Aviso>
        </div>
      )}
    </PanelLateral>
  )
}
