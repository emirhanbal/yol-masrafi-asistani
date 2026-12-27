import L from 'leaflet'
import { useEffect, useRef, useState } from 'react'
import { api, type Hafiza, type Nokta, type Rota } from './api.ts'

const kmYazi = (m: number) => (m / 1000).toFixed(1).replace('.', ',').replace(/,0$/, '')
const kisa = (ad: string) => ad.split(',').slice(0, 2).join(',')

export function Mesafe({ km, kmYaz, hafiza, hafizaYaz }: { km: string; kmYaz: (k: string) => void; hafiza: Hafiza | null; hafizaYaz: (d: Partial<Hafiza>) => void }) {
  const [acik, setAcik] = useState(false)
  return (
    <>
      <div className="satir">
        <label className="alan">
          Günlük toplam km (gidiş ve dönüş)
          <span className="birimli"><input inputMode="decimal" value={km} onChange={(e) => kmYaz(e.target.value)} onBlur={() => km && hafizaYaz({ km })} placeholder="50" /><i>km</i></span>
        </label>
        <button type="button" className="dugme ikincil" aria-expanded={acik} onClick={() => setAcik(!acik)}>{acik ? 'Haritayı kapat' : 'Haritadan hesapla'}</button>
      </div>
      {acik && hafiza && <Harita hafiza={hafiza} hafizaYaz={hafizaYaz} kullan={(k) => { kmYaz(k); hafizaYaz({ km: k }) }} />}
    </>
  )
}

