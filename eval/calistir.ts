// Evaluation harness: npm run eval [-- --yontem=agent|tek|ikisi] [--ornek=o01,h02] [--ara=6]
// "tek": aynı kurallar, tool'suz tek istek (taban). "agent": uygulamadaki tool döngüsü.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GoogleGenAI } from '@google/genai'
import { kurusOku, kurusYaz } from '../shared/para.ts'
import { baglam, belgeOku, SISTEM, sureli } from '../server/agent.ts'
import { ayar } from '../server/ayar.ts'
import { KLASOR } from './gorsel-uret.ts'
import { GUNLER, ORNEKLER, type Ornek } from './ornekler.ts'

type Satir = { id: string; tur: string; zorluk: string; beklenen: number; okunan: number | null; tutarDogru: boolean; tarihDogru: boolean | null; uyariDogru: boolean | null; sureMs: number; token: number; model: string; hata?: string }

const secenek = (ad: string) => process.argv.find((a) => a.startsWith(`--${ad}=`))?.split('=')[1]
const yontem = secenek('yontem') ?? 'ikisi'
const secilen = secenek('ornek')?.split(',')
// İstekler arası bekleme (sn): ücretsiz kotanın dakika sınırı için.
const ara = Number(secenek('ara') ?? 0) * 1000

if (!ayar.geminiAnahtar) {
  console.error('GEMINI_API_KEY yok. .env dosyasına ekleyip yeniden dene.')
  process.exit(1)
}
const ai = new GoogleGenAI({ apiKey: ayar.geminiAnahtar })
const ornekler = ORNEKLER.filter((o) => !secilen || secilen.includes(o.id))
const gorsel = (o: Ornek) => readFileSync(join(KLASOR, `${o.id}.png`))
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function agentIle(o: Ornek) {
  const r = await belgeOku({ veri: gorsel(o), mime: 'image/png', tur: o.tur, yil: 2026, ay: 8, gunler: o.gunler ?? GUNLER }, { izsiz: true })
  return { kurus: r.tutarKurus, tarih: r.tarih, uyari: r.uyarilar.length > 0, token: r.token, model: r.model }
}

// Adil karşılaştırma: taban da agent'la aynı kuralları ve bağlamı alır; yalnızca tool ve denetim yoktur.
const TABAN_SISTEM =
  SISTEM.split('\n').filter((s) => !/^[47]\. /.test(s)).join('\n').replace('isaretli_toplam değerini kullan', 'bu geçişlerin toplamını yaz').replace('tum_toplam değerini kullan', 'bütün geçişlerin toplamını yaz') +
  '\n\nYalnızca şu JSON ile yanıt ver: {"tutar": "1742.50", "tarih": "YYYY-AA-GG ya da boş", "uyarilar": []}'

async function tekIstekle(o: Ornek) {
  const y = await sureli(ai.interactions.create({
    model: ayar.model,
    store: false,
    stream: false,
    system_instruction: TABAN_SISTEM,
    input: [
      { type: 'text', text: baglam({ tur: o.tur, yil: 2026, ay: 8, gunler: o.gunler ?? GUNLER }) },
      { type: 'image', data: gorsel(o).toString('base64'), mime_type: 'image/png' },
    ],
  }))
  const ham = /\{[\s\S]*\}/.exec(y.output_text ?? '')?.[0]
  if (!ham) throw new Error(`JSON yok: ${(y.output_text ?? '').slice(0, 120)}`)
  const r = JSON.parse(ham) as { tutar: string; tarih?: string; uyarilar?: string[] }
  return { kurus: kurusOku(r.tutar), tarih: r.tarih || null, uyari: !!r.uyarilar?.length, token: y.usage?.total_tokens ?? 0, model: ayar.model }
}
async function olc(o: Ornek, is: (o: Ornek) => Promise<{ kurus: number | null; tarih: string | null; uyari: boolean | null; token: number; model: string }>): Promise<Satir> {
  const ortak = { id: o.id, tur: o.tur, zorluk: o.zorluk, beklenen: o.beklenenKurus }
  for (let deneme = 1; ; deneme++) {
    const bas = performance.now()
    try {
      const r = await is(o)
      return {
        ...ortak, okunan: r.kurus, tutarDogru: r.kurus === o.beklenenKurus,
        tarihDogru: o.beklenenTarih ? r.tarih === o.beklenenTarih : null,
        uyariDogru: o.uyariBekle && r.uyari !== null ? r.uyari : null,
        sureMs: Math.round(performance.now() - bas), token: r.token, model: r.model,
      }
    } catch (h) {
      const hata = String((h as Error).message).slice(0, 200)
      if (deneme < 4 && /429|503|quota|overloaded/i.test(`${(h as { status?: number }).status} ${hata}`)) {
        await bekle(20_000 * deneme)
        continue
      }
      // Okunamayan belge yanlış sayılır, sonuçtan çıkarılmaz.
      return { ...ortak, okunan: null, tutarDogru: false, tarihDogru: o.beklenenTarih ? false : null, uyariDogru: null, sureMs: Math.round(performance.now() - bas), token: 0, model: ayar.model, hata }
    }
  }
}

