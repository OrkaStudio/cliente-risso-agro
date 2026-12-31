export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      baja: {
        Row: { borrar_desde: string; deshecha_at: string | null; empresa_id: string; id: number; pedida_at: string; pedida_por: string }
        Insert: never
        Update: never
        Relationships: []
      }
      pago: {
        Row: {
          actualizado_at: string
          aprobado_at: string | null
          created_at: string
          empresa_id: string
          estado: string
          fecha: string | null
          id: number
          monto: number | null
          mp_cobro_id: string | null
          mp_payment_id: string | null
          mp_preapproval_id: string | null
          orden_id: string | null
          origen: 'mp_suscripcion' | 'mp_unico' | 'transferencia'
          plan: 'mensual' | 'anual'
          usd: number | null
        }
        Insert: never
        Update: never
        Relationships: [
          {
            foreignKeyName: "pago_orden_id_fkey"
            columns: ["orden_id"]
            isOneToOne: true
            referencedRelation: "orden_pago"
            referencedColumns: ["id"]
          },]
      }
      pedido_datos: {
        Row: { empresa_id: string; enviado_at: string | null; id: number; pedido_at: string; pedido_por: string }
        Insert: never
        Update: never
        Relationships: []
      }
      precio_plan: {
        Row: { desde: string; plan: 'mensual' | 'anual'; tipo: 'lista' | 'fundador'; usd: number }
        Insert: never
        Update: never
        Relationships: []
      }
      orden_pago: {
        Row: {
          comprobante: string | null
          cotizacion: number
          created_at: string
          empresa_id: string
          enviada_at: string | null
          estado: 'esperando' | 'en_revision' | 'confirmada' | 'rechazada'
          id: string
          medio: 'mp_unico' | 'transferencia'
          monto: number
          monto_recibido: number | null
          motivo: string | null
          mp_payment_id: string | null
          plan: 'anual'
          resuelta_at: string | null
          resuelta_por: string | null
          tipo: 'lista' | 'fundador'
          usd: number
          vence_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      suscripcion: {
        Row: {
          actualizado_at: string
          cancelada_at: string | null
          created_at: string
          empresa_id: string
          fundador_at: string | null
          fundador_numero: number | null
          metodo: 'mp_auto' | 'manual' | null
          plan: 'mensual' | 'anual' | null
          precio_aceptado: 'lista' | 'fundador' | null
          exenta: boolean
          monto: number | null
          monto_fijo_para: string | null
          mp_estado: 'pending' | 'authorized' | 'paused' | 'cancelled' | null
          mp_preapproval_at: string | null
          mp_preapproval_id: string | null
          pagado_hasta: string | null
          payer_email: string | null
          prueba_hasta: string | null
          mp_card_id: string | null
          tarjeta_marca: string | null
          tarjeta_tipo: string | null
          tarjeta_final: string | null
        }
        Insert: never
        Update: never
        Relationships: []
      }
      aceptacion_legal: {
        Row: { aceptado_at: string; dispositivo: string | null; id: number; ip: string | null; user_id: string; version: string; via: string }
        Insert: never
        Update: never
        Relationships: []
      }
      salida_candidato: {
        Row: { animal_id: string; descartado: boolean; empresa_id: string; salida_id: string }
        Insert: { animal_id: string; descartado?: boolean; empresa_id: string; salida_id: string }
        Update: { animal_id?: string; descartado?: boolean; empresa_id?: string; salida_id?: string }
        Relationships: []
      }
      salida_pendiente: {
        Row: {
          canal: string
          created_by: string | null
          categoria: Database["public"]["Enums"]["categoria_animal"]
          created_at: string
          empresa_id: string
          fecha: string
          id: string
          motivo: string
          nota: string | null
          potrero_id: string
          resuelta_animal_id: string | null
          resuelta_como: string | null
          resuelta_en: string | null
          salida_id: string
        }
        Insert: {
          canal?: string
          created_by?: string | null
          categoria: Database["public"]["Enums"]["categoria_animal"]
          empresa_id: string
          fecha: string
          motivo: string
          potrero_id: string
          salida_id: string
        }
        Update: { canal?: string; created_by?: string | null; resuelta_como?: string | null; resuelta_en?: string | null }
        Relationships: []
      }
      aviso_preferencia: {
        Row: {
          activo: boolean
          empresa_id: string
          hora: number
          tipo: string
          updated_at: string
          user_id: string
        }
        Insert: {
          activo: boolean
          empresa_id: string
          hora?: number
          tipo: string
          updated_at?: string
          user_id: string
        }
        Update: {
          activo?: boolean
          empresa_id?: string
          hora?: number
          tipo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aviso_preferencia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      animal: {
        Row: {
          canal: string
          created_by: string | null
          categoria: Database["public"]["Enums"]["categoria_animal"]
          created_at: string
          empresa_id: string
          estado: Database["public"]["Enums"]["estado_animal"]
          fecha_nacimiento: string | null
          id: string
          lote_id: string | null
          notas: string | null
          origen: string | null
          pelaje: string | null
          potrero_id: string | null
          raza: string | null
          sexo: Database["public"]["Enums"]["sexo_animal"] | null
          updated_at: string
        }
        Insert: {
          canal?: string
          created_by?: string | null
          categoria: Database["public"]["Enums"]["categoria_animal"]
          created_at?: string
          empresa_id: string
          estado?: Database["public"]["Enums"]["estado_animal"]
          fecha_nacimiento?: string | null
          id?: string
          lote_id?: string | null
          notas?: string | null
          origen?: string | null
          pelaje?: string | null
          potrero_id?: string | null
          raza?: string | null
          sexo?: Database["public"]["Enums"]["sexo_animal"] | null
          updated_at?: string
        }
        Update: {
          canal?: string
          created_by?: string | null
          categoria?: Database["public"]["Enums"]["categoria_animal"]
          created_at?: string
          empresa_id?: string
          estado?: Database["public"]["Enums"]["estado_animal"]
          fecha_nacimiento?: string | null
          id?: string
          lote_id?: string | null
          notas?: string | null
          origen?: string | null
          pelaje?: string | null
          potrero_id?: string | null
          raza?: string | null
          sexo?: Database["public"]["Enums"]["sexo_animal"] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "animal_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "animal_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lote"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "animal_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
      campo: {
        Row: {
          actividad: Database["public"]["Enums"]["actividad_campo"] | null
          color_idx: number | null
          contorno: Json | null
          created_at: string
          empresa_id: string
          hectareas: number | null
          id: string
          lat: number | null
          localidad: string | null
          lon: number | null
          nombre: string
          otras_partes: Json
          partidas: Json | null
          provincia: string | null
          tipo: Database["public"]["Enums"]["tipo_campo"]
        }
        Insert: {
          actividad?: Database["public"]["Enums"]["actividad_campo"] | null
          color_idx?: number | null
          contorno?: Json | null
          created_at?: string
          empresa_id: string
          hectareas?: number | null
          id?: string
          lat?: number | null
          localidad?: string | null
          lon?: number | null
          nombre: string
          otras_partes?: Json
          partidas?: Json | null
          provincia?: string | null
          tipo?: Database["public"]["Enums"]["tipo_campo"]
        }
        Update: {
          actividad?: Database["public"]["Enums"]["actividad_campo"] | null
          color_idx?: number | null
          contorno?: Json | null
          created_at?: string
          empresa_id?: string
          hectareas?: number | null
          id?: string
          lat?: number | null
          localidad?: string | null
          lon?: number | null
          nombre?: string
          otras_partes?: Json
          partidas?: Json | null
          provincia?: string | null
          tipo?: Database["public"]["Enums"]["tipo_campo"]
        }
        Relationships: [
          {
            foreignKeyName: "campo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      campo_tarea: {
        Row: {
          campo_id: string
          completada_at: string | null
          created_at: string
          created_by: string
          descripcion: string
          empresa_id: string
          estado: string
          id: string
          potrero_id: string | null
          responsable_id: string
          vence: string
          version: number
        }
        Insert: {
          campo_id: string
          completada_at?: string | null
          created_at?: string
          created_by?: string
          descripcion: string
          empresa_id: string
          estado?: string
          id?: string
          potrero_id?: string | null
          responsable_id: string
          vence: string
          version?: number
        }
        Update: {
          campo_id?: string
          completada_at?: string | null
          created_at?: string
          created_by?: string
          descripcion?: string
          empresa_id?: string
          estado?: string
          id?: string
          potrero_id?: string | null
          responsable_id?: string
          vence?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "campo_tarea_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campo_tarea_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campo_tarea_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
      captura: {
        Row: {
          created_at: string
          empresa_id: string
          entrada: string
          escrito_id: string | null
          escrito_tabla: string | null
          estado: Database["public"]["Enums"]["estado_captura"]
          id: string
          interpretacion: Json | null
          interpretado_por: string | null
          mensaje_id: string | null
          notas: string[]
          propuesta: Json | null
          puerta: string
          texto: string | null
          tokens_entrada: number | null
          tokens_salida: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          empresa_id: string
          entrada: string
          escrito_id?: string | null
          escrito_tabla?: string | null
          estado?: Database["public"]["Enums"]["estado_captura"]
          id?: string
          interpretacion?: Json | null
          interpretado_por?: string | null
          mensaje_id?: string | null
          notas?: string[]
          propuesta?: Json | null
          puerta?: string
          texto?: string | null
          tokens_entrada?: number | null
          tokens_salida?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          entrada?: string
          escrito_id?: string | null
          escrito_tabla?: string | null
          estado?: Database["public"]["Enums"]["estado_captura"]
          id?: string
          interpretacion?: Json | null
          interpretado_por?: string | null
          mensaje_id?: string | null
          notas?: string[]
          propuesta?: Json | null
          puerta?: string
          texto?: string | null
          tokens_entrada?: number | null
          tokens_salida?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "captura_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captura_mensaje_id_fkey"
            columns: ["mensaje_id"]
            isOneToOne: false
            referencedRelation: "wa_mensaje"
            referencedColumns: ["id"]
          },
        ]
      }
      caravana: {
        Row: {
          canal: string
          created_by: string | null
          animal_id: string
          created_at: string
          empresa_id: string
          fecha_alta: string
          fecha_baja: string | null
          id: string
          motivo_baja: string | null
          numero_rfid: string | null
          numero_visual: string | null
          vigente: boolean
        }
        Insert: {
          canal?: string
          created_by?: string | null
          animal_id: string
          created_at?: string
          empresa_id: string
          fecha_alta?: string
          fecha_baja?: string | null
          id?: string
          motivo_baja?: string | null
          numero_rfid?: string | null
          numero_visual?: string | null
          vigente?: boolean
        }
        Update: {
          canal?: string
          created_by?: string | null
          animal_id?: string
          created_at?: string
          empresa_id?: string
          fecha_alta?: string
          fecha_baja?: string | null
          id?: string
          motivo_baja?: string | null
          numero_rfid?: string | null
          numero_visual?: string | null
          vigente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "caravana_animal_id_fkey"
            columns: ["animal_id"]
            isOneToOne: false
            referencedRelation: "animal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caravana_animal_id_fkey"
            columns: ["animal_id"]
            isOneToOne: false
            referencedRelation: "v_animal_con_caravana"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caravana_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      categoria_movimiento: {
        Row: {
          activo: boolean
          aplica_a: Database["public"]["Enums"]["tipo_movimiento"] | null
          empresa_id: string | null
          grupo: string
          id: string
          nombre: string
        }
        Insert: {
          activo?: boolean
          aplica_a?: Database["public"]["Enums"]["tipo_movimiento"] | null
          empresa_id?: string | null
          grupo: string
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          aplica_a?: Database["public"]["Enums"]["tipo_movimiento"] | null
          empresa_id?: string | null
          grupo?: string
          id?: string
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "categoria_movimiento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      cotizacion_gordo: {
        Row: {
          created_at: string
          created_by: string | null
          empresa_id: string
          fecha: string
          id: string
          nota: string | null
          valor: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          empresa_id: string
          fecha?: string
          id?: string
          nota?: string | null
          valor: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          fecha?: string
          id?: string
          nota?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "cotizacion_gordo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      empresa: {
        Row: {
          mapa_completo_at: string | null
          onboarding_completo_at: string | null
          created_at: string
          id: string
          nombre: string
        }
        Insert: {
          mapa_completo_at?: string | null
          onboarding_completo_at?: string | null
          created_at?: string
          id?: string
          nombre: string
        }
        Update: {
          mapa_completo_at?: string | null
          onboarding_completo_at?: string | null
          created_at?: string
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      establecimiento: {
        Row: {
          campo_id: string
          created_at: string
          empresa_id: string
          id: string
          nombre: string
          renspa: string | null
        }
        Insert: {
          campo_id: string
          created_at?: string
          empresa_id: string
          id?: string
          nombre: string
          renspa?: string | null
        }
        Update: {
          campo_id?: string
          created_at?: string
          empresa_id?: string
          id?: string
          nombre?: string
          renspa?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "establecimiento_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "establecimiento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      evento: {
        Row: {
          canal: string
          animal_id: string
          audio_url: string | null
          created_at: string
          created_by: string | null
          datos: Json
          empresa_id: string
          fecha: string
          id: string
          nota: string | null
          tipo: Database["public"]["Enums"]["tipo_evento"]
        }
        Insert: {
          canal?: string
          animal_id: string
          audio_url?: string | null
          created_at?: string
          created_by?: string | null
          datos?: Json
          empresa_id: string
          fecha?: string
          id?: string
          nota?: string | null
          tipo: Database["public"]["Enums"]["tipo_evento"]
        }
        Update: {
          canal?: string
          animal_id?: string
          audio_url?: string | null
          created_at?: string
          created_by?: string | null
          datos?: Json
          empresa_id?: string
          fecha?: string
          id?: string
          nota?: string | null
          tipo?: Database["public"]["Enums"]["tipo_evento"]
        }
        Relationships: [
          {
            foreignKeyName: "evento_animal_id_fkey"
            columns: ["animal_id"]
            isOneToOne: false
            referencedRelation: "animal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evento_animal_id_fkey"
            columns: ["animal_id"]
            isOneToOne: false
            referencedRelation: "v_animal_con_caravana"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      evento_producto: {
        Row: {
          created_at: string
          dispositivo: string | null
          empresa_id: string | null
          id: number
          nombre: string
          props: Json
          sesion_id: string
          ts_cliente: string
          user_id: string
        }
        Insert: {
          created_at?: string
          dispositivo?: string | null
          empresa_id?: string | null
          id?: never
          nombre: string
          props?: Json
          sesion_id: string
          ts_cliente: string
          user_id?: string
        }
        Update: {
          created_at?: string
          dispositivo?: string | null
          empresa_id?: string | null
          id?: never
          nombre?: string
          props?: Json
          sesion_id?: string
          ts_cliente?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "evento_producto_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      guia_vista: {
        Row: {
          clave: string
          dispositivo: string | null
          user_id: string
          visto_at: string
        }
        Insert: {
          clave: string
          dispositivo?: string | null
          user_id: string
          visto_at?: string
        }
        Update: {
          clave?: string
          dispositivo?: string | null
          user_id?: string
          visto_at?: string
        }
        Relationships: []
      }
      infraestructura: {
        Row: {
          canal: string
          created_by: string | null
          angulo_deg: number | null
          apodo: string | null
          campo_id: string
          created_at: string
          empresa_id: string
          escala: number | null
          id: string
          lat: number
          linea: Json | null
          lng: number
          radio_m: number | null
          tipo: Database["public"]["Enums"]["tipo_infraestructura"]
        }
        Insert: {
          canal?: string
          created_by?: string | null
          angulo_deg?: number | null
          apodo?: string | null
          campo_id: string
          created_at?: string
          empresa_id: string
          escala?: number | null
          id?: string
          lat: number
          linea?: Json | null
          lng: number
          radio_m?: number | null
          tipo: Database["public"]["Enums"]["tipo_infraestructura"]
        }
        Update: {
          canal?: string
          angulo_deg?: number | null
          apodo?: string | null
          campo_id?: string
          created_at?: string
          empresa_id?: string
          escala?: number | null
          id?: string
          lat?: number
          linea?: Json | null
          lng?: number
          radio_m?: number | null
          tipo?: Database["public"]["Enums"]["tipo_infraestructura"]
        }
        Relationships: [
          {
            foreignKeyName: "infraestructura_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "infraestructura_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      labor_potrero: {
        Row: {
          canal: string
          created_at: string
          created_by: string | null
          cultivo: string | null
          empresa_id: string
          fecha: string
          id: string
          kg_cosechados: number | null
          movimiento_id: string | null
          nota: string | null
          potrero_id: string
          tipo: Database["public"]["Enums"]["tipo_labor"]
        }
        Insert: {
          canal?: string
          created_at?: string
          created_by?: string | null
          cultivo?: string | null
          empresa_id: string
          fecha: string
          id?: string
          kg_cosechados?: number | null
          movimiento_id?: string | null
          nota?: string | null
          potrero_id: string
          tipo: Database["public"]["Enums"]["tipo_labor"]
        }
        Update: {
          canal?: string
          created_at?: string
          created_by?: string | null
          cultivo?: string | null
          empresa_id?: string
          fecha?: string
          id?: string
          kg_cosechados?: number | null
          movimiento_id?: string | null
          nota?: string | null
          potrero_id?: string
          tipo?: Database["public"]["Enums"]["tipo_labor"]
        }
        Relationships: [
          {
            foreignKeyName: "labor_potrero_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "labor_potrero_movimiento_id_fkey"
            columns: ["movimiento_id"]
            isOneToOne: false
            referencedRelation: "movimiento_financiero"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "labor_potrero_movimiento_id_fkey"
            columns: ["movimiento_id"]
            isOneToOne: false
            referencedRelation: "v_pendientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "labor_potrero_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
      lluvia: {
        Row: {
          canal: string
          created_by: string | null
          campo_id: string
          created_at: string
          empresa_id: string
          fecha: string
          fuente: Database["public"]["Enums"]["fuente_lluvia"]
          id: string
          mm: number
        }
        Insert: {
          canal?: string
          created_by?: string | null
          campo_id: string
          created_at?: string
          empresa_id: string
          fecha: string
          fuente?: Database["public"]["Enums"]["fuente_lluvia"]
          id?: string
          mm: number
        }
        Update: {
          canal?: string
          created_by?: string | null
          campo_id?: string
          created_at?: string
          empresa_id?: string
          fecha?: string
          fuente?: Database["public"]["Enums"]["fuente_lluvia"]
          id?: string
          mm?: number
        }
        Relationships: [
          {
            foreignKeyName: "lluvia_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lluvia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      lote: {
        Row: {
          canal: string
          created_by: string | null
          campo_id: string | null
          created_at: string
          empresa_id: string
          especie: string | null
          id: string
          nombre: string
          potrero_id: string | null
          proposito: Database["public"]["Enums"]["proposito_lote"]
        }
        Insert: {
          canal?: string
          created_by?: string | null
          campo_id?: string | null
          created_at?: string
          empresa_id: string
          especie?: string | null
          id?: string
          nombre: string
          potrero_id?: string | null
          proposito?: Database["public"]["Enums"]["proposito_lote"]
        }
        Update: {
          canal?: string
          created_by?: string | null
          campo_id?: string | null
          created_at?: string
          empresa_id?: string
          especie?: string | null
          id?: string
          nombre?: string
          potrero_id?: string | null
          proposito?: Database["public"]["Enums"]["proposito_lote"]
        }
        Relationships: [
          {
            foreignKeyName: "lote_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lote_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lote_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
      lote_potrero: {
        Row: {
          created_at: string
          empresa_id: string
          lote_id: string
          potrero_id: string
        }
        Insert: {
          created_at?: string
          empresa_id: string
          lote_id: string
          potrero_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          lote_id?: string
          potrero_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lote_potrero_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lote_potrero_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lote"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lote_potrero_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
      marca_senal: {
        Row: {
          canal: string
          created_at: string
          created_by: string | null
          empresa_id: string
          estado: Database["public"]["Enums"]["estado_marca"]
          id: string
          nota: string | null
          observacion_id: string
          potrero_id: string
          tipo_senal: Database["public"]["Enums"]["tipo_senal"]
        }
        Insert: {
          canal?: string
          created_at?: string
          created_by?: string | null
          empresa_id: string
          estado: Database["public"]["Enums"]["estado_marca"]
          id?: string
          nota?: string | null
          observacion_id: string
          potrero_id: string
          tipo_senal: Database["public"]["Enums"]["tipo_senal"]
        }
        Update: {
          canal?: string
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          estado?: Database["public"]["Enums"]["estado_marca"]
          id?: string
          nota?: string | null
          observacion_id?: string
          potrero_id?: string
          tipo_senal?: Database["public"]["Enums"]["tipo_senal"]
        }
        Relationships: [
          {
            foreignKeyName: "marca_senal_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marca_senal_observacion_id_fkey"
            columns: ["observacion_id"]
            isOneToOne: false
            referencedRelation: "observacion_potrero"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marca_senal_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
      miembro_empresa: {
        Row: {
          acceso: string
          created_at: string
          empresa_id: string
          rol: string
          niveles: Json | null
          user_id: string
        }
        Insert: {
          acceso?: string
          created_at?: string
          empresa_id: string
          rol?: string
          niveles?: Json | null
          user_id: string
        }
        Update: {
          acceso?: string
          created_at?: string
          empresa_id?: string
          rol?: string
          niveles?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "miembro_empresa_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      movimiento_financiero: {
        Row: {
          actividad: Database["public"]["Enums"]["actividad_movimiento"] | null
          animal_id: string | null
          anulado_at: string | null
          anulado_por: string | null
          liquidado_at: string | null
          liquidado_canal: string | null
          liquidado_por: string | null
          audio_url: string | null
          campo_id: string | null
          campo_eliminado: string | null
          categoria_id: string
          cheque_banco: string | null
          cheque_numero: string | null
          comprobante_tipo:
            | Database["public"]["Enums"]["comprobante_fiscal_tipo"]
            | null
          comprobante_url: string | null
          contraparte: string | null
          created_at: string
          canal: string
          revisado_at: string | null
          created_by: string | null
          cuit_contraparte: string | null
          descripcion: string | null
          empresa_id: string
          es_echeq: boolean
          estado: Database["public"]["Enums"]["estado_movimiento"]
          fecha_cobro_pago: string | null
          fecha_devengo: string
          fecha_vencimiento: string | null
          id: string
          iva_total: number | null
          medio_pago: Database["public"]["Enums"]["medio_pago"] | null
          moneda: string
          monto: number
          neto_total: number | null
          potrero_id: string | null
          serie_id: string | null
          tipo: Database["public"]["Enums"]["tipo_movimiento"]
          tipo_cambio: number | null
          updated_at: string
        }
        Insert: {
          canal?: string
          revisado_at?: string | null
          actividad?: Database["public"]["Enums"]["actividad_movimiento"] | null
          animal_id?: string | null
          anulado_at?: string | null
          anulado_por?: string | null
          liquidado_at?: string | null
          liquidado_canal?: string | null
          liquidado_por?: string | null
          audio_url?: string | null
          campo_id?: string | null
          campo_eliminado?: string | null
          categoria_id: string
          cheque_banco?: string | null
          cheque_numero?: string | null
          comprobante_tipo?:
            | Database["public"]["Enums"]["comprobante_fiscal_tipo"]
            | null
          comprobante_url?: string | null
          contraparte?: string | null
          created_at?: string
          created_by?: string | null
          cuit_contraparte?: string | null
          descripcion?: string | null
          empresa_id: string
          es_echeq?: boolean
          estado?: Database["public"]["Enums"]["estado_movimiento"]
          fecha_cobro_pago?: string | null
          fecha_devengo: string
          fecha_vencimiento?: string | null
          id?: string
          iva_total?: number | null
          medio_pago?: Database["public"]["Enums"]["medio_pago"] | null
          moneda?: string
          monto: number
          neto_total?: number | null
          potrero_id?: string | null
          serie_id?: string | null
          tipo: Database["public"]["Enums"]["tipo_movimiento"]
          tipo_cambio?: number | null
          updated_at?: string
        }
        Update: {
          canal?: string
          revisado_at?: string | null
          actividad?: Database["public"]["Enums"]["actividad_movimiento"] | null
          animal_id?: string | null
          anulado_at?: string | null
          anulado_por?: string | null
          liquidado_at?: string | null
          liquidado_canal?: string | null
          liquidado_por?: string | null
          audio_url?: string | null
          campo_id?: string | null
          campo_eliminado?: string | null
          categoria_id?: string
          cheque_banco?: string | null
          cheque_numero?: string | null
          comprobante_tipo?:
            | Database["public"]["Enums"]["comprobante_fiscal_tipo"]
            | null
          comprobante_url?: string | null
          contraparte?: string | null
          created_at?: string
          created_by?: string | null
          cuit_contraparte?: string | null
          descripcion?: string | null
          empresa_id?: string
          es_echeq?: boolean
          estado?: Database["public"]["Enums"]["estado_movimiento"]
          fecha_cobro_pago?: string | null
          fecha_devengo?: string
          fecha_vencimiento?: string | null
          id?: string
          iva_total?: number | null
          medio_pago?: Database["public"]["Enums"]["medio_pago"] | null
          moneda?: string
          monto?: number
          neto_total?: number | null
          potrero_id?: string | null
          serie_id?: string | null
          tipo?: Database["public"]["Enums"]["tipo_movimiento"]
          tipo_cambio?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "movimiento_financiero_animal_id_fkey"
            columns: ["animal_id"]
            isOneToOne: false
            referencedRelation: "animal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_financiero_animal_id_fkey"
            columns: ["animal_id"]
            isOneToOne: false
            referencedRelation: "v_animal_con_caravana"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_financiero_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_financiero_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categoria_movimiento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_financiero_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_financiero_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
      movimiento_iva_linea: {
        Row: {
          canal: string
          created_by: string | null
          alicuota: number
          concepto: string | null
          created_at: string
          empresa_id: string
          id: string
          iva: number
          movimiento_id: string
          neto: number
          orden: number
        }
        Insert: {
          canal?: string
          created_by?: string | null
          alicuota?: number
          concepto?: string | null
          created_at?: string
          empresa_id: string
          id?: string
          iva?: number
          movimiento_id: string
          neto?: number
          orden?: number
        }
        Update: {
          canal?: string
          created_by?: string | null
          alicuota?: number
          concepto?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          iva?: number
          movimiento_id?: string
          neto?: number
          orden?: number
        }
        Relationships: [
          {
            foreignKeyName: "movimiento_iva_linea_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_iva_linea_movimiento_id_fkey"
            columns: ["movimiento_id"]
            isOneToOne: false
            referencedRelation: "movimiento_financiero"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_iva_linea_movimiento_id_fkey"
            columns: ["movimiento_id"]
            isOneToOne: false
            referencedRelation: "v_pendientes"
            referencedColumns: ["id"]
          },
        ]
      }
      observacion_potrero: {
        Row: {
          canal: string
          created_by: string | null
          agua: Database["public"]["Enums"]["agua_estado"] | null
          audio_url: string | null
          conteo: number | null
          conteo_categoria: Database["public"]["Enums"]["categoria_animal"] | null
          conteo_de: number | null
          created_at: string
          cultivo: Database["public"]["Enums"]["cultivo_obs_estado"] | null
          electrico: Database["public"]["Enums"]["electrico_estado"] | null
          empresa_id: string
          en_tratamiento: boolean
          id: string
          novedad: string | null
          pasto: Database["public"]["Enums"]["pasto_estado"] | null
          potrero_id: string
          recorrida_id: string
        }
        Insert: {
          canal?: string
          created_by?: string | null
          agua?: Database["public"]["Enums"]["agua_estado"] | null
          audio_url?: string | null
          conteo?: number | null
          conteo_categoria?: Database["public"]["Enums"]["categoria_animal"] | null
          conteo_de?: number | null
          created_at?: string
          cultivo?: Database["public"]["Enums"]["cultivo_obs_estado"] | null
          electrico?: Database["public"]["Enums"]["electrico_estado"] | null
          empresa_id: string
          en_tratamiento?: boolean
          id?: string
          novedad?: string | null
          pasto?: Database["public"]["Enums"]["pasto_estado"] | null
          potrero_id: string
          recorrida_id: string
        }
        Update: {
          canal?: string
          created_by?: string | null
          agua?: Database["public"]["Enums"]["agua_estado"] | null
          audio_url?: string | null
          conteo?: number | null
          conteo_categoria?: Database["public"]["Enums"]["categoria_animal"] | null
          conteo_de?: number | null
          created_at?: string
          cultivo?: Database["public"]["Enums"]["cultivo_obs_estado"] | null
          electrico?: Database["public"]["Enums"]["electrico_estado"] | null
          empresa_id?: string
          en_tratamiento?: boolean
          id?: string
          novedad?: string | null
          pasto?: Database["public"]["Enums"]["pasto_estado"] | null
          potrero_id?: string
          recorrida_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "observacion_potrero_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "observacion_potrero_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "observacion_potrero_recorrida_id_fkey"
            columns: ["recorrida_id"]
            isOneToOne: false
            referencedRelation: "recorrida"
            referencedColumns: ["id"]
          },
        ]
      }
      operacion_campo: {
        Row: {
          cliente_id: string
          created_at: string
          empresa_id: string
          resultado: Json
          tipo: string
        }
        Insert: {
          cliente_id: string
          created_at?: string
          empresa_id: string
          resultado?: Json
          tipo: string
        }
        Update: {
          cliente_id?: string
          created_at?: string
          empresa_id?: string
          resultado?: Json
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "operacion_campo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      potrero: {
        Row: {
          descanso_desde: string | null
          aprovechamiento:
            | Database["public"]["Enums"]["aprovechamiento_forraje"]
            | null
          campo_id: string
          created_at: string
          cultivo: string | null
          destino: Database["public"]["Enums"]["destino_campania"] | null
          empresa_id: string
          establecimiento_id: string | null
          estado_ciclo: Database["public"]["Enums"]["estado_ciclo_potrero"]
          fecha_cosecha_estimada: string | null
          fecha_siembra: string | null
          hectareas: number | null
          id: string
          nombre: string
          poligono: Json | null
          variedad: string | null
        }
        Insert: {
          descanso_desde?: string | null
          aprovechamiento?:
            | Database["public"]["Enums"]["aprovechamiento_forraje"]
            | null
          campo_id: string
          created_at?: string
          cultivo?: string | null
          destino?: Database["public"]["Enums"]["destino_campania"] | null
          empresa_id: string
          establecimiento_id?: string | null
          estado_ciclo?: Database["public"]["Enums"]["estado_ciclo_potrero"]
          fecha_cosecha_estimada?: string | null
          fecha_siembra?: string | null
          hectareas?: number | null
          id?: string
          nombre: string
          poligono?: Json | null
          variedad?: string | null
        }
        Update: {
          descanso_desde?: string | null
          aprovechamiento?:
            | Database["public"]["Enums"]["aprovechamiento_forraje"]
            | null
          campo_id?: string
          created_at?: string
          cultivo?: string | null
          destino?: Database["public"]["Enums"]["destino_campania"] | null
          empresa_id?: string
          establecimiento_id?: string | null
          estado_ciclo?: Database["public"]["Enums"]["estado_ciclo_potrero"]
          fecha_cosecha_estimada?: string | null
          fecha_siembra?: string | null
          hectareas?: number | null
          id?: string
          nombre?: string
          poligono?: Json | null
          variedad?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "potrero_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "potrero_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "potrero_establecimiento_id_fkey"
            columns: ["establecimiento_id"]
            isOneToOne: false
            referencedRelation: "establecimiento"
            referencedColumns: ["id"]
          },
        ]
      }
      recorrida: {
        Row: {
          canal: string
          campo_id: string
          created_at: string
          created_by: string | null
          empresa_id: string
          fecha: string
          id: string
        }
        Insert: {
          canal?: string
          campo_id: string
          created_at?: string
          created_by?: string | null
          empresa_id: string
          fecha?: string
          id?: string
        }
        Update: {
          canal?: string
          campo_id?: string
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          fecha?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recorrida_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recorrida_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_mensaje: {
        Row: {
          created_at: string
          cuerpo: Json
          direccion: string
          empresa_id: string | null
          error: Json | null
          estado: string | null
          estado_at: string | null
          id: string
          telefono: string
          tipo: string
          vinculo_id: string | null
          wamid: string
        }
        Insert: {
          created_at?: string
          cuerpo: Json
          direccion: string
          empresa_id?: string | null
          error?: Json | null
          estado?: string | null
          estado_at?: string | null
          id?: string
          telefono: string
          tipo: string
          vinculo_id?: string | null
          wamid: string
        }
        Update: {
          created_at?: string
          cuerpo?: Json
          direccion?: string
          empresa_id?: string | null
          error?: Json | null
          estado?: string | null
          estado_at?: string | null
          id?: string
          telefono?: string
          tipo?: string
          vinculo_id?: string | null
          wamid?: string
        }
        Relationships: [
          {
            foreignKeyName: "wa_mensaje_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wa_mensaje_vinculo_id_fkey"
            columns: ["vinculo_id"]
            isOneToOne: false
            referencedRelation: "wa_vinculo"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_vinculo: {
        Row: {
          activo: boolean
          created_at: string
          empresa_id: string
          id: string
          pendiente: Json | null
          pendiente_at: string | null
          telefono: string
          user_id: string
          vinculado_at: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          empresa_id: string
          id?: string
          pendiente?: Json | null
          pendiente_at?: string | null
          telefono: string
          user_id: string
          vinculado_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          empresa_id?: string
          id?: string
          pendiente?: Json | null
          pendiente_at?: string | null
          telefono?: string
          user_id?: string
          vinculado_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wa_vinculo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_composicion_potrero: {
        Row: {
          cabezas: number | null
          categoria: Database["public"]["Enums"]["categoria_animal"] | null
          empresa_id: string | null
          potrero_id: string | null
        }
        Relationships: []
      }
      v_posibles_salida: {
        Row: { animal_id: string | null; empresa_id: string | null; salida_id: string | null }
        Relationships: []
      }
      v_salidas_sin_identificar: {
        Row: {
          categoria: Database["public"]["Enums"]["categoria_animal"] | null
          created_at: string | null
          empresa_id: string | null
          fecha: string | null
          motivo: string | null
          pendientes: number | null
          posibles: number | null
          potrero_id: string | null
          salida_id: string | null
        }
        Relationships: []
      }
      v_animal_con_caravana: {
        Row: {
          caravana_rfid: string | null
          caravana_visual: string | null
          categoria: Database["public"]["Enums"]["categoria_animal"] | null
          created_at: string | null
          empresa_id: string | null
          estado: Database["public"]["Enums"]["estado_animal"] | null
          fecha_nacimiento: string | null
          id: string | null
          lote_id: string | null
          notas: string | null
          origen: string | null
          pelaje: string | null
          potrero_id: string | null
          raza: string | null
          sexo: Database["public"]["Enums"]["sexo_animal"] | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "animal_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "animal_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lote"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "animal_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
      v_flujo_caja: {
        Row: {
          campo_id: string | null
          cobrado: number | null
          empresa_id: string | null
          mes: string | null
          neto: number | null
          pagado: number | null
          potrero_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "movimiento_financiero_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_financiero_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_financiero_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
      v_pendientes: {
        Row: {
          campo_id: string | null
          descripcion: string | null
          dias_para_vencer: number | null
          empresa_id: string | null
          fecha_vencimiento: string | null
          id: string | null
          medio_pago: Database["public"]["Enums"]["medio_pago"] | null
          monto: number | null
          tipo: Database["public"]["Enums"]["tipo_movimiento"] | null
        }
        Insert: {
          campo_id?: string | null
          descripcion?: string | null
          dias_para_vencer?: never
          empresa_id?: string | null
          fecha_vencimiento?: string | null
          id?: string | null
          medio_pago?: Database["public"]["Enums"]["medio_pago"] | null
          monto?: number | null
          tipo?: Database["public"]["Enums"]["tipo_movimiento"] | null
        }
        Update: {
          campo_id?: string | null
          descripcion?: string | null
          dias_para_vencer?: never
          empresa_id?: string | null
          fecha_vencimiento?: string | null
          id?: string | null
          medio_pago?: Database["public"]["Enums"]["medio_pago"] | null
          monto?: number | null
          tipo?: Database["public"]["Enums"]["tipo_movimiento"] | null
        }
        Relationships: [
          {
            foreignKeyName: "movimiento_financiero_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_financiero_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
        ]
      }
      v_rentabilidad_devengada: {
        Row: {
          campo_id: string | null
          empresa_id: string | null
          gastos: number | null
          ingresos: number | null
          mes: string | null
          potrero_id: string | null
          resultado: number | null
        }
        Relationships: [
          {
            foreignKeyName: "movimiento_financiero_campo_id_fkey"
            columns: ["campo_id"]
            isOneToOne: false
            referencedRelation: "campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_financiero_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_financiero_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
      v_stock_potrero: {
        Row: {
          cabezas: number | null
          empresa_id: string | null
          potrero_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "animal_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "animal_potrero_id_fkey"
            columns: ["potrero_id"]
            isOneToOne: false
            referencedRelation: "potrero"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      asignar_caravana: {
        Args: {
          p_animal_id: string
          p_categoria?: Database["public"]["Enums"]["categoria_animal"]
          p_numero_rfid: string
          p_numero_visual?: string
          p_pelaje?: string
          p_raza?: string
        }
        Returns: undefined
      }
      auth_empresa_ids: { Args: never; Returns: string[] }
      cambiar_caravana: {
        Args: {
          p_animal_id: string
          p_motivo?: string
          p_nueva_visual?: string
          p_nuevo_rfid: string
        }
        Returns: undefined
      }
      crear_animal: {
        Args: {
          p_categoria: Database["public"]["Enums"]["categoria_animal"]
          p_empresa_id: string
          p_fecha_nacimiento?: string
          p_numero_rfid: string
          p_numero_visual?: string
          p_origen?: string
          p_potrero_id?: string
        }
        Returns: string
      }
      crear_animales_masivo: {
        Args: {
          p_alta_id?: string
          p_contexto?: Json
          p_empresa_id: string
          p_fecha?: string
          p_items?: Json
          p_lote_id?: string
          p_origen?: string
          p_potrero_id?: string
        }
        Returns: number
      }
      celular_tiene_cuenta: { Args: { p_celular: string }; Returns: boolean }
      terminar_onboarding: { Args: never; Returns: string }
      terminar_mapa: { Args: never; Returns: string }
      pedir_baja: { Args: never; Returns: { borrar_desde: string; deshecha_at: string | null; empresa_id: string; id: number; pedida_at: string; pedida_por: string } }
      deshacer_baja: { Args: never; Returns: undefined }
      estado_cuenta: {
        Args: { p_empresa: string }
        Returns: 'baja' | 'exenta' | 'al_dia' | 'por_vencer' | 'en_revision' | 'pago_pendiente' | 'prueba' | 'sin_fecha' | 'pausada' | null
      }
      cuenta_habilitada: { Args: { p_empresa: string }; Returns: boolean }
      pedir_copia_de_datos: {
        Args: never
        Returns: { empresa_id: string; enviado_at: string | null; id: number; pedido_at: string; pedido_por: string }
      }
      mi_plan: {
        Args: never
        Returns: {
          empresa_id: string
          estado: 'baja' | 'exenta' | 'al_dia' | 'por_vencer' | 'en_revision' | 'pago_pendiente' | 'prueba' | 'sin_fecha' | 'pausada'
          plan: 'mensual' | 'anual' | null
          metodo: 'mp_auto' | 'manual' | null
          tipo_precio: 'lista' | 'fundador'
          fundador_numero: number | null
          lugares_libres: number
          mensual_usd: number
          mensual: number | null
          mensual_lista_usd: number
          mensual_lista: number | null
          anual_usd: number
          anual: number | null
          anual_lista_usd: number
          anual_lista: number | null
          tope_para_pagar: string | null
          transferencia: boolean
          prueba_hasta: string | null
          pagado_hasta: string | null
          mp_estado: 'pending' | 'authorized' | 'paused' | 'cancelled' | null
          proximo_monto: number | null
          tarjeta_desde: string | null
          tarjeta_marca: string | null
          tarjeta_tipo: string | null
          tarjeta_final: string | null
        }[]
      }
      pagar_por_transferencia: {
        Args: never
        Returns: { orden_id: string; monto: number; usd: number; vence_at: string; cbu: string; alias: string; titular: string; recibido: number | null }[]
      }
      mandar_comprobante: { Args: { p_archivo: string; p_orden: string }; Returns: undefined }
      nombres_de_empresa: { Args: never; Returns: { user_id: string; nombre: string; rol: string }[] }
      aceptar_legales: { Args: { p_version: string; p_via: string }; Returns: undefined }
      crear_invitacion: {
        Args: { p_celular: string; p_nombre: string; p_rol: string; p_niveles: Json; p_acceso?: string }
        Returns: string
      }
      personas_de_empresa: {
        Args: never
        Returns: {
          celular: string
          desde: string
          invitacion_id: string | null
          nombre: string | null
          rol: string
          niveles: Json | null
          acceso: string
          soy_yo: boolean
          rechazada: boolean
          token: string | null
          user_id: string | null
          vence_at: string | null
        }[]
      }
      mis_cuentas: {
        Args: never
        Returns: {
          empresa_id: string
          nombre: string
          rol: string
          niveles: Json | null
          acceso: string
          onboarding_completo_at: string | null
          mapa_completo_at: string | null
          created_at: string
        }[]
      }
      empresa_propia: { Args: never; Returns: string | null }
      eliminar_campo: { Args: { p_campo_id: string; p_potrero_destino?: string; p_borrar_animales?: boolean; p_pagado?: string; p_pendiente?: string }; Returns: Json }
      eliminar_potrero_vacio: { Args: { p_potrero_id: string }; Returns: string }
      rechazar_invitacion: { Args: { p_token: string }; Returns: undefined }
      cambiar_niveles: { Args: { p_niveles: Json; p_user: string }; Returns: undefined }
      quitar_persona: { Args: { p_invitacion: string | null; p_user: string | null }; Returns: undefined }
      auth_empresa_ids_plata: { Args: never; Returns: string[] }
      invitacion_por_token: {
        Args: { p_token: string }
        Returns: {
          empresa: string
          invita: string
          nombre: string
          rol: string
          celular: string
          vencida: boolean
          usada: boolean
          niveles: Json
          acceso: string
        }[]
      }
      aceptar_invitacion: { Args: { p_token: string }; Returns: string }
      avisos_habilitados: { Args: never; Returns: boolean }
      aviso_preferencias_de: {
        Args: { p_empresa: string }
        Returns: {
          activo: boolean
          elegida: boolean
          hora: number
          tipo: string
        }[]
      }
      crear_empresa_con_dueno: { Args: { p_nombre: string }; Returns: string }
      crear_lote_repartido: {
        Args: {
          p_bloques?: Json
          p_campo_id?: string
          p_empresa_id: string
          p_lote_id?: string
          p_lote_nombre?: string
          p_lote_proposito?: string
          p_origen?: string
        }
        Returns: Json
      }
      dar_baja_animal: {
        Args: {
          p_animal_id: string
          p_estado: Database["public"]["Enums"]["estado_animal"]
          p_fecha?: string
          p_motivo?: string
        }
        Returns: undefined
      }
      infraestructura_linea_valida: { Args: { l: Json }; Returns: boolean }
      salida_por_cantidad: {
        Args: {
          p_caravanas?: string[]
          p_empresa_id: string
          p_fecha?: string
          p_items: Json
          p_motivo: string
          p_nota?: string
          p_potrero_id: string
        }
        Returns: Json
      }
      identificar_salida: {
        Args: { p_caravanas: string[]; p_empresa_id: string; p_salida_id?: string }
        Returns: Json
      }
      identificar_animal: {
        Args: { p_animal_id: string; p_salida_id?: string }
        Returns: undefined
      }
      resolver_sin_saber: { Args: { p_salida_id: string; p_animal_ids?: string[] }; Returns: number }
      reabrir_sin_saber: { Args: { p_animal_id: string }; Returns: string }
      anular_salida: { Args: { p_salida_id: string }; Returns: number }
      corregir_salida: {
        Args: { p_cantidad: number; p_categoria: Database["public"]["Enums"]["categoria_animal"]; p_potrero_id: string; p_salida_id: string }
        Returns: Json
      }
      asignar_caravanas: {
        Args: { p_altas?: Json; p_chips?: Json; p_empresa_id: string; p_filas: Json; p_lote: string }
        Returns: Json
      }
      deshacer_caravanas: {
        Args: { p_lote: string }
        Returns: number
      }
      corregir_animal: {
        Args: { p_animal_id: string; p_cambios: Json }
        Returns: undefined
      }
      animal_por_caravana: {
        Args: { p_caravana: string; p_empresa_id: string }
        Returns: string
      }
      marcar_senal: {
        Args: {
          p_empresa_id: string
          p_estado: Database["public"]["Enums"]["estado_marca"]
          p_nota?: string
          p_observacion_id: string
          p_potrero_id: string
          p_tipo: Database["public"]["Enums"]["tipo_senal"]
        }
        Returns: string
      }
      mover_animales: {
        Args: {
          p_alta_id?: string
          p_animal_ids?: string[]
          p_contexto?: Json
          p_empresa_id: string
          p_fecha?: string
          p_items?: Json
          p_lote_destino?: string
          p_lote_id?: string
          p_lote_nuevo?: string
          p_potrero_destino: string
          p_potrero_origen?: string
          p_todo?: boolean
          p_tolerante?: boolean
        }
        Returns: Json
      }
      registrar_labor: {
        Args: {
          p_categoria_id?: string
          p_cultivo?: string
          p_empresa_id: string
          p_fecha: string
          p_kg?: number
          p_monto?: number
          p_nota?: string
          p_potrero_id: string
          p_tipo: Database["public"]["Enums"]["tipo_labor"]
        }
        Returns: string
      }
    }
    Enums: {
      actividad_campo: "ganadera" | "agricola" | "mixta"
      actividad_movimiento: "cria" | "invernada" | "agricultura" | "estructura"
      agua_estado: "llena" | "normal" | "baja" | "seca"
      aprovechamiento_forraje:
        | "pastoreo"
        | "rollo"
        | "silo"
        | "fardo"
        | "diferido"
      categoria_animal:
        | "vaca"
        | "vaquillona"
        | "novillo"
        | "ternero"
        | "ternera"
        | "toro"
        | "capon"
        | "oveja"
        | "carnero"
        | "cordero"
        | "cordera"
        | "yegua"
        | "padrillo"
        | "potrillo"
        | "potranca"
      comprobante_fiscal_tipo: "a" | "b" | "c" | "otro"
      cultivo_obs_estado: "bien" | "regular" | "mal"
      destino_campania: "venta" | "consumo"
      electrico_estado: "ok" | "cortado"
      estado_animal: "activo" | "vendido" | "muerto" | "corregido"
      estado_captura:
        | "recibida"
        | "propuesta"
        | "confirmada"
        | "incompleta"
        | "descartada"
        | "error"
        | "respondida"
      estado_ciclo_potrero:
        | "ganadero"
        | "descanso"
        | "preparacion"
        | "siembra"
        | "cultivo"
        | "cosecha"
        | "rastrojo"
      estado_marca: "resuelto" | "sigue"
      estado_movimiento: "pendiente" | "liquidado" | "anulado"
      fuente_lluvia: "manual" | "open_meteo"
      medio_pago:
        | "efectivo"
        | "transferencia"
        | "cheque"
        | "mercadopago"
        | "otro"
      pasto_estado: "abundante" | "normal" | "escaso" | "pelado"
      proposito_lote:
        | "cria"
        | "recria"
        | "invernada"
        | "reproductores"
        | "consumo"
        | "general"
      sexo_animal: "macho" | "hembra"
      tipo_campo: "propio" | "alquilado"
      tipo_evento:
        | "alta"
        | "parto"
        | "sanidad"
        | "pesaje"
        | "movimiento"
        | "servicio"
        | "tacto"
        | "destete"
        | "castracion"
        | "cambio_caravana"
        | "baja"
        | "nota"
        | "caravana_asignada"
      tipo_infraestructura:
        | "molino"
        | "laguna"
        | "tranquera"
        | "manga"
        | "tanque"
        | "bebedero"
        | "energizador"
        | "electrico"
      tipo_labor:
        | "laboreo"
        | "siembra"
        | "fertilizacion"
        | "fumigacion"
        | "corte_forraje"
        | "cosecha"
      tipo_movimiento: "ingreso" | "gasto"
      tipo_senal:
        | "agua"
        | "pasto"
        | "electrico"
        | "cultivo"
        | "conteo"
        | "tratamiento"
        | "novedad"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      actividad_campo: ["ganadera", "agricola", "mixta"],
      actividad_movimiento: ["cria", "invernada", "agricultura", "estructura"],
      agua_estado: ["llena", "normal", "baja", "seca"],
      aprovechamiento_forraje: [
        "pastoreo",
        "rollo",
        "silo",
        "fardo",
        "diferido",
      ],
      categoria_animal: [
        "vaca",
        "vaquillona",
        "novillo",
        "ternero",
        "ternera",
        "toro",
        "capon",
        "oveja",
        "carnero",
        "cordero",
        "cordera",
        "yegua",
        "padrillo",
        "potrillo",
        "potranca",
      ],
      comprobante_fiscal_tipo: ["a", "b", "c", "otro"],
      cultivo_obs_estado: ["bien", "regular", "mal"],
      destino_campania: ["venta", "consumo"],
      electrico_estado: ["ok", "cortado"],
      estado_animal: ["activo", "vendido", "muerto", "corregido"],
      estado_captura: [
        "recibida",
        "propuesta",
        "confirmada",
        "incompleta",
        "descartada",
        "error",
        "respondida",
      ],
      estado_ciclo_potrero: [
        "ganadero",
        "descanso",
        "preparacion",
        "siembra",
        "cultivo",
        "cosecha",
        "rastrojo",
      ],
      estado_marca: ["resuelto", "sigue"],
      estado_movimiento: ["pendiente", "liquidado", "anulado"],
      fuente_lluvia: ["manual", "open_meteo"],
      medio_pago: [
        "efectivo",
        "transferencia",
        "cheque",
        "mercadopago",
        "otro",
      ],
      pasto_estado: ["abundante", "normal", "escaso", "pelado"],
      proposito_lote: [
        "cria",
        "recria",
        "invernada",
        "reproductores",
        "consumo",
        "general",
      ],
      sexo_animal: ["macho", "hembra"],
      tipo_campo: ["propio", "alquilado"],
      tipo_evento: [
        "alta",
        "parto",
        "sanidad",
        "pesaje",
        "movimiento",
        "servicio",
        "tacto",
        "destete",
        "castracion",
        "cambio_caravana",
        "baja",
        "nota",
        "caravana_asignada",
      ],
      tipo_infraestructura: [
        "molino",
        "laguna",
        "tranquera",
        "manga",
        "tanque",
        "bebedero",
        "energizador",
        "electrico",
      ],
      tipo_labor: [
        "laboreo",
        "siembra",
        "fertilizacion",
        "fumigacion",
        "corte_forraje",
        "cosecha",
      ],
      tipo_movimiento: ["ingreso", "gasto"],
      tipo_senal: [
        "agua",
        "pasto",
        "electrico",
        "cultivo",
        "conteo",
        "tratamiento",
        "novedad",
      ],
    },
  },
} as const
