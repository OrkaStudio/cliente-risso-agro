// Las cuentas de antes entraban sólo con código. La contraseña es obligatoria (Lau, 28/12): al
// abrir la app o cambiar de pantalla, quien no la eligió va a crearla y después sigue donde estaba.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-context'
import { accesoDeNiveles } from '@/features/empresa/secciones'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { tengoContrasena } from './envio'
import { debePedirContrasena } from './reglas'

export function ContrasenaObligatoria() {
  const { user } = useAuth()
  const { data: m, isPending } = useEmpresa()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [yaTiene, setYaTiene] = useState(false)
  const pedir =
    !yaTiene && !isPending && debePedirContrasena({ celular: user?.phone, metadata: user?.user_metadata, soloWhatsapp: !!m && accesoDeNiveles(m.niveles ?? null) === 'whatsapp' })

  useEffect(() => {
    if (!pedir) return
    let sigue = true
    // Se le pregunta al servidor: sin señal no contesta y la app sigue abierta (en el potrero no
    // podría guardarla), y si ya la creó en otro equipo no se le pide de nuevo.
    void tengoContrasena().then((tiene) => {
      if (!sigue) return
      if (tiene) setYaTiene(true)
      else if (tiene === false) navigate('/login/contrasena', { replace: true, state: { motivo: 'crear', volver: pathname + search } })
    })
    return () => {
      sigue = false
    }
  }, [pedir, pathname, search, navigate])

  return null
}
