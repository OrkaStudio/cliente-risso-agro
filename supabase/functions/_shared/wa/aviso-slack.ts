// El aviso de una falla del bot en Slack (Fran, 30/12). Desde ese hilo, cada uno pone a trabajar su compu.
// Nunca lleva lo que escribió el productor ni quién es: va el número del mensaje, y con eso se busca en la base.

/** El detalle técnico va entre paréntesis y puede citar el mensaje. Sólo quedan los códigos propios, como «(interno)». */
export function sinDetalle(motivo: string): string {
  const i = motivo.indexOf(' (')
  if (i < 0 || /^ \([a-z_]+\)$/.test(motivo.slice(i))) return motivo
  return motivo.slice(0, i)
}

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function avisoSlack({ hora, motivo, mensajeId }: { hora: string; motivo: string; mensajeId?: string }): string {
  const m = escapar(sinDetalle(motivo))
  return [
    `⚠️ *Falló el bot de Troppero* · ${hora} <!channel>`,
    m.charAt(0).toUpperCase() + m.slice(1),
    ...(mensajeId ? [`Mensaje: \`${mensajeId}\``] : []),
    '\nPara resolverlo, contestá en este hilo mencionando a tu compu.',
  ].join('\n')
}
