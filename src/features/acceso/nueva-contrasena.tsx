import { useState } from 'react'
import { Icono } from '@/components/tropero/icono'
import { cn } from '@/lib/utils'
import { CampoContrasena } from './campo-contrasena'
import { faltaEnContrasena, requisitosContrasena, vaIgual } from './reglas'

type Marca = 'falta' | 'cumple' | 'mal'

/**
 * Elegir una contraseña: los dos campos y qué le falta, mientras la escribe (Lau, 28/12). Cada condición se tilda sola
 * cuando se cumple; en rojo cuando terminó de escribir,
 * o apenas llega a las 8 sin mayúscula: ahí ya es lo único que le falta.
 * La usan todas las pantallas donde se elige una (contrasena-page, elegir-page).
 */
export function NuevaContrasena({
  etiqueta,
  celular,
  valor,
  onCambio,
  repetida,
  onRepetida,
  intento,
  autoFocus,
}: {
  etiqueta: string
  celular?: string | null
  valor: string
  onCambio: (v: string) => void
  repetida: string
  onRepetida: (v: string) => void
  /** Ya tocó el botón: se marca todo lo que falta. */
  intento: boolean
  autoFocus?: boolean
}) {
  const [termino, setTermino] = useState(false)
  const [terminoRepetida, setTerminoRepetida] = useState(false)

  const requisitos = requisitosContrasena(valor)
  const cumpleTodos = requisitos.every((r) => r.cumple)
  const largoBien = requisitos[0]!.cumple
  const marcar = intento || (termino && valor !== '') || (largoBien && !cumpleTodos)
  // Las que no se ven en la lista: muy fácil, su propio número, demasiado larga.
  const otra = cumpleTodos ? faltaEnContrasena(valor, celular) : null
  const condiciones = (
    <>
      {requisitos.map((r) => (
        <Condicion key={r.id} marca={r.cumple ? 'cumple' : marcar ? 'mal' : 'falta'}>
          {marcar && !r.cumple ? r.falta : r.texto}
        </Condicion>
      ))}
      {otra && marcar && <Condicion marca="mal">{otra}</Condicion>}
    </>
  )

  const iguales = repetida !== '' && repetida === valor
  const distintas = repetida !== valor && (repetida === '' ? intento && cumpleTodos : intento || terminoRepetida || !vaIgual(valor, repetida))
  const comparacion = iguales ? (
    <Condicion marca="cumple">Las dos son iguales</Condicion>
  ) : distintas ? (
    <Condicion marca="mal">{repetida === '' ? 'Escribila otra vez' : 'No es igual a la de arriba'}</Condicion>
  ) : undefined

  return (
    <>
      <CampoContrasena
        etiqueta={etiqueta}
        autoComplete="new-password"
        valor={valor}
        onCambio={(v) => {
          setTermino(false)
          onCambio(v)
        }}
        onSalir={() => setTermino(true)}
        ayuda={condiciones}
        error={marcar && (!cumpleTodos || otra) ? condiciones : undefined}
        autoFocus={autoFocus}
      />
      <CampoContrasena
        etiqueta="Repetila"
        autoComplete="new-password"
        valor={repetida}
        onCambio={(v) => {
          setTerminoRepetida(false)
          onRepetida(v)
        }}
        onSalir={() => setTerminoRepetida(true)}
        ayuda={comparacion}
        error={distintas ? comparacion : undefined}
      />
    </>
  )
}

function Condicion({ marca, children }: { marca: Marca; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'flex items-center gap-2 py-[2px] text-[14px] leading-snug',
        marca === 'cumple' ? 'text-estado-bien-texto' : marca === 'mal' ? 'font-semibold text-estado-problema-texto' : 'text-texto-suave',
      )}
    >
      <span aria-hidden className="flex size-[18px] shrink-0 items-center justify-center">
        {marca === 'falta' ? <span className="size-3 rounded-full border-[1.5px] border-current opacity-60" /> : <Icono nombre={marca === 'cumple' ? 'Guardar' : 'Cerrar'} tamano={16} />}
      </span>
      {children}
    </span>
  )
}
