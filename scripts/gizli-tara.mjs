// Commit öncesi hook: anahtar, .env değeri, site adresi ve kişisel dosya taraması.
// Kullanım: node scripts/gizli-tara.mjs (yalnızca commit'e girecekler) | --hepsi (bütün izlenen dosyalar)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const DESENLER = [
  ['Google anahtarı', /AIza[0-9A-Za-z_-]{30,}|\bAQ\.[0-9A-Za-z_-]{30,}/],
  ['API anahtarı', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['GitHub anahtarı', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['Özel anahtar', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['Dolu gizli değişken', /^(GEMINI_API_KEY|FORM_URL|FORM_GIRIS_URL)[ \t]*=[ \t]*\S+/m],
]
const YASAK_YOL = /(^|\/)(\.env(\.(?!example$).*)?|data\/.*|PROJE-TR\.pdf)$/
// Görsel ve video yalnızca uydurma veri içeren bu klasörlerden commit edilebilir.
const GORSEL = /\.(png|jpe?g|webp|pdf|mp4|heic)$/i
const GORSEL_IZIN = /^(eval\/gorseller|docs|video\/assets)\//

/** .env içindeki gerçek değerler (ve site alan adı) hiçbir dosyada geçmemeli. */
export function envDegerleri(metin) {
  const l = []
  for (const s of metin.split(/\r?\n/)) {
    const m = /^\s*(GEMINI_API_KEY|FORM_URL|FORM_GIRIS_URL|GIZLI_KELIMELER)\s*=\s*(["']?)(.+?)\2\s*$/.exec(s)
    if (!m) continue
    if (m[1] === 'GIZLI_KELIMELER') l.push(...m[3].split(',').map((x) => x.trim()).filter((x) => x.length > 2))
    else l.push(m[3])
    if (m[1].startsWith('FORM_') && URL.canParse(m[3])) l.push(new URL(m[3]).hostname)
  }
  return l
}

/** Uygulamanın yerelde sakladığı gerçek proje adları; kısa ve genel adlar atlanır. */
export function projeAdlari(...metinler) {
  return metinler.flatMap((m) => {
    try {
      const p = JSON.parse(m).projeler
      return Array.isArray(p) ? p.filter((x) => typeof x === 'string' && x.length >= 8) : []
    } catch {
      return []
    }
  })
}

export function tara(yol, icerik, degerler = []) {
  const b = []
  if (YASAK_YOL.test(yol)) b.push('commit edilmemesi gereken dosya')
  if (GORSEL.test(yol)) {
    if (!GORSEL_IZIN.test(yol)) b.push('görsel ya da belge (gerçek veri olabilir)')
    return b
  }
  for (const [ad, d] of DESENLER) if (d.test(icerik)) b.push(ad)
  const kucuk = icerik.toLocaleLowerCase('tr')
  if (degerler.some((d) => kucuk.includes(d.toLocaleLowerCase('tr')))) b.push('.env dosyasındaki gizli bir değer')
  return b
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 })
  const hepsi = process.argv.includes('--hepsi')
  const dosyalar = git(...(hepsi ? ['ls-files', '-z'] : ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'])).split('\0').filter(Boolean)
  const oku = (y) => (existsSync(y) ? readFileSync(y, 'utf8') : '')
  const degerler = [...envDegerleri(oku('.env')), ...projeAdlari(oku('data/projeler.json'), oku('data/hafiza.json'))]
  let sorun = 0
  for (const d of dosyalar) {
    // Diskteki değil, commit'e giren hâli taranır.
    for (const b of tara(d, GORSEL.test(d) ? '' : git('show', `:${d}`), degerler)) {
      console.error(`  ✗ ${d}: ${b}`)
      sorun++
    }
  }
  if (sorun) {
    console.error(`\nCommit durduruldu: ${sorun} gizli bilgi bulgusu.`)
    process.exit(1)
  }
  console.log(`Gizli bilgi taraması temiz (${dosyalar.length} dosya).`)
}
