import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'
import { kurusOku, kurusYaz, tl } from '../../shared/para.ts'
import type { KalemTuru } from '../../shared/masraf.ts'
import { api, type Okuma } from './api.ts'

export type FisKalemi = {
  id: string
  tur: KalemTuru
  tutar: string
  onayli: boolean
  gorselId?: string
  gorselAd?: string
  okunuyor?: boolean
  okuma?: Okuma
  /** HGS toplamı işaretli günlere göre hesaplandığı için okuma anındaki günler tutulur. */
  okumaGunleri?: string
  elleDegisti?: boolean
  hata?: string
}
type Baglam = { yil: number; ay: number; gunler: string[] }

const AD: Record<KalemTuru, string> = { hgs: 'HGS', otopark: 'Otopark' }
const gunAnahtari = (g: string[]) => [...g].sort().join()
export const gunlerDegisti = (k: FisKalemi, gunler: string[]) => k.tur === 'hgs' && !!k.okuma && !k.elleDegisti && k.okumaGunleri !== gunAnahtari(gunler)
/** Günler değiştiyse eski onay geçersizdir. */
export const gecerliOnay = (k: FisKalemi, gunler: string[]) => k.onayli && !gunlerDegisti(k, gunler) && !!kurusOku(k.tutar)

type P = {
  kalemler: FisKalemi[]
  degis: (f: (k: FisKalemi[]) => FisKalemi[]) => void
  ilkGorsel: string | null
  ilkSec: (id: string) => void
  baglam: Baglam
  okumaVar: boolean
}

