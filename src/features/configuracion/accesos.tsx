// Quién ve qué (Lau, 19–20/11; 15/12). La lista dice de un vistazo qué mira y qué te manda
// cada uno; tocar a alguien abre su ficha con la tabla «Ve en la app · Manda por WhatsApp»
// (personas-paneles). El dueño no se toca. Igual en la compu y en el celular.
import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { Icono } from '@/components/tropero/icono'
import { SECCIONES_CON_PERMISO, nombreRol, type Nivel } from '@/features/empresa/secciones'
import { cn } from '@/lib/utils'
import type { Persona } from './api'
import { desdeCorto, desdeNumero } from './fecha-alta'

/** Los niveles como columnas: el nombre corto, su ícono y qué pasa (lo que hacen la base y el bot). */
const COLS: { id: Nivel; titulo: string; explica: string }[] = [
  // Los invitados cargan sólo por WhatsApp y en la app miran (Lau, 15/12).
  { id: 'no', titulo: 'No ve', explica: 'No le aparece en la app. Si le pregunta al bot, le dice que te lo pida a vos.' },
  { id: 've', titulo: 'Mira', explica: 'Lo ve en la app y le pregunta al bot. No te manda nada.' },
  { id: 'solo_manda', titulo: 'Manda', explica: 'Te lo manda por WhatsApp y te llega a «Lo nuevo» con su nombre. No ve cómo está.' },
  { id: 'carga', titulo: 'Mira y manda', explica: 'Lo ve en la app y te lo manda por WhatsApp, con su nombre.' },
]
const COLOR: Record<Nivel, string> = {
  no: 'bg-neutro-100 text-texto-suave',
  ve: 'bg-superficie-hundida text-texto',
  carga: 'bg-pasto-100 text-pasto-800',
  solo_manda: 'bg-[#dcf8c6] text-[#1fae55]',
}
const titulo = (n: Nivel) => COLS.find((c) => c.id === n)!.titulo

/** El ícono de cada nivel en su círculo de color: el ojo tachado, el ojo, el lápiz y WhatsApp. */
export function IconoNivel({ n, chico = false }: { n: Nivel; chico?: boolean }) {
  return (
    <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full', chico ? 'size-7' : 'size-9', COLOR[n])}>
      {n === 'solo_manda' || n === 'carga' ? <LogoWhatsapp className={chico ? 'size-4' : 'size-[18px]'} /> : <Icono nombre={n === 'no' ? 'Ocultar' : 'Ver'} tamano={16} />}
    </span>
  )
}

/** Lo que ve cada uno en la lista: un ícono por sección, con el del nivel cuando ve algo. */
function Resumen({ p }: { p: Persona }) {
  if (p.niveles === null) return <span className="text-[12.5px] text-texto-suave">Ve y carga todo</span>
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {SECCIONES_CON_PERMISO.map((s) => {
        const n = p.niveles?.[s.id] ?? 'no'
        return (
          <span
            key={s.id}
            aria-label={`${s.texto}: ${titulo(n)}`}
            className={cn('inline-flex items-center gap-1 rounded-full py-0.5 pr-2 pl-1 text-[12px] font-bold', n === 'no' ? 'text-texto-suave/45 line-through' : COLOR[n])}
          >
            <Icono nombre={s.icono} tamano={16} />
            {n !== 'no' && titulo(n)}
          </span>
        )
      })}
    </span>
  )
}

function Avatar({ p, grande = false }: { p: Persona; grande?: boolean }) {
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-full font-heading font-extrabold', grande ? 'size-11 text-[17px]' : 'size-9 text-[14px] sm:size-10 sm:text-[15px]', p.rol === 'dueno' ? 'bg-principal text-principal-texto' : 'bg-acento text-acento-texto')}>
      {p.nombre.charAt(0).toUpperCase()}
    </span>
  )
}


/** Cómo entra: por la app (el celular) o sólo por WhatsApp, con su ícono. */
function ComoEntra({ p }: { p: Persona }) {
  const wa = p.acceso === 'whatsapp'
  return (
    <span className="inline-flex items-center gap-1.5">
      {wa ? <LogoWhatsapp className="size-3.5 text-[#1fae55]" /> : <Icono nombre="Celular" tamano={16} className="text-texto-suave" />}
      {wa ? 'Por WhatsApp' : 'En la app'}
    </span>
  )
}

/** El nivel en una celda de la tabla: su ícono en color y el nombre; «No ve», apagado. */
function Nivel({ n }: { n: Nivel }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-[14px] font-bold', n === 'no' ? 'text-texto-suave/60' : 'text-texto')}>
      <IconoNivel n={n} chico />
      {titulo(n)}
    </span>
  )
}

/** Quién es: avatar, nombre, rol, cómo entra y desde cuándo (y en el celular, lo que ve). */
function Quien({ p }: { p: Persona }) {
  const desde = desdeCorto(p.desde)
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3 sm:gap-3.5">
      <Avatar p={p} grande />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="truncate text-[15px] font-bold text-texto sm:text-[16.5px]">{p.nombre}</span>
          {p.soyYo && <span className="text-[13.5px] text-texto-suave">(vos)</span>}
          <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-bold', p.rol === 'dueno' ? 'bg-principal-suave text-principal' : 'bg-superficie-hundida text-texto')}>{nombreRol(p.rol)}</span>
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-texto-suave">
          <ComoEntra p={p} />
          {desde && <span>· {desde}</span>}
        </span>
        <span className="mt-1.5 block sm:hidden">
          <Resumen p={p} />
        </span>
      </span>
    </span>
  )
}

