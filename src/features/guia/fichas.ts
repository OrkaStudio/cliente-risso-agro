/**
 * Fichas del Asistente — Fase 1: respuestas guionadas, en criollo, SIN IA.
 *
 * Son la base de conocimiento inicial (spec del asistente): cada chip responde
 * con una ficha escrita por nosotros. En Fase 2 estas mismas fichas son la
 * única fuente de hechos del modelo. Regla de redacción: corto, práctico y
 * con el dato físico cuando existe (dónde encontrar la nomenclatura, etc.).
 */

export type CategoriaFicha = 'hacienda' | 'campos' | 'plata' | 'celular'

export type Ficha = {
  id: string
  /** Grupo temático — el panel muestra las preguntas por categoría. */
  categoria: CategoriaFicha
  /** Texto del chip (la "pregunta"). */
  chip: string
  /** Respuesta del asistente (en la compu). */
  respuesta: string
  /** Respuesta en el celular (MOV-02): sólo con lo que existe ahí. El celular está
   *  separado de la compu (Lau, 17/11): Hacienda y Campos se miran, lo que entra y
   *  sale se manda por audio a WhatsApp o se carga en la compu. Sin él, vale `respuesta`. */
  celular?: string
  /** Acción opcional al pie de la respuesta: navegar y/o clickear un ancla. */
  accion?: { label: string; ruta: string; ancla: string | null }
}

export const CATEGORIAS: { id: CategoriaFicha; label: string }[] = [
  { id: 'hacienda', label: 'Hacienda' },
  { id: 'campos', label: 'Campos' },
  { id: 'plata', label: 'Plata' },
  { id: 'celular', label: 'En el campo' },
]

