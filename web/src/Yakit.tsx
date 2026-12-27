import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { kurusOku, kurusYaz } from '../../shared/para.ts'
import { trTarih } from '../../shared/takvim.ts'
import { api, type Hafiza, type YakitOzeti } from './api.ts'
import { ILLER } from './iller.ts'

const YAKITLAR = [
  ['V/Max Kurşunsuz 95', 'Benzin (Kurşunsuz 95)'],
  ['V/Max Diesel', 'Motorin'],
  ['PO/gaz Otogaz', 'LPG (Otogaz)'],
] as const
const KAYNAK = 'https://www.petrolofisi.com.tr/arsiv-fiyatlari'

type P = {
  yil: number
  ay: number
  gunler: string[]
  tuketim: string
  litre: string
  yaz: (d: { tuketim?: string; litre?: string }) => void
  hafiza: Hafiza | null
  hafizaYaz: (d: Partial<Hafiza>) => void
}

export function Yakit({ yil, ay, gunler, tuketim, litre, yaz, hafiza, hafizaYaz }: P) {
  const il = hafiza?.il ?? '34'
  const ilce = hafiza?.ilce ?? ''
  const yakit = hafiza?.yakit ?? YAKITLAR[0][0]
  const [ilceler, setIlceler] = useState<{ id: string; ad: string }[]>([])
  const [ozet, setOzet] = useState<YakitOzeti | null>(null)
  const [mesgul, setMesgul] = useState(false)
  const [hata, setHata] = useState('')

  useEffect(() => {
    if (!hafiza) return
    let gecerli = true
    setIlceler([])
    api.ilceler(il).then((l) => gecerli && setIlceler(l)).catch((h: Error) => gecerli && setHata(h.message))
    return () => void (gecerli = false)
  }, [il, !hafiza])
  // Seçim değişince eski ayın fiyatları ekranda kalmasın.
  useEffect(() => {
    setOzet(null)
    setHata('')
  }, [yil, ay, il, ilce, yakit])

  const getir = async () => {
    setMesgul(true)
    setHata('')
    try {
      setOzet(await api.yakit({ yil, ay, il, ilce, yakit }))
    } catch (h) {
      setHata((h as Error).message)
    }
    setMesgul(false)
  }
  const sec = (kurus: number) => yaz({ litre: kurusYaz(kurus) })
  const secili = kurusOku(litre)

  return (
    <>
      <div className="satir">
        <label className="alan">
          Tüketim
          <span className="birimli"><input inputMode="decimal" value={tuketim} onChange={(e) => yaz({ tuketim: e.target.value })} onBlur={() => tuketim && hafizaYaz({ tuketim })} placeholder="0,08" /><i>L/km</i></span>
        </label>
        <label className="alan">
          Yakıt fiyatı
          <span className="birimli"><input inputMode="decimal" value={litre} onChange={(e) => yaz({ litre: e.target.value })} placeholder="Elle yaz ya da seç" /><i>TL/L</i></span>
        </label>
      </div>
      {Number(tuketim.replace(',', '.')) > 1 && <p className="uyari">Tüketim km başına litredir: 100 km’de 8 L yakıyorsan 0,08 yaz.</p>}
      <div className="satir">
        <label className="alan">Yakıt<select value={yakit} onChange={(e) => hafizaYaz({ yakit: e.target.value })}>{YAKITLAR.map(([v, ad]) => <option key={v} value={v}>{ad}</option>)}</select></label>
        <label className="alan">İl<select value={il} onChange={(e) => hafizaYaz({ il: e.target.value, ilce: '' })}>{ILLER.map((x) => <option key={x.kod} value={x.kod}>{x.ad}</option>)}</select></label>
        <label className="alan">İlçe<select value={ilce} onChange={(e) => hafizaYaz({ ilce: e.target.value })}><option value="">Seç</option>{ilceler.map((x) => <option key={x.id} value={x.id}>{x.ad}</option>)}</select></label>
        <button type="button" className="dugme ikincil" disabled={!ilce || mesgul} onClick={() => void getir()}>{mesgul ? 'Alınıyor…' : 'Ayın fiyatlarını getir'}</button>
      </div>
      {hata && <p className="uyari kirmizi" role="alert">{hata}. <a href={KAYNAK} target="_blank" rel="noreferrer">Fiyat arşivini aç</a> ve litre fiyatını elle yaz.</p>}
      {ozet && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <div className="fiyat-secimi" role="group" aria-label="Fiyat seç">
            {([['En ucuz', ozet.enUcuz.kurus, trTarih(ozet.enUcuz.tarih)], ['Ortalama', ozet.ortalamaKurus, `${ozet.gunler.length} gün`], ['En pahalı', ozet.enPahali.kurus, trTarih(ozet.enPahali.tarih)]] as const).map(([ad, k, not]) => (
              <button type="button" key={ad} aria-pressed={secili === k} onClick={() => sec(k)}><span>{ad}</span><strong>{kurusYaz(k)} TL</strong><small>{not}</small></button>
            ))}
          </div>
          <FiyatGrafigi ozet={ozet} gunler={gunler} secili={secili} sec={sec} />
          <details>
            <summary>Günlük fiyat tablosu</summary>
            <table className="tablo"><thead><tr><th>Tarih</th><th>TL/L</th><th></th></tr></thead>
              <tbody>{ozet.gunler.map((g) => <tr key={g.tarih}><td>{trTarih(g.tarih)}</td><td>{kurusYaz(g.kurus)}</td><td>{g.tasindi ? 'önceki günün fiyatı' : ''}</td></tr>)}</tbody></table>
          </details>
          <p className="ipucu">Kaynak: <a href={KAYNAK} target="_blank" rel="noreferrer">Petrol Ofisi arşivi</a>, KDV dahil.</p>
        </motion.div>
      )}
    </>
  )
}

