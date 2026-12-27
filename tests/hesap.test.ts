import { describe, expect, it } from 'vitest'
import { formVerisi, hesapla, projeleriAyir, veIleBirlestir, type MasrafGirdisi } from '../shared/masraf.ts'
import { oner } from '../shared/metin.ts'
import { sablonGunleri, sonrakiAy } from '../shared/sablon.ts'
import { gunlukYakitKurus, kurusOku, kurusYaz } from '../shared/para.ts'
import { bugun, haftaGunu, isGunu, tumGunler } from '../shared/takvim.ts'

const ornek: MasrafGirdisi = {
  yil: 2026,
  ay: 8,
  projeler: ['ÖRNEK'],
  gunler: ['2026-08-26', '2026-08-05', '2026-08-12', '2026-08-19'],
  km: '50',
  tuketim: '0,08',
  litreKurus: 9610,
  kalemler: [
    { tur: 'hgs', tutarKurus: 94200, onayli: true },
    { tur: 'otopark', tutarKurus: 80000, onayli: true },
  ],
}

describe('para', () => {
  it.each([
    ['1.537,60', 153760], ['1537.60', 153760], ['1,537.60', 153760], ['96,10 TL', 9610], ['1.742', 174200],
    ['0,5', 50], ['₺ 12', 1200], ['1.234.567,89', 123456789], ['0.125', 13],
  ])('%s okunur', (m, k) => expect(kurusOku(m)).toBe(k))
  it.each(['', 'abc', '-5', '1,2,3', '1.23.4'])('"%s" reddedilir', (m) => expect(kurusOku(m)).toBeNull())
  it('yazım', () => {
    expect(kurusYaz(153760)).toBe('1.537,60')
    expect(kurusYaz(5)).toBe('0,05')
  })
  it('kayan nokta hatası yok, yarım kuruş yukarı yuvarlanır', () => {
    expect(gunlukYakitKurus('50', '0,08', 9610)).toBe(38440)
    expect(gunlukYakitKurus('1', '0,5', 1)).toBe(1)
    expect(gunlukYakitKurus('42,7', '0,065', 7434)).toBe(20633)
  })
})

describe('INTENT örneği', () => {
  const s = hesapla(ornek)
  it('4 × 384,40 = 1.537,60 ve + 1.742,00 = 3.279,60', () => {
    expect(s.gunlukKurus).toBe(38440)
    expect(s.yakitKurus).toBe(153760)
    expect(s.hgsKurus + s.otoparkKurus).toBe(174200)
    expect(s.toplamKurus).toBe(327960)
  })
  it('açıklama AGENTS.md örneğiyle aynı', () =>
    expect(s.aciklama).toBe(
      '05.08.2026, 12.08.2026, 19.08.2026, 26.08.2026 tarihleri için ofise gidiş yakıt masrafı: 50 km × 0,08 L/km × 96,10 TL = 384,40 TL günlük. 4 gün = 1.537,60 TL || HGS = 942,00 TL || OTOPARK = 800,00 TL || TOPLAM = 3.279,60 TL',
    ))
  it('başlık', () => {
    expect(s.baslik).toBe('Ağustos ayı ÖRNEK Ofis Günü Masrafı')
    expect(hesapla({ ...ornek, projeler: ['A', 'B'] }).baslik).toBe('Ağustos ayı A ve B Ofis Günü Masrafı')
  })
  it('onaylanmayan tutar toplama girmez', () =>
    expect(hesapla({ ...ornek, kalemler: [{ tur: 'hgs', tutarKurus: 99999, onayli: false }] }).toplamKurus).toBe(153760))
  it('form alanları', () => {
    const f = formVerisi({ ...ornek, projeler: ['A', 'B'] }, '2026-09-01')
    expect(f).toMatchObject({
      proje: 'A', masrafGrubu: 'Ulaşım', masrafTipi: 'Aylık yol masrafı', paraBirimi: 'TL', tarih: '2026-09-01',
      documentNumber: '', firmaAdi: '', toplamKurus: 327960,
    })
  })
})

