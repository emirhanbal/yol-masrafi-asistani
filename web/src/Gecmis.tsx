import { kurusYaz } from '../../shared/para.ts'
import type { GecmisTalep } from '../../shared/sablon.ts'
import { AYLAR } from '../../shared/takvim.ts'

type P = {
  liste: GecmisTalep[]
  kullanilan: string | null
  kullan: (g: GecmisTalep) => void
  sil: (g: GecmisTalep) => void
  /** Şu anki talep kaydedilebilir durumdaysa verilir. */
  kaydet: (() => void) | null
}

export function Gecmis({ liste, kullanilan, kullan, sil, kaydet }: P) {
  const satir = (g: GecmisTalep) => (
    <li key={g.id} className={g.id === kullanilan ? 'kullanilan' : ''}>
      <div>
        <strong>{AYLAR[g.ay - 1]} {g.yil}</strong>
        <span title={g.projeler.join(' ve ')}>{g.projeler.join(' ve ')}</span>
        <small>{g.gunler.length} gün, {g.km} km, {kurusYaz(g.litreKurus)} TL/L</small>
      </div>
      <b>{kurusYaz(g.toplamKurus)} TL</b>
      <button type="button" className="dugme ikincil" onClick={() => kullan(g)}>{g.id === kullanilan ? 'Yeniden uygula' : 'Şablon yap'}</button>
      <button type="button" className="ikon" onClick={() => sil(g)} aria-label={`${AYLAR[g.ay - 1]} ${g.yil} talebini geçmişten sil`}>×</button>
    </li>
  )
  return (
    <section className="gecmis" aria-labelledby="gecmis-baslik">
      <div className="gecmis-bas">
        <h2 id="gecmis-baslik">Geçmiş taleplerim</h2>
        {kaydet && <button type="button" className="baglanti" onClick={kaydet}>Bu talebi geçmişe kaydet</button>}
      </div>
      {liste.length === 0 ? <p className="ipucu">“Masraf formunu doldur”a basınca talebin burada saklanır ve sonraki ay hazır gelir.</p> : <ul>{liste.slice(0, 2).map(satir)}</ul>}
      {liste.length > 2 && <details><summary>Daha eski {liste.length - 2} talep</summary><ul>{liste.slice(2).map(satir)}</ul></details>}
    </section>
  )
}
