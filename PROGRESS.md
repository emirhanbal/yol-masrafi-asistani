# PROGRESS

## Plan (onaylandı, 27.12.2026)

### Bileşenler
1. Arayüz: React + Vite (takvim, harita, yakıt paneli, görsel yükleme, özet)
2. Yerel sunucu: Node + TypeScript (hesaplama, yakıt fiyatı, hafıza, loglar)
3. Yapay zekâ: fiş/HGS okuma agent'ı (Gemini API, tool kullanımı)
4. Form doldurucu: Playwright (görünür tarayıcı)
5. Değerlendirme: örnek görsellerle puanlayan harness

### Veri ve servisler
- Harita: Leaflet + OpenStreetMap; adres arama Nominatim, rota OSRM (kullanım kurallarına uy)
- Yakıt: Petrol Ofisi arşivi; alınamazsa kaynak linki ve elle giriş
- Tatiller: yıl bazlı yerel dosya, resmi kaynaktan doğrulanır
- Hafıza: yerel JSON (km, tüketim, proje adları)

### Kurs konuları
- Context: system prompt, context engineering (işaretli günleri modele vermek), hafıza
- Action: tool'lar, agent
- Control (derin konu): evaluation harness, observability (trace logları), hook (commit öncesi gizli bilgi taraması)

### Sıra
- [x] 1. Hesaplama ve takvim + testler
- [x] 2. Arayüz
- [x] 3. Harita ve yakıt fiyatı
- [x] 4. Fiş okuma + evaluation
- [ ] 5. Sahte form ve Playwright (tamam), sonra gerçek site (ilk deneme yapıldı, form doluyor; ana sayfadan otomatik geçişin son düzeltmesi denenmeyi bekliyor)
- [ ] 6. README (tamam), video demo (tamam), teslim

## Günlük

### 27.12.2026
**Yapılanlar**
- Node.js, Git, GitHub CLI ve FFmpeg kuruldu; kütüphanelerin güncel belgeleri okundu.
- Hesaplama, takvim, sunucu, agent, form doldurucu, arayüz, uydurma belgeler, testler ve video hattı yazıldı.

**Kararlar**
- Gemini için eski `generateContent` yerine Google'ın önerdiği Interactions API kullanıldı. `store: false` ile konuşma Google tarafında saklanmıyor; adımlar her turda yeniden gönderiliyor.
- Toplamayı model değil tool yapıyor. HGS'de tutar kalemlerin toplamını tutmazsa sonuç modele geri dönüyor.
- Ofis günleri değişince okunmuş HGS dökümünün onayı düşüyor, çünkü toplam o günlere bağlı.
- Petrol Ofisi'nin ay sonundaki eksik günlerinde önceki günün fiyatı geçerli sayılıyor ve tabloda belirtiliyor.
- Dönüş rotası gidişin kopyası değil, ayrı hesaplanıyor (denemede 17,3 km gidiş, 17,1 km dönüş).
- Form doldurucu Enter'a basmıyor ve bütün tıklamalar tek güvenlik kapısından geçiyor.
- Tatiller Diyanet'in yıllık resmi tatil listelerinden alındı (2025-2028).

**Ters gidenler**
- Güvenlik kapısı "+ Talep Ekle" yazısındaki artı işareti yüzünden izinli düğmeyi de engelledi; baştaki artı yok sayılıyor.
- Form durum paneli hiç açılmıyordu: sunucu ilk yanıtta "boş" dönüyordu. Birim testleri görmedi, video çekimi yakaladı. Düzeltildi ve uç nokta testi eklendi.
- Telefonda sayfa 111 piksel taşıyordu; ızgara sütunları düzeltildi.
- `gemini-3.8-flash` ölçüm sırasında 30 saniyede bile yanıt vermedi. Varsayılan model `gemini-3.5-flash-lite` oldu, isteklere 40 saniye sınırı ve yedek modele geçiş eklendi.
- İlk değerlendirmede taban 8/16 çıktı, ama istemi HGS'nin toplanacağını söylemiyordu; karşılaştırma haksızdı. Tabana agent ile aynı kurallar verildi: 15/16. Agent iki koşuda da 16/16.

**Gerçek sitedeki ilk deneme ve kullanıcı geri bildirimi**
- Masraf Tipi boş kaldı, ama uygulama "dolduruldu" dedi: doğru seçeneğe basılıyor, site sonradan siliyordu. Artık her seçim alanda görünüyor mu diye bakılıyor, en sonda bütün alanlar yeniden denetleniyor. Tutmayan alan "dolduruldu" sayılmıyor.
- Girişten sonra site ana sayfada kaldı: masraf adresine yalnızca bir kez dönülüyordu. Şimdi sayfa açılana kadar en çok altı kez deneniyor; giriş ya da kod ekranındayken sayfa değiştirilmiyor.
- İstek üzerine proje önerileri ve "Geçmiş taleplerim" şablonu eklendi. Geçen ayın litre fiyatı da geliyor, ama ekranda eski olduğu yazıyor.
- Testler iki hata daha yakaladı: Escape bütün talep penceresini kapatabiliyordu; simgesi yazıya bitişik "addEkle" düğmesi güvenlik kapısından geçiyordu. İkisi de düzeltildi.
- Commit öncesi tarama artık yerelde saklanan gerçek proje adlarını da arıyor.

