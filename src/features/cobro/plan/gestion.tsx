/**
 * Lo que el que ya paga puede hacer con su plan: cambiar la tarjeta, ver sus pagos, ver el
 * comprobante y cancelar. Todo en la misma página, sin ventanas y plegado (Lau, 28/12): los
 * botones quedan juntos a la vista y cada cosa se abre en su lugar al tocarla.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import mercadoPago from '@/assets/tropero/mercado-pago.svg'
import { BotonPrincipal } from '@/components/tropero/boton'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import { Motivo, useAccion } from '@/components/tropero/use-accion'
import { cn } from '@/lib/utils'
import { cancelarSuscripcion, linkDelComprobante, suscribirme, usePagos } from '../api'
import { estadoDelPago, finDeLaGracia, pesos } from '../reglas'
import { BotonAccion } from './hojas'
import { diasHasta, dolares, fecha, type MiPlan } from './momento'
import { ConYSinLugar } from './en-juego'
import { SeCierra } from './lo-que-tenes'
import { BotonBlanco, CAJA, FilaPlan, SUAVE } from './piezas'
import { mostrar } from './mostrar'
import { conQuePaga, type ConQuePaga } from './tarjeta'
import { useEscribinos } from './use-escribinos'
import { recordarAntesDePagar } from './volver-de-pagar'

const montoDelMes = (p: MiPlan) => { const m = p.proximo_monto ?? p.mensual; return m !== null ? pesos(m) : `USD ${dolares(p.mensual_usd)}` }

/** Al abrirse algo de abajo de la página, se corre hasta que se vea entero. */
function useMostrar<T extends HTMLElement>(abierto: string | boolean | null) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (abierto && ref.current) mostrar(ref.current, window.innerWidth < 768 ? 150 : 90)
  }, [abierto])
  return ref
}

type Abrible = 'tarjeta' | 'pagos' | 'cancelar'
type EnRevision = { comprobante: string | null; monto: number; usd?: number | null; enviada_at: string | null }

/** Lo que puede hacer, en filas: una al lado de la otra en la compu. La que toca se abre abajo, en el mismo bloque. */
export function Gestion({ plan, conTarjeta = false, conCancelar = false, enRevision, onCancelado, adentro = false, children }: { /** Las últimas filas de la tarjeta del plan, en el celular. */ adentro?: boolean; plan: MiPlan; conTarjeta?: boolean; conCancelar?: boolean; /** La transferencia que todavía no confirmamos. */ enRevision?: EnRevision | null; onCancelado: () => void; /** Otras filas, que no se abren. */ children?: React.ReactNode }) {
  const [abierta, setAbierta] = useState<Abrible | null>(null)
  const { data: pagos, error } = usePagos(true)
  const id = useId()
  const caja = useMostrar<HTMLDivElement>(abierta)
  const contenido = {
    tarjeta: () => <CambiarTarjeta plan={plan} />,
    pagos: () => <Pagos enRevision={enRevision} />,
    cancelar: () => <Cancelar plan={plan} onCancelado={onCancelado} />,
  }
  const fila = (q: Abrible, icono: NombreIcono, titulo: string, detalle: string) => (
    <div>
      <FilaPlan icono={icono} detalle={detalle} abierta={abierta === q} controla={id} onClick={() => setAbierta(abierta === q ? null : q)}>{titulo}</FilaPlan>
      {abierta === q && <div className="border-t border-borde/70 min-[1180px]:hidden">{contenido[q]()}</div>}
    </div>
  )
  // Todavía no pagó nada: no hay fila que mostrar.
  const conPagos = !!pagos?.length || !!enRevision || !!error
  if (!conTarjeta && !conPagos && !conCancelar && !children) return null
  return (
    <div ref={caja} className={cn(!adentro && [CAJA, 'overflow-hidden'])}>
      <div className="divide-y divide-borde/70 min-[1180px]:grid min-[1180px]:auto-cols-fr min-[1180px]:grid-flow-col min-[1180px]:divide-x min-[1180px]:divide-y-0">
        {conTarjeta && fila('tarjeta', 'Editar', 'Cambiar la tarjeta', detalleDeTarjeta(conQuePaga(plan)))}
        {conPagos && fila('pagos', 'Comprobante', 'Pagos y comprobantes', 'Lo que ya pagaste.')}
        {conCancelar && fila('cancelar', 'Cerrar', 'Cancelar el plan', 'Cuando quieras, sin costo.')}
        {children}
      </div>
      {/* Con las filas una al lado de la otra, lo que se abre va de punta a punta. */}
      {abierta && <div id={id} className="border-t border-borde/70 max-[1179px]:hidden">{contenido[abierta]()}</div>}
    </div>
  )
}

