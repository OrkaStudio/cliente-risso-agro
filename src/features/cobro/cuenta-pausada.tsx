import { useNavigate } from 'react-router-dom'
import { PantallaAviso } from '@/app/pantalla-aviso'
import { useAuth } from '@/features/auth/auth-context'
import { ListaCambiarCuenta } from '@/features/empresa/elegir-cuenta'
import { esDueno } from '@/features/empresa/secciones'
import { useCuentas, useEmpresa } from '@/features/empresa/use-empresa'
import { nombreDe } from '@/features/guia/nombre-usuario'
import { linkWhatsapp } from '@/features/guia/whatsapp'
import { useIsMobile } from '@/lib/use-is-mobile'
import { useNombreDelDueno, useSinSubir, useSuscripcion } from './api'
import { textoSinSubirPausada } from './reglas'

/**
 * La cuenta está pausada (COB-03, TRO-96; Lau, 14/12: «se bloquea con el call
 * to action para que abone o sino puede pedir los datos»). Tapa toda la app
 * salvo Configuración. Los datos quedan guardados: se dice.
 *
 * El dueño va al Plan a suscribirse (el pago en sí es COB-05) o pide su copia.
 * Un invitado no puede pagar: se le dice quién, y si está en otras cuentas, cambia.
 */
export function CuentaPausada() {
  const navigate = useNavigate()
  const movil = useIsMobile()
  const { user, signOut } = useAuth()
  const { data: membresia } = useEmpresa()
  const { data: cuentas } = useCuentas()
  const { data: suscripcion } = useSuscripcion()
  const sinSubir = textoSinSubirPausada(useSinSubir())
  const duenio = useNombreDelDueno()
  const empresa = membresia?.empresa?.nombre ?? 'tu campo'
  const plan = movil ? '/campo/configuracion' : '/configuracion?tab=plan'

  if (esDueno(membresia)) {
    // Nunca pagó: terminó la prueba. Si ya había pagado, se cortó el pago.
    const terminoLaPrueba = !suscripcion?.pagado_hasta
    const copia = linkWhatsapp({ nombre: nombreDe(user?.user_metadata), empresa, seccion: 'la cuenta pausada', consulta: 'Quiero la copia de mis datos.' })
    return (
      <PantallaAviso
        pantallaEntera
        titulo={terminoLaPrueba ? 'Terminó tu prueba gratis' : `La cuenta de ${empresa} está pausada`}
        texto={`Lo que cargaste en ${empresa} está guardado. Para seguir cargando, suscribite al plan.`}
        etiqueta={{ texto: 'Cuenta pausada', tono: 'trigo' }}
        animo="piensa"
        subrayar={terminoLaPrueba ? 'gratis' : 'pausada'}
        accion="Ver el plan y suscribirme"
        icono="Comprobante"
        onAccion={() => navigate(plan)}
        whatsapp={copia ? { texto: 'Pedir la copia de mis datos', href: copia } : undefined}
        secundaria={{ texto: 'Salir', onClick: () => void signOut() }}
        detalle={sinSubir ? <Nota>{sinSubir}</Nota> : undefined}
      />
    )
  }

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
