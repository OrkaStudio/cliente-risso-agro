/**
 * Qué incluye su plan, en el celular, con lo suyo (Lau, 29/12: «agregale diseño y valor para el usuario»):
 * su campo visto de arriba y cuánto lleva cargado en cada parte. Tocar abre esa parte. Lo que está en
 * cero dice para qué sirve, no un cero.
 */
import { Link } from 'react-router-dom'
import { LogoWhatsapp } from '@/components/tropero/aviso-partes'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import { WHATSAPP_TROPERO } from '@/features/acceso/reglas'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { useMapa } from '@/features/mapa/api'
import { cn } from '@/lib/utils'
import { EjemploDeArriba } from './ejemplo-de-arriba'
import { elMasDibujado, seVe, useAnotado } from './lo-suyo'
import { CAJA } from './piezas'
import { CampoGrande, DeArriba } from './tu-campo'

const RECUADRO = 'relative isolate flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-[18px] p-3.5 text-left transition-transform active:scale-[0.97]'
/** Todavía no cargó nada ahí. */
const VACIO = {
  campos: ['Dibujá tu campo', 'Lo vas a ver así, con tus potreros'],
  hacienda: ['Cargá tus animales', 'y sabés cuántos hay en cada potrero'],
  plata: ['Anotá un gasto o una venta', 'y ves cuánto entra y cuánto sale'],
  agenda: ['Anotá lo que vence', 'y te avisa qué hay que pagar'],
  whatsapp: ['Mandá un audio', 'y Troppero lo anota por vos'],
} as const
const Dato = ({ n, uno, varios, vacio }: { n: number; uno: string; varios: string; /** Qué hacer y para qué le sirve. */ vacio: readonly [string, string] }) =>
  n > 0 ? (
    <span className="block text-[13.5px] leading-tight font-medium">
      <b className="titulo-display block text-[25px] !leading-none max-[340px]:text-[22px]">{n.toLocaleString('es-AR')}</b>
      <span className="mt-1 block">{n === 1 ? uno : varios}</span>
    </span>
  ) : (
    <span className="block text-[14px] leading-[1.3] font-medium">
      <b className="block text-[15.5px] leading-[1.2] font-extrabold">{vacio[0]}</b>
      <span className="mt-1 block">{vacio[1]}</span>
    </span>
  )
const Nombre = ({ icono, children }: { icono: NombreIcono; children: string }) => (
  <span className="flex items-center gap-2 text-[14.5px] leading-none font-bold">
    <Icono nombre={icono} tamano={24} className="size-[19px] shrink-0" />
    {children}
  </span>
)

type Anotado = ReturnType<typeof useAnotado>['data']
/** Todavía no cargó nada en ninguna parte. */
const sinNada = (potreros: { cabezas: number }[], a: Anotado) => !!a && potreros.every((p) => !p.cabezas) && !a.plata && !a.agenda && !a.whatsapp

export function IncluyeCelu() {
  const { data: membresia } = useEmpresa()
  const empresa = membresia?.empresa_id
  const { data: campos } = useMapa(empresa)
  const { data: anotado } = useAnotado(empresa)
  const potreros = campos?.flatMap((c) => c.potreros) ?? []
  const campo = elMasDibujado(campos)
  const dibujado = !!campo && seVe(campo)
  const recuadro = cn(RECUADRO, !!campos && sinNada(potreros, anotado) && 'justify-start gap-2.5')
  return (
    <section aria-label="Tu plan incluye" className="p-3.5">
      <h3 className="titulo-display px-1 pt-1 text-[20px] !leading-tight text-texto">Tu plan incluye</h3>
      <div className="mt-3 grid grid-cols-2 gap-2 [grid-auto-rows:minmax(98px,auto)]">
        <Link to="/campo/campos" className={cn(RECUADRO, 'row-span-2', 'bg-[#3d4a2c] text-white', dibujado && 'pb-5')}>
          {campos && !dibujado && <EjemploDeArriba compu={false} />}
          {dibujado && <DeArriba campo={campo} chico />}
          <span aria-hidden className="absolute inset-0 -z-[5] bg-[linear-gradient(180deg,rgb(20_14_8/.5),transparent_30%,transparent_52%,rgb(20_14_8/.82))]" />
          {dibujado && <span className="absolute right-2 bottom-1 text-[9.5px] leading-none text-white/75">Powered by Esri</span>}
          <Nombre icono="Campos">Campos</Nombre>
          <Dato n={potreros.length} uno="potrero en el mapa" varios="potreros en el mapa" vacio={VACIO.campos} />
        </Link>
        <Link to="/campo/hacienda" className={cn(recuadro, 'bg-[#f9e0cd] text-[#5a2410]')}>
          <Nombre icono="Hacienda">Hacienda</Nombre>
          <Dato n={potreros.reduce((s, p) => s + p.cabezas, 0)} uno="cabeza" varios="cabezas" vacio={VACIO.hacienda} />
        </Link>
        <Link to="/campo/plata" className={cn(recuadro, 'bg-[#f6e3b4] text-[#4d3208]')}>
          <Nombre icono="Plata">Plata</Nombre>
          <Dato n={anotado?.plata ?? 0} uno="gasto o venta" varios="gastos y ventas" vacio={VACIO.plata} />
        </Link>
        <Link to="/campo/agenda" className={cn(recuadro, 'bg-superficie-hundida text-texto')}>
          <Nombre icono="Agenda">Agenda</Nombre>
          <Dato n={anotado?.agenda ?? 0} uno="por pagar o cobrar" varios="por pagar o cobrar" vacio={VACIO.agenda} />
        </Link>
        <a href={`https://wa.me/${WHATSAPP_TROPERO}`} target="_blank" rel="noopener" className={cn(recuadro, 'bg-[#dcf1df] text-[#0f4d28]')}>
          <span className="flex items-center gap-2 text-[14.5px] leading-none font-bold"><LogoWhatsapp className="size-[19px] shrink-0 text-[#1fae55]" />WhatsApp</span>
          <Dato n={anotado?.whatsapp ?? 0} uno="anotado por mensaje" varios="anotados por mensaje" vacio={VACIO.whatsapp} />
        </a>
      </div>
    </section>
  )
}