const detalleDeTarjeta = (p: ConQuePaga | null) => (p ? `${p.nombre}${p.final ? `, termina en ${p.final}` : ''}` : 'Con Mercado Pago.')

/** Con cuál paga hoy, cuándo se debita y, si quiere, poner otra. */
function CambiarTarjeta({ plan }: { plan: MiPlan }) {
  const cuando = plan.pagado_hasta ?? plan.prueba_hasta
  const hoy = !cuando || diasHasta(cuando) === 0
  const ir = useAccion(
    async () => {
      const r = await suscribirme(true)
      if ('error' in r) throw new Motivo(r.error)
      recordarAntesDePagar(plan, !hoy)
      window.location.assign(r.url)
    },
    { sinListo: true },
  )
  const paga = conQuePaga(plan)
  const dia = cuando && fecha.diaMes(cuando)
  const monto = <b className="whitespace-nowrap text-texto">{montoDelMes(plan)}</b>
  return (
    <div className="flex flex-col gap-5 px-4 py-5 md:px-6 min-[1180px]:flex-row min-[1180px]:items-center min-[1180px]:gap-8">
      <div className="flex min-w-0 flex-1 items-center gap-5 max-md:flex-col max-md:items-start max-md:gap-4">
        <LaTarjeta paga={paga} />
        <div className="min-w-0">
          <b className="titulo-display block text-[20px] !leading-tight text-balance text-texto md:text-[22px]">{!paga ? 'Poné otra tarjeta' : paga.sale === 'saldo' ? 'Pagás con tu saldo de Mercado Pago' : `Pagás con tu ${paga.nombre}`}</b>
          <p className="mt-1.5 text-[15.5px] leading-snug text-pretty text-texto-suave">
            {hoy ? (
              <>Cuando pongas la nueva se cobran {monto}, y desde ahí se usa ésa.</>
            ) : paga ? (
              <>
                El {dia} {paga.sale === 'tarjeta' ? 'se cobran' : 'se debitan'} {monto} {paga.sale === 'saldo' ? 'de ahí' : 'de esta tarjeta'}, así que ese día {paga.sale === 'tarjeta' ? 'tiene que tener límite' : paga.sale === 'cuenta' ? 'tenés que tener la plata en la cuenta' : 'tenés que tener la plata'}. Si preferís usar otra, cambiala ahora: hoy no se te cobra nada.
              </>
            ) : (
              <>Hoy no se te cobra nada. El {dia} se cobran {monto} con la tarjeta nueva.</>
            )}
          </p>
        </div>
      </div>
      <div className="min-[1180px]:w-[270px] min-[1180px]:shrink-0"><BotonPrincipal icono="Siguiente" accion={ir}>{paga?.sale === 'saldo' ? 'Poner una tarjeta' : 'Poner otra tarjeta'}</BotonPrincipal></div>
    </div>
  )
}

/** La que usa hoy, para reconocerla. */
function LaTarjeta({ paga }: { paga: ConQuePaga | null }) {
  return (
    <div aria-hidden className="relative flex h-[104px] w-[166px] shrink-0 flex-col justify-between overflow-hidden rounded-[14px] bg-[radial-gradient(130%_150%_at_10%_0%,#6b4530_0%,#452517_48%,#2a140a_100%)] p-3 text-left text-[#fff3e6] shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_12px_22px_-12px_rgb(42_20_10/.7)]">
      <span className="flex items-center justify-between">
        <span className="h-[18px] w-[25px] rounded-[5px] bg-[linear-gradient(135deg,#f0d59a,#c99a4b)]" />
        <span className="rounded-full bg-white px-2 py-[3px]"><img src={mercadoPago} alt="" className="h-[13px]" /></span>
      </span>
      <span>
        {paga?.sale !== 'saldo' && <span className="block text-[15px] leading-none font-semibold tracking-[.08em] tabular-nums">•••• {paga?.final ?? '••••'}</span>}
        <span className="mt-1.5 block text-[13px] leading-none font-medium">{paga ? (paga.sale === 'saldo' ? 'Saldo en cuenta' : paga.nombre) : 'Tu tarjeta'}</span>
      </span>
    </div>
  )
}

