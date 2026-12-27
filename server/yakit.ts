// Petrol Ofisi fiyat arşivi. Sorgu yalnızca kullanıcı isteyince gider ve önbelleğe alınır.
import { kurusOku } from '../shared/para.ts'
import { ayGunleri, bugun } from '../shared/takvim.ts'
import { USER_AGENT } from './ayar.ts'
import { izYaz, onbellekli } from './depo.ts'

export const YAKIT_KAYNAK = 'https://www.petrolofisi.com.tr/arsiv-fiyatlari'
const TABAN = 'https://www.petrolofisi.com.tr'
const SAAT = 3_600_000

export type GunFiyati = { tarih: string; kurus: number; tasindi: boolean }
export type YakitOzeti = {
  yakit: string
  gunler: GunFiyati[]
  enUcuz: GunFiyati
  enPahali: GunFiyati
  ortalamaKurus: number
  kaynak: string
}

async function gonder(yol: string, alanlar: Record<string, string>): Promise<string> {
  const y = await fetch(TABAN + yol, {
    method: 'POST',
    headers: { 'user-agent': USER_AGENT },
    body: new URLSearchParams(alanlar),
    signal: AbortSignal.timeout(20_000),
  })
  if (!y.ok) throw new Error(`Petrol Ofisi yanıtı: ${y.status}`)
  return y.text()
}

export function ilceleriCoz(html: string) {
  return [...html.matchAll(/<option value="([^"]+)"[^>]*>\s*([^<]+?)\s*</g)].map((m) => ({ id: m[1]!, ad: m[2]! }))
}

export const ilceler = (il: string) =>
  onbellekli(`ilce:${il}`, 30 * 24 * SAAT, async () => {
    const l = ilceleriCoz(await gonder('/District/Search', { cityId: il }))
    if (!l.length) throw new Error('İlçe listesi boş geldi')
    return l
  })

/** Arşiv tablosu -> { yakıt adı: { ISO tarih: kuruş } } (KDV dahil) */
export function tabloCoz(html: string): Record<string, Record<string, number>> {
  const basliklar = [...html.matchAll(/<th[^>]*>\s*([\s\S]*?)\s*<\/th>/g)].map((m) => m[1]!.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))))
  const sonuc: Record<string, Record<string, number>> = {}
  for (const [, satir] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const hucreler = [...satir!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]!)
    const t = /(\d\d)\.(\d\d)\.(\d{4})/.exec(hucreler[0] ?? '')
    if (!t) continue
    hucreler.slice(1).forEach((h, i) => {
      const kurus = kurusOku(/class="with-tax">\s*([\d.,]+)/.exec(h)?.[1] ?? '')
      const ad = basliklar[i + 1]
      if (kurus && ad) (sonuc[ad] ??= {})[`${t[3]}-${t[2]}-${t[1]}`] = kurus
    })
  }
  return sonuc
}

/** Fiyat yayımlanmayan günlerde önceki günün fiyatı geçerlidir. */
export function ozetle(yakit: string, fiyatlar: Record<string, number>, yil: number, ay: number, bugunIso = bugun()): YakitOzeti {
  const tarihler = Object.keys(fiyatlar).sort()
  const gunler: GunFiyati[] = []
  for (const g of ayGunleri(yil, ay)) {
    if (g > bugunIso) break
    const son = tarihler.findLast((t) => t <= g)
    if (son) gunler.push({ tarih: g, kurus: fiyatlar[son]!, tasindi: son !== g })
  }
  if (!gunler.length) throw new Error('Bu ay için fiyat bulunamadı')
  const sirali = [...gunler].sort((a, b) => a.kurus - b.kurus)
  return {
    yakit,
    gunler,
    enUcuz: sirali[0]!,
    enPahali: sirali.at(-1)!,
    ortalamaKurus: Math.round(gunler.reduce((t, g) => t + g.kurus, 0) / gunler.length),
    kaynak: YAKIT_KAYNAK,
  }
}

const kaydir = (iso: string, gun: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + gun * 86_400_000).toISOString().slice(0, 10)

export async function yakitFiyatlari(q: { yil: number; ay: number; il: string; ilce: string; yakit: string }): Promise<YakitOzeti> {
  const bas = performance.now()
  let basarili = false
  try {
    const gunler = ayGunleri(q.yil, q.ay)
    const son = gunler.at(-1)!
    if (gunler[0]! > bugun()) throw new Error('Bu ay henüz başlamadı')
    // Ay başında fiyat yoksa taşıyabilmek için 10 gün geriden başlanır.
    const baslangic = kaydir(gunler[0]!, -10)
    const bitis = son < bugun() ? kaydir(son, 1) : bugun()
    const omur = son < bugun() ? null : 6 * SAAT
    const tablo = await onbellekli(`yakit:${q.il}:${q.ilce}:${baslangic}:${bitis}`, omur, async () => {
      const t = tabloCoz(
        await gonder('/Fuel/Search', { template: '3', cityId: q.il, districtId: q.ilce, startDate: baslangic, endDate: bitis }),
      )
      if (!Object.keys(t).length) throw new Error('Petrol Ofisi şu an fiyat vermiyor')
      return t
    })
    const fiyatlar = tablo[q.yakit]
    if (!fiyatlar) throw new Error(`"${q.yakit}" için fiyat yok`)
    const o = ozetle(q.yakit, fiyatlar, q.yil, q.ay)
    basarili = true
    return o
  } finally {
    izYaz({ tur: 'yakit', sureMs: Math.round(performance.now() - bas), basarili, ay: `${q.yil}-${q.ay}` })
  }
}
