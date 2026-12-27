import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const KOK = resolve(import.meta.dirname, '..')
const env = join(KOK, '.env')
if (existsSync(env) && !process.env.VITEST) process.loadEnvFile(env)

export const VERI = process.env.VERI_KLASORU ? resolve(process.env.VERI_KLASORU) : join(KOK, 'data')
export const GORSELLER = join(VERI, 'gorseller')
export const ONBELLEK = join(VERI, 'onbellek')
for (const k of [GORSELLER, ONBELLEK]) mkdirSync(k, { recursive: true })

export const ayar = {
  port: Number(process.env.PORT) || 5178,
  geminiAnahtar: process.env.GEMINI_API_KEY?.trim() || '',
  model: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
  yedekModel: process.env.GEMINI_YEDEK_MODEL?.trim() || 'gemini-3.1-flash-lite',
  formUrl: process.env.FORM_URL?.trim() || '',
}

/** Dış servislere yalnızca uygulamayı tanıtan ad gider; kişisel bilgi gitmez. */
export const USER_AGENT = 'yol-masrafi-asistani/1.0 (yerel kisisel uygulama)'
