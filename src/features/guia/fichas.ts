/**
 * Fichas del Asistente — Fase 1: respuestas guionadas, en criollo, SIN IA.
 *
 * Son la base de conocimiento inicial (spec del asistente): cada chip responde
 * con una ficha escrita por nosotros. En Fase 2 estas mismas fichas son la
 * única fuente de hechos del modelo. Regla de redacción: corto, práctico y
 * con el dato físico cuando existe (dónde encontrar la nomenclatura, etc.).
 */

import { ES_WHATSAPP } from '@/features/guia/bot-whatsapp'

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
  /** En el celular, la vía de WhatsApp (TRO-8): sólo para lo que el bot resuelve de verdad. */
  whatsapp?: FichaWhatsapp
}

/** Lo que el bot de WhatsApp carga de verdad (revisado en supabase/functions/wa-webhook, main a58bba4). */
export type FichaWhatsapp = {
  /** La respuesta del celular que lo ofrece por WhatsApp (y dice si también va desde la compu). */
  respuesta: string
  /** La misma con el bot anterior, cuando él hace menos (por ejemplo, gastos sí y cobros no). */
  botAnterior?: string
  /** «nuevo»: sólo el asistente nuevo del bot. «siempre»: también el bot anterior. */
  bot: 'nuevo' | 'siempre'
  /** La sección en la que tiene que poder mandar cargas: el bot pide el mismo permiso. */
  seccion: SeccionWhatsapp
  /** Cómo arranca el mensaje en WhatsApp; el resto lo completa la persona. */
  empieza: string
}

