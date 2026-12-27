# AGENTS.md

## Proje
Aylık yol masrafı talebini hazırlayıp web formuna dolduran yerel uygulama. Ayrıntı: INTENT.md, plan: PROGRESS.md.

## Çalışma şekli
- INTENT.md ve plan onaylanmadan kod yazma.
- Kullanıcıyla Türkçe ve sade konuş; teknik işleri sen yap. Kullanıcının bilgisayarı Windows.
- Kütüphaneleri kullanmadan önce güncel belgelerini oku.
- Kapsamı süre gerekçesiyle küçültme.
- README.md ve PROGRESS.md güncel kalsın; README kurs konularını ve nerede kullanıldıklarını yazsın.
- Uygulama tek komutla başlasın (`npm start`); bu komut ve test komutları README'de olsun.

## Komutlar
- Başlat: `npm start` · Test: `npm test` (hızlılar `npm run test:hizli`, tarayıcılı `npm run test:form`) · Tip: `npm run typecheck`
- Fiş okuma puanı: `npm run eval` · Gizli bilgi taraması: `npm run tara` · Demo: `npm run video`
- Klasörler: `shared/` hesap, `server/` sunucu ve agent, `web/` arayüz, `mock-form/` sahte site, `eval/` değerlendirme, `video/` demo.
- Ekran görüntüsü ve belge yalnızca uydurma veriyle, `eval/gorseller/` ve `docs/` içinde olabilir.

## Kurallar
- Depo herkese açık: anahtarlar, site adresi (FORM_URL) yalnızca .env'de; .env.example değersiz. Gerçek proje adı, fiş, ekran görüntüsü commit edilmez.
- Form otomasyonu Ekle, Kaydet ve onay düğmelerine ASLA basmaz. Şifre okumaz, saklamaz.
- Yapay zekânın okuduğu tutar kullanıcı onaylamadan toplama girmez.
- Para hesapları kuruş (tam sayı) ile yapılır.

## Form alanları
Başlık, Masraf Grubu, Masraf Tipi, Proje (açılır liste), DocumentNumber, Firma Adı, Tarih, Para Birimi, Toplam Tutar, Doküman, Açıklama.
Akış: kullanıcı giriş yapar > masraf talepleri sayfası > "Masraf Talepleri" sekmesi > "Talep Ekle" > alanları doldur > dur.
Tarih = talebin girildiği gün. Proje listesinde yazılan (birden çoksa ilk) proje seçilir; bulunamazsa kullanıcıya sor.
Listedeki "2 / 2" yönetici ve finans onayıdır; kalem sayısı değildir.

## Açıklama örneği
05.08.2026, 12.08.2026, 19.08.2026, 26.08.2026 tarihleri için ofise gidiş yakıt masrafı: 50 km × 0,08 L/km × 96,10 TL = 384,40 TL günlük. 4 gün = 1.537,60 TL || HGS = ... || OTOPARK = ... || TOPLAM = ...
