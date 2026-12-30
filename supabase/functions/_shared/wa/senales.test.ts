import { describe, expect, it } from 'vitest'
import { categoriaContada, faltantesDelConteo, urgenciaDeNovedad } from './senales'

describe('faltantes: contra lo que había al contar, no contra lo que hay ahora (30/12)', () => {
  it('cargar terneros después de contar las vacas no hace faltar animales', () =>
    expect(faltantesDelConteo({ conteo: 150, conteo_de: 150, cabezas: 308, hace: 0 })).toBeNull())
  it('contó 147 de 150: faltan 3, aunque después entren o salgan otros', () => {
    for (const cabezas of [150, 308, 40]) expect(faltantesDelConteo({ conteo: 147, conteo_de: 150, cabezas, hace: 0 })).toEqual({ faltan: 3, de: 150 })
  })
  it('sin saber cuántos había no se acusa a nadie', () => expect(faltantesDelConteo({ conteo: 150, conteo_de: null, cabezas: 308, hace: 0 })).toBeNull())
  it('potrero vacío, sin permiso de Hacienda, conteo viejo o en cero: nada', () => {
    const c = { conteo: 147, conteo_de: 150, cabezas: 150, hace: 0 }
    expect(faltantesDelConteo({ ...c, cabezas: 0 })).toBeNull()
    expect(faltantesDelConteo({ ...c, cabezas: null })).toBeNull()
    expect(faltantesDelConteo({ ...c, hace: 4 })).toBeNull()
    expect(faltantesDelConteo({ ...c, conteo: 0 })).toBeNull()
    expect(faltantesDelConteo({ ...c, conteo: null })).toBeNull()
  })
})

describe('qué se contó', () => {
  it('manda lo que entendió el modelo', () => expect(categoriaContada('vaca', '150 en el potrero')).toBe('vaca'))
  it('si no lo dijo el modelo, la única categoría del texto', () => {
    expect(categoriaContada(null, '150 vacas en el potrero')).toBe('vaca')
    expect(categoriaContada(null, 'Conté 40 vaquillonas')).toBe('vaquillona')
  })
  it('varias categorías o ninguna: es el total', () => {
    expect(categoriaContada(null, '150 vacas y 154 terneros')).toBeNull()
    expect(categoriaContada(null, '304 animales')).toBeNull()
  })
})

describe('urgencia de una novedad escrita', () => {
  const u = (t: string, o = {}) => urgenciaDeNovedad(t, { agua: null, electrico: null, ...o })
  it('la salud de los animales es para hoy', () => {
    for (const t of ['Vacas abortadas', '14 vacas abortaron', 'Hubo un aborto', 'Ternero enfermo', 'Vaca con bichera', 'Una vaca caída', 'Encontré un ternero muerto'])
      expect(u(t), t).toMatchObject({ urgencia: 2, deAnimales: true })
  })
  it('lo que hay que arreglar es para esta semana, y lo demás es una nota', () => {
    expect(u('El molino hacía ruido')).toMatchObject({ urgencia: 5, deAnimales: false })
    expect(u('150 vacas en el potrero')).toMatchObject({ urgencia: 9 })
    expect(u('Todo bien')).toMatchObject({ urgencia: 9 })
  })
  it('una cosa caída o muerta no es un animal', () => {
    for (const t of ['Alambrado caído', 'La tranquera está caída', 'Árbol caído', 'Hay un poste medio caído', 'El alambrado del fondo caído']) expect(u(t), t).toMatchObject({ urgencia: 5, deAnimales: false })
    expect(u('Pasto muerto')).toMatchObject({ urgencia: 9, deAnimales: false })
    for (const t of ['Alambrado caído y una vaca muerta', 'Vaca caída al lado del molino', 'Hay un ternero muerto en el alambrado', 'Caballo lastimado con el alambre']) expect(u(t), t).toMatchObject({ urgencia: 2, deAnimales: true })
  })
  it('decir que no hubo no es un problema', () => {
    for (const t of ['Sin animales enfermos', 'No hay abortos', 'No vi ninguna vaca caída']) expect(u(t), t).toMatchObject({ urgencia: 9 })
  })
  it('«sin agua» sigue siendo urgente', () => expect(u('Las vacas están sin agua')).toMatchObject({ urgencia: 2 }))
  it('repetir el agua o el eléctrico ya marcados no es otro aviso', () => {
    expect(u('Bebedero sin agua', { agua: 'seca' })).toEqual({ texto: '', urgencia: 9, deAnimales: false })
    expect(u('Bebedero sin agua · Vaca caída', { agua: 'seca' })).toMatchObject({ texto: 'Vaca caída', urgencia: 2 })
  })
})
