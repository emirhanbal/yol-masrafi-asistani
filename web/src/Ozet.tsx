import { AnimatePresence, motion, useSpring, useTransform } from 'motion/react'
import { useEffect, useState, type RefObject } from 'react'
import { formVerisi, type MasrafGirdisi, type MasrafSonucu } from '../../shared/masraf.ts'
import { kurusYaz, tl } from '../../shared/para.ts'
import { bugun, trTarih } from '../../shared/takvim.ts'
import { Hatirlatma } from './Hatirlatma.tsx'
import { api, type FormDurumu, type Hafiza } from './api.ts'

type P = {
  girdi: MasrafGirdisi
  sonuc: MasrafSonucu
  bekleyen: number
  gorselId: string | null
  formUrlVar: boolean
  hafiza: Hafiza | null
  hafizaYaz: (d: Partial<Hafiza>) => void
  basladi: RefObject<number>
  sifirla: () => void
  temizle: () => void
  gercekBasladi: () => void
  gercekBitti: () => void
}

function Tutar({ kurus }: { kurus: number }) {
  const s = useSpring(kurus, { stiffness: 320, damping: 34, restDelta: 1 })
  useEffect(() => s.set(kurus), [kurus, s])
  const metin = useTransform(s, (v) => kurusYaz(Math.round(v)))
  return <><motion.span aria-hidden="true">{metin}</motion.span><span className="gizli">{kurusYaz(kurus)}</span></>
}

function Kopyala({ metin, ad }: { metin: string; ad: string }) {
  const [oldu, setOldu] = useState(false)
  return (
    <button type="button" className="baglanti" disabled={!metin} aria-label={`${ad} kopyala`} onClick={() => void navigator.clipboard.writeText(metin).then(() => { setOldu(true); setTimeout(() => setOldu(false), 1500) })}>
      {oldu ? 'Kopyalandı ✓' : 'Kopyala'}
    </button>
  )
}

