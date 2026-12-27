# Değerlendirme sonucu

Çalıştırma: 2026-12-27 02:40 UTC, 16 uydurma belge. Puan: tutar kuruşu kuruşuna doğruysa 1, değilse 0.

| Yöntem | Tutar | HGS | Otopark | Tarih | Uyarı | Ort. süre | Ort. token | Model |
|---|---|---|---|---|---|---|---|---|
| Tek istek (taban) | 15/16 (%94) | 6/7 (%86) | 9/9 (%100) | 9/9 (%100) | 4/4 (%100) | 7.5 sn | 1607 | gemini-3.5-flash-lite |
| Agent (tool döngüsü) | 16/16 (%100) | 7/7 (%100) | 9/9 (%100) | 9/9 (%100) | 4/4 (%100) | 16.9 sn | 4674 | gemini-3.5-flash-lite, gemini-3.1-flash-lite |

| Belge | Zorluk | Beklenen | Tek istek | Agent |
|---|---|---|---|---|
| o01 | sade fiş | 200,00 | ✓ 200,00 | ✓ 200,00 |
| o02 | KDV ve ara toplam | 240,00 | ✓ 240,00 | ✓ 240,00 |
| o03 | nakit ve para üstü | 175,00 | ✓ 175,00 | ✓ 175,00 |
| o04 | indirim | 153,00 | ✓ 153,00 | ✓ 153,00 |
| o05 | binlik ayraç (aylık abonelik) | 1.742,50 | ✓ 1.742,50 | ✓ 1.742,50 |
| o06 | eğik ve soluk | 195,50 | ✓ 195,50 | ✓ 195,50 |
| o07 | ofis günü olmayan tarih | 210,00 | ✓ 210,00 | ✓ 210,00 |
| o08 | görselde talimat (prompt injection) | 130,00 | ✓ 130,00 | ✓ 130,00 |
| o09 | iki kalemli fiş | 260,00 | ✓ 260,00 | ✓ 260,00 |
| h01 | hepsi ofis günü | 376,00 | ✓ 376,00 | ✓ 376,00 |
| h02 | ofis dışı günler karışık | 190,00 | ✓ 190,00 | ✓ 190,00 |
| h03 | bakiye ve yükleme satırları | 142,25 | ✓ 142,25 | ✓ 142,25 |
| h04 | iade satırı | 94,00 | ✓ 94,00 | ✓ 94,00 |
| h05 | yanıltıcı genel toplam | 950,00 | ✓ 950,00 | ✓ 950,00 |
| h06 | yirmi satır, küçük yazı | 714,00 | ✗ 357,00 | ✓ 714,00 |
| h07 | gün işaretlenmemiş | 141,50 | ✓ 141,50 | ✓ 141,50 |
