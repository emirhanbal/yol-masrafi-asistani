// Ekran görüntülerinden HyperFrames kompozisyonunu (index.html), altyazıyı ve müziği üretir.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { muzikYaz } from './muzik.mjs'

const D = import.meta.dirname
const { yapayZeka, sahneler } = JSON.parse(readFileSync(join(D, 'assets/sahneler.json'), 'utf8'))
const sonucYolu = join(D, '../eval/sonuc.json')
const olcum = existsSync(sonucYolu) ? JSON.parse(readFileSync(sonucYolu, 'utf8')).ozet : null
const puan = (y) => olcum?.find((o) => o.yontem === y)?.tutar.split(' ')[0]

const sure = JSON.parse(readFileSync(join(D, '../eval/sure.json'), 'utf8'))
const sirali = [...sure.uygulamaSaniye].sort((a, b) => a - b)
const ortanca = sirali[Math.floor(sirali.length / 2)]
const dkSn = (s) => `${Math.floor(s / 60)} dk ${s % 60} sn`

const S = [
  { tur: 'baslik', sure: 5, baslik: 'Yol Masrafı Asistanı', alt: 'Aylık yol masrafı talebi, baştan sona', yazi: 'Her ay aynı iş: günleri yaz, yakıtı hesapla, fişleri topla, formu doldur.' },
  { ad: 'gunler', sure: 9, no: 1, baslik: 'Proje ve günler', yazi: 'Projeyi yazarken öneriler gelir. Tek dokunuşla bütün çarşambalar; tatiller atlanır.' },
  { ad: 'harita', sure: 7, no: 2, baslik: 'Mesafe', yazi: 'Kilometreyi yaz ya da haritadan seç. Dönüş rotası ayrıca hesaplanır.' },
  { ad: 'yakit', sure: 7, no: 3, baslik: 'Yakıt', yazi: 'O ayın günlük fiyatları gelir: en ucuz, ortalama ya da en pahalı.' },
  { ad: 'fis', sure: 11, no: 4, baslik: 'HGS ve otopark', yazi: yapayZeka ? 'Yapay zekâ tutarı okur, sen onaylarsın. Onaysız tutar toplama girmez.' : 'Fişi ekle, tutarı yaz, onayla. Onaysız tutar toplama girmez.' },
  { ad: 'form', sure: 12, no: 5, baslik: 'Form', yazi: 'Girişi sen yaparsın. Form dolar ve durur; Ekle düğmesine yalnızca sen basarsın.' },
  { ad: 'gecmis', sure: 7, no: 6, baslik: 'Sonraki ay', yazi: 'Son talebin şablon olur: proje, km ve günler hazır gelir, sen yalnızca kontrol edersin.' },
  { ad: 'hatirlatma', sure: 9, no: 7, baslik: 'Hatırlatma', yazi: 'Ayın son iş günü masaüstü bildirimi gelir. Uygulama kapalıyken de çalışır.' },
  { tur: 'sure', sure: 6, yazi: `Gerçek sitede ${sirali.length} denemenin ortancası: ${dkSn(ortanca)}, giriş dahil.` },
  ...(puan('agent')
    ? [{ tur: 'olcum', sure: 6, yazi: `Uydurma belgelerde kuruşu kuruşuna doğru tutar: tek istekle ${puan('tek')}, agent ile ${puan('agent')}.` }]
    : []),
  { tur: 'son', sure: 5, baslik: 'npm start', alt: 'Tek komutla başlar, kendi bilgisayarında çalışır', yazi: 'Demo uydurma verilerle ve sahte formla hazırlandı.' },
]

