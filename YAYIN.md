# Tarihle'yi Google Play'e çıkarma rehberi

Bu proje Android öncelikli ilk sürümdür: paylaş, ayrıştır, takvime ekle. Sunucu ve API anahtarı gerekmez. iOS ayarları hazırdır ama paylaş eklentisi iOS'ta şimdilik kapalıdır.

Komutlar PowerShell'de, bu klasörün içinde çalıştırılır.

## 0. Bir kez: hesaplar

1. **Expo hesabı** (ücretsiz): https://expo.dev/signup. Bulutta derleme için.
2. **Google Play Console** (tek seferlik 25 USD): https://play.google.com/console/signup. Kimlik doğrulaması birkaç gün sürebilir.
   - **Kişisel hesap** açarsan: yayına çıkmadan önce **en az 12 test kullanıcısının 14 gün boyunca** kapalı teste katılı kalması zorunlu (adım 4).
   - **Kuruluş hesabı** açarsan bu kural yok ama D-U-N-S numarası gerekir.

## 1. Telefonunda dene (geliştirme sürümü)

Paylaş menüsü ve görselden yazı okuma Expo Go'da çalışmaz. Telefona kurulan bir test sürümü gerekir.

```powershell
npm install
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --platform android --profile preview
```

Derleme bitince EAS bir bağlantı ve QR kod verir. Telefonda açıp APK'yı kur (bilinmeyen kaynaklara izin istenir).

Denenecekler:
- WhatsApp'ta bir mesaja uzun bas → Paylaş → listede **Tarihle** çıkıyor mu?
- Bir ekran görüntüsünü paylaş → tarih bulunuyor mu?
- "Takvimime ekle" → Google Takvim'de görünüyor mu, hatırlatma kurulmuş mu?
- "Geri al" etkinliği siliyor mu?

Kod değiştirip anında görmek istersen: `--profile development` ile derle, sonra `npx expo start` çalıştır.

## 2. Paket adını kesinleştir

`app.json` içindeki `"package": "app.tarihle.mobile"` Play'e ilk yüklemeden sonra **bir daha değiştirilemez**. Kendi alan adın varsa ters yazımıyla değiştir (ör. `com.alanadin.tarihle`).

## 3. Mağaza sürümünü derle

```powershell
npx eas-cli@latest build --platform android --profile production
```

Çıkan `.aab` dosyasını indir. İmzalama anahtarını EAS saklar. Kaybetmemek için `npx eas-cli@latest credentials` ile yedeğini al.

## 4. Play Console'da uygulamayı oluştur

1. **Uygulama oluştur**: ad "Tarihle", dil Türkçe, Uygulama, Ücretsiz.
2. **Mağaza girişi**: `store/listing-tr.md` içindeki metinler ve `store/` klasöründeki görseller. Ekran görüntülerini test sürümünden çek.
3. **Gizlilik politikası**: `store/privacy-policy-tr.md` içeriğini herkese açık bir sayfada yayınla (Google Sites, GitHub Pages, Notion herkese açık sayfa vb.). Köşeli parantezli yerleri doldur, URL'yi gir.
4. **Uygulama içeriği** formları: `store/play-data-safety.md`.
5. **Test › Kapalı test**: yeni bir kanal aç, `.aab`'ı **ilk seferde elle** yükle (Google ilk yüklemeyi API'ye bırakmaz). Test kullanıcılarının e-postalarını ekle, katılım bağlantısını gönder.
6. **12 kişi × 14 gün** dolunca (kişisel hesaplar için) **Üretim erişimi için başvur**. Google birkaç soru sorar: testten ne öğrendin, ne değiştirdin vb.
7. Onaydan sonra **Üretim** kanalına sürüm çıkar ve incelemeye gönder. İlk inceleme genellikle birkaç gün sürer.

## 5. Sonraki sürümler

`app.json` içinde `version`'ı artır (ör. 1.0.1). `versionCode`'u EAS kendisi artırır. Ardından:

```powershell
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest submit --platform android --latest
```

`submit` için Play Console'da bir hizmet hesabı anahtarı (JSON) gerekir: https://docs.expo.dev/submit/android/

## Bilinen sınırlar (bu sürüm)

- Tarih bulunamazsa kullanıcı yalnızca Bugün/Yarın/Cumartesi/Pazar arasından seçebilir. Serbest tarih seçici v1.1'de.
- Bayram, kandil gibi hicri tarihli ifadeler henüz tanınmıyor.
- Geçmiş yakalamalar listesi ve ana ekran widget'ı yok.
- iOS paylaş eklentisi kapalı (`app.json` › `expo-sharing` › `ios.enabled`).
