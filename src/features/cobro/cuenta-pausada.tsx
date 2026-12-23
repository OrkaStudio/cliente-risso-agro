import { PantallaAviso } from '@/app/pantalla-aviso'
import { useAuth } from '@/features/auth/auth-context'
import { ListaCambiarCuenta } from '@/features/empresa/elegir-cuenta'
import { esDueno } from '@/features/empresa/secciones'
import { useCuentas, useEmpresa } from '@/features/empresa/use-empresa'
import { useIsMobile } from '@/lib/use-is-mobile'
import { useNombreDelDueno, useSinSubir } from './api'
import { textoSinSubirPausada } from './reglas'
import { Pausa } from './plan/pausa'

/**
 * La cuenta está pausada (COB-03, TRO-96; Lau, 14/12: «se bloquea con el call
 * to action para que abone o sino puede pedir los datos»). Tapa toda la app
 * salvo Configuración. Los datos quedan guardados: se dice.
 *
 * El dueño paga desde ahí mismo o pide su copia (plan/pausa.tsx).
 * Un invitado no puede pagar: se le dice quién, y si está en otras cuentas, cambia.
 */
export function CuentaPausada() {
  const movil = useIsMobile()
  const { signOut } = useAuth()
  const { data: membresia } = useEmpresa()
  const { data: cuentas } = useCuentas()
  const sinSubir = textoSinSubirPausada(useSinSubir())
  const duenio = useNombreDelDueno()
  const empresa = membresia?.empresa?.nombre ?? 'tu campo'

  // El dueño paga ahí mismo, sin pasar por Configuración (TASK-083).
  if (esDueno(membresia)) return <Pausa empresa={empresa} sinSubir={sinSubir} compu={!movil} />

  const varias = (cuentas?.cuentas.length ?? 0) > 1
  return (
    <PantallaAviso
      pantallaEntera
      titulo={`La cuenta de ${empresa} está pausada`}
      texto={`Lo que está cargado queda guardado. Para seguir, ${duenio ?? 'el dueño'} tiene que renovar el plan de Troppero.`}
      etiqueta={{ texto: 'Cuenta pausada', tono: 'trigo' }}
      animo="piensa"
      subrayar="pausada"
      accion="Salir"
      icono="Atrás"
      onAccion={() => void signOut()}
      detalle={
        varias || sinSubir ? (
          <div className="flex flex-col gap-3 text-left">
            {sinSubir && <Nota>{sinSubir}</Nota>}
            {varias && (
              <div className="overflow-hidden rounded-[18px] border border-borde bg-superficie">
                <ListaCambiarCuenta />
              </div>
            )}
          </div>
        ) : undefined
      }
    />
  )
}

function Nota({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[14px] bg-estado-atencion-suave px-4 py-3 text-left text-[14.5px] leading-snug text-texto">{children}</p>
}
