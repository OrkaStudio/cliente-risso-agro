// La semana del 7 al 13/12/2026 de la cuenta de pruebas (Orka Pruebas), leída de la base el 17/12 con las mismas
// consultas que `datosSemana`. Sirve a las pruebas del resumen y para dibujar el PDF en local. El nombre de quien cargó
// va cambiado; el resto es lo que estaba anotado. La lluvia es la de Open-Meteo para La Porteña.
import type { SemanaCampo } from '../semanal.ts'

const h = (campo: string, categoria: string, cabezas: number, antes: number) => ({ campo, categoria, cabezas, antes })
const e = (tipo: 'alta' | 'baja' | 'movimiento', motivo: string | null, categoria: string, campo: string, fecha: string, n: number, destino: string | null = null) =>
  ({ tipo, motivo, categoria, campo, destino, fecha: `2026-12-${fecha}`, n })
const g = (monto: number, descripcion: string, categoria: string, fecha: string) =>
  ({ tipo: 'gasto' as const, monto, descripcion, contraparte: null, categoria, fecha: `2026-12-${fecha}` })
const p = (id: string, tipo: 'gasto' | 'ingreso', monto: number, descripcion: string, contraparte: string | null, fecha: string, vence = fecha) =>
  ({ id, tipo, monto, descripcion, contraparte, categoria: null, fecha, vence })