export function Ozet({ girdi, sonuc, bekleyen, gorselId, formUrlVar, hafiza, hafizaYaz, basladi, sifirla, temizle, gercekBasladi, gercekBitti }: P) {
  const [form, setForm] = useState<FormDurumu | null>(null)
  const [hata, setHata] = useState('')
  const v = formVerisi(girdi)
  const calisiyor = !!form && !['bos', 'bitti', 'hata'].includes(form.asama)

  useEffect(() => {
    if (!calisiyor) return
    const z = setInterval(() => {
      api.formDurum().then((d) => {
        setForm(d)
        if (d.asama === 'bitti' && !d.sahte && hafiza) {
          gercekBitti()
          hafizaYaz({ sureler: [...hafiza.sureler, { tarih: bugun(), saniye: Math.round((Date.now() - basladi.current) / 1000) }].slice(-24) })
        }
      }).catch((h: Error) => { setHata(h.message); setForm(null) })
    }, 700)
    return () => clearInterval(z)
  }, [calisiyor, hafiza])

  const doldur = async (hedef: 'gercek' | 'sahte') => {
    setHata('')
    try {
      // Yalnızca gerçek talepteki proje adları hafızaya yazılır.
      if (hedef === 'gercek') hafizaYaz({ sonProjeler: girdi.projeler })
      setForm(await api.formBaslat(girdi, gorselId, hedef))
      if (hedef === 'gercek') gercekBasladi()
    } catch (h) {
      setHata((h as Error).message)
    }
  }
  const engel = sonuc.eksikler.length > 0
  const son = hafiza?.sureler.at(-1)

  return (
    <aside className="ozet">
      <motion.div className="makbuz" initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 18 }}>
        <h2>Masraf özeti</h2>
        <dl className="dokum">
          <div><dt>Yakıt <small>{girdi.gunler.length} gün × {kurusYaz(sonuc.gunlukKurus)}</small></dt><dd>{kurusYaz(sonuc.yakitKurus)}</dd></div>
          <div><dt>HGS</dt><dd>{kurusYaz(sonuc.hgsKurus)}</dd></div>
          <div><dt>Otopark</dt><dd>{kurusYaz(sonuc.otoparkKurus)}</dd></div>
        </dl>
        <p className="toplam"><span>Toplam</span><strong><Tutar kurus={sonuc.toplamKurus} /> TL</strong></p>
        {bekleyen > 0 && <p className="uyari">{bekleyen} tutar onayını bekliyor; toplama girmedi.</p>}
        <div className="metin"><div><b>Başlık</b><Kopyala metin={sonuc.baslik} ad="Başlığı" /></div><p>{girdi.projeler.length ? sonuc.baslik : 'Proje adını yazınca oluşur.'}</p></div>
        <div className="metin"><div><b>Açıklama</b><Kopyala metin={sonuc.aciklama} ad="Açıklamayı" /></div><p>{sonuc.aciklama || 'Gün, km ve fiyat girilince oluşur.'}</p></div>
        <details><summary>Forma yazılacak diğer alanlar</summary>
          <dl className="dokum kucuk-dokum">
            {[['Masraf grubu', v.masrafGrubu], ['Masraf tipi', v.masrafTipi], ['Proje', v.proje || '-'], ['Tarih', trTarih(v.tarih)], ['Para birimi', v.paraBirimi], ['DocumentNumber', 'boş'], ['Firma adı', 'boş'], ['Doküman', gorselId ? 'seçili görsel' : 'yok']].map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}
          </dl>
        </details>
      </motion.div>

      <div className="form-kutu">
        {engel && <p className="ipucu">Kalanlar: {sonuc.eksikler.join(', ')}.</p>}
        <button type="button" className="dugme buyuk" disabled={engel || calisiyor || !formUrlVar} onClick={() => void doldur('gercek')}>Masraf formunu doldur</button>
        {!formUrlVar && <p className="ipucu">Masraf sitesinin adresi .env dosyasında yok (FORM_URL).</p>}
        <button type="button" className="dugme ikincil" disabled={engel || calisiyor} onClick={() => void doldur('sahte')}>Sahte formda dene</button>
        <button type="button" className="dugme ikincil" onClick={() => window.confirm('Proje, günler, mesafe, yakıt ve fişler silinsin mi? Geçmiş taleplerin silinmez.') && temizle()}>Girilen bilgileri temizle</button>
        {hata && <p className="uyari kirmizi" role="alert">{hata}</p>}
        <AnimatePresence>
          {form && form.asama !== 'bos' && (
            <motion.div className={`form-durum ${form.asama}`} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              <p role="status"><b>{form.mesaj}</b></p>
              {form.asama === 'proje-sor' && (
                <div className="secenekler">
                  {form.projeSecenekleri.map((p) => <button type="button" key={p} className="hap" onClick={() => void api.formProje(p).then(setForm)}>{p}</button>)}
                  <button type="button" className="hap sil" onClick={() => void api.formProje(null).then(setForm)}>Elle seçeceğim</button>
                </div>
              )}
              <ul>{form.alanlar.map((a) => <li key={a.alan} className={a.durum}><span aria-hidden="true">{a.durum === 'dolduruldu' ? '✓' : a.durum === 'bos' ? '–' : '!'}</span>{a.alan}<small>{a.durum === 'bos' ? (a.not ?? 'boş bırakıldı') : (a.not ?? '')}</small></li>)}</ul>
              <button type="button" className="baglanti" onClick={() => void api.formKapat().then(() => setForm(null))}>{calisiyor ? 'Vazgeç ve tarayıcıyı kapat' : 'Tarayıcıyı kapat'}</button>
            </motion.div>
          )}
        </AnimatePresence>
        <Hatirlatma />
        <details>
          <summary>Süre karşılaştırması</summary>
          <label className="alan">Elle girerken kaç dakika sürüyordu?<span className="birimli"><input type="number" min="0" max="600" defaultValue={hafiza?.elleDakika || ''} key={hafiza ? 'h' : 'y'} onBlur={(e) => hafizaYaz({ elleDakika: Number(e.target.value) || 0 })} /><i>dk</i></span></label>
          {son ? <p>Uygulamayla son talep: <b>{Math.floor(son.saniye / 60)} dk {son.saniye % 60} sn</b>{hafiza!.elleDakika > 0 && ` (elle ${hafiza!.elleDakika} dk)`}</p> : <p className="ipucu">Gerçek formu doldurunca süre burada görünür.</p>}
        </details>
        <button type="button" className="baglanti" onClick={() => window.confirm('Gün, fiyat ve fiş bilgileri silinsin mi?') && sifirla()}>Yeni talep başlat</button>
      </div>
      <span className="gizli" aria-live="polite">Toplam {tl(sonuc.toplamKurus)}</span>
    </aside>
  )
}