**Gerçek sitedeki ikinci deneme**
- Bütün alanlar doldu ve son denetimden geçti; "Talep Ekle" kendiliğinden açıldı. Ama girişten sonra masraf sayfasını kullanıcı elle açtı.
- Geçiş dört yolla yeniden yazıldı: menü bağlantısı, adres, menü yazısı, yeniden yükleme. Ana sayfada artık "kullanıcı yazıyor olabilir" engeli aranmıyor. Adımlar ize yazılıyor.
- Ayrı "projeleri siteden getir" düğmesi kullanıcı isteğiyle kaldırıldı; liste form doldururken sessizce yenileniyor.
- Talep artık form bitince değil, düğmeye basılınca geçmişe giriyor.

### 28.12.2026
**Gerçek sitedeki üçüncü deneme**
- Form yine doldu, ama masraf sayfasını yine kullanıcı açtı. İzde dört geçiş yolundan hiçbiri yoktu: sorun yollarda değildi, sıra onlara hiç gelmiyordu.
- En olası neden: uygulama her turda sayfadaki bütün çerçevelere bakıyor. Yüklenmemiş gömülü bir çerçeve (duyurudaki video gibi) hiç yanıt vermiyor ve döngü orada bekliyor; sayfa değişince çözülüyor. Playwright ile üretildi, sahte siteye eklendi, test eski kodla kaldı, yeni kodla geçti. Gerçek ana sayfada böyle bir çerçeve olduğu giriş yapılmadan doğrulanamadı.
- Çerçeve denetimlerine süre sınırı kondu. Ana sayfadaki bir şifre kutusu ya da girişten önce basılmış bir düğme de artık geçişi durdurmuyor. Yanıt vermeyen çerçeve ve ana sayfa ize yazılıyor.
- İstek üzerine "Girilen bilgileri temizle" düğmesi eklendi.

**Gerçek sitedeki dördüncü deneme**
- Geçiş yine olmadı; izde ne yanıt vermeyen çerçeve ne de ana sayfa vardı. Gömülü çerçeve tahmini yanlıştı (o hata gerçekti, ama sebep o değildi).
- Bu kez tahmin yerine sitenin herkese açık ekran kodu, uydurma sunucu yanıtlarıyla yerelde çalıştırıldı (siteye giriş isteği gitmedi). Benzetimde giriş ekranı sayfa değişince de arkada kaldı ve uygulama "hâlâ giriş yapılıyor" sandı.
- Artık şifre kutusu tek başına yetmiyor, adrese de bakılıyor. Ayrıca site, girişten sonra masraf sayfasına yönlendiren bir giriş bağlantısı sunuyor; isteğe bağlı `FORM_GIRIS_URL` ayarıyla ilk o açılıyor.
- İki yol da benzetimde masraf sayfasına vardı. İz artık her adımda sayfa adını ve saniyeyi de yazıyor.
- **Asıl neden sonradan bulundu:** Node'un `.env` okuyucusu tırnaksız değerde `#`ten sonrasını yorum sayıyor. `https://site/#/sayfa` adresi `https://site/` olarak okunuyordu; uygulama ana sayfayı masraf sayfası sanıp bekliyordu. Önceki üç düzeltme bu yüzden işe yaramadı. Adres artık dosyadan tam okunuyor ve testi var.
- Ders: testler adresi doğrudan verdiği için ayar okuma hiç sınanmamıştı. İzlere sayfa adı yazılsaydı ilk denemede görülürdü.

**Hatırlatma ve süre**
- İstek üzerine ayın son iş günü masaüstü bildirimi eklendi. Uygulama kapalıyken de çalışması için Windows Görev Zamanlayıcı seçildi; hafta içi her gün 10:00'da kısa bir denetim yapılıyor, çünkü zamanlayıcı resmi tatilleri bilmiyor. Kullanıcı açmadan kurulmuyor.
- Gerçek bilgisayarda geçici bir görevle denendi: görev çalıştı ve Windows bildirimi kabul etti. Bildirimdeki "Uygulamayı aç" düğmesi elle denenmedi.
- Uygulama zaten açıkken yeniden başlatılırsa artık hata vermek yerine sayfası açılıyor.
- Süre: gerçek sitedeki 5 denemenin ortancası 2 dk 1 sn (`eval/sure.json`). Elle süre ölçülmediği için karşılaştırma yapılmadı; tahminî bir oran yazılmadı.