export const FICHAS: Ficha[] = [
  {
    id: 'cargar-animales',
    categoria: 'hacienda',
    chip: '¿Cómo cargo animales?',
    respuesta:
      'En Hacienda, tocá «Entraron». Si son muchos, categoría, cantidad y potrero, y listo. Si es uno con caravana, elegí «Uno solo, con su caravana».',
    celular:
      'En el celular la Hacienda es para mirar. Para anotar los que entraron, mandale un audio a Troppero por WhatsApp: cuántos, de qué categoría y a qué potrero. También se cargan desde la compu, en Hacienda, con «Entraron».',
    accion: { label: 'Cargar animales', ruta: '/hacienda', ancla: 'hacienda-entraron' },
  },
  {
    id: 'ubicar-sin-potrero',
    categoria: 'hacienda',
    chip: 'Cargué animales sin potrero, ¿cómo los ubico?',
    respuesta:
      'Pasa cuando cargás la hacienda antes que los potreros. En Hacienda aparece un aviso con «Ubicar en un potrero»: elegís el campo, el potrero y cuántos de cada categoría van ahí. Los que quedan sin ubicar siguen contando en el stock.',
    celular:
      'Se ubican desde la compu, en Hacienda. Mientras tanto siguen contando en el stock, y en el celular los ves en Hacienda como «Sin potrero».',
    accion: { label: 'Ubicarlos', ruta: '/hacienda', ancla: 'hacienda-ubicar' },
  },
  {
    id: 'mover-tropa',
    categoria: 'hacienda',
    chip: '¿Cómo muevo una tropa?',
    respuesta:
      'Desde el mapa: tocá el potrero de origen, elegí «Mover», y después tocá el potrero de destino — puede ser de otro campo. Elegís cuántos animales van y confirmás. Todo queda en el historial de cada animal.',
    celular:
      'Las tropas se mueven desde la compu: en Campos tocás el potrero de origen, «Mover» y el de destino. En el celular, en Campos, ves qué hay en cada potrero.',
    accion: { label: 'Ir al mapa', ruta: '/campos', ancla: null },
  },
  {
    id: 'senales',
    categoria: 'hacienda',
    chip: '¿Qué son las señales?',
    respuesta:
      'Avisos que se prenden solos con lo que registrás: preñadas, en tratamiento, para vender o para destetar. Tocás una señal y la lista de animales se filtra.',
    celular:
      'Avisos que se prenden solos con lo que registrás: preñadas, vacías, para vender o para destetar. En el celular, en Hacienda, tocás una arriba de la lista y se filtran esos animales.',
    accion: { label: 'Ver las señales', ruta: '/hacienda', ancla: null },
  },
  {
    id: 'traer-campo',
    categoria: 'campos',
    chip: '¿Cómo traigo el contorno de mi campo?',
    respuesta:
      'En Buenos Aires se trae del catastro con la nomenclatura: partido, circunscripción y parcela. La encontrás en la boleta del Inmobiliario Rural de ARBA o en la escritura. El contorno aparece solo. En otras provincias se marca sobre el satélite: clic en cada esquina y cerrás en la primera. Después dibujás los potreros adentro.',
    celular:
      'El contorno se trae desde la compu, en Campos. En Buenos Aires sale del catastro con la nomenclatura: partido, circunscripción y parcela, que está en la boleta del Inmobiliario Rural de ARBA o en la escritura. En otras provincias se marca sobre el satélite.',
    accion: { label: 'Ir a mi campo', ruta: '/campos', ancla: 'campos-catastro' },
  },
  {
    id: 'dibujar-potreros',
    categoria: 'campos',
    chip: '¿Cómo dibujo los potreros?',
    respuesta:
      'En Campos, vista satelital: los potreros que cargaste están en la lista; elegís uno y marcás sus esquinas sobre el satélite con los botones de la izquierda. Los de la derecha son para acercarte y ubicarte. Se dibujan una sola vez.',
    celular:
      'Los potreros se dibujan desde la compu, en Campos: elegís uno de la lista y marcás sus esquinas sobre el satélite. En el celular el mapa es para mirar.',
    accion: { label: 'Ir al mapa', ruta: '/campos', ancla: null },
  },
  {
    id: 'ver-potrero',
    categoria: 'campos',
    chip: '¿Qué veo al tocar un potrero?',
    respuesta:
      'Todo lo del potrero: qué tropa tiene, cuántos animales, la superficie y su uso. Desde ahí también le cargás animales o movés la tropa.',
    celular:
      'En el celular, en Campos, tocás el campo y abajo aparecen sus potreros: tocando uno ves qué hay adentro y cuántos animales tiene. Cargar o mover animales se hace desde la compu.',
    accion: { label: 'Ir al mapa', ruta: '/campos', ancla: null },
  },
  {
    id: 'cargar-plata',
    categoria: 'plata',
    chip: '¿Dónde cargo gastos e ingresos?',
    respuesta:
      'En Plata, con «Anotar un movimiento»: monto, categoría y a qué campo va. Si tiene vencimiento (cheque, cuota), aparece solo en la Agenda. Desde el celular se anota por WhatsApp: mandale a Troppero qué fue y cuánto, o la foto del comprobante.',
    celular:
      'En el celular se anota por WhatsApp: mandale a Troppero qué fue, cuánto y de qué campo, o la foto del comprobante.',
    accion: { label: 'Ir a Analítica', ruta: '/analitica', ancla: 'analitica-cargar' },
  },
  {
    id: 'vencimientos',
    categoria: 'plata',
    chip: '¿Cómo sigo los vencimientos?',
    respuesta:
      'En la Agenda: el calendario muestra cheques, cuotas y pagos con fecha. Lo vencido aparece primero. Tocá un vencimiento para ver el detalle y marcarlo como pagado cuando lo saldés.',
    celular:
      'En el celular, en Plata, «Lo que viene» muestra los próximos pagos y cobros con fecha. Para ver el calendario entero y marcar lo pagado, usá la Agenda en la compu.',
    accion: { label: 'Ir a la Agenda', ruta: '/agenda', ancla: null },
  },
  {
    id: 'alquiler',
    categoria: 'plata',
    chip: '¿Cómo cargo el alquiler del campo?',
    respuesta:
      'En Plata, con «Anotar un movimiento» → «¿Es el alquiler de un campo?»: elegís el campo y lo cargás como está en el contrato — kilos de novillo, quintales de soja o maíz, dólares o pesos; por hectárea o por todo el campo; cada cuánto se paga y cuándo vence el contrato. Cada pago queda en la Agenda como lo pactaste. Los pesos los ponés cuando pagás, en la Agenda o por WhatsApp: «pagué el alquiler de La Loma, 900 mil».',
    celular:
      'El alquiler se carga desde la compu, en Plata: «Anotar un movimiento» → «¿Es el alquiler de un campo?». Cada pago queda anotado como lo pactaste. Cuando pagás, ponés los pesos en Plata o por WhatsApp: «pagué el alquiler de La Loma, 900 mil».',
    accion: { label: 'Cargar el alquiler', ruta: '/analitica', ancla: 'analitica-cargar' },
  },
  {
    id: 'precio-novillo',
    categoria: 'plata',
    chip: '¿De dónde sale el precio del novillo?',
    respuesta:
      'Del Mercado Agroganadero de Cañuelas, todos los días hábiles. Es el que ves arriba de todo. No hay que cargarlo a mano.',
    celular:
      'Del Mercado Agroganadero de Cañuelas, todos los días hábiles. En el celular lo ves en Hoy. No hay que cargarlo a mano.',
  },
  {
    id: 'corregir-onboarding',
    categoria: 'campos',
    chip: '¿Puedo corregir lo que cargué al empezar?',
    respuesta:
      'Sí, todo. El campo y sus potreros se editan desde Campos (hectáreas, nombre, actividad); los animales desde Hacienda (categoría, potrero, baja). Nada de lo del comienzo quedó fijo.',
    celular:
      'Sí, todo, desde la compu: el campo y sus potreros en Campos (hectáreas, nombre, actividad) y los animales en Hacienda (categoría, potrero, baja). En el celular se mira.',
    accion: { label: 'Ir a Campos', ruta: '/campos', ancla: null },
  },
  {
    id: 'recorrida',
    categoria: 'celular',
    chip: '¿Qué es la Recorrida?',
    respuesta:
      'Es la vuelta al campo desde tu celular: potrero por potrero marcás el estado del pasto, las aguadas y el eléctrico, y dejás notas de voz. Funciona sin señal — solo abrila una vez con internet para que baje tus potreros.',
    celular:
      'La recorrida ahora va por WhatsApp: mandale a Troppero un audio contando cómo está cada potrero (el agua, el pasto, los animales) y lo anota en cada uno.',
  },
  {
    id: 'manga',
    categoria: 'celular',
    chip: '¿Cómo caravaneo en la manga?',
    respuesta:
      'Desde tu celular, en Manga: pasás el lector o escribís el número de caravana, elegís la categoría y listo, uno atrás del otro. Funciona sin señal y sube todo solo cuando vuelve la conexión.',
    celular:
      'La manga ya no está en el celular. Los animales con caravana se cargan desde la compu, en Hacienda, con «Entraron».',
  },
]

/** Las fichas como se leen en el celular (MOV-02): la respuesta de ahí y sin el
 *  botón, porque lleva a pantallas de la compu que en el celular no están. */
export function fichasDelCelular(fichas: Ficha[]): Ficha[] {
  return fichas.map(({ celular, ...f }) => ({ ...f, respuesta: celular ?? f.respuesta, accion: undefined }))
}
