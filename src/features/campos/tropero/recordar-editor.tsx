import { useEffect } from 'react'
import { anotarEditor } from './editor-tras-recarga'

/** Mientras el editor está en pantalla (o bajando), anota su campo (CAM-07, ver editor-tras-recarga). */
export function RecordarEditor({ campoId }: { campoId: string }) {
  useEffect(() => anotarEditor(campoId), [campoId])
  return null
}