const GECIS = 0.6
let t = 0
for (const s of S) {
  s.bas = t
  t += s.sure
}
const TOPLAM = t
const html = []
const tl = []
S.forEach((s, i) => {
  const id = `sahne${i}`
  // Sahneler üst üste biner; yeni sahne alttan kayarak eskisini örter.
  const sure = s.sure + (i < S.length - 1 ? GECIS : 0)
  let ic
  if (s.tur === 'olcum') {
    const cubuk = (y, ad) => {
      const [a, b] = puan(y).split('/').map(Number)
      return `<div class="cubuk ${y}"><span>${ad}</span><div class="ray"><i id="${id}-${y}" style="width:${(a / b) * 100}%"></i></div><b>${a}/${b}</b></div>`
    }
    ic = `<div class="orta"><h2>Doğru okunan tutar</h2>${cubuk('tek', 'Tek istek')}${cubuk('agent', 'Agent')}</div>`
    for (const y of ['tek', 'agent']) tl.push(`tl.fromTo('#${id}-${y}',{scaleX:0},{scaleX:1,duration:1.2,ease:'power3.out'},${s.bas + 0.9})`)
  } else if (s.tur === 'sure') {
    // Elle süre yalnızca kullanıcı bildirdiyse gösterilir; uydurulmaz.
    const elle = sure.elleDakika ? sure.elleDakika * 60 : null
    const enUzun = Math.max(elle ?? 0, ortanca)
    const cubuk = (y, ad, sn) => `<div class="cubuk ${y}"><span>${ad}</span><div class="ray"><i id="${id}-${y}" style="width:${(sn / enUzun) * 100}%"></i></div><b>${y === 'tek' ? sure.elleDakika + ' dk' : dkSn(sn)}</b></div>`
    ic = `<div class="orta suren"><h2>Bir talep ne kadar sürüyor?</h2>${elle ? cubuk('tek', 'Elle', elle) + cubuk('agent', 'Uygulamayla', ortanca) : `<h1 id="${id}-h">${dkSn(ortanca)}</h1><p>En kısa deneme ${dkSn(sirali[0])}</p>`}</div>`
    if (elle) for (const y of ['tek', 'agent']) tl.push(`tl.fromTo('#${id}-${y}',{scaleX:0},{scaleX:1,duration:1.2,ease:'power3.out'},${s.bas + 0.9})`)
    else tl.push(`tl.fromTo('#${id}-h',{y:50,opacity:0},{y:0,opacity:1,duration:.8,ease:'power3.out'},${s.bas + 0.6})`)
  } else if (s.tur) {
    ic = `<div class="orta"><h1 id="${id}-h">${s.baslik}</h1><p>${s.alt}</p></div><div class="yol"><div class="serit"></div><svg id="${id}-araba" class="araba" viewBox="0 0 64 30"><path d="M4 20c0-5 3-7 9-8l8-7c2-2 4-2 7-2h9c4 0 6 1 9 4l5 5c7 1 10 3 10 8v2H4z" fill="#ff5b45"/><path d="M22 11l5-5h6v5zM36 6h3c2 0 3 1 5 3l2 2H36z" fill="#d8f0ff"/><circle cx="17" cy="23" r="6" fill="#111b26" stroke="#cfd8e0" stroke-width="2"/><circle cx="48" cy="23" r="6" fill="#111b26" stroke="#cfd8e0" stroke-width="2"/></svg></div>`
    tl.push(`tl.fromTo('#${id}-h',{y:50,opacity:0},{y:0,opacity:1,duration:.8,ease:'power3.out'},${s.bas + 0.3})`)
    tl.push(`tl.fromTo('#${id}-araba',{x:${s.tur === 'son' ? 700 : -260}},{x:${s.tur === 'son' ? 2100 : 1250},duration:${sure - 0.2},ease:'power1.inOut'},${s.bas + 0.1})`)
  } else {
    const kareler = sahneler[s.ad]
    const adim = (s.sure - 0.4) / kareler.length
    ic = `<h2 class="levha"><b>${s.no}</b>${s.baslik}</h2><div class="pencere" id="${id}-p">${kareler.map((k, j) => `<img id="${id}-k${j}" src="assets/ekran/${k.dosya}" alt="">`).join('')}<svg id="${id}-i" class="imlec" viewBox="0 0 24 30"><path d="M2 1l19 17h-9l5 10-4 2-5-10-6 6z" fill="#fff" stroke="#14263a" stroke-width="2"/></svg></div>`
    tl.push(`tl.fromTo('#${id}-p',{scale:.96},{scale:1,duration:1,ease:'power2.out'},${s.bas})`)
    kareler.forEach((k, j) => {
      const b = s.bas + 0.4 + j * adim
      const yer = `{x:${Math.round(k.x * 1524)},y:${Math.round(k.y * 852)}`
      if (j) tl.push(`tl.fromTo('#${id}-k${j}',{opacity:0},{opacity:1,duration:.45,ease:'none'},${b.toFixed(3)})`)
      tl.push(j ? `tl.to('#${id}-i',${yer},duration:.9,ease:'power2.inOut'},${(b + 0.35).toFixed(3)})` : `tl.fromTo('#${id}-i',{x:762,y:770},${yer},duration:1.1,ease:'power2.inOut'},${b.toFixed(3)})`)
      if (j < kareler.length - 1) tl.push(`tl.to('#${id}-i',{scale:.8,duration:.12,yoyo:true,repeat:1},${(b + adim - 0.3).toFixed(3)})`)
    })
    if (s.ad === 'hatirlatma') {
      ic += `<div class="bildirim" id="${id}-b"><svg viewBox="0 0 64 30"><path d="M4 20c0-5 3-7 9-8l8-7c2-2 4-2 7-2h9c4 0 6 1 9 4l5 5c7 1 10 3 10 8v2H4z" fill="#ff5b45"/><circle cx="17" cy="23" r="6" fill="#111b26" stroke="#cfd8e0" stroke-width="2"/><circle cx="48" cy="23" r="6" fill="#111b26" stroke="#cfd8e0" stroke-width="2"/></svg><div><small>Yol Masrafı Asistanı</small><b>Masraf talebi zamanı</b><p>Ağustos 2026 yol masrafını girmeyi unutma.</p><span>Uygulamayı aç</span></div></div>`
      tl.push(`tl.fromTo('#${id}-b',{x:1100},{x:0,duration:.7,ease:'power3.out'},${s.bas + 5.5})`)
    }
  }
  html.push(`<section id="${id}" class="clip sahne ${s.tur ?? 'ekran'}" style="z-index:${i + 1}" data-start="${s.bas}" data-duration="${sure}" data-track-index="${i % 2}">${ic}<p class="altyazi"><span>${s.yazi}</span></p></section>`)
  if (i) tl.push(`tl.fromTo('#${id}',{yPercent:100},{yPercent:0,duration:${GECIS},ease:'power3.inOut'},${s.bas})`)
})

