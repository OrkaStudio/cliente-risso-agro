import { PDFDocument } from 'npm:pdf-lib@1.17.1'
import { pdfSemana } from '../../../functions/wa-resumen-semanal/pdf.ts'
import { demo } from './fixture.ts'

// Una sola página angosta para el celular, con el alto que haga falta; con mucho contenido crece, no se corta.
const filename=Deno.args[0]
if(!filename) throw new Error('Indicá la ruta del PDF sintético')
const bytes=await pdfSemana(demo)
await Deno.writeFile(filename,bytes)
const doc=await PDFDocument.load(bytes)
const {width,height}=doc.getPage(0).getSize()
if(doc.getPageCount()!==1 || width!==400 || !doc.getTitle()?.startsWith('Troppero · Resumen semanal')) throw new Error('PDF demo inválido')
const largo=structuredClone(demo)
largo.cargas=Array.from({length:12},(_,i)=>({nombre:'Persona '+i+' '+'nombre muy largo '.repeat(5),rol:'Peón',canal:'whatsapp' as const,n:i+1}))
largo.tareas=Array.from({length:40},(_,i)=>({descripcion:'Tarea '+i+' '+'sin espacios'.repeat(30)+' ñ á é í ó ú 🐄',campo:'La Porteña',vence:'2026-12-10'}))
const otro=await PDFDocument.load(await pdfSemana(largo))
if(otro.getPageCount()!==1) throw new Error('El resumen largo no es una sola página')
console.log(JSON.stringify({alto:height,output:filename}))
