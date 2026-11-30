/** El trazo rojo de la landing debajo de las últimas palabras del título. */
export function ConTrazo({ texto, claro = false }: { texto: string; claro?: boolean }) {
  const limpio = texto.replace(/[.]$/, '')
  const punto = limpio !== texto ? '.' : ''
  const palabras = limpio.split(' ')
  const n = palabras.length >= 3 ? 2 : 1
  const antes = palabras.slice(0, -n).join(' ')
  const marcado = palabras.slice(-n).join(' ')
  return (
    <>
      {antes && `${antes} `}
      <span className="relative whitespace-nowrap">
        {/* El punto adentro, pegado: si queda afuera, los lectores de pantalla leen «Pruebas .». */}
        {marcado}
        {punto}
        <svg viewBox="0 0 200 14" preserveAspectRatio="none" className="absolute -bottom-[0.16em] -left-[2%] h-[0.2em] w-[104%] overflow-visible" aria-hidden>
          <path d="M3 9.5C40 4 92 3.2 130 5.2c24 1.3 44 3.1 67 1.6" fill="none" stroke={claro ? '#f2b36b' : '#c8401a'} strokeWidth="5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </span>
    </>
  )
}
