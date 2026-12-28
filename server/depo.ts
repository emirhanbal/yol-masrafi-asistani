// Yerel JSON saklama: hafıza, önbellek ve izler (observability).
import { createHash, randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { hesapla, type MasrafGirdisi } from '../shared/masraf.ts'
import type { GecmisTalep } from '../shared/sablon.ts'
import { bugun } from '../shared/takvim.ts'
import { ONBELLEK, VERI } from './ayar.ts'

function jsonOku(yol: string): unknown {
  try {
    return JSON.parse(readFileSync(yol, 'utf8'))
  } catch {
    return undefined
  }
}

function jsonYaz(yol: string, veri: unknown) {
  // Yarım kalan yazma eski dosyayı bozmasın.
  writeFileSync(`${yol}.tmp`, JSON.stringify(veri, null, 2))
  renameSync(`${yol}.tmp`, yol)
}

// --- Hafıza ---
const Nokta = z.object({ ad: z.string().max(300), lat: z.number(), lon: z.number() })
export type Nokta = z.infer<typeof Nokta>

const Hafiza = z.object({
  km: z.string().max(20).default(''),
  tuketim: z.string().max(20).default(''),
  projeler: z.array(z.string().max(120)).max(20).default([]),
  sonProjeler: z.array(z.string().max(120)).max(10).default([]),
  il: z.string().max(3).default('34'),
  ilce: z.string().max(10).default(''),
  yakit: z.string().max(60).default('V/Max Kurşunsuz 95'),
  noktalar: z.array(Nokta).max(10).default([]),
  donus: z.boolean().default(true),
  elleDakika: z.number().min(0).max(600).default(0),
  sureler: z.array(z.object({ tarih: z.string(), saniye: z.number() })).max(24).default([]),
})
export type Hafiza = z.infer<typeof Hafiza>

const hafizaYolu = () => join(VERI, 'hafiza.json')

export function hafizaOku(): Hafiza {
  const s = Hafiza.safeParse(jsonOku(hafizaYolu()) ?? {})
  return s.success ? s.data : Hafiza.parse({})
}

export function hafizaGuncelle(degisiklik: unknown): Hafiza {
  const eski = hafizaOku()
  const gelen = z.record(z.string(), z.unknown()).parse(degisiklik)
  const yeni = Hafiza.parse({ ...eski, ...gelen })
  // Yazılan projeler, sonraki ay önerilsin diye birikir.
  yeni.projeler = [...new Set([...yeni.sonProjeler, ...yeni.projeler])].slice(0, 20)
  jsonYaz(hafizaYolu(), yeni)
  return yeni
}

// --- Masraf sitesindeki proje listesi (arayüzde öneri olarak görünür) ---
export type ProjeListesi = { zaman: string; projeler: string[] }
const projeYolu = () => join(VERI, 'projeler.json')

export function projeListesiOku(): ProjeListesi {
  const l = jsonOku(projeYolu()) as ProjeListesi | undefined
  return Array.isArray(l?.projeler) ? l : { zaman: '', projeler: [] }
}
export function projeListesiYaz(projeler: string[]) {
  if (projeler.length) jsonYaz(projeYolu(), { zaman: bugun(), projeler })
}

// --- Geçmiş talepler ---
const gecmisYolu = () => join(VERI, 'gecmis.json')

export function gecmisOku(): GecmisTalep[] {
  const l = jsonOku(gecmisYolu())
  return Array.isArray(l) ? (l as GecmisTalep[]) : []
}
/** Aynı ay ve proje yeniden doldurulursa eskisinin yerine geçer. */
export function gecmiseEkle(g: MasrafGirdisi): GecmisTalep[] {
  const s = hesapla(g)
  if (s.eksikler.length) throw new Error(`Önce tamamla: ${s.eksikler.join(', ')}`)
  const { yil, ay, projeler, km, tuketim, litreKurus } = g
  const yeni: GecmisTalep = {
    id: randomUUID(), kayit: new Date().toISOString(), yil, ay, projeler, gunler: [...g.gunler].sort(), km, tuketim, litreKurus,
    hgsKurus: s.hgsKurus, otoparkKurus: s.otoparkKurus, toplamKurus: s.toplamKurus,
  }
  const ayni = (x: GecmisTalep) => x.yil === yil && x.ay === ay && x.projeler.join() === projeler.join()
  const l = [yeni, ...gecmisOku().filter((x) => !ayni(x))].slice(0, 36)
  jsonYaz(gecmisYolu(), l)
  return l
}
export function gecmistenSil(id: string): GecmisTalep[] {
  const l = gecmisOku().filter((x) => x.id !== id)
  jsonYaz(gecmisYolu(), l)
  return l
}

// --- Önbellek ---
const onbellekYolu = (anahtar: string) => join(ONBELLEK, `${createHash('sha256').update(anahtar).digest('hex').slice(0, 24)}.json`)

/** Aynı sorguyu dış servise tekrar göndermez. omurMs verilmezse süresizdir. */
export async function onbellekli<T>(anahtar: string, omurMs: number | null, getir: () => Promise<T>): Promise<T> {
  const yol = onbellekYolu(anahtar)
  const k = jsonOku(yol) as { zaman: number; veri: T } | undefined
  if (k && (omurMs === null || Date.now() - k.zaman < omurMs)) return k.veri
  const veri = await getir()
  jsonYaz(yol, { zaman: Date.now(), veri })
  return veri
}

// --- İzler ---
export type Iz = {
  zaman: string
  tur: 'agent' | 'form' | 'yakit' | 'rota' | 'hatirlatma'
  sureMs: number
  basarili: boolean
  adimlar?: unknown[]
  [ek: string]: unknown
}

const izYolu = () => join(VERI, 'izler.jsonl')

export const izYaz = (iz: Omit<Iz, 'zaman'>) => appendFileSync(izYolu(), `${JSON.stringify({ zaman: new Date().toISOString(), ...iz })}\n`)

export function izleriOku(adet = 50): Iz[] {
  if (!existsSync(izYolu())) return []
  return readFileSync(izYolu(), 'utf8').trim().split('\n').filter(Boolean).slice(-adet).reverse().map((s) => JSON.parse(s) as Iz)
}