function Harita({ hafiza, hafizaYaz, kullan }: { hafiza: Hafiza; hafizaYaz: (d: Partial<Hafiza>) => void; kullan: (km: string) => void }) {
  const [noktalar, setNoktalar] = useState<Nokta[]>(hafiza.noktalar)
  const [donus, setDonus] = useState(hafiza.donus)
  const [sorgu, setSorgu] = useState('')
  const [sonuclar, setSonuclar] = useState<Nokta[] | null>(null)
  const [rota, setRota] = useState<Rota | null>(null)
  const [mesgul, setMesgul] = useState('')
  const [hata, setHata] = useState('')
  const kutu = useRef<HTMLDivElement>(null)
  const harita = useRef<L.Map | null>(null)
  const katman = useRef<L.LayerGroup | null>(null)

  const degis = (n: Nokta[]) => {
    setNoktalar(n)
    setRota(null)
  }
  const ekle = useRef<(n: Nokta) => void>(() => {})
  ekle.current = (n) => noktalar.length < 10 && degis([...noktalar, n])

  useEffect(() => {
    const h = L.map(kutu.current!, { scrollWheelZoom: false }).setView([39.2, 33.5], 6)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, rota: <a href="https://project-osrm.org">OSRM</a> / FOSSGIS, <a href="https://www.openstreetmap.org/fixthemap">Haritayı düzelt</a>',
    }).addTo(h)
    katman.current = L.layerGroup().addTo(h)
    h.on('click', (e) => ekle.current({ ad: `Haritada ${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)}`, lat: e.latlng.lat, lon: e.latlng.lng }))
    harita.current = h
    return () => void h.remove()
  }, [])

  useEffect(() => {
    const k = katman.current!
    k.clearLayers()
    if (rota?.donus) L.polyline(rota.donus.cizgi, { color: '#ff5b45', weight: 5, opacity: 0.85, dashArray: '2 10' }).addTo(k)
    if (rota) L.polyline(rota.gidis.cizgi, { color: '#1457d9', weight: 5, opacity: 0.85 }).addTo(k)
    noktalar.forEach((n, i) => {
      const etiket = i === 0 ? 'A' : i === noktalar.length - 1 ? 'B' : String(i)
      L.marker([n.lat, n.lon], { icon: L.divIcon({ className: 'igne', html: `<b>${etiket}</b>`, iconSize: [30, 30] }), alt: kisa(n.ad), interactive: false }).addTo(k)
    })
    if (noktalar.length) harita.current!.fitBounds(L.latLngBounds((rota?.gidis.cizgi ?? noktalar.map((n) => [n.lat, n.lon])) as [number, number][]).pad(0.2), { maxZoom: 14 })
  }, [noktalar, rota])

  const calis = async (ad: string, is: () => Promise<void>) => {
    setMesgul(ad)
    setHata('')
    try {
      await is()
    } catch (h) {
      setHata((h as Error).message)
    }
    setMesgul('')
  }
  const tasi = (i: number, yon: number) => {
    const n = [...noktalar]
    ;[n[i], n[i + yon]] = [n[i + yon]!, n[i]!]
    degis(n)
  }

  return (
    <div className="harita-kutu">
      <form className="satir" onSubmit={(e) => { e.preventDefault(); void calis('ara', async () => setSonuclar(await api.adres(sorgu))) }}>
        <label className="alan genis">
          Adres ya da yer adı
          <input value={sorgu} onChange={(e) => setSorgu(e.target.value)} minLength={3} required placeholder="Ör. Kadıköy İskelesi" />
        </label>
        <button className="dugme ikincil" disabled={!!mesgul}>{mesgul === 'ara' ? 'Aranıyor…' : 'Ara'}</button>
      </form>
      {sonuclar && (
        <ul className="sonuclar">
          {sonuclar.length === 0 && <li>Sonuç yok. Haritaya tıklayarak da nokta ekleyebilirsin.</li>}
          {sonuclar.map((s) => (
            <li key={`${s.lat},${s.lon}`}><button type="button" onClick={() => { ekle.current(s); setSonuclar(null); setSorgu('') }}>{s.ad}</button></li>
          ))}
        </ul>
      )}
      <div ref={kutu} className="harita" />
      {noktalar.length === 0 ? <p className="ipucu">Sırayla başlangıç, varsa duraklar ve bitişi ekle: ara ya da haritaya tıkla.</p> : (
        <ol className="noktalar">
          {noktalar.map((n, i) => (
            <li key={`${i}-${n.lat}`}>
              <b>{i === 0 ? 'Başlangıç' : i === noktalar.length - 1 ? 'Bitiş' : `Durak ${i}`}</b>
              <span title={n.ad}>{kisa(n.ad)}</span>
              <button type="button" className="ikon" disabled={i === 0} onClick={() => tasi(i, -1)} aria-label="Yukarı taşı">↑</button>
              <button type="button" className="ikon" disabled={i === noktalar.length - 1} onClick={() => tasi(i, 1)} aria-label="Aşağı taşı">↓</button>
              <button type="button" className="ikon" onClick={() => degis(noktalar.filter((_, j) => j !== i))} aria-label="Kaldır">×</button>
            </li>
          ))}
        </ol>
      )}
      <div className="satir">
        <label className="kutucuk"><input type="checkbox" checked={donus} onChange={(e) => { setDonus(e.target.checked); setRota(null) }} /> Dönüşü otomatik hesapla</label>
        <button type="button" className="dugme" disabled={noktalar.length < 2 || !!mesgul} onClick={() => void calis('rota', async () => { setRota(await api.rota(noktalar, donus)); hafizaYaz({ noktalar, donus }) })}>
          {mesgul === 'rota' ? 'Hesaplanıyor…' : 'Rotayı hesapla'}
        </button>
      </div>
      {hata && <p className="uyari kirmizi" role="alert">{hata}</p>}
      {rota && (
        <div className="rota-sonuc">
          <span><i className="cizgi gidis" /> Gidiş {kmYazi(rota.gidis.metre)} km</span>
          {rota.donus && <span><i className="cizgi donus" /> Dönüş {kmYazi(rota.donus.metre)} km</span>}
          <strong>Toplam {kmYazi(rota.toplamMetre)} km</strong>
          <button type="button" className="dugme" onClick={() => kullan(kmYazi(rota.toplamMetre))}>Bu mesafeyi kullan</button>
        </div>
      )}
    </div>
  )
}
