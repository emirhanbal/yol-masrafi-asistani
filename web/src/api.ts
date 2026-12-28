import type { Okuma } from '../../server/agent.ts'
import type { Hafiza, Iz, Nokta, ProjeListesi } from '../../server/depo.ts'
import type { FormDurumu } from '../../server/form.ts'
import type { Rota } from '../../server/harita.ts'
import type { YakitOzeti } from '../../server/yakit.ts'
import type { KalemTuru, MasrafGirdisi } from '../../shared/masraf.ts'
import type { GecmisTalep } from '../../shared/sablon.ts'

export type HatirlatmaDurumu = { destek: boolean; acik: boolean; sonraki: string; saat: string }
export type { FormDurumu, Hafiza, Iz, Nokta, Okuma, ProjeListesi, Rota, YakitOzeti }

async function iste<T>(yol: string, secenek?: RequestInit): Promise<T> {
  let y: Response
  try {
    y = await fetch(`/api${yol}`, secenek)
  } catch {
    throw new Error('Uygulamanın sunucusu kapalı. "npm start" ile yeniden aç.')
  }
  const v = await y.json().catch(() => ({ hata: `Sunucu hatası (${y.status})` }))
  if (!y.ok) throw new Error(v.hata)
  return v as T
}
const gonder = <T>(yol: string, govde: unknown, method = 'POST') =>
  iste<T>(yol, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(govde) })

export const api = {
  durum: () => iste<{ okumaVar: boolean; formUrlVar: boolean; model: string }>('/durum'),
  hafiza: () => iste<Hafiza>('/hafiza'),
  hafizaYaz: (d: Partial<Hafiza>) => gonder<Hafiza>('/hafiza', d, 'PUT'),
  projeler: () => iste<ProjeListesi>('/projeler'),
  gecmis: () => iste<GecmisTalep[]>('/gecmis'),
  gecmisEkle: (g: MasrafGirdisi) => gonder<GecmisTalep[]>('/gecmis', g),
  gecmisSil: (id: string) => iste<GecmisTalep[]>(`/gecmis/${id}`, { method: 'DELETE' }),
  hatirlatma: () => iste<HatirlatmaDurumu>('/hatirlatma'),
  hatirlatmaYaz: (acik: boolean) => gonder<HatirlatmaDurumu>('/hatirlatma', { acik }, 'PUT'),
  hatirlatmaDene: () => gonder<HatirlatmaDurumu>('/hatirlatma/dene', {}),
  izler: () => iste<Iz[]>('/izler'),
  ilceler: (il: string) => iste<{ id: string; ad: string }[]>(`/ilceler?il=${il}`),
  yakit: (p: { yil: number; ay: number; il: string; ilce: string; yakit: string }) =>
    iste<YakitOzeti>(`/yakit?${new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)]))}`),
  adres: (q: string) => iste<Nokta[]>(`/adres?${new URLSearchParams({ q })}`),
  rota: (noktalar: Nokta[], donus: boolean) => gonder<Rota>('/rota', { noktalar, donus }),
  yukle: (dosyalar: File[]) => {
    const f = new FormData()
    dosyalar.forEach((d) => f.append('dosya', d))
    return iste<{ id: string; ad: string }[]>('/gorsel', { method: 'POST', body: f })
  },
  gorselSil: (id: string) => iste(`/gorsel/${id}`, { method: 'DELETE' }),
  oku: (p: { gorselId: string; tur: KalemTuru; yil: number; ay: number; gunler: string[] }) => gonder<Okuma>('/oku', p),
  formBaslat: (girdi: MasrafGirdisi, gorselId: string | null, hedef: 'gercek' | 'sahte') => gonder<FormDurumu>('/form/baslat', { girdi, gorselId, hedef }),
  formDurum: () => iste<FormDurumu>('/form/durum'),
  formProje: (secim: string | null) => gonder<FormDurumu>('/form/proje', { secim }),
  formKapat: () => gonder<FormDurumu>('/form/kapat', {}),
}
