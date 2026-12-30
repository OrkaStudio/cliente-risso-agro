import { forwardRef, useId, useState } from 'react'
import { Icono } from '@/components/tropero/icono'
import { cn } from '@/lib/utils'

// La contraseña, con el mismo dibujo que CampoTexto y un ojo para verla: en el campo, con
// los dedos gruesos o al sol, poder leer lo que se escribió ahorra la mitad de los errores.

export const CampoContrasena = forwardRef<
  HTMLInputElement,
  {
    etiqueta: React.ReactNode
    valor: string
    onCambio: (v: string) => void
    /** Salió del campo: terminó de escribir. */
    onSalir?: () => void
    /** current-password al entrar; new-password al elegirla. */
    autoComplete: 'current-password' | 'new-password'
    ayuda?: React.ReactNode
    error?: React.ReactNode
    autoFocus?: boolean
    id?: string
    deshabilitado?: boolean
  }
>(function CampoContrasena({ etiqueta, valor, onCambio, onSalir, autoComplete, ayuda, error, autoFocus, id, deshabilitado }, ref) {
  const auto = useId()
  const campoId = id ?? auto
  const ayudaId = `${campoId}-ayuda`
  const [visible, setVisible] = useState(false)
  const mensaje = error ?? ayuda
  return (
    <div className="flex flex-col gap-[7px]">
      <label htmlFor={campoId} className="text-[14px] font-semibold text-texto">
        {etiqueta}
      </label>
      <div
        className={cn(
          'flex items-center rounded-2xl border-[1.5px] bg-superficie pl-[18px] transition-colors focus-within:border-principal',
          error ? 'border-estado-problema' : 'border-borde',
          deshabilitado && 'opacity-60',
        )}
      >
        <input
          ref={ref}
          id={campoId}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={valor}
          onChange={(e) => onCambio(e.target.value)}
          onBlur={onSalir}
          disabled={deshabilitado}
          autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={mensaje ? ayudaId : undefined}
          className="min-w-0 flex-1 bg-transparent py-4 text-[16px] text-texto outline-none placeholder:text-texto-suave/70"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
          aria-pressed={visible}
          aria-controls={campoId}
          className="flex size-12 shrink-0 items-center justify-center rounded-r-2xl text-texto-suave transition-colors hover:text-principal"
        >
          <Icono nombre={visible ? 'Ocultar' : 'Ver'} tamano={24} />
        </button>
      </div>
      {mensaje && (
        <p id={ayudaId} aria-live="polite" className={cn('text-[12.5px]', error ? 'text-estado-problema-texto' : 'text-texto-suave')}>
          {mensaje}
        </p>
      )}
    </div>
  )
})