/** Lo que ya pagó: un renglón por pago, como en un resumen. */
function Pagos({ enRevision }: { enRevision?: EnRevision | null }) {
  const { data: pagos, error, refetch } = usePagos(true)
  const escribinos = useEscribinos('Mandé un comprobante equivocado y quiero cambiarlo.')
  const [todos, setTodos] = useState(false)
  if (error)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:px-6">
        <p role="alert" className="text-[15px] text-texto">No pudimos traer tus pagos.</p>
        <BotonBlanco className="h-11 w-auto px-5" onClick={() => void refetch()}>Probar de nuevo</BotonBlanco>
      </div>
    )
  const ve = todos ? pagos : pagos?.slice(0, A_LA_VISTA)
  return (
    <>
      <p className="border-b border-borde/70 bg-superficie-hundida/40 px-4 py-3 text-[15px] leading-snug text-balance text-texto-suave md:px-6"><b className="text-texto">Tu plan vale lo mismo en dólares.</b> En pesos cambia con el tipo de cambio de cada día.</p>
      <ul aria-label="Tus pagos" className="divide-y divide-borde/70">
        {enRevision && <Renglon iso={enRevision.enviada_at ?? new Date().toISOString()} que="Pago anual" medio="transferencia" estado="En revisión" tono="espera" monto={enRevision.monto} usd={enRevision.usd} comprobante={enRevision.comprobante} escribinos={escribinos} />}
        {ve?.map((p) => {
          const e = estadoDelPago(p.estado)
          return (
            <Renglon
              key={p.id}
              iso={p.fecha ?? p.created_at}
              que={p.plan === 'anual' ? 'Pago anual' : 'Pago mensual'}
              medio={p.origen === 'transferencia' ? 'transferencia' : 'mp'}
              estado={p.estado === 'rejected' ? 'Rechazado' : e.texto}
              tono={e.tono}
              monto={p.monto}
              usd={p.usd}
              comprobante={p.orden_pago?.comprobante}
            />
          )
        })}
      </ul>
      {!todos && (pagos?.length ?? 0) > A_LA_VISTA && <div className="border-t border-borde/70 p-3 text-center"><BotonBlanco className="h-11 w-auto px-6" onClick={() => setTodos(true)}>Ver todos los pagos</BotonBlanco></div>}
    </>
  )
}
/** Los del último tiempo; el resto, si los pide. */
const A_LA_VISTA = 3