/** El dueño (o vos): no se edita; ve y anota todo. */
function FilaFija({ p }: { p: Persona }) {
  return (
    <div className={cn('px-5 py-4', COLUMNAS)}>
      <Quien p={p} />
      {SECCIONES_CON_PERMISO.map((s) => (
        <span key={s.id}>
          {p.niveles === null ? (
            <span className="inline-flex items-center gap-2 px-2 text-[14px] font-bold text-texto">
              <span className="grid size-7 place-items-center rounded-full bg-principal-suave text-principal">
                <Icono nombre="Editar" tamano={16} />
              </span>
              Todo
            </span>
          ) : (
            <span className="px-2">
              <Nivel n={p.niveles[s.id] ?? 'no'} />
            </span>
          )}
        </span>
      ))}
      <span />
    </div>
  )
}

/** El dueño en el celular: el mismo molde que los demás, con «Todo» en cada sección (no se toca). */
function FilaCeluFija({ p }: { p: Persona }) {
  return (
    <div className="px-3.5 py-3">
      <div className="flex items-center gap-3">
        <Avatar p={p} grande />
        <div className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="truncate text-[15px] font-bold text-texto">{p.nombre}</span>
            {p.soyYo && <span className="text-[13.5px] text-texto-suave">(vos)</span>}
            <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-bold', p.rol === 'dueno' ? 'bg-principal-suave text-principal' : 'bg-superficie-hundida text-texto')}>{nombreRol(p.rol)}</span>
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] whitespace-nowrap text-texto-suave">
            <ComoEntra p={p} />
            {desdeNumero(p.desde) && <span>· desde el {desdeNumero(p.desde)}</span>}
          </span>
        </div>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        {SECCIONES_CON_PERMISO.map((s) => {
          const n = p.niveles === null ? null : (p.niveles?.[s.id] ?? 'no')
          return (
            <span key={s.id} aria-label={`${s.texto}: ${n === null ? 'todo' : titulo(n)}`} className={cn('inline-flex h-10 items-center justify-center gap-1 rounded-full px-2 text-[13px] font-bold', n === null ? 'bg-principal-suave text-principal' : n === 'no' ? 'bg-superficie-hundida text-texto-suave/70' : COLOR[n])}>
              <Icono nombre={s.icono} tamano={16} />
              {n === null ? 'Todo' : titulo(n)}
            </span>
          )
        })}
      </div>
    </div>
  )
}

const COLUMNAS = 'sm:grid sm:grid-cols-[minmax(0,1fr)_repeat(3,140px)_36px] sm:items-center sm:gap-x-4'

/**
 * La lista de quién ve qué (Lau, 25/11: «demasiado pobre»). En la compu es una tabla:
 * cada persona con cómo entra y desde cuándo, y una columna por sección con su
 * nivel, alineadas para comparar de un vistazo. En el celular, cada uno con sus
 * íconos. Tocar a alguien abre su ficha.
 */
export function ListaAccesos({ personas, onEditar }: { personas: Persona[]; onEditar: (p: Persona) => void }) {
  // El dueño primero, después vos, después el resto por nombre.
  const orden = [...personas].sort((a, b) => Number(b.rol === 'dueno') - Number(a.rol === 'dueno') || Number(b.soyYo) - Number(a.soyYo) || a.nombre.localeCompare(b.nombre, 'es'))
  return (
    <section aria-label="Quién ve qué" className="overflow-hidden rounded-[18px] bg-superficie shadow-[inset_0_0_0_1px_var(--borde)] sm:rounded-[24px]">
      {/* Los nombres de las columnas, con el ícono de cada sección. */}
      <div aria-hidden className={cn('hidden border-b border-borde bg-superficie-hundida/50 px-5 py-3 text-[13px] font-bold text-texto-suave', COLUMNAS)}>
        <span>Persona</span>
        {SECCIONES_CON_PERMISO.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1.5">
            <Icono nombre={s.icono} tamano={16} />
            {s.texto}
          </span>
        ))}
        <span />
      </div>
      <ul className="divide-y divide-borde/70">
        {orden.map((x) => {
          const tocable = !x.soyYo && x.rol !== 'dueno'
          return (
            <li key={x.userId}>
              {/* Tocar a alguien abre su ficha con la tabla (Lau, 15/12); el dueño no se toca. */}
              {tocable ? (
                <button type="button" onClick={() => onEditar(x)} aria-label={`Cambiar lo que puede hacer ${x.nombre}`} className="block w-full text-left transition-colors duration-300 hover:bg-superficie-hundida/30">
                  <div className="hidden sm:block"><FilaFija p={x} /></div>
                  <div className="sm:hidden"><FilaCeluFija p={x} /></div>
                </button>
              ) : (
                <>
                  <div className="hidden sm:block"><FilaFija p={x} /></div>
                  <div className="sm:hidden"><FilaCeluFija p={x} /></div>
                </>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
