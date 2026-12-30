// Qué contraseña sirve. La usan la app (para avisar mientras la elige) y la función confirmar-celular (que es la que
// decide). Al menos 8 y una mayúscula, sin símbolo obligatorio (Lau, 24/12). Además se frenan las que se prueban primero.

/** Tiene que coincidir con Supabase (Auth → Passwords → Minimum length). */
export const MINIMO_CONTRASENA = 8
/** Lo que se le explica debajo del campo, antes de que escriba. */
export const AYUDA_CONTRASENA = `Al menos ${MINIMO_CONTRASENA} letras o números, con una mayúscula.`
/** Supabase guarda hasta 72 bytes. */
const MAXIMO_BYTES = 72

const FACILES = new Set([
  'contrasena', 'password', 'passw0rd', 'troppero', 'tropero', 'qwerty', 'qwertyui', 'qwertyuiop', 'asdfghjk', 'asdfghjkl',
  'abcdefgh', 'argentina', 'bocajuniors', 'riverplate', 'micampo', 'elcampo', 'campo', 'clave', 'miclave', 'hola', 'holahola',
])

const pelada = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

function enFila(s: string): boolean {
  if (s.length < 2) return false
  const pasos = new Set([...s].slice(1).map((c, i) => c.charCodeAt(0) - s.charCodeAt(i)))
  return pasos.size === 1 && [0, 1, -1].includes([...pasos][0]!)
}

/** ¿Es de las que se prueban primero? «12345678», «troppero1», «aaaaaaaa», «campo2026». */
export function contrasenaFacil(contrasena: string): boolean {
  const c = pelada(contrasena)
  if (new Set(c).size <= 2) return true
  if (enFila(c) || c === '1234567890') return true
  return FACILES.has(c) || FACILES.has(c.replace(/[^a-z]+$/, ''))
}

/** Qué le falta a la contraseña que eligió, o null si ya sirve. `celular`: para que no use su propio número. */
export function faltaEnContrasena(contrasena: string, celular?: string | null): string | null {
  if (contrasena.length === 0) return 'Elegí una contraseña.'
  if (contrasena.trim().length === 0) return 'La contraseña no puede ser sólo espacios.'
  if (contrasena.length < MINIMO_CONTRASENA) return `Tiene que tener al menos ${MINIMO_CONTRASENA} letras o números.`
  if (new TextEncoder().encode(contrasena).length > MAXIMO_BYTES) return 'Es demasiado larga. Elegí una más corta.'
  if (!/\p{Lu}/u.test(contrasena)) return 'Le falta una mayúscula.'
  const numeros = contrasena.replace(/\D/g, ''), propio = (celular ?? '').replace(/\D/g, '').slice(-10)
  if (propio.length === 10 && numeros.length >= 6 && (numeros.includes(propio) || propio.endsWith(numeros)))
    return 'No uses tu número de celular: es lo primero que probarían.'
  if (contrasenaFacil(contrasena)) return 'Esa es muy fácil de adivinar. Probá con dos o tres palabras juntas.'
  return null
}