/** Lo mismo en la compu: su campo en grande, con para qué usa cada potrero, y abajo lo demás. */
export function IncluyeCompu({ className }: { className?: string }) {
  const { data: membresia } = useEmpresa()
  const empresa = membresia?.empresa_id
  const { data: campos } = useMapa(empresa)
  const { data: anotado } = useAnotado(empresa)
  const potreros = campos?.flatMap((c) => c.potreros) ?? []
  // Hay más para leer: de a dos por fila entra cómodo.
  const nada = !!campos && sinNada(potreros, anotado)
  const recuadro = cn(RECUADRO, nada ? 'justify-start gap-2.5 px-4 py-3.5' : 'min-h-[108px] justify-start gap-3.5', 'hover:brightness-[.97] active:scale-[0.985]')
  return (
    <section aria-label="Tu plan incluye" className={cn(CAJA, '@container flex flex-col rounded-[24px] p-4', className)}>
      <h3 className="titulo-display px-1.5 pt-1 text-[24px] !leading-tight text-texto">Tu plan incluye</h3>
      <Link to="/campos" aria-label="Campos: tus potreros en el mapa" className="mt-3 flex min-h-[290px] flex-1 overflow-hidden rounded-[18px]">
        <CampoGrande compu className="flex-1" />
      </Link>
      <div className={cn('mt-2.5 grid grid-cols-2 gap-2.5', !nada && '@min-[560px]:grid-cols-4')}>
        <Link to="/hacienda" className={cn(recuadro, 'bg-[#f9e0cd] text-[#5a2410]')}>
          <Nombre icono="Hacienda">Hacienda</Nombre>
          <Dato n={potreros.reduce((s, p) => s + p.cabezas, 0)} uno="cabeza" varios="cabezas" vacio={VACIO.hacienda} />
        </Link>
        <Link to="/analitica" className={cn(recuadro, 'bg-[#f6e3b4] text-[#4d3208]')}>
          <Nombre icono="Plata">Plata</Nombre>
          <Dato n={anotado?.plata ?? 0} uno="gasto o venta" varios="gastos y ventas" vacio={VACIO.plata} />
        </Link>
        <Link to="/agenda" className={cn(recuadro, 'bg-superficie-hundida text-texto')}>
          <Nombre icono="Agenda">Agenda</Nombre>
          <Dato n={anotado?.agenda ?? 0} uno="por pagar o cobrar" varios="por pagar o cobrar" vacio={VACIO.agenda} />
        </Link>
        <a href={`https://wa.me/${WHATSAPP_TROPERO}`} target="_blank" rel="noopener" className={cn(recuadro, 'bg-[#dcf1df] text-[#0f4d28]')}>
          <span className="flex items-center gap-2 text-[14.5px] leading-none font-bold"><LogoWhatsapp className="size-[19px] shrink-0 text-[#1fae55]" />WhatsApp</span>
          <Dato n={anotado?.whatsapp ?? 0} uno="anotado por mensaje" varios="anotados por mensaje" vacio={VACIO.whatsapp} />
        </a>
      </div>
    </section>
  )
}