export type SeccionWhatsapp = 'hacienda' | 'campos' | 'plata'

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
      'En el celular la Hacienda es para mirar. Los que entraron se cargan desde la compu, en Hacienda, con «Entraron».',
    accion: { label: 'Cargar animales', ruta: '/hacienda', ancla: 'hacienda-entraron' },
    whatsapp: {
      bot: 'nuevo',
      seccion: 'hacienda',
      empieza: 'Entraron ',
      respuesta:
        'Mandalo por WhatsApp a Troppero, en un audio o escrito: «Entraron 30 terneros al 3B». Te muestra lo que entendió y lo anota cuando tocás «Confirmar». Por WhatsApp quedan con la fecha de hoy. También se cargan desde la compu, en Hacienda, con «Entraron».',
    },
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
    whatsapp: {
      bot: 'nuevo',
      seccion: 'hacienda',
      empieza: 'Pasé ',
      respuesta:
        'Si son animales con caravana, mandalo por WhatsApp a Troppero: «Pasé la 1234 y la 1235 al 3B». Te muestra lo que entendió y los mueve cuando tocás «Confirmar». La tropa entera, por cantidad, se mueve desde la compu: en Campos tocás el potrero de origen, «Mover» y el de destino.',
    },
  },
  {
    id: 'salieron',
    categoria: 'hacienda',
    chip: '¿Cómo anoto los que murieron o se vendieron?',
    respuesta:
      'En Hacienda, tocá «Salieron»: elegís si los vendiste, murieron o los llevaste a otro campo, y después el potrero, la categoría y cuántos.',
    celular: 'Se anotan desde la compu, en Hacienda, con «Salieron»: si los vendiste o murieron, el potrero, la categoría y cuántos.',
    accion: { label: 'Ir a Hacienda', ruta: '/hacienda', ancla: null },
    whatsapp: {
      bot: 'nuevo',
      seccion: 'hacienda',
      empieza: 'Murieron ',
      respuesta:
        'Mandalo por WhatsApp a Troppero: «Murieron 2 terneros en el 3B» o «Vendí 20 novillos del 5». Te muestra lo que entendió y lo anota cuando tocás «Confirmar». También se anotan desde la compu, en Hacienda, con «Salieron».',
    },
  },
  {
    id: 'vacunar',
    categoria: 'hacienda',
    chip: '¿Cómo anoto una vacunación?',
    respuesta: 'En Hacienda, entrá al animal y tocá «Anotarle algo» → «Sanidad»: elegís qué le diste y la fecha. Queda en su historia.',
    celular: 'Se anota desde la compu: en Hacienda entrás al animal y tocás «Anotarle algo» → «Sanidad».',
    accion: { label: 'Ir a Hacienda', ruta: '/hacienda', ancla: null },
    whatsapp: {
      bot: 'nuevo',
      seccion: 'hacienda',
      empieza: 'Vacuné ',
      respuesta:
        'Si tienen caravana, mandalo por WhatsApp a Troppero: «Vacuné contra aftosa la 1234, la 1235 y la 1240». Te muestra lo que entendió y lo anota cuando tocás «Confirmar». También se anota desde la compu: en Hacienda entrás al animal y tocás «Anotarle algo» → «Sanidad».',
    },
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
      'En Analítica, con el botón «+ Cargar»: monto, categoría y a qué campo va. Si tiene vencimiento (cheque, cuota), aparece solo en la Agenda. Desde el celular también podés cargar en el momento con foto del comprobante.',
    celular:
      'En el celular, en Plata, tocás «Anotar un movimiento»: elegís si es gasto o ingreso, el monto y, si querés, la foto del comprobante. Anda sin señal.',
    accion: { label: 'Ir a Analítica', ruta: '/analitica', ancla: 'analitica-cargar' },
    whatsapp: {
      bot: 'siempre',
      seccion: 'plata',
      empieza: 'Pagué ',
      respuesta:
        'En el celular, en Plata, tocás «Anotar un movimiento»: gasto o ingreso, el monto y, si querés, la foto del comprobante. Anda sin señal. También por WhatsApp a Troppero: «Pagué 80 mil de gasoil» o «Cobré 2 millones de la venta de terneros», o la foto del ticket.',
      botAnterior:
        'En el celular, en Plata, tocás «Anotar un movimiento»: gasto o ingreso, el monto y, si querés, la foto del comprobante. Anda sin señal. Los gastos también van por WhatsApp a Troppero: «Pagué 80 mil de gasoil», o la foto del ticket.',
    },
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
      'En Plata, con «Anotar un movimiento» → «¿Es el alquiler de un campo?»: elegís el campo y lo cargás como está en el contrato — kilos de novillo, quintales de soja o maíz, dólares o pesos; por hectárea o total; y cada cuánto se paga. Cada pago queda en la Agenda y, cuando lo pagás, se anota lo que pagaste de verdad.',
    celular:
      'El alquiler se carga desde la compu, en Plata: «Anotar un movimiento» → «¿Es el alquiler de un campo?». Lo cargás como está en el contrato y cada pago queda en la Agenda.',
    accion: { label: 'Cargar el alquiler', ruta: '/analitica', ancla: 'analitica-cargar' },
  },
  {
    id: 'precio-novillo',
    categoria: 'plata',
    chip: '¿De dónde sale el precio del novillo?',
    respuesta:
      'Del Mercado Agroganadero de Cañuelas, todos los días hábiles. Es el que ves arriba en el ticker y el que se usa para pasar a pesos un alquiler pactado en kilos. No hay que cargarlo a mano.',
    celular:
      'Del Mercado Agroganadero de Cañuelas, todos los días hábiles. En el celular lo ves en Hoy. Es el que se usa para pasar a pesos un alquiler pactado en kilos; no hay que cargarlo a mano.',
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
      'La recorrida va por WhatsApp y la manda quien carga en Campos. En el celular, en Campos, ves qué hay en cada potrero.',
    whatsapp: {
      bot: 'siempre',
      seccion: 'campos',
      empieza: 'Recorrí ',
      respuesta:
        'La recorrida ahora va por WhatsApp: mandale a Troppero un audio contando cómo está cada potrero (el agua, el pasto, los animales) y lo anota en cada uno. Por ejemplo: «En el 3B el agua está baja y el pasto bien».',
    },
  },
  {
    id: 'lluvia',
    categoria: 'campos',
    chip: '¿Cómo anoto la lluvia?',
    respuesta:
      'La lluvia se anota por WhatsApp: mandale a Troppero cuántos milímetros cayeron y en qué campo. Después la ves en Campos, con lo que llovió en los últimos 30 días.',
    celular: 'La lluvia la anota por WhatsApp quien carga en Campos. En el celular la ves en Hoy.',
    whatsapp: {
      bot: 'siempre',
      seccion: 'campos',
      empieza: 'Llovieron ',
      respuesta: 'Mandalo por WhatsApp a Troppero: «Llovieron 25 mm». Si tenés más de un campo, te pregunta en cuál. En el celular la ves en Hoy y en la compu, en Campos.',
    },
  },
  {
    id: 'tareas',
    categoria: 'celular',
    chip: '¿Cómo anoto una tarea?',
    respuesta:
      'Las tareas se anotan por WhatsApp y aparecen en la Agenda, el día que vencen, y en el Inicio, en «Para atender». Cuando está hecha, tocás «Listo».',
    celular: 'Las tareas que te anotaron aparecen en Hoy. Cuando está hecha, tocás «Listo».',
    whatsapp: {
      bot: 'nuevo',
      seccion: 'campos',
      empieza: 'Anotá una tarea: ',
      respuesta:
        'Mandala por WhatsApp a Troppero: «Que Juan arregle el bebedero del 3B para el jueves». Te muestra lo que entendió y la anota cuando tocás «Confirmar». Para cerrarla, avisale por WhatsApp que ya está o tocá «Listo» en Hoy. En la compu las ves en la Agenda.',
    },
  },
  {
    id: 'manga',
    categoria: 'celular',
    chip: '¿Cómo caravaneo en la manga?',
    respuesta:
      'Desde tu celular, en Manga: pasás el lector o escribís el número de caravana, elegís la categoría y listo, uno atrás del otro. Funciona sin señal y sube todo solo cuando vuelve la conexión.',
    celular:
      'La manga ya no está en el celular. Los animales con caravana se cargan desde la compu, en Hacienda, con «Entraron».',
    whatsapp: {
      bot: 'nuevo',
      seccion: 'hacienda',
      empieza: 'Entraron ',
      respuesta:
        'La manga ya no está en el celular. Los animales con caravana mandalos por WhatsApp a Troppero: «Entraron 3 vaquillonas al 3B, caravanas 1234, 1235 y 1236». Te muestra lo que entendió y los carga cuando tocás «Confirmar». También se cargan desde la compu, en Hacienda, con «Entraron».',
    },
  },
]