describe('projeler', () => {
  it('ayrılır ve birleşir', () => {
    expect(projeleriAyir('A, B ve C')).toEqual(['A', 'B', 'C'])
    expect(projeleriAyir('Vega')).toEqual(['Vega'])
    expect(veIleBirlestir(['A', 'B', 'C'])).toBe('A, B ve C')
  })
  it('adında "ve" ya da virgül geçen bilinen proje bölünmez', () => {
    const bilinen = ['Köprü ve Yol', 'Köprü', 'Liman, 2. Etap']
    expect(projeleriAyir('köprü ve yol ve Vega', bilinen)).toEqual(['Köprü ve Yol', 'Vega'])
    expect(projeleriAyir('Liman, 2. Etap', bilinen)).toEqual(['Liman, 2. Etap'])
  })
  it('öneriler: en uygun önce, aksan ve yazım hatası tolere edilir', () => {
    const l = ['Kuzey Depo', 'Eski Köprü', 'Köprü Bakım', 'Işıklı Vadi', 'Mavi Vadi']
    expect(oner('', l)).toEqual(l)
    expect(oner('kopru', l)).toEqual(['Köprü Bakım', 'Eski Köprü'])
    expect(oner('ISIK', l)).toEqual(['Işıklı Vadi'])
    expect(oner('vadi mavi', l)[0]).toBe('Mavi Vadi')
    expect(oner('kuzay', l)).toEqual(['Kuzey Depo'])
    expect(oner('zzz', l)).toEqual([])
  })
})

describe('şablon', () => {
  it('sonraki aya geçer, gelecek aya geçmez', () => {
    expect(sonrakiAy(2026, 8, '2026-10-02')).toEqual({ yil: 2026, ay: 9 })
    expect(sonrakiAy(2026, 12, '2027-01-05')).toEqual({ yil: 2027, ay: 1 })
    expect(sonrakiAy(2026, 12, '2026-12-27')).toEqual({ yil: 2026, ay: 12 })
  })
  it('günler geçen ayın düzenini izler, tatili atlar', () => {
    const agustos = { yil: 2026, ay: 8, gunler: ['2026-08-05', '2026-08-12', '2026-08-26', '2026-08-13'] }
    expect(sablonGunleri(agustos, 2026, 9)).toEqual(['2026-09-02', '2026-09-09', '2026-09-16', '2026-09-23', '2026-09-30'])
    expect(sablonGunleri({ yil: 2026, ay: 9, gunler: tumGunler(2026, 9, 3) }, 2026, 10)).not.toContain('2026-10-29')
  })
})

describe('takvim', () => {
  it('Ağustos 2026 çarşambaları', () =>
    expect(tumGunler(2026, 8, 2)).toEqual(['2026-08-05', '2026-08-12', '2026-08-19', '2026-08-26']))
  it('28 Ekim (yarım gün) sayılır, 29 Ekim sayılmaz', () => {
    expect(tumGunler(2026, 10, 2)).toContain('2026-10-28')
    expect(tumGunler(2026, 10, 3)).not.toContain('2026-10-29')
  })
  it('çarşambaya denk gelen tam tatiller atlanır', () => {
    expect(tumGunler(2026, 7, 2)).not.toContain('2026-07-15')
    expect(tumGunler(2026, 5, 2)).not.toContain('2026-05-27')
    expect(tumGunler(2027, 5, 2)).not.toContain('2027-05-19')
  })
  it('hafta sonu iş günü değil', () => {
    expect(tumGunler(2026, 8, 5)).toEqual([])
    expect(isGunu('2026-08-08')).toBe(false)
  })
  it('artık yıl ve hafta günü', () => {
    expect(haftaGunu('2028-02-29')).toBe(1)
    expect(tumGunler(2028, 2, 1)).toContain('2028-02-29')
  })
  it('bugün yerel saate göre', () => expect(bugun(new Date(2026, 0, 3, 0, 5))).toBe('2026-01-03'))
})