function Renglon({ iso, que, medio, estado, tono, monto, usd, comprobante, escribinos }: { /** Cuántos dólares fue: con eso se entiende por qué cambia de un mes al otro (Lau, 30/12). */ usd?: number | null; iso: string; que: string; medio: 'mp' | 'transferencia'; estado: string; tono: keyof typeof PASTILLA; monto: number | null; comprobante?: string | null; escribinos?: (() => void) | null }) {
  const [abierto, setAbierto] = useState(false)
  const renglon = useMostrar<HTMLLIElement>(abierto)
  const boton = (clase: string) => comprobante && <BotonBlanco aria-expanded={abierto} className={cn('h-10 w-auto px-4 text-[14.5px]', clase)} onClick={() => setAbierto(!abierto)}>{abierto ? 'Ocultar' : 'Ver el comprobante'}</BotonBlanco>
  return (
    <li ref={renglon} className="px-4 py-3.5 md:px-6 md:py-4">
      <div className="flex items-center gap-4 md:gap-6">
        <p className="w-[60px] shrink-0 text-center text-[13px] leading-tight text-texto-suave">
          <b className="titulo-display block text-[25px] !leading-none text-texto">{fecha.dia(iso)}</b>
          <span className="mt-1 block whitespace-nowrap">{fecha.mes(iso)} {fecha.larga(iso).slice(-4)}</span>
        </p>
        <div className="min-w-0 flex-1">
          <b className="block text-[16px] leading-tight text-texto">{que}</b>
          {medio === 'mp' ? <img src={mercadoPago} alt="Mercado Pago" className="mt-1.5 block h-[20px]" /> : <span className="mt-0.5 block text-[14.5px] text-texto-suave">Transferencia</span>}
        </div>
        {boton('max-md:hidden')}
        <p className="flex shrink-0 flex-col items-end gap-1 md:flex-row-reverse md:items-center md:gap-6">
          <span className="text-right md:min-w-[176px]">
            <b className={cn('titulo-display block text-[21px] !leading-tight whitespace-nowrap md:text-[23px]', tono === 'problema' ? 'text-texto-suave' : 'text-texto')}>{pesos(monto)}</b>
            {!!usd && monto !== null && <span className="block text-[13.500px] leading-tight whitespace-nowrap text-texto-suave tabular-nums md:text-[14.500px]">USD {dolares(usd)} a {pesos(monto / usd)}</span>}
          </span>
          <span className={cn('rounded-full px-2.5 py-0.5 text-[13px] font-bold md:px-3 md:py-1 md:text-[14px]', PASTILLA[tono])}>{estado}</span>
        </p>
      </div>
      {comprobante && <div className="mt-3 pl-[76px] md:hidden">{boton('')}</div>}
      {abierto && comprobante && <Comprobante ruta={comprobante} escribinos={escribinos ?? null} />}
    </li>
  )
}
const PASTILLA = { bien: 'bg-estado-bien-suave text-estado-bien-texto', problema: 'bg-[#f8d9d2] text-[#7d2519]', neutro: 'bg-superficie-hundida text-texto-suave', espera: 'bg-[#f9e9bf] text-[#5c3d0d]' }

const Guardado = ({ className }: { className?: string }) => (
  <div className={cn('flex items-center gap-4 py-2', className)}>
    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#f8e2ca] text-[#8f3d14]"><Icono nombre="Comprobante" /></span>
    <b className="text-[16px] text-texto">Tu comprobante está guardado</b>
  </div>
)

/** El archivo que mandó, tal cual, abajo de su pago. */
function Comprobante({ ruta, escribinos }: { ruta: string; escribinos: (() => void) | null }) {
  // El link dura un minuto: se pide de nuevo cada vez que se abre.
  const { data: link, isLoading, refetch } = useQuery({ queryKey: ['link-comprobante', ruta], queryFn: () => linkDelComprobante(ruta), staleTime: 0, gcTime: 0, refetchOnWindowFocus: false })
  const esPdf = /\.pdf$/i.test(ruta)
  // Una foto que el navegador no sabe mostrar (HEIC) se abre aparte.
  const [sinVista, setSinVista] = useState(false)
  const abrir = async () => {
    // La ventana se abre con el toque: si espera a la base, el navegador la bloquea.
    const ventana = window.open('', '_blank')
    const nuevo = await linkDelComprobante(ruta).catch(() => null)
    if (nuevo && ventana) ventana.location.href = nuevo
    else ventana?.close()
  }
  return (
    <div className="mt-4 flex flex-col items-center gap-4 rounded-[18px] bg-superficie-hundida/60 p-4 md:p-6">
      {isLoading ? (
        <p className={cn(SUAVE, 'py-8 text-center')}>Buscando el comprobante…</p>
      ) : !link ? (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <p role="alert" className="text-[15.5px] text-texto">No pudimos traer el comprobante.</p>
          <BotonBlanco className="w-auto px-6" onClick={() => void refetch()}>Probar de nuevo</BotonBlanco>
        </div>
      ) : esPdf ? (
        <>
          {/* El celular no muestra un PDF adentro de la página: ahí se abre aparte. */}
          <iframe src={`${link}#toolbar=0&view=FitH`} title="El comprobante que mandaste" className="h-[min(62dvh,560px)] w-full max-w-[620px] rounded-[14px] bg-white shadow-[0_0_0_1px_var(--borde),0_12px_28px_-16px_rgb(58_26_13/.4)] max-md:hidden" />
          <Guardado className="md:hidden" />
        </>
      ) : sinVista ? (
        <Guardado />
      ) : (
        <img src={link} alt="El comprobante que mandaste" onError={() => setSinVista(true)} className="mx-auto max-h-[min(56dvh,460px)] max-w-full rounded-[14px] shadow-[0_0_0_1px_var(--borde),0_12px_28px_-16px_rgb(58_26_13/.4)]" />
      )}
      <div className="flex w-full flex-col justify-center gap-2.5 sm:w-auto sm:flex-row [&>*]:sm:w-auto [&>*]:sm:px-6">
        {link && <BotonBlanco onClick={() => void abrir()}>Abrir el archivo</BotonBlanco>}
        {escribinos && <BotonBlanco whatsapp onClick={escribinos}>Mandé otro por error</BotonBlanco>}
      </div>
    </div>
  )
}