const G = 640
const Y = 190
const PAY = { sol: 50, sag: 16, ust: 26, alt: 26 }

function FiyatGrafigi({ ozet, gunler, secili, sec }: { ozet: YakitOzeti; gunler: string[]; secili: number | null; sec: (k: number) => void }) {
  const [uzerinde, setUzerinde] = useState<number | null>(null)
  const l = ozet.gunler
  const alt = ozet.enUcuz.kurus
  const ust = ozet.enPahali.kurus
  const pay = Math.max((ust - alt) * 0.15, 20)
  const x = (i: number) => PAY.sol + (l.length < 2 ? 0 : (i / (l.length - 1)) * (G - PAY.sol - PAY.sag))
  const y = (k: number) => PAY.ust + (1 - (k - alt + pay) / (ust - alt + 2 * pay)) * (Y - PAY.ust - PAY.alt)
  const cizgi = l.map((g, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(g.kurus).toFixed(1)}`).join('')
  const secim = uzerinde === null ? null : l[uzerinde]!
  const bul = (e: React.PointerEvent<SVGSVGElement>) => {
    const k = e.currentTarget.getBoundingClientRect()
    const i = Math.round(((((e.clientX - k.left) / k.width) * G - PAY.sol) / (G - PAY.sol - PAY.sag)) * (l.length - 1))
    setUzerinde(Math.max(0, Math.min(l.length - 1, i)))
  }
  return (
    <figure className="grafik">
      <figcaption>Litre fiyatı, TL. Bir güne tıklayınca o günün fiyatı kullanılır; dolu noktalar ofis günlerin.</figcaption>
      <svg viewBox={`0 0 ${G} ${Y}`} role="img" aria-label={`En düşük ${kurusYaz(alt)}, en yüksek ${kurusYaz(ust)} TL`} onPointerMove={bul} onPointerLeave={() => setUzerinde(null)} onClick={() => secim && sec(secim.kurus)}>
        {[alt, ...(ust > alt ? [ust] : [])].map((k) => (
          <g key={k}><line x1={PAY.sol} x2={G - PAY.sag} y1={y(k)} y2={y(k)} className="izgara" /><text x={PAY.sol - 8} y={y(k) + 4} textAnchor="end">{kurusYaz(k)}</text></g>
        ))}
        {secili !== null && secili > alt && secili < ust && <line x1={PAY.sol} x2={G - PAY.sag} y1={y(secili)} y2={y(secili)} className="secili-cizgi" />}
        <motion.path key={cizgi} d={cizgi} className="seri" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: 'easeOut' }} />
        {l.map((g, i) => gunler.includes(g.tarih) && <circle key={g.tarih} cx={x(i)} cy={y(g.kurus)} r="5" className="nokta" />)}
        {l.map((g, i) => (i === 0 || i === l.length - 1 || (i + 1) % 7 === 1) && (i === l.length - 1 || l.length - 1 - i > 2) && <text key={g.tarih} x={x(i)} y={Y - 6} textAnchor="middle">{Number(g.tarih.slice(8))}</text>)}
        {secim && <g><line x1={x(uzerinde!)} x2={x(uzerinde!)} y1={PAY.ust} y2={Y - PAY.alt} className="imlec" /><circle cx={x(uzerinde!)} cy={y(secim.kurus)} r="6" className="nokta" /></g>}
      </svg>
      {secim && <div className="grafik-ipucu" style={{ left: `${Math.min(88, Math.max(12, (x(uzerinde!) / G) * 100))}%` }}><b>{kurusYaz(secim.kurus)} TL</b> {trTarih(secim.tarih)}</div>}
    </figure>
  )
}