writeFileSync(
  join(D, 'index.html'),
  `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=1920, height=1080"><title>Yol Masrafı Asistanı demo</title>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>
@font-face{font-family:Overpass;src:url(assets/overpass-latin-ext.woff2);font-weight:100 900;unicode-range:U+0100-02FF,U+1E00-1EFF,U+20A0-20CF}
@font-face{font-family:Overpass;src:url(assets/overpass-latin.woff2);font-weight:100 900;unicode-range:U+0000-00FF,U+2000-206F}
*{box-sizing:border-box}body{margin:0}
#kok{position:relative;width:1920px;height:1080px;overflow:hidden;background:#dcecf7;color:#14263a;font-family:Overpass,sans-serif}
.sahne{position:absolute;inset:0;background:#dcecf7;overflow:hidden}
.baslik,.son{background:linear-gradient(#a9d5f2,#dcecf7 70%)}
.orta{position:absolute;left:150px;right:150px;top:250px}
h1{font-size:150px;font-weight:850;letter-spacing:-.02em;line-height:1.05;margin:0}.orta p{font-size:50px;margin:24px 0 0;color:#2f4558}
.orta h2{font-size:84px;font-weight:850;margin:0 0 60px}
.yol{position:absolute;left:0;right:0;top:700px;height:150px;background:#2d3a47;border-block:10px solid #6fae5c}
.serit{position:absolute;left:0;right:0;top:62px;height:10px;background:repeating-linear-gradient(90deg,#fff 0 90px,transparent 90px 180px)}
.araba{position:absolute;left:0;bottom:22px;width:230px}
.levha{position:absolute;left:160px;top:26px;margin:0;padding:12px 34px 12px 18px;background:#00704a;color:#fff;font-size:42px;font-weight:750;border-radius:14px;box-shadow:inset 0 0 0 5px #00704a,inset 0 0 0 9px #fff;display:flex;gap:20px;align-items:center}
.levha b{background:#fff;color:#14263a;border-radius:8px;padding:2px 16px}
.pencere{position:absolute;left:192px;top:122px;width:1536px;height:864px;border-radius:16px;overflow:hidden;border:6px solid #14263a;background:#fff}
.pencere img{position:absolute;inset:0;width:100%;height:100%}
.imlec{position:absolute;left:0;top:0;width:46px;transform-origin:0 0}
.altyazi{position:absolute;left:0;right:0;bottom:22px;margin:0;text-align:center;font-size:40px;font-weight:650;line-height:1.35}
.altyazi span{display:inline-block;background:#14263a;color:#fff;padding:10px 30px 8px;border-radius:12px}
.suren h1{font-size:190px;color:#00704a}
.bildirim{position:absolute;right:150px;bottom:150px;width:760px;display:flex;gap:26px;background:#1d2733;color:#fff;border-radius:18px;padding:28px 32px;box-shadow:0 24px 60px #0007;font-size:32px}
.bildirim svg{width:120px;flex:none;align-self:flex-start;margin-top:14px}.bildirim small{color:#b9c8d6;font-size:26px}.bildirim b{display:block;font-size:40px;margin:4px 0}.bildirim p{margin:0 0 18px}.bildirim span{display:inline-block;background:#3a4856;border-radius:8px;padding:8px 26px 5px}
.cubuk{display:grid;grid-template-columns:330px 1fr 190px;gap:34px;align-items:center;font-size:56px;margin-bottom:44px}
.ray{height:70px;background:#c3d7e6;border-radius:10px;overflow:hidden}.ray i{display:block;height:100%;background:#5b7690;transform-origin:0 50%}.agent .ray i{background:#00704a}
</style></head>
<body><div id="kok" data-composition-id="main" data-start="0" data-duration="${TOPLAM}" data-width="1920" data-height="1080" data-fps="30">
${html.join('\n')}
<audio id="muzik" src="assets/muzik.wav" data-start="0" data-duration="${TOPLAM}" data-volume="2" data-fade-in="0.8" data-fade-out="2.5"></audio>
</div>
<script>
window.__timelines = window.__timelines || {};
const tl = gsap.timeline({ paused: true });
${tl.join(';\n')};
window.__timelines["main"] = tl;
</script></body></html>
`,
)
for (const p of ['latin', 'latin-ext']) copyFileSync(join(D, `../node_modules/@fontsource-variable/overpass/files/overpass-${p}-wght-normal.woff2`), join(D, `assets/overpass-${p}.woff2`))
muzikYaz(TOPLAM)

const zaman = (x) => new Date(x * 1000).toISOString().slice(11, 23).replace('.', ',')
writeFileSync(join(D, '../docs/demo.srt'), S.map((s, i) => `${i + 1}\n${zaman(s.bas)} --> ${zaman(s.bas + s.sure)}\n${s.yazi}\n`).join('\n'))
console.log(`Kompozisyon hazır: ${TOPLAM} sn, ${S.length} sahne`)