/**
 * Cancelar, sin vueltas (Lau, 29/12: lo anterior era engorroso): hasta cuándo sigue, qué pasa con lo suyo y el botón.
 * El que se arrepiente cierra la fila. Con un pago que no salió la base pausa en el momento (no hay días pagos por
 * delante): se dice «hoy», no la fecha de la gracia.
 */
function Cancelar({ plan, onCancelado }: { plan: MiPlan; onCancelado: () => void }) {
  const qc = useQueryClient()
  const escribinos = useEscribinos('Estoy por cancelar el plan porque algo no me anda.')
  const fin = plan.pagado_hasta ?? plan.prueba_hasta
  const [ahora] = useState(() => new Date())
  // Ya pasó: el cobro está en camino y, si corta ahora, no le queda nada pago.
  const hasta = plan.estado === 'pago_pendiente' || !fin || new Date(fin) <= ahora ? null : fin
  // Los mismos días que cuenta la base (tipo_de_precio): desde el final de lo pago, haya cancelado cuando haya cancelado.
  const guarda = finDeLaGracia(fin)?.toISOString()
  const suyo = plan.fundador_numero !== null
  const cancelar = useAccion(
    async () => {
      const r = await cancelarSuscripcion()
      if ('error' in r) throw new Motivo(r.error)
      // Que la pantalla a la que vuelve ya sepa que canceló.
      await Promise.all(['mi-plan', 'estado-cuenta'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    },
    { sinListo: true, alTerminar: onCancelado },
  )
  return (
    <div className="grid gap-x-10 gap-y-5 px-4 py-5 md:px-6 min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] min-[1180px]:items-center">
      <div>
        <h3 className="titulo-display text-[23px] !leading-[1.12] text-balance text-texto md:text-[26px]">{hasta ? `Si cancelás, usás Troppero hasta el ${fecha.diaMes(hasta)}` : 'Si cancelás, tu cuenta se pausa hoy'}</h3>
        <p className="mt-2 text-[16px] leading-snug text-texto-suave">No se te cobra más. Después no vas a poder ver ni cargar nada, pero queda todo guardado.</p>
      </div>
      <div className="flex flex-col gap-3">
        {/* El que no es fundador no pierde un precio: se le cierra todo. Su campo ya está arriba, en «Tu plan incluye». */}
        {!suyo && (
          <div className="rounded-[18px] bg-[#fbeadb] px-3 pt-3.5 pb-4 text-center text-[#2a140a]">
            <p className="mb-3 text-[15.5px] font-bold">{hasta ? `El ${fecha.diaMes(hasta)} se cierra todo` : 'Hoy se cierra todo'}</p>
            <SeCierra />
          </div>
        )}
        {suyo && (
          <>
            <ConYSinLugar plan={plan} periodo="mes" className="bg-[#fbeadb]" />
            {guarda && new Date(guarda) > ahora && <p className="text-center text-[14.5px] leading-snug text-balance text-texto-suave">Podés volver con tu precio hasta el {fecha.diaMes(guarda)}, si queda lugar.</p>}
          </>
        )}
        <div className="flex gap-2.5 max-[374px]:flex-col">
          <BotonAccion accion={cancelar}>Cancelar el plan</BotonAccion>
          {escribinos && <BotonBlanco whatsapp onClick={escribinos}>Escribinos</BotonBlanco>}
        </div>
      </div>
    </div>
  )
}