export function Fisler({ kalemler, degis, ilkGorsel, ilkSec, baglam, okumaVar }: P) {
  const [hata, setHata] = useState('')
  const dosya = useRef<HTMLInputElement>(null)
  const tur = useRef<KalemTuru>('hgs')
  const guncelle = (id: string, d: Partial<FisKalemi>) => degis((l) => l.map((k) => (k.id === id ? { ...k, ...d } : k)))
  const gorselliler = kalemler.filter((k) => k.gorselId)
  const ilk = gorselliler.some((k) => k.gorselId === ilkGorsel) ? ilkGorsel : gorselliler[0]?.gorselId

  const oku = async (k: FisKalemi) => {
    const gunler = baglam.gunler
    guncelle(k.id, { okunuyor: true, hata: undefined, onayli: false })
    try {
      const okuma = await api.oku({ gorselId: k.gorselId!, tur: k.tur, ...baglam })
      guncelle(k.id, { okunuyor: false, okuma, okumaGunleri: gunAnahtari(gunler), elleDegisti: false, tutar: okuma.tutarKurus ? kurusYaz(okuma.tutarKurus) : '' })
    } catch (h) {
      guncelle(k.id, { okunuyor: false, hata: (h as Error).message })
    }
  }

  const yukle = async (dosyalar: File[]) => {
    if (!dosyalar.length) return
    setHata('')
    try {
      const t = tur.current
      const yeni: FisKalemi[] = (await api.yukle(dosyalar)).map((g) => ({ id: crypto.randomUUID(), tur: t, tutar: '', onayli: false, gorselId: g.id, gorselAd: g.ad }))
      degis((l) => [...l, ...yeni])
      // Ücretsiz kota dolmasın diye sırayla okunur.
      if (okumaVar) for (const k of yeni) await oku(k)
    } catch (h) {
      setHata((h as Error).message)
    }
  }
  const sil = (k: FisKalemi) => {
    degis((l) => l.filter((x) => x.id !== k.id))
    if (k.gorselId) void api.gorselSil(k.gorselId).catch(() => {})
  }

  return (
    <>
      <input ref={dosya} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => { void yukle([...(e.target.files ?? [])]); e.target.value = '' }} />
      <div className="fis-ekle">
        {(['hgs', 'otopark'] as const).map((t) => (
          <div key={t} className={`fis-tur ${t}`}>
            <button type="button" className="dugme" onClick={() => { tur.current = t; dosya.current!.click() }}>{AD[t]} görseli ekle</button>
            <button type="button" className="baglanti" onClick={() => degis((l) => [...l, { id: crypto.randomUUID(), tur: t, tutar: '', onayli: false }])}>Tutarı elle yaz</button>
          </div>
        ))}
      </div>
      {okumaVar
        ? <p className="ipucu">Görseller okunmak için Google Gemini’ye gönderilir. Ücretsiz kotada Google bu içeriği ürünlerini geliştirmek için kullanabilir; istemiyorsan tutarı elle yaz.</p>
        : <p className="uyari">Otomatik okuma kapalı: .env dosyasında GEMINI_API_KEY yok. Görsel ekleyip tutarı elle yazabilirsin.</p>}
      {hata && <p className="uyari kirmizi" role="alert">{hata}</p>}
      <ul className="fisler">
        <AnimatePresence initial={false}>
          {kalemler.map((k) => {
            const onayli = gecerliOnay(k, baglam.gunler)
            const eski = gunlerDegisti(k, baglam.gunler)
            return (
              <motion.li key={k.id} layout className={`fis ${k.tur} ${onayli ? 'onayli' : ''}`} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
                {k.gorselId && (
                  <a className={`kucuk ${k.okunuyor ? 'taraniyor' : ''}`} href={`/api/gorsel/${k.gorselId}`} target="_blank" rel="noreferrer" title="Görseli aç">
                    {k.gorselId.endsWith('.pdf') ? <span>PDF</span> : <img src={`/api/gorsel/${k.gorselId}`} alt={k.gorselAd ?? 'Fiş'} />}
                  </a>
                )}
                <div className="fis-ic">
                  <div className="fis-bas">
                    <b>{AD[k.tur]}</b>
                    <span className="dosya-adi">{k.gorselAd ?? 'Elle giriş'}</span>
                    <button type="button" className="ikon" onClick={() => sil(k)} aria-label={`${AD[k.tur]} kaydını sil`}>×</button>
                  </div>
                  {k.okunuyor ? <p className="ipucu" role="status">Tutar okunuyor…</p> : (
                    <div className="satir sik">
                      <span className="birimli"><input aria-label="Tutar" inputMode="decimal" value={k.tutar} placeholder="0,00" onChange={(e) => guncelle(k.id, { tutar: e.target.value, onayli: false, elleDegisti: true })} /><i>TL</i></span>
                      {onayli ? <button type="button" className="dugme yesil" onClick={() => guncelle(k.id, { onayli: false })}>Onaylandı ✓</button>
                        : eski ? <button type="button" className="dugme" onClick={() => void oku(k)}>Yeniden oku</button>
                        : <button type="button" className="dugme" disabled={!kurusOku(k.tutar)} onClick={() => guncelle(k.id, { onayli: true })}>Tutarı onayla</button>}
                      {k.gorselId && okumaVar && !k.okuma && <button type="button" className="baglanti" onClick={() => void oku(k)}>Otomatik oku</button>}
                    </div>
                  )}
                  {eski && <p className="uyari">Ofis günlerin değişti. Bu dökümü yeni günlere göre yeniden oku ya da tutarı elle yaz.</p>}
                  {k.hata && <p className="uyari kirmizi">{k.hata}</p>}
                  {k.okuma && !k.okunuyor && (
                    <>
                      {k.okuma.guven !== 'yuksek' && <p className="uyari">Okumadan emin değilim. Görselle karşılaştır.</p>}
                      {k.okuma.uyarilar.map((u) => <p key={u} className="uyari">{u}</p>)}
                      {k.okuma.kalemler.length > 1 && (
                        <details><summary>{k.okuma.kalemler.length} kalem okundu</summary>
                          <ul className="kalemler">{k.okuma.kalemler.map((x, i) => <li key={i} className={x.isaretliGun ? '' : 'disarida'}>{x.tarih?.split('-').reverse().join('.') ?? 'tarihsiz'} <b>{tl(x.tutarKurus)}</b></li>)}</ul>
                        </details>
                      )}
                    </>
                  )}
                  {k.gorselId && (
                    <label className="kutucuk"><input type="radio" name="ilk" checked={ilk === k.gorselId} onChange={() => ilkSec(k.gorselId!)} /> Forma bu görsel yüklensin</label>
                  )}
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {gorselliler.length > 1 && <p className="ipucu">Form tek görsel alıyor. Kalan {gorselliler.length - 1} görseli talebi güncelleyerek sen eklersin.</p>}
    </>
  )
}
