import { PantallaAviso } from '@/app/pantalla-aviso'
import { useAuth } from '@/features/auth/auth-context'
import { ListaCambiarCuenta } from '@/features/empresa/elegir-cuenta'
import { useCuentas, useEmpresa } from '@/features/empresa/use-empresa'
import { useNombreDelDueno, useSinSubir } from './api'
import { textoSinSubirPausada } from './reglas'

/**
 * La cuenta está pausada, para un invitado (COB-03, TRO-96). No puede pagar: se le dice
 * quién, y si está en otras cuentas, cambia. El dueño va a su Plan (require-cuenta-activa).
 */
export function CuentaPausada() {
  const { signOut } = useAuth()
  const { data: membresia } = useEmpresa()
  const { data: cuentas } = useCuentas()
  const sinSubir = textoSinSubirPausada(useSinSubir())
  const duenio = useNombreDelDueno()
  const empresa = membresia?.empresa?.nombre ?? 'tu campo'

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
