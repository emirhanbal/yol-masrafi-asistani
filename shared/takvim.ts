import tatiller from './tatiller.json' with { type: 'json' }

export type Tatil = { tarih: string; ad: string; yarim?: boolean }

export const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
/** 0 = Pazartesi */
export const GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']

const yillar = tatiller.yillar as Record<string, Tatil[]>

export const tatilVerisiVar = (yil: number) => String(yil) in yillar
export const tatilBul = (tarih: string): Tatil | undefined => yillar[tarih.slice(0, 4)]?.find((t) => t.tarih === tarih)

export const isoTarih = (yil: number, ay: number, gun: number) =>
  `${yil}-${String(ay).padStart(2, '0')}-${String(gun).padStart(2, '0')}`

/** "2026-08-05" -> "05.08.2026" */
export const trTarih = (iso: string) => iso.split('-').reverse().join('.')

/** Saat diliminden etkilenmeden haftanın günü; 0 = Pazartesi */
export const haftaGunu = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7

export const ayGunleri = (yil: number, ay: number) =>
  Array.from({ length: new Date(Date.UTC(yil, ay, 0)).getUTCDate() }, (_, i) => isoTarih(yil, ay, i + 1))

/** Hafta sonu ve tam gün tatil değilse iş günüdür; yarım gün tatiller sayılır. */
export function isGunu(iso: string): boolean {
  if (haftaGunu(iso) > 4) return false
  const t = tatilBul(iso)
  return !t || t.yarim === true
}

/** Ayın son iş günü; hafta sonu ve tam gün tatiller atlanır. */
export const sonIsGunu = (yil: number, ay: number) => ayGunleri(yil, ay).findLast(isGunu)!

/** Ör. o aydaki tüm çarşambalar (gun = 2), tatiller atlanmış. */
export const tumGunler = (yil: number, ay: number, gun: number) =>
  ayGunleri(yil, ay).filter((g) => haftaGunu(g) === gun && isGunu(g))

/** Bilgisayarın yerel saatine göre bugün */
export function bugun(simdi = new Date()): string {
  return isoTarih(simdi.getFullYear(), simdi.getMonth() + 1, simdi.getDate())
}
