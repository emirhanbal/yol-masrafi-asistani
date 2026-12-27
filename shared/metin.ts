/** Karşılaştırma için: küçük harf, aksansız, tek boşluk. "Masraf Tipi *" -> "masraf tipi" */
export const sade = (s: string) =>
  s.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/[*:]/g, '').replace(/\s+/g, ' ').trim()

const ikililer = (s: string) => new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)))

/** Küçük puan daha iyi; uymuyorsa null. */
function puan(aday: string, sorgu: string): number | null {
  if (aday === sorgu) return 0
  if (aday.startsWith(sorgu)) return 1
  const kelimeler = aday.split(/[^\p{L}\p{N}]+/u)
  if (kelimeler.some((k) => k.startsWith(sorgu))) return 2
  if (aday.includes(sorgu)) return 3
  const parcalar = sorgu.split(' ')
  if (parcalar.length > 1 && parcalar.every((p) => aday.includes(p))) return 4
  // Yazım hatası: sorgu, adaydaki bir kelimeye yeterince benziyorsa.
  if (sorgu.length < 4) return null
  const a = ikililer(sorgu)
  const benzerlik = Math.max(
    ...[...kelimeler, aday].map((k) => {
      const b = ikililer(k)
      return (2 * [...a].filter((x) => b.has(x)).length) / (a.size + b.size || 1)
    }),
  )
  return benzerlik >= 0.5 ? 6 - benzerlik : null
}

/** Yazılana en uygun seçenekler önce gelir; boş sorguda listenin tamamı döner. */
export function oner(sorgu: string, liste: string[]): string[] {
  const s = sade(sorgu)
  if (!s) return liste
  return liste
    .map((ad, sira) => ({ ad, sira, p: puan(sade(ad), s) }))
    .filter((x) => x.p !== null)
    .sort((a, b) => a.p! - b.p! || a.sira - b.sira)
    .map((x) => x.ad)
}
