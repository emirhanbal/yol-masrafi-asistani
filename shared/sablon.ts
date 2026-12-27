import { bugun, haftaGunu, tumGunler } from './takvim.ts'

/** Gerçek forma yazılmış ya da elle geçmişe eklenmiş talep; sonraki ayın şablonu olur. */
export type GecmisTalep = {
  id: string
  kayit: string
  yil: number
  ay: number
  projeler: string[]
  gunler: string[]
  km: string
  tuketim: string
  litreKurus: number
  hgsKurus: number
  otoparkKurus: number
  toplamKurus: number
}

/** Şablondan sonraki ay; henüz başlamamış aya geçmez. */
export function sonrakiAy(yil: number, ay: number, gun = bugun()): { yil: number; ay: number } {
  const simdi = Number(gun.slice(0, 4)) * 12 + Number(gun.slice(5, 7)) - 1
  const n = Math.min(yil * 12 + ay, simdi)
  return { yil: Math.floor(n / 12), ay: (n % 12) + 1 }
}

/** Geçen talepte bir haftanın gününün yarıdan çoğu işaretliyse yeni ayda da o günler işaretlenir (tatiller atlanır). */
export function sablonGunleri(eski: { yil: number; ay: number; gunler: string[] }, yil: number, ay: number): string[] {
  return [0, 1, 2, 3, 4]
    .filter((g) => eski.gunler.filter((x) => haftaGunu(x) === g).length * 2 > tumGunler(eski.yil, eski.ay, g).length)
    .flatMap((g) => tumGunler(yil, ay, g))
    .sort()
}
