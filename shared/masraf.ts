import { gunlukYakitKurus, ondalikOku, tl } from './para.ts'
import { AYLAR, bugun, trTarih } from './takvim.ts'

export type KalemTuru = 'hgs' | 'otopark'
export type Kalem = { tur: KalemTuru; tutarKurus: number; onayli: boolean }

export type MasrafGirdisi = {
  yil: number
  ay: number
  projeler: string[]
  gunler: string[]
  km: string
  tuketim: string
  litreKurus: number
  kalemler: Kalem[]
}

export type MasrafSonucu = {
  gunlukKurus: number
  yakitKurus: number
  hgsKurus: number
  otoparkKurus: number
  toplamKurus: number
  baslik: string
  aciklama: string
  eksikler: string[]
}

export type FormVerisi = {
  baslik: string
  masrafGrubu: string
  masrafTipi: string
  proje: string
  documentNumber: string
  firmaAdi: string
  tarih: string
  paraBirimi: string
  toplamKurus: number
  aciklama: string
}

/** ["A","B","C"] -> "A, B ve C" */
export const veIleBirlestir = (l: string[]) => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} ve ${l.at(-1)}`)

/** "A, B ve C" ya da "A ve B" -> ayrı projeler. Adında virgül ya da "ve" geçen bilinen projeler bölünmez. */
export function projeleriAyir(metin: string, bilinen: string[] = []): string[] {
  const korunan: string[] = []
  let m = metin
  for (const b of bilinen.filter((x) => /[,;]|\sve\s/i.test(x)).sort((x, y) => y.length - x.length)) {
    const i = m.toLocaleLowerCase('tr').indexOf(b.toLocaleLowerCase('tr'))
    if (i < 0) continue
    m = `${m.slice(0, i)}{{${korunan.push(b) - 1}}}${m.slice(i + b.length)}`
  }
  return m.split(/\s*[,;\n]\s*|\s+ve\s+/i).map((p) => p.replace(/\{\{(\d+)\}\}/g, (_, n) => korunan[Number(n)]!).trim()).filter(Boolean)
}

const sayiYaz = (s: string) => s.trim().replace('.', ',')

export function hesapla(g: MasrafGirdisi): MasrafSonucu {
  const gunler = [...new Set(g.gunler)].sort()
  const gunlukKurus = gunlukYakitKurus(g.km, g.tuketim, g.litreKurus)
  const yakitKurus = gunlukKurus * gunler.length
  // Onaylanmamış tutar hiçbir toplama girmez.
  const topla = (tur: KalemTuru) => g.kalemler.filter((k) => k.onayli && k.tur === tur).reduce((t, k) => t + k.tutarKurus, 0)
  const hgsKurus = topla('hgs')
  const otoparkKurus = topla('otopark')
  const toplamKurus = yakitKurus + hgsKurus + otoparkKurus

  const eksikler: string[] = []
  if (!g.projeler.length) eksikler.push('Proje adını yaz')
  if (!gunler.length) eksikler.push('Ofis günlerini işaretle')
  if (!ondalikOku(g.km, 3)) eksikler.push('Günlük km gir')
  if (!ondalikOku(g.tuketim, 5)) eksikler.push('Tüketimi gir')
  if (!g.litreKurus) eksikler.push('Yakıt fiyatını seç')

  const parcalar: string[] = []
  if (gunler.length && gunlukKurus) {
    parcalar.push(
      `${gunler.map(trTarih).join(', ')} ${gunler.length > 1 ? 'tarihleri' : 'tarihi'} için ofise gidiş yakıt masrafı: ` +
        `${sayiYaz(g.km)} km × ${sayiYaz(g.tuketim)} L/km × ${tl(g.litreKurus)} = ${tl(gunlukKurus)} günlük. ` +
        `${gunler.length} gün = ${tl(yakitKurus)}`,
    )
  }
  if (hgsKurus) parcalar.push(`HGS = ${tl(hgsKurus)}`)
  if (otoparkKurus) parcalar.push(`OTOPARK = ${tl(otoparkKurus)}`)
  if (parcalar.length) parcalar.push(`TOPLAM = ${tl(toplamKurus)}`)

  return {
    gunlukKurus,
    yakitKurus,
    hgsKurus,
    otoparkKurus,
    toplamKurus,
    baslik: `${AYLAR[g.ay - 1]} ayı ${veIleBirlestir(g.projeler)} Ofis Günü Masrafı`.replace(/\s+/g, ' '),
    aciklama: parcalar.join(' || '),
    eksikler,
  }
}

/** Forma yazılacak alanlar. Tarih = talebin girildiği gün. */
export function formVerisi(g: MasrafGirdisi, tarih = bugun()): FormVerisi {
  const s = hesapla(g)
  return {
    baslik: s.baslik,
    masrafGrubu: 'Ulaşım',
    masrafTipi: 'Aylık yol masrafı',
    proje: g.projeler[0] ?? '',
    documentNumber: '',
    firmaAdi: '',
    tarih,
    paraBirimi: 'TL',
    toplamKurus: s.toplamKurus,
    aciklama: s.aciklama,
  }
}
