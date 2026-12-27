// Bütün para hesapları kuruş (tam sayı) ile yapılır.

/** "1.537,60", "1537.6", "96,10 TL" gibi yazımları ölçekli tam sayıya çevirir. Anlaşılmazsa null. */
export function ondalikOku(metin: string | number, basamak: number): number | null {
  let s = String(metin).replace(/(TL|TRY|₺|\s|\u00a0)/gi, '')
  if (!/^\d[\d.,]*$/.test(s)) return null
  const virgul = s.lastIndexOf(',')
  const nokta = s.lastIndexOf('.')
  if (virgul >= 0 && nokta >= 0) {
    // Sonda duran ayraç ondalık, diğeri binliktir.
    const binlik = virgul > nokta ? '.' : ','
    s = s.split(binlik).join('')
    s = s.replace(',', '.')
  } else if (virgul >= 0) {
    if (s.indexOf(',') !== virgul) return null
    s = s.replace(',', '.')
  } else if (nokta >= 0 && (s.indexOf('.') !== nokta || (basamak === 2 && /^[1-9]\d{0,2}\.\d{3}$/.test(s)))) {
    // Parada "1.742" bin yedi yüz kırk ikidir.
    if (!/^\d{1,3}(\.\d{3})+$/.test(s)) return null
    s = s.split('.').join('')
  }
  const e = /^(\d+)(?:\.(\d*))?$/.exec(s)
  if (!e) return null
  const kesir = e[2] ?? ''
  const olcek = 10 ** basamak
  let sonuc = Number(e[1]) * olcek + Number(kesir.slice(0, basamak).padEnd(basamak, '0') || 0)
  if (Number(kesir[basamak] ?? 0) >= 5) sonuc += 1
  return Number.isSafeInteger(sonuc) ? sonuc : null
}

export const kurusOku = (metin: string | number) => ondalikOku(metin, 2)

/** 153760 -> "1.537,60" */
export function kurusYaz(kurus: number): string {
  const isaret = kurus < 0 ? '-' : ''
  const m = Math.abs(Math.round(kurus))
  const lira = String(Math.floor(m / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${isaret}${lira},${String(m % 100).padStart(2, '0')}`
}

export const tl = (kurus: number) => `${kurusYaz(kurus)} TL`

/** Günlük yakıt = km × L/km × TL/L; tek yuvarlama en sonda, kuruşa. */
export function gunlukYakitKurus(km: string | number, tuketim: string | number, litreKurus: number): number {
  const m = ondalikOku(km, 3)
  const t = ondalikOku(tuketim, 5)
  if (m === null || t === null) return 0
  const bolen = 100_000_000n
  return Number((BigInt(m) * BigInt(t) * BigInt(litreKurus) + bolen / 2n) / bolen)
}