export const semanaOrkaPruebas = (): SemanaCampo => ({
  empresa: 'Orka Pruebas',
  periodo: { desde: '2026-12-07', hasta: '2026-12-13', corte: '2026-12-14', vencimientosHasta: '2026-12-20' },
  campos: ['Don Gilberto', 'La Cubana', 'La Porteña', 'Los Pampas', 'Prueba', 'Prueba2', 'Toimil'],
  hacienda: [
    h('La Porteña', 'cordero', 3, 3), h('La Porteña', 'novillo', 12, 12), h('La Porteña', 'oveja', 6, 6), h('La Porteña', 'ternera', 17, 15),
    h('La Porteña', 'ternero', 15, 14), h('La Porteña', 'toro', 3, 3), h('La Porteña', 'vaca', 74, 96), h('La Porteña', 'vaquillona', 20, 20),
    h('Los Pampas', 'novillo', 1, 1), h('Los Pampas', 'oveja', 1, 1), h('Los Pampas', 'ternera', 3, 1), h('Los Pampas', 'ternero', 2, 0),
    h('Los Pampas', 'toro', 1, 1), h('Los Pampas', 'vaca', 8, 8), h('Los Pampas', 'vaquillona', 4, 2), h('Prueba', 'vaquillona', 2, 0),
    h('Prueba2', 'ternero', 3, 0), h('Prueba2', 'vaquillona', 8, 0), h('Toimil', 'cordero', 1, 1), h('Toimil', 'novillo', 4, 2),
    h('Toimil', 'oveja', 1, 1), h('Toimil', 'ternera', 2, 2), h('Toimil', 'ternero', 7, 4), h('Toimil', 'toro', 1, 2),
    h('Toimil', 'vaca', 16, 16), h('Toimil', 'vaquillona', 4, 4),
  ],
  eventos: [
    e('alta', null, 'novillo', 'Toimil', '11', 2), e('alta', null, 'ternera', 'La Porteña', '07', 2), e('alta', null, 'ternera', 'Los Pampas', '10', 2),
    e('alta', null, 'ternera', 'Prueba', '07', 1), e('alta', null, 'ternero', 'La Porteña', '07', 1), e('alta', null, 'ternero', 'Los Pampas', '07', 1),
    e('alta', null, 'ternero', 'Los Pampas', '13', 2), e('alta', null, 'ternero', 'Prueba2', '07', 3), e('alta', null, 'ternero', 'Toimil', '08', 3),
    e('alta', null, 'toro', 'Toimil', '07', 1), e('alta', null, 'vaquillona', 'Don Gilberto', '07', 2), e('alta', null, 'vaquillona', 'Los Pampas', '07', 1),
    e('alta', null, 'vaquillona', 'Los Pampas', '09', 2), e('alta', null, 'vaquillona', 'Prueba', '12', 2), e('alta', null, 'vaquillona', 'Prueba2', '07', 8),
    e('alta', null, 'vaquillona', 'Toimil', '07', 1),
    e('baja', 'correccion', 'ternero', 'Los Pampas', '07', 1), e('baja', 'correccion', 'vaquillona', 'Toimil', '07', 1),
    e('baja', 'muerte', 'toro', 'Toimil', '07', 2), e('baja', 'venta', 'vaca', 'La Porteña', '07', 7), e('baja', 'venta', 'vaca', 'La Porteña', '09', 14),
    e('baja', 'venta', 'vaquillona', 'Don Gilberto', '07', 2), e('baja', 'venta', 'vaquillona', 'Los Pampas', '07', 1),
    e('baja', null, 'ternera', 'Prueba', '07', 1), e('baja', null, 'vaca', 'La Porteña', '07', 1),
    e('movimiento', null, 'ternero', 'La Porteña', '07', 1, 'La Porteña'), e('movimiento', null, 'vaquillona', 'Prueba2', '07', 2, 'Don Gilberto'),
    e('movimiento', null, 'vaquillona', 'Toimil', '07', 1, 'Los Pampas'),
  ],
  cobrosVenta: [{ fecha: '2026-12-07', campo: 'La Porteña' }],
  plata: [
    { tipo: 'ingreso', monto: 9_800_000, descripcion: 'Venta de 7 vacas del 9B: 1.400.000 c/u', contraparte: null, categoria: 'Venta de hacienda', fecha: '2026-12-07' },
    g(90_000, 'Arreglo de molino', 'Infraestructura / eléctrico', '10'), g(85_000, 'Vacunas aftosa', 'Medicamentos / veterinario', '11'),
    g(75_000, 'Gasoil para la recorrida', 'Combustible', '09'), g(70_000, 'Rollos de alfalfa', 'Semillas', '13'),
    g(60_000, 'Sal mineral', 'Medicamentos / veterinario', '08'), g(60_000, 'Recorrida y gasoil camioneta', 'Combustible', '12'),
  ],
  plataAntes: { ingresos: 0, gastos: 24_375_000 },
  pendientes: [
    p('1', 'gasto', 180_000, 'Siembra', null, '2026-08-06'),
    p('2', 'gasto', 1_350_000, 'Sanidad de otoño', 'Veterinaria San Jorge', '2026-08-26'),
    p('3', 'gasto', 8_900_000, 'Urea 2.400 kg', 'Agro Insumos SA', '2026-09-10'),
    p('4', 'gasto', 2_400_000, 'Laboreo 40 ha', 'Contratista Quiroga', '2026-09-17'),
    p('5', 'gasto', 3_250_000, 'Camioneta — cuota 3 de 6', 'Agro Servicios del Sur', '2026-09-19'),
    p('6', 'gasto', 1_900_000, 'Gasoil 3.000 l', 'YPF Agro', '2026-09-19'),
    p('7', 'ingreso', 26_500_000, '42 novillos', 'Frigorífico Gorina', '2026-09-22'),
    p('8', 'gasto', 5_400_000, 'Alquiler trimestre', 'Sucesión Gilberto', '2026-09-25'),
    p('9', 'gasto', 7_800_000, 'Semilla de soja', 'Don Mario Semillas', '2026-10-03'),
    p('10', 'gasto', 2_600_000, 'Inmobiliario 3ª cuota', 'Municipalidad de Monte', '2026-10-16'),
    p('11', 'gasto', 3_250_000, 'Camioneta — cuota 4 de 6', 'Agro Servicios del Sur', '2026-10-19'),
    p('12', 'ingreso', 21_400_000, 'Maíz 180 t', 'Cargill', '2026-11-03'),
    p('13', 'gasto', 6_700_000, 'Pulverización 120 ha', 'Contratista Quiroga', '2026-11-18'),
    p('14', 'gasto', 3_250_000, 'Camioneta — cuota 5 de 6', 'Agro Servicios del Sur', '2026-11-18'),
    p('15', 'gasto', 2_000_000, 'Muy sucio el potrero, se hizo con dron.', null, '2026-11-30'),
    p('16', 'gasto', 22_000_000, '110 terneros', 'Remate Feria Monte', '2026-12-06'),
    p('17', 'gasto', 80_000, 'Visita del veterinario, deuda a pagar', null, '2026-12-01', '2026-12-11'),
    p('18', 'gasto', 3_250_000, 'Camioneta — cuota 6 de 6', 'Agro Servicios del Sur', '2026-12-18'),
    p('19', 'gasto', 275_400, 'Factura B 0004-00002217: vacuna antiaftosa 138 dosis ($179.400) y honorarios de aplicación ($96.000)', 'Veterinaria El Ombu', '2026-11-27', '2026-12-27'),
    p('20', 'gasto', 275_400, 'Vacuna antiaftosa 138 dosis y honorarios de aplicación, Factura B 0004-00002217', 'Veterinaria El Ombu', '2026-11-27', '2026-12-27'),
    p('21', 'gasto', 80_000, 'Visita del veterinario a Los Pampas', 'Veterinario', '2026-12-04', '2026-12-31'),
    p('22', 'gasto', 80_000, 'Visita del vete a Los Pampas, deuda pendiente', 'Veterinario', '2026-12-03', '2027-01-02'),
  ],
  tareas: [{ descripcion: 'Fumigar', campo: 'Don Gilberto', vence: '2026-12-12' }],
  cargas: [{ nombre: 'Juan', rol: 'dueno', canal: 'app', n: 74 }, { nombre: 'Juan', rol: 'dueno', canal: 'whatsapp', n: 15 }],
  lluviaManual: [],
  clima: { semana: [0, 0, 21.3, 8.4, 2, 12.2, 6.8], antes: 5, pronostico: [14.7, 0.2, 0, 17.6, 0.6, 0, 8.8] },
})
