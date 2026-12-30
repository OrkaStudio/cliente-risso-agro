/**
 * El plan necesita algo del productor: no pasó el pago, venció el año o canceló (Lau, 30/12). Una sola tarjeta que
 * cambia de color, dibujo y título según lo que pasó, y siempre cuenta lo mismo: qué pasó, hoy y qué sigue.
 */
import { cn } from '@/lib/utils'
import { DibujoEstado } from './dibujo-estado'
import { ConYSinLugar } from './en-juego'
import { Estaciones } from './estaciones'
import { SeCierra } from './lo-que-tenes'
import { diasHasta, fecha, type MiPlan, type Momento, type Periodo } from './momento'
import { Aurora, Casillas, PANEL } from './piezas'
import { SuCampo } from './su-campo'
import { useCuentaAtras } from './use-cuenta-atras'

export type Caso = Extract<Momento, 'no_salio' | 'vencido' | 'dejo_de_pagar'>

export function QuePaso({ plan, caso, rechazada, hasta, periodo, compu }: { plan: MiPlan; caso: Caso; /** Mercado Pago dijo que la tarjeta no pasó; si no, sólo sabemos que no se cobró. */ rechazada: boolean; /** Cuándo se pausa. */ hasta: string; periodo: Periodo; compu: boolean }) {
  const falta = useCuentaAtras(hasta)
  // La última semana, el reloj; antes no hay apuro.
  const corre = falta && diasHasta(hasta) < 7 ? falta : null
  const cancelo = caso === 'dejo_de_pagar'
  const numero = plan.fundador_numero
  const fundador = numero !== null || plan.tipo_precio === 'fundador'
  const paso = plan.pagado_hasta ?? plan.prueba_hasta
  const titulo = cancelo ? 'Cancelaste tu plan' : caso === 'vencido' ? 'Tu año venció' : rechazada ? 'Rechazaron tu tarjeta' : 'Tu pago no salió'
  const bajada = cancelo ? 'Reactivalo y seguís igual que antes' : caso === 'vencido' ? 'Renovalo y seguís usando todo' : rechazada ? 'Mercado Pago no pudo cobrar tu plan' : 'No pudimos cobrar tu plan'
  return (
    <section aria-label="Qué pasó con tu plan" className={cn('relative isolate flex flex-col overflow-hidden rounded-[24px] px-4 pt-5 pb-5 text-center text-[#2a140a] md:px-[26px] md:pt-6 md:pb-6', cancelo ? 'bg-[#e6dccd]' : 'bg-[#f3cfc2]', compu && 'h-full justify-between')}>
      <Aurora tono={cancelo ? 'apagado' : 'problema'} />
      <DibujoEstado
        {...(cancelo ? { que: 'cancelado', numero, periodo: plan.plan === 'anual' ? 'anual' : 'mensual' } : caso === 'vencido' && paso ? { que: 'vencio', dia: paso } : { que: 'rechazada' })}
        className={corre ? 'text-[9px] md:text-[10px]' : 'text-[9.5px] md:text-[11.5px]'}
      />
      <h2 className="titulo-display mt-2.5 text-[30px] !leading-[1.04] text-balance max-[375px]:text-[26px] md:text-[34px]">{titulo}</h2>
      <p className="mt-1.5 text-[16px] leading-snug font-medium text-balance">{bajada}</p>
      <div className={cn(PANEL, 'mt-4 rounded-[20px] px-2 py-4')}>
        <Estaciones
          etiqueta="Qué pasó y qué sigue"
          pasos={[
            cancelo ? { tipo: 'corte', titulo: 'Cancelado', texto: 'No se te cobra más' } : { tipo: 'mal', titulo: paso ? fecha.corto(paso) : 'El cobro', texto: caso === 'vencido' ? 'Venció' : 'No pasó' },
            { tipo: 'hoy', titulo: 'Hoy', texto: 'Seguís usando todo' },
            { tipo: 'pausa', titulo: fecha.corto(hasta), texto: 'Se pausa tu cuenta' },
          ]}
        />
      </div>
      {corre && (
        <div className="mt-3 rounded-[20px] bg-[#2a140a] px-4 pt-3 pb-3.5 text-[#fff3e6]">
          <p className="text-[16px] leading-tight font-bold">Te queda para {cancelo ? 'reactivarlo' : 'pagar'}</p>
          <Casillas falta={corre} className="mt-2.5" />
        </div>
      )}
      {fundador ? (
        <>
          <ConYSinLugar plan={plan} periodo={periodo} className="mt-3" />
          {numero !== null && <p className="mt-3 text-[15.5px] leading-snug font-semibold text-balance">Si se pausa, tu lugar {numero} queda libre</p>}
        </>
      ) : (
        // Lo que deja de ver, con su campo: cinco íconos con candado no le decían nada suyo (Lau, 30/12).
        <div className={cn('mt-3 flex flex-col', compu && 'flex-1')}>
          <SuCampo llena={compu} dice={corre ? 'renglon' : 'cuanto'} foto={corre ? 'min-h-[112px] md:min-h-[96px]' : 'min-h-[150px]'} siNo={<SeCierra />} />
          <p className="mt-3 text-[15.5px] leading-snug font-semibold text-balance">Si se pausa, no lo ves más y tu asistente de WhatsApp deja de contestar</p>
        </div>
      )}
    </section>
  )
}
