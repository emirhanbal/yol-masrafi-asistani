import type { AddressInfo } from 'node:net'
import { expect, it } from 'vitest'
import { bildirimXml, hatirlatilacakAy, sonrakiGun } from '../server/hatirlatma.ts'
import { uygulamaKur } from '../server/uygulama.ts'
import { sonIsGunu } from '../shared/takvim.ts'

it('ayın son iş günü hafta sonu ve tatilleri atlar', () => {
  expect(sonIsGunu(2026, 12)).toBe('2026-12-31')
  expect(sonIsGunu(2026, 10)).toBe('2026-10-30')
  // 31.10.2027 Pazar, 29.10.2027 Cuma Cumhuriyet Bayramı, 28 Ekim yarım gün sayılır.
  expect(sonIsGunu(2027, 10)).toBe('2027-10-28')
})

it('yalnızca gerektiğinde ve ayda bir kez hatırlatır', () => {
  expect(hatirlatilacakAy('2026-12-30', [], '')).toBeNull()
  expect(hatirlatilacakAy('2026-12-31', [], '')).toEqual({ yil: 2026, ay: 12 })
  expect(hatirlatilacakAy('2026-12-31', [{ yil: 2026, ay: 12 }], '')).toBeNull()
  expect(hatirlatilacakAy('2026-12-31', [], '2026-12')).toBeNull()
  // Son iş günü bilgisayar kapalıydı: yeni ayın ilk haftasında telafi.
  expect(hatirlatilacakAy('2027-01-04', [], '2026-11')).toEqual({ yil: 2026, ay: 12 })
  expect(hatirlatilacakAy('2027-01-08', [], '2026-11')).toBeNull()
  expect(sonrakiGun('2026-12-28')).toBe('2026-12-31')
  expect(sonrakiGun('2026-11-30')).toBe('2026-11-30')
  expect(sonrakiGun('2026-10-31')).toBe('2026-11-30')
})

it('bildirim metni ay adını taşır ve yalnızca yerel uygulamayı açar', () => {
  const x = bildirimXml({ yil: 2026, ay: 12 })
  expect(x).toContain('Aralık 2026')
  expect([...x.matchAll(/(?:launch|arguments)="([^"]+)"/g)].map((m) => m[1]).filter((a) => a !== 'dismiss').every((a) => a!.startsWith('file:///') && a!.endsWith('baslat.cmd'))).toBe(true)
})

it('uç nokta hatırlatmayı açar, dener ve kapatır', async () => {
  const olan: string[] = []
  let acik = false
  const { app } = uygulamaKur({ zamanlayici: { destek: true, acikMi: async () => acik, ac: async () => { acik = true; olan.push('ac') }, kapat: async () => { acik = false; olan.push('kapat') }, dene: async () => olan.push('dene') } })
  const s = await new Promise<ReturnType<typeof app.listen>>((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)) })
  const iste = (yol: string, method: string, g: unknown) => fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/api/hatirlatma${yol}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(g) })
  expect((await iste('/dene', 'POST', {})).ok).toBe(false)
  expect(await (await iste('', 'PUT', { acik: true })).json()).toMatchObject({ acik: true, saat: '10:00' })
  await iste('', 'PUT', { acik: true })
  expect((await iste('/dene', 'POST', {})).ok).toBe(true)
  expect(await (await iste('', 'PUT', { acik: false })).json()).toMatchObject({ acik: false })
  expect(olan).toEqual(['ac', 'dene', 'kapat'])
  s.close()
})
