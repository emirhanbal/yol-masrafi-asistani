import { describe, expect, it } from 'vitest'
import { baglam, belgeOku, kalemleriTopla, sonucuDenetle, sureli, type ModelCagrisi, type OkumaIstegi } from '../server/agent.ts'

const GUNLER = ['2026-08-05', '2026-08-12']
const istek: OkumaIstegi = { veri: Buffer.from('x'), mime: 'image/png', tur: 'hgs', yil: 2026, ay: 8, gunler: GUNLER }
const kalemler = [
  { tarih: '2026-08-05', tutar: '47.50' },
  { tarih: '2026-08-06', tutar: '100.00' },
  { tarih: '2026-08-12', tutar: '47.50' },
]
const sonuc = (tutar: string, ek = {}) => ({ belge_turu: 'hgs', tarih: '', tutar, kalemler, guven: 'yuksek', uyarilar: [], ...ek })
const cagriAdimi = (name: string, args: Record<string, unknown>) => ({ type: 'function_call' as const, id: `c-${name}-${Math.random()}`, name, arguments: args })

/** Sırayla verilen adımları dönen sahte model; gelen istekleri kaydeder. */
function sahteModel(adimlar: (ReturnType<typeof cagriAdimi> | Error)[]) {
  const istekler: Parameters<ModelCagrisi>[0][] = []
  const cagri: ModelCagrisi = async (i) => {
    istekler.push(structuredClone(i))
    const a = adimlar.shift()
    if (!a) throw new Error('beklenmeyen çağrı')
    if (a instanceof Error) throw a
    return { steps: [a], usage: { total_tokens: 10 } }
  }
  return { cagri, istekler }
}

describe('tool’lar', () => {
  it('ofis günlerini ayırıp kuruşla toplar', () =>
    expect(kalemleriTopla({ kalemler }, GUNLER)).toEqual({
      kalem_sayisi: 3, isaretli_toplam: '95.00', tum_toplam: '195.00', ofis_gunu_disindaki_tarihler: ['2026-08-06'], tarihsiz_kalem: 0,
    }))
  it('kayan nokta birikmez', () =>
    expect(kalemleriTopla({ kalemler: Array(10).fill({ tarih: '', tutar: '0.10' }) }, []).tum_toplam).toBe('1.00'))
  it('belirsiz tutarı reddeder', () => expect(() => kalemleriTopla({ kalemler: [{ tarih: '', tutar: '1.742' }] }, [])).toThrow(/1. kalem/))
  it('toplamla uyuşmayan HGS sonucunu reddeder', () => expect(() => sonucuDenetle(sonuc('195.00'), istek)).toThrow(/uyuşmuyor/))
  it('ofis günü dışındaki otopark fişinde uyarır', () => {
    const r = sonucuDenetle(sonuc('120.00', { belge_turu: 'otopark', tarih: '2026-08-07', kalemler: [] }), { ...istek, tur: 'otopark' })
    expect(r.tutarKurus).toBe(12000)
    expect(r.uyarilar[0]).toContain('07.08.2026')
  })
})

describe('agent döngüsü', () => {
  it('topla > hatalı sonuç > düzeltilmiş sonuç', async () => {
    const m = sahteModel([cagriAdimi('kalemleri_topla', { kalemler }), cagriAdimi('sonuc_bildir', sonuc('195.00')), cagriAdimi('sonuc_bildir', sonuc('95.00'))])
    const r = await belgeOku(istek, { cagri: m.cagri, izsiz: true })
    expect(r).toMatchObject({ tutarKurus: 9500, belgeTuru: 'hgs', token: 30 })
    expect(r.uyarilar.join()).toContain('Ofis günü olmayan 1 geçiş (100,00 TL)')
    expect(m.istekler).toHaveLength(3)
    expect(m.istekler[0]).toMatchObject({ store: false, generation_config: { tool_choice: 'any' } })
    const son = (m.istekler[2]!.input as { type: string; is_error?: boolean }[]).at(-1)
    expect(son).toMatchObject({ type: 'function_result', is_error: true })
  })
  it('kota hatasında yedek modele geçer', async () => {
    const m = sahteModel([Object.assign(new Error('quota'), { status: 429 }), cagriAdimi('sonuc_bildir', sonuc('95.00'))])
    expect((await belgeOku(istek, { cagri: m.cagri, modeller: ['a', 'b'], izsiz: true })).model).toBe('b')
  })
  it('yanıt vermeyen modelde bekletmez, yedeğe geçer', async () => {
    const donan = await sureli(new Promise<never>(() => {}), 20).catch((h: Error) => h)
    expect(String(donan)).toContain('timeout')
    const m = sahteModel([donan as Error, cagriAdimi('sonuc_bildir', sonuc('95.00'))])
    expect((await belgeOku(istek, { cagri: m.cagri, modeller: ['a', 'b'], izsiz: true })).model).toBe('b')
  })
  it('kalıcı hatada yedek denemez', async () => {
    const m = sahteModel([Object.assign(new Error('API key not valid'), { status: 400 })])
    await expect(belgeOku(istek, { cagri: m.cagri, modeller: ['a', 'b'], izsiz: true })).rejects.toThrow('API key')
  })
  it('sonsuz döngüye girmez', async () => {
    const m = sahteModel(Array.from({ length: 20 }, () => cagriAdimi('kalemleri_topla', { kalemler })))
    await expect(belgeOku(istek, { cagri: m.cagri, izsiz: true })).rejects.toThrow('okunamadı')
    expect(m.istekler).toHaveLength(6)
  })
  it('bağlamda ofis günleri var', () => expect(baglam(istek)).toContain('2026-08-05, 2026-08-12'))
})