const oran = (l: (boolean | null)[]) => {
  const s = l.filter((x) => x !== null)
  return s.length ? `${s.filter(Boolean).length}/${s.length} (%${Math.round((s.filter(Boolean).length / s.length) * 100)})` : '-'
}

const sonuclar: Record<string, Satir[]> = {}
for (const [ad, is] of [['tek', tekIstekle], ['agent', agentIle]] as const) {
  if (yontem !== 'ikisi' && yontem !== ad) continue
  const l: Satir[] = (sonuclar[ad] = [])
  const sira = [...ornekler]
  // Aynı anda en çok 3 istek: süre kısalır, kota zorlanmaz.
  await Promise.all(
    Array.from({ length: ara ? 1 : 3 }, async () => {
      for (let o = sira.shift(); o; o = sira.shift()) {
        const s = await olc(o, is)
        l.push(s)
        console.log(`${ad.padEnd(6)} ${s.id} ${s.tutarDogru ? '✓' : '✗'} beklenen ${kurusYaz(s.beklenen)} okunan ${s.okunan === null ? '-' : kurusYaz(s.okunan)} (${(s.sureMs / 1000).toFixed(1)} sn) ${s.hata ?? ''}`)
        if (ara) await bekle(ara)
      }
    }),
  )
  l.sort((a, b) => a.id.localeCompare(b.id))
}

const ort = (l: number[]) => l.reduce((a, b) => a + b, 0) / (l.length || 1)
const ozet = Object.entries(sonuclar).map(([ad, l]) => ({
  yontem: ad, tutar: oran(l.map((s) => s.tutarDogru)), hgs: oran(l.filter((s) => s.tur === 'hgs').map((s) => s.tutarDogru)), otopark: oran(l.filter((s) => s.tur === 'otopark').map((s) => s.tutarDogru)),
  tarih: oran(l.map((s) => s.tarihDogru)), uyari: oran(l.map((s) => s.uyariDogru)), sure: `${(ort(l.map((s) => s.sureMs)) / 1000).toFixed(1)} sn`, token: Math.round(ort(l.map((s) => s.token))),
  model: [...new Set(l.map((s) => s.model))].join(', '),
}))
console.table(ozet)

if (!secilen && yontem === 'ikisi') {
  const zaman = new Date().toISOString()
  writeFileSync(join(import.meta.dirname, 'sonuc.json'), JSON.stringify({ zaman, ozet, sonuclar }, null, 2))
  const h = (s?: Satir) => (s ? `${s.tutarDogru ? '✓' : '✗'} ${s.okunan === null ? 'okunamadı' : kurusYaz(s.okunan)}` : '-')
  writeFileSync(
    join(import.meta.dirname, 'SONUC.md'),
    `# Değerlendirme sonucu\n\nÇalıştırma: ${zaman.slice(0, 16).replace('T', ' ')} UTC, ${ornekler.length} uydurma belge. Puan: tutar kuruşu kuruşuna doğruysa 1, değilse 0.\n\n` +
      `| Yöntem | Tutar | HGS | Otopark | Tarih | Uyarı | Ort. süre | Ort. token | Model |\n|---|---|---|---|---|---|---|---|---|\n` +
      ozet.map((o) => `| ${o.yontem === 'agent' ? 'Agent (tool döngüsü)' : 'Tek istek (taban)'} | ${o.tutar} | ${o.hgs} | ${o.otopark} | ${o.tarih} | ${o.uyari} | ${o.sure} | ${o.token} | ${o.model} |`).join('\n') +
      `\n\n| Belge | Zorluk | Beklenen | Tek istek | Agent |\n|---|---|---|---|---|\n` +
      ornekler.map((o) => `| ${o.id} | ${o.zorluk} | ${kurusYaz(o.beklenenKurus)} | ${h(sonuclar.tek?.find((s) => s.id === o.id))} | ${h(sonuclar.agent?.find((s) => s.id === o.id))} |`).join('\n') + '\n',
  )
}
