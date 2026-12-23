import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/lib/env'
import { leerSesionPersistida } from '@/lib/supabase/persisted-session'

describe('leerSesionPersistida', () => {
  const guardado = new Map<string, string>()
  beforeEach(() => {
    guardado.clear()
    vi.stubGlobal('localStorage', {
      get length() {
        return guardado.size
      },
      key: (i: number) => [...guardado.keys()][i] ?? null,
      getItem: (k: string) => guardado.get(k) ?? null,
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const sesion = (id: string) => JSON.stringify({ access_token: 'x', user: { id } })

  it('lee la propia aunque haya otra guardada antes', () => {
    guardado.set('sb-otra-base-auth-token', sesion('vieja'))
    guardado.set(env.supabaseStorageKey, sesion('mia'))
    expect(leerSesionPersistida()?.user.id).toBe('mia')
  })

  it('una sesión de otra base no cuenta como estar adentro', () => {
    guardado.set('sb-otra-base-auth-token', sesion('vieja'))
    expect(leerSesionPersistida()).toBeNull()
  })
})