/** Qué del bot de WhatsApp le corresponde a quien pregunta en el celular. */
export type BotParaElCelular = {
  /** Si puede mandar cargas de esa sección (el bot pide el mismo permiso). */
  manda: (s: SeccionWhatsapp) => boolean
  /** Si la cuenta tiene el asistente nuevo del bot (ver `tieneAsistenteNuevo`). */
  asistenteNuevo: boolean
}
const TODO_EL_BOT: BotParaElCelular = { manda: () => true, asistenteNuevo: true }

/** Si en el celular esta ficha ofrece WhatsApp: el bot lo hace en esta cuenta y la persona puede mandarlo. */
export function ofreceWhatsapp(f: Ficha, bot: BotParaElCelular = TODO_EL_BOT): boolean {
  const w = f.whatsapp
  return !!w && bot.manda(w.seccion) && (w.bot === 'siempre' || bot.asistenteNuevo)
}

/** Las fichas como se leen en el celular (MOV-02): la respuesta de ahí, sin los botones
 *  de la compu (en el celular no están). Si el bot de WhatsApp lo resuelve, lo ofrece,
 *  con un botón que abre WhatsApp con el mensaje empezado (TRO-8). */
export function fichasDelCelular(fichas: Ficha[], bot: BotParaElCelular = TODO_EL_BOT): Ficha[] {
  return fichas.map(({ celular, whatsapp, ...f }) => {
    if (whatsapp && ofreceWhatsapp({ ...f, whatsapp }, bot)) {
      const respuesta = bot.asistenteNuevo ? whatsapp.respuesta : (whatsapp.botAnterior ?? whatsapp.respuesta)
      return { ...f, respuesta, accion: { label: 'Mandarlo por WhatsApp', ruta: `${ES_WHATSAPP}${whatsapp.empieza}`, ancla: null } }
    }
    return { ...f, respuesta: celular ?? f.respuesta, accion: undefined }
  })
}
