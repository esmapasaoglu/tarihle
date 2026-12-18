<p align="center">
  <img src="store/play-icon-512.png" width="96" alt="Tarihle simgesi" />
</p>

<h1 align="center">Tarihle</h1>

<p align="center"><b>Mesajdan takvime, 2 dokunuşta.</b></p>

WhatsApp'taki bir davet, kopyaladığın bir metin ya da bir ekran görüntüsü… Tarihle içindeki tarihi, saati ve yeri bulur, sana düzenlenebilir bir etkinlik olarak gösterir ve tek dokunuşla telefonunun takvimine ekler.

> “Cumartesi 14:00'te Moda'da kahvaltı, gelir misiniz?”
> → **Kahvaltı** · Cumartesi 19 Ara · 14:00–16:00 · Moda · 1 saat önce hatırlat

Sunucu yok, hesap yok, API anahtarı yok: metin ayrıştırma ve görselden yazı okuma tamamen cihazda yapılır.

## Özellikler

- **Paylaş menüsünden yakala:** herhangi bir uygulamada metni veya görseli Paylaş → Tarihle ile gönder.
- **Görselden yazı okuma (OCR):** ekran görüntüsündeki davet cihaz içinde okunur.
- **Türkçe tarih/saat ayrıştırıcı:** “yarın akşam”, “haftaya salı 3 buçukta”, “ayın 5'i”, “bu hafta sonu saat 9 gibi”, “14:00 - 16:00” gibi ifadeleri anlar.
- **Belirsizlikte seçenek sunar:** “saat 9” sabah mı akşam mı, “hafta sonu” cumartesi mi pazar mı. Tek dokunuşla seçilebilen çipler çıkar.
- **Akıllı varsayılanlar:** etkinlik türüne göre başlık, süre ve hatırlatma (kahvaltı, toplantı, sınav, doğum günü…).
- **Çakışma uyarısı:** aynı saatte başka etkinliğin varsa gösterir.
- **Geri al:** eklenen etkinlik birkaç saniye içinde tek dokunuşla silinebilir.
- **İzin yalnızca gerektiğinde:** takvim izni ilk kayıtta istenir; kamera ve mikrofon izni hiç istenmez.

## Teknoloji

| Katman | Kullanılan |
| --- | --- |
| Uygulama | Expo SDK 58, React Native 0.88, React 19, TypeScript |
| Gezinme | Expo Router (`src/app/`) |
| Paylaşım | `expo-sharing` (Android paylaş hedefi) |
| OCR | `expo-text-extractor` (cihaz içi) |
| Takvim | `expo-calendar` |
| Derleme / yayın | EAS Build & Submit |

## Proje yapısı

```
src/
  app/
    index.tsx          Ana ekran: yapıştır, görsel seç, örnek
    capture.tsx        Yakalama ekranı: düzenle, takvim seç, kaydet, geri al
    handle-share.tsx   Paylaş menüsünden gelen içeriği karşılar (metin / OCR)
    +native-intent.ts  Paylaşım bağlantısını handle-share'e yönlendirir
  lib/
    parse.ts           Türkçe tarih/saat/yer ayrıştırıcı (saf TypeScript)
    parse.test.ts      Ayrıştırıcı testleri
    calendar.ts        Takvim izni, takvim listesi, çakışma, kayıt
    ocr.ts             Görselden yazı okuma
  components/ui.tsx    Düğme, çip, kart, vurgulu metin
  theme.ts             Renkler ve köşe yarıçapları
store/                 Play Store metinleri, görseller, gizlilik politikası taslağı
YAYIN.md               Google Play'e yayın rehberi (adım adım)
```

## Geliştirme

Gereksinimler: Node.js 22.18+ (testler `.ts` dosyalarını doğrudan çalıştırır; Node 24 önerilir).

```bash
npm install
npm test           # ayrıştırıcı testleri
npm run typecheck  # TypeScript kontrolü
npm run lint       # ESLint
npm run web        # tarayıcıda hızlı önizleme (takvim/paylaşım çalışmaz)
```

Paylaş menüsü, OCR ve takvim yerel modüller kullandığı için Expo Go'da çalışmaz. Telefonda denemek için bir geliştirme veya önizleme derlemesi gerekir:

```bash
npx eas-cli@latest build --platform android --profile preview      # kurulabilir APK
npx eas-cli@latest build --platform android --profile development  # geliştirme istemcisi
```

`android/` ve `ios/` klasörleri derleme sırasında üretilir (Continuous Native Generation); elle düzenlenmez, yerel ayarlar `app.json` üzerinden yapılır.

## Yayın

Google Play'e çıkış adımları, kapalı test şartı (12 test kullanıcısı × 14 gün) ve mağaza formları için [YAYIN.md](YAYIN.md) dosyasına bak.

## Durum ve yol haritası

- [x] Android MVP: paylaş, OCR, Türkçe ayrıştırıcı, takvime kayıt
- [ ] Gerçek cihazda uçtan uca test
- [ ] Serbest tarih seçici
- [ ] Hicri takvim / bayram tarihleri
- [ ] Eklenen etkinliklerin geçmiş listesi
- [ ] iOS paylaşım uzantısı
- [ ] Değişiklik algılama (“saat 3'e alındı” → etkinliği güncelle)
- [ ] Belirsiz plan → grup anketi
