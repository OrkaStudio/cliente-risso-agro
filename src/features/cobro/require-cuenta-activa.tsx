import { Link, Outlet, useLocation } from 'react-router-dom'
import { esDueno } from '@/features/empresa/secciones'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { useEstadoCuenta, useSuscripcion } from './api'
import { CuentaPausada } from './cuenta-pausada'
import { abiertoPausada, AVISO_DESDE_DIAS, diasQueQuedan, textoDiasQueQuedan } from './reglas'

/**
 * Con la cuenta pausada (COB-01: terminó la prueba sin suscribirse, o no se
 * pagó), toda la app lleva a `CuentaPausada`, salvo Configuración, donde se
 * paga. No es lo único que frena: la base no deja cargar (COB-02).
 *
 * Sin saber el estado (cargando, sin red, error) no se bloquea.
 */
export function RequireCuentaActiva() {
  const { data: estado } = useEstadoCuenta()
  const { pathname } = useLocation()
  if (estado === 'pausada' && !abiertoPausada(pathname)) return <CuentaPausada />
  return <Outlet />
}

/**
 * La franja de los últimos días de prueba, arriba del contenido de la Oficina
 * (COB-03). Sólo la ve el dueño, que es quien puede pagar. En el celular no va:
 * ahí avisan el Plan y el WhatsApp (COB-09).
 */
export function AvisoFinDePrueba() {
  const { data: membresia } = useEmpresa()
  const { data: estado } = useEstadoCuenta()
  const { data: suscripcion } = useSuscripcion()
  if (!esDueno(membresia) || estado !== 'prueba' || suscripcion?.mp_estado === 'authorized') return null
  const dias = diasQueQuedan(suscripcion?.prueba_hasta)
  if (dias === null || dias > AVISO_DESDE_DIAS) return null
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-estado-atencion-suave px-5 py-3.5">
      <p className="text-[15.5px] text-texto">
        <b>{textoDiasQueQuedan(dias)}.</b> Suscribite para seguir cargando sin cortes.
      </p>
      <Link to="/configuracion?tab=plan" className="inline-flex h-10 items-center rounded-full bg-principal px-4 text-[14.5px] font-bold text-principal-texto hover:brightness-105">
        Ver el plan
      </Link>
    </div>
  )
}
