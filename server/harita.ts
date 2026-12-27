// Adres arama (Nominatim) ve rota (OSRM / FOSSGIS). Kurallar: saniyede en çok 1 istek,
// tanıtıcı User-Agent, önbellek, yazarken otomatik arama yok.
import { USER_AGENT } from './ayar.ts'
import { izYaz, onbellekli, type Nokta } from './depo.ts'

export type RotaParcasi = { metre: number; cizgi: [number, number][] }
export type Rota = { gidis: RotaParcasi; donus: RotaParcasi | null; toplamMetre: number }

/** Her servis için istekleri sıraya koyar, aralarında en az 1,1 sn bırakır. */
function sirali(aralikMs: number) {
  let son: Promise<unknown> = Promise.resolve()
  return <T>(is: () => Promise<T>): Promise<T> => {
    const sonuc = son.then(is)
    son = sonuc.catch(() => {}).then(() => new Promise((r) => setTimeout(r, aralikMs)))
    return sonuc
  }
}
const adresSirasi = sirali(1100)
const rotaSirasi = sirali(1100)

async function getir(url: string) {
  const y = await fetch(url, { headers: { 'user-agent': USER_AGENT, 'accept-language': 'tr' }, signal: AbortSignal.timeout(20_000) })
  if (!y.ok) throw new Error(`Harita servisi yanıtı: ${y.status}`)
  return y.json()
}

export const adresAra = (sorgu: string): Promise<Nokta[]> => {
  const q = sorgu.trim().replace(/\s+/g, ' ')
  return onbellekli(`adres:${q.toLocaleLowerCase('tr')}`, null, () =>
    adresSirasi(async () => {
      const p = new URLSearchParams({ q, format: 'jsonv2', limit: '6', countrycodes: 'tr' })
      const l = (await getir(`https://nominatim.openstreetmap.org/search?${p}`)) as { display_name: string; lat: string; lon: string }[]
      return l.map((x) => ({ ad: x.display_name, lat: Number(x.lat), lon: Number(x.lon) }))
    }),
  )
}

const parca = (noktalar: Nokta[]): Promise<RotaParcasi> => {
  const k = noktalar.map((n) => `${n.lon.toFixed(5)},${n.lat.toFixed(5)}`).join(';')
  return onbellekli(`rota:${k}`, 30 * 86_400_000, () =>
    rotaSirasi(async () => {
      const v = (await getir(`https://routing.openstreetmap.de/routed-car/route/v1/driving/${k}?overview=full&geometries=geojson&steps=false`)) as {
        code: string
        routes?: { distance: number; geometry: { coordinates: [number, number][] } }[]
      }
      const r = v.routes?.[0]
      if (v.code !== 'Ok' || !r) throw new Error('Bu noktalar arasında rota bulunamadı')
      return { metre: Math.round(r.distance), cizgi: r.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]) }
    }),
  )
}

/** Dönüş ayrı hesaplanır: tek yönlü yollar yüzünden gidişle aynı olmayabilir. */
export async function rotaHesapla(noktalar: Nokta[], donusEkle: boolean): Promise<Rota> {
  const bas = performance.now()
  let basarili = false
  try {
    const gidis = await parca(noktalar)
    const donus = donusEkle ? await parca([...noktalar].reverse()) : null
    basarili = true
    return { gidis, donus, toplamMetre: gidis.metre + (donus?.metre ?? 0) }
  } finally {
    // Konumlar ize yazılmaz.
    izYaz({ tur: 'rota', sureMs: Math.round(performance.now() - bas), basarili, noktaSayisi: noktalar.length })
  }
}
