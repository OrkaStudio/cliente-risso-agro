import { useEffect, useState } from 'react'
import { cuentaAtras } from './momento'

/** Lo que falta, segundo a segundo. Null si falta más de una semana o ya pasó. */
export function useCuentaAtras(hasta: string) {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return cuentaAtras(hasta, ahora)
}
