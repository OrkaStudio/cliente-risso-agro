// La persona de la sesión, según Supabase Auth (COB-05, COB-08). Las funciones del cobro no
// confían en el cuerpo del pedido para saber quién pide: le preguntan a Auth con el token.

export async function quienPide(req: Request): Promise<{ id: string; email: string | null } | null> {
  const auth = req.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: { authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' },
  })
  if (!r.ok) return null
  const u = await r.json() as { id?: string; email?: string | null }
  return u.id ? { id: u.id, email: u.email ?? null } : null
}

/** Cancela una suscripción en Mercado Pago. true si quedó cancelada (o ya lo estaba). */
export async function cancelarEnMp(api: string, token: string, preapproval: string): Promise<boolean> {
  const r = await fetch(`${api}/preapproval/${encodeURIComponent(preapproval)}`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'cancelled' }),
  })
  if (r.ok) return true
  // No salió: puede que ya estuviera cancelada. Se mira el estado real.
  const g = await fetch(`${api}/preapproval/${encodeURIComponent(preapproval)}`, { headers: { authorization: `Bearer ${token}` } })
  const p = await g.json().catch(() => null) as { status?: string } | null
  return g.ok && p?.status === 'cancelled'
}
