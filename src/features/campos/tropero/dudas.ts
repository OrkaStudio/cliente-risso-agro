import type { Duda } from './acompanante'

// Lo que el asistente contesta cuando lo tocan, según el paso del mapa (Lau,
// 22/10: el asistente es también la vía para las dudas). Cada respuesta dice
// qué tocar en ESTA pantalla: nada que la pantalla no tenga. Si no alcanza, la
// ayuda ofrece una persona por WhatsApp.

const SE_GUARDA: Duda = {
  pregunta: '¿Se guarda si corto?',
  respuesta: 'Sí. El borde y cada potrero quedan guardados cuando los confirmás. Si cortás, la próxima vez seguís donde quedaste.',
}
const PARA_QUE: Duda = {
  pregunta: '¿Para qué sirve el mapa?',
  respuesta: 'Para ver cada potrero con su hacienda, qué tiene y cuándo se recorrió. Con el mapa armado se abre el resto de la app.',
}

/** Vale en cualquier provincia (La Cubana, Misiones, 10/12): no sólo con partidas de ARBA. */
const VARIAS_PARTES: Duda = {
  pregunta: 'Mi campo tiene varias partidas',
  respuesta:
    'Quedan en el mismo campo aunque estén separadas. Marcá el borde de una y tocá «Sumar otra parte» para dibujar las demás. En Buenos Aires también podés traerlas del catastro con «Sumar partida». Si el campo ya tiene borde, los dos botones están en el campo.',
}

export function dudasDe(e: string, movil: boolean): Duda[] {
  const toca = movil ? 'Tocá' : 'Hacé clic en'
  const acercate = movil ? 'Acercate con dos dedos' : 'Acercate con la rueda del mouse'
  switch (e) {
    case 'bienvenida':
      return [
        PARA_QUE,
        { pregunta: '¿Qué necesito tener a mano?', respuesta: 'Saber dónde queda. En Buenos Aires el borde se trae del catastro tocando adentro del campo; si no aparece, sirve la boleta del Inmobiliario Rural de ARBA.' },
        SE_GUARDA,
      ]
    case 'encontrar':
      return [
        { pregunta: 'No encuentro mi campo', respuesta: `Escribí en el buscador un paraje, un pueblo o una ruta cercana: el mapa va ahí. ${acercate} hasta ver los alambrados.` },
        { pregunta: 'No sé bien dónde queda', respuesta: 'Pedile a alguien que lo conozca que te muestre el lugar. Mientras, podés cortar acá: la próxima vez seguís donde quedaste.' },
        SE_GUARDA,
      ]
    case 'tocar':
    case 'parcela':
      return [
        { pregunta: '¿De dónde sale el borde?', respuesta: 'Del catastro de ARBA: es el dibujo oficial de la parcela, el mismo de la boleta del Inmobiliario Rural. Fijate que siga tu alambrado.' },
        { pregunta: 'Me trajo el campo del vecino', respuesta: `${toca} «No, toco otra» y tocá bien adentro de tu campo, lejos del alambrado.` },
        { pregunta: 'El borde no sigue mi alambrado', respuesta: 'Confirmalo igual: en el paso siguiente, «Ajustar el borde» te deja mover los puntos hasta el alambrado.' },
      ]
    case 'boleta':
      return [
        { pregunta: '¿Dónde está el número de partida?', respuesta: 'Arriba en la boleta del Inmobiliario Rural de ARBA, donde dice «Partida»: primero el partido (3 números) y después la partida. También está en la web de ARBA.' },
        VARIAS_PARTES,
        { pregunta: 'No tengo la boleta', respuesta: 'Tocá «Volver» y elegí «No»: lo buscás en el mapa y lo tocás.' },
      ]
    case 'marcar':
    case 'otra-parte':
    case 'dibujar':
      return [
        { pregunta: 'Me equivoqué un punto', respuesta: `${toca} «Deshacer» y se borra el último. Para arrancar de cero, «Empezar de nuevo».` },
        { pregunta: '¿Cómo lo cierro?', respuesta: `Después de la última esquina, ${movil ? 'tocá' : 'hacé clic en'} el primer punto que marcaste.` },
        { pregunta: 'No veo el alambrado', respuesta: `${acercate}: con más zoom se ven los alambrados y las calles internas.` },
      ]
    case 'borde-listo':
      return [
        { pregunta: 'No cuadran las hectáreas', respuesta: 'Puede estar mal el alta o el borde. Si el dibujo sigue el alambrado, quedate con lo medido; si no, mové los puntos hasta el alambrado. Si al campo le falta una parte separada, sumala.' },
        VARIAS_PARTES,
        { pregunta: '¿Cómo muevo un punto?', respuesta: `${movil ? 'Tocalo y arrastralo' : 'Agarralo con el mouse y arrastralo'} hasta el alambrado.` },
      ]
    case 'borde':
      return [
        { pregunta: 'No cuadran las hectáreas', respuesta: 'Puede estar mal el alta o el borde. Si el dibujo sigue el alambrado, quedate con lo medido; si no, mové los puntos hasta el alambrado.' },
        { pregunta: '¿Cómo muevo un punto?', respuesta: `${movil ? 'Tocalo y arrastralo' : 'Agarralo con el mouse y arrastralo'} hasta el alambrado.` },
        SE_GUARDA,
      ]
    case 'sin-potreros':
    case 'parte-sin-potreros':
      return [
        { pregunta: '¿Y si no lo divido?', respuesta: 'Queda como un solo potrero con todo el campo. Lo podés dividir cuando quieras, con una línea por donde va el alambrado.' },
        { pregunta: 'No sé dónde están', respuesta: `${toca} «No sé bien dónde están» y te ayuda una persona de Troppero por WhatsApp a ubicarlos.` },
      ]
    case 'inicio':
    case 'cual':
    case 'confirmar':
    case 'nuevo':
      return [
        { pregunta: '¿Hay que seguir un orden?', respuesta: 'No. Dibujá el que te quede más claro y después elegís cuál es de la lista que cargaste.' },
        { pregunta: 'Me falta uno en la lista', respuesta: 'Dibujalo igual: al final te pregunto cuál es y, si no está, lo cargamos nuevo con su número.' },
        { pregunta: 'No cuadran las hectáreas', respuesta: 'Mirá si seguiste el alambrado. Si el dibujo está bien, quedate con lo medido: corrige lo que pusiste en el alta.' },
      ]
    case 'potrero':
    case 'dividir':
    case 'revisar':
      return [
        { pregunta: '¿Cómo lo divido?', respuesta: 'Marcá una línea por donde va el alambrado nuevo: empezá afuera del potrero y terminá del otro lado, afuera. Quedan dos potreros.' },
        { pregunta: '¿Qué pasa con la hacienda?', respuesta: 'Queda en la parte que conserva el nombre. Si algún animal está en la otra parte, lo movés desde Hacienda.' },
      ]
    default:
      return [PARA_QUE, SE_GUARDA]
  }
}
