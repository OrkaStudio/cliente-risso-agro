import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// Confirmar el celular con el botón de WhatsApp: la app compilada con ese canal y el teléfono de prueba haciendo de
// Meta (e2e/telefono.mjs dice qué va en supabase/functions/.env).
export default defineConfig({
  ...base,
  testIgnore: undefined,
  testMatch: /boton\.spec\.ts/,
  use: { ...base.use, baseURL: 'http://localhost:5174' },
  webServer: [
    { command: 'pnpm dev --port 5174 --strictPort', url: 'http://localhost:5174', reuseExistingServer: true, timeout: 60_000, env: { VITE_CONFIRMAR_CON: 'boton' } },
    { command: 'node e2e/telefono.mjs', url: 'http://localhost:5190', reuseExistingServer: true, timeout: 20_000 },
  ],
})
