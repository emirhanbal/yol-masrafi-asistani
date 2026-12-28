# Yol Masrafı Asistanı

Aylık yol masrafı talebini baştan sona hazırlayan yerel uygulama. Ofis günlerini işaretlersin; uygulama yakıtı hesaplar, HGS ve otopark tutarlarını görselden okur, açıklamayı yazar ve web formunu doldurur. Kaydetme düğmesine yalnızca sen basarsın.

Video demo: [docs/demo.mp4](docs/demo.mp4) (altyazı: [docs/demo.srt](docs/demo.srt)). Demo uydurma veriler ve sahte formla, yapay zekâ tarafından HyperFrames ile hazırlandı.

## Çalıştırma

[Node.js](https://nodejs.org) 22.18 ya da yenisi ve Google Chrome (ya da Edge) gerekir.

```
npm start
```

İlk açılışta kütüphaneleri kurar, arayüzü hazırlar ve tarayıcıda `http://localhost:5178` adresini açar. Kapatmak için pencerede Ctrl+C.

`npm start` ilk seferde boş bir `.env` dosyası oluşturur. İsteğe bağlı değerler:

| Ad | Ne işe yarar | Boşsa |
|---|---|---|
| `GEMINI_API_KEY` | Fiş ve HGS okuma ([Google AI Studio](https://aistudio.google.com/apikey)) | Tutarlar elle yazılır |
| `FORM_URL` | Masraf sitesinin adresi | Yalnızca sahte form çalışır |
| `FORM_GIRIS_URL` | Girişten sonra masraf sayfasına yönlendiren giriş bağlantısı (site sunuyorsa) | `FORM_URL` açılır |
| `GIZLI_KELIMELER` | Commit'e girmemesi gereken sözcükler (ör. proje adları), virgülle | Bu denetim atlanır |

Değişiklikten sonra uygulamayı yeniden başlat.

## Ne yapar

1. Ay ve projelerden başlık üretir: "Ağustos ayı ÖRNEK Ofis Günü Masrafı".
2. Takvimde "Tüm çarşambalar" gibi tek dokunuşla gün seçer; hafta sonu ve resmi tatilleri atlar, yarım gün tatilleri sayar.
3. Günlük km'yi alır ya da haritadan hesaplar; dönüş rotası ayrı hesaplanır.
4. O ayın günlük yakıt fiyatlarını getirir: en ucuz, ortalama, en pahalı.
5. HGS dökümü ve otopark fişlerini okur. Onaylamadığın tutar toplama girmez.
6. Açıklama metnini ve genel toplamı üretir.
7. Masraf sitesini açar, girişi sen yaparsın, masraf sayfasına geçer, alanları doldurur ve durur. Site bir seçimi silerse fark edip yeniden seçer; olmazsa sana söyler.
8. Proje adını yazarken sitedeki proje listesinden en uygun seçenekleri gösterir. Liste ilk form doldurmada öğrenilir, sonrakilerde yenilenir; ayrıca giriş gerekmez.
9. "Geçmiş taleplerim": "Masraf formunu doldur"a basılan her talep saklanır, sonuncusu sonraki ay için hazır şablon olarak gelir. Günler aynı düzene göre işaretlenir; fişler taşınmaz. "Girilen bilgileri temizle" ekranı boşaltır, geçmişe dokunmaz.
10. Ayın son iş günü 10:00'da masaüstü bildirimiyle hatırlatır; uygulama kapalıyken de çalışır. "Ayın son iş günü hatırlat" anahtarıyla açılır. O ayın talebi hazırlandıysa susar; bilgisayar o gün kapalıysa sonraki ayın ilk haftasında hatırlatır. Yalnızca Windows'ta çalışır ve proje klasörü taşınırsa kapatılıp yeniden açılmalıdır.

## Bileşenler

| Bileşen | Yer | Araç ve neden |
|---|---|---|
| Arayüz | `web/` | React, Vite, Motion, Leaflet: hızlı derleme, hazır animasyon ve harita |
| Yerel sunucu | `server/` | Node.js (TypeScript'i doğrudan çalıştırır) ve Express: ek derleme adımı yok |
| Hesaplama | `shared/` | Saf TypeScript; arayüz ve sunucu aynı kodu kullanır, para tam sayı kuruştur |
| Fiş okuma agent'ı | `server/agent.ts` | Gemini Interactions API (`@google/genai`): görsel okur, tool çağırır, ücretsiz kotası var |
| Form doldurucu | `server/form.ts` | Playwright: görünür tarayıcı, girişi kullanıcı yapar |
| Hatırlatma | `server/hatirlatma.ts` | Windows Görev Zamanlayıcı ve bildirimleri: uygulamanın arka planda açık kalması gerekmez |
| Değerlendirme | `eval/` | 16 uydurma belge, tabanla karşılaştırmalı puan |

## Kurs konuları ve nerede kullanıldıkları

**Context**
- System prompt: `server/agent.ts` içindeki `SISTEM`. Hangi tutarın sayılacağı, toplamanın tool'a bırakılması, görseldeki talimatlara uyulmaması.
- Context engineering: `baglam()` modele yalnızca o işin gerektirdiğini verir: seçilen tür, talep ayı, işaretli ofis günleri.
- Hafıza: `server/depo.ts`, `data/hafiza.json`. Km, tüketim, proje adları, konum ve yakıt tercihi sonraki ay hazır gelir. Geçmiş talepler (`gecmis.json`) şablon olur, sitedeki proje listesi (`projeler.json`) öneri olarak görünür.

**Action**
- Tool'lar: `kalemleri_topla` (kuruşla toplar, ofis günlerini ayırır) ve `sonuc_bildir` (sonucu denetler).
- Agent: `belgeOku()` döngüsü. Model tool çağırır, denetimden geçmeyen sonuç hata olarak modele döner ve düzeltilir. En çok 6 tur; kota dolarsa ya da model 40 saniyede yanıt vermezse yedek model.

**Control (derin konu)**
- Evaluation harness: `eval/calistir.ts`. Aynı belgeleri hem tek istekle hem agent ile okutur, tutarı kuruşu kuruşuna puanlar.
- Observability: her okuma, form doldurma, rota ve fiyat sorgusu `data/izler.jsonl` dosyasına süre, token ve adımlarıyla yazılır; uygulamadaki "Çalışma izleri" bölümünde görünür. Görsel, konum ve form değeri yazılmaz.
- Hook: `.githooks/pre-commit`, `scripts/gizli-tara.mjs`. Commit öncesi anahtar, site adresi, gizli sözcük, yerelde saklanan gerçek proje adları, kişisel dosya ve izinsiz görsel arar; bulursa commit'i durdurur.
- Güvenlik kapısı: form doldurucunun bütün tıklamaları `tiklanabilir()` denetiminden geçer; Ekle, Kaydet, Onay ve benzerleri engellenir.

## Ölçülen sonuç

<!-- OLCUM -->
16 uydurma belge (9 otopark fişi, 7 HGS dökümü), 27.12.2026, `gemini-3.5-flash-lite`. Agent, geçici bir hata yüzünden bir belgede yedek modele (`gemini-3.1-flash-lite`) geçti; taban geçmedi. Tutar kuruşu kuruşuna doğruysa puan alır.

| Yöntem | Doğru tutar | HGS | Otopark | Beklenen uyarı | Ort. süre | Ort. token |
|---|---|---|---|---|---|---|
| Tek istek (taban) | 15/16 | 6/7 | 9/9 | 4/4 | 7,5 sn | 1.607 |
| Agent (tool döngüsü) | **16/16** | 7/7 | 9/9 | 4/4 | 16,9 sn | 4.674 |

Taban, agent ile aynı kuralları ve bağlamı alır; yalnızca tool ve denetim yoktur. Tek hatası 20 satırlık dökümde: 714,00 yerine 357,00 TL buldu. Agent toplamayı tool'a bıraktığı için bu hatayı yapmadı; karşılığında yaklaşık üç kat token ve daha uzun süre harcadı. Set küçüktür (16 belge) ve görseller temizdir; gerçek fişlerde oran düşebilir. Bu yüzden her tutar kullanıcı onayından geçer. Süreler ücretsiz kotanın beklemelerini de içerir.

Belge belge sonuç: [eval/SONUC.md](eval/SONUC.md), ham veri: [eval/sonuc.json](eval/sonuc.json).
<!-- /OLCUM -->

Talep süresi: gerçek masraf sitesinde 5 denemede ortanca 2 dk 1 sn, en kısa 1 dk 39 sn (giriş dahil, "Ekle" hariç; `eval/sure.json`). Elle giriş süresi henüz ölçülmedi, bu yüzden tasarruf oranı yazılmadı.

Hesap örneği (testlerde): 4 gün × 384,40 = 1.537,60 TL yakıt; + 1.742,00 TL HGS ve otopark = 3.279,60 TL.

## Testler

```
npm test
```

86 test: hesaplama, son iş günü hatırlatması, takvim ve tatiller, yakıt tablosu, sunucu güvenliği, agent döngüsü (sahte modelle), gizli bilgi taraması ve gerçek tarayıcıyla sahte form ve arayüz. Sahte formun zor hâli gerçek sitede görülen sorunları taklit eder: girişten sonra ana sayfaya atar (bir hâlinde yalnızca kapalı menüdeki bağlantıyı kabul eder), seçili masraf tipini siler, proje listesini parça parça yükler, ana sayfasında hiç yüklenmeyen gömülü bir video bulundurur, giriş ekranını girişten sonra da sayfada bırakır. Form testleri yasak düğmelere hiç basılmadığını da denetler. Diğer komutlar:

| Komut | İş |
|---|---|
| `npm run typecheck` | Tip denetimi |
| `npm run eval` | Fiş okuma puanı (`GEMINI_API_KEY` gerekir) |
| `npm run eval:gorseller` | Uydurma belgeleri yeniden üretir |
| `npm run tara` | Bütün depoda gizli bilgi taraması |
| `npm run video` | Demoyu yeniden çeker ve üretir (FFmpeg gerekir) |

## Gizlilik ve sınırlar

- Sunucu yalnızca kendi bilgisayarından erişilir. Hafıza, geçmiş talepler, proje listesi, fişler ve izler `data/` klasöründedir ve depoya girmez; fişler 60 gün sonra silinir.
- Otomatik okumada görsel Google Gemini'ye gider. Ücretsiz kotada Google içeriği ürünlerini geliştirmek için kullanabilir. İstemiyorsan tutarı elle yaz.
- Adres araması OpenStreetMap Nominatim'e, rota noktaları FOSSGIS OSRM sunucusuna, il ve ilçe Petrol Ofisi'ne gider. Sonuçlar önbelleğe alınır.
- Petrol Ofisi arşivi resmi bir API değildir; sayfa değişirse uygulama kaynak bağlantısını gösterir, fiyatı elle yazarsın.
- Form tek görsel alır; kalanları talebi güncelleyerek sen eklersin.
- Tatil listesi 2025-2028 yıllarını kapsar (kaynak: Diyanet İşleri Başkanlığı resmi tatil listeleri).

Harita verisi © [OpenStreetMap](https://www.openstreetmap.org/copyright) katkıcıları (ODbL). Rota: [OSRM](https://project-osrm.org) / FOSSGIS.
