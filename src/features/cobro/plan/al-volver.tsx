/**
 * La cuenta en pausa: que quiera volver (Lau, 30/12: «para que reactiven»). Se le muestra su campo de verdad y no
 * una lista de íconos sueltos. Sale en Configuración → Plan. Sin números de la hacienda ni de la plata: en pausa la
 * base no los deja leer; los campos y los potreros, sí. Los primeros cinco días manda el precio de fundador.
 */
import { cn } from '@/lib/utils'
import { ConYSinLugar } from './en-juego'
import { SeCierra } from './lo-que-tenes'
import { fundadorHasta, type MiPlan, type Periodo } from './momento'
import { Aurora, UltimaChance } from './piezas'
import { SuCampo } from './su-campo'

export function AlVolver({ plan, periodo, compu }: { plan: MiPlan; periodo: Periodo; compu: boolean }) {
  // Los cinco días son de verdad: después la base le da el precio normal.
  const hasta = fundadorHasta(plan)
  return (
    <section aria-label="Tu plan" className={cn('relative isolate flex flex-col overflow-hidden rounded-[20px] bg-[#f3d9c2] px-[18px] pt-[18px] pb-4 text-center text-[#2a140a] md:rounded-[24px] md:px-[26px] md:pt-6 md:pb-5', compu && 'h-full')}>
      <Aurora />
      <h2 className="titulo-display text-[31px] !leading-[1.04] text-balance max-[375px]:text-[27px] md:text-[36px]">{hasta ? 'Última chance' : 'Tu campo te está esperando'}</h2>
      <p className="mt-1.5 text-[16px] leading-snug font-medium text-balance text-[#4a2411]">
        {hasta ? <>Reactivá y pagás <b className="font-extrabold text-[#2a140a]">siempre 25% menos</b></> : 'Está todo guardado, como lo dejaste'}
      </p>
      {hasta && (
        <>
          <UltimaChance hasta={hasta} className="mt-3.5" />
          <ConYSinLugar plan={plan} periodo={periodo} etiquetas={['Si volvés ahora', 'Después']} className="mt-2.5" />
        </>
      )}
      <SuCampo enPausa llena={compu} dice={hasta ? 'nombre' : 'cuanto'} foto={hasta ? 'min-h-[172px]' : 'min-h-[190px]'} className={hasta ? 'mt-2.5' : 'mt-4'} />
      <p className="mt-4 text-[15.5px] font-bold md:text-[16px]">Reactivás y se abre todo</p>
      <SeCierra className="mt-2.5" />
    </section>
  )
}
