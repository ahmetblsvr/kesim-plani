# KesimPlanı Pro — Mobilya Panel Ebatlama & Yatar Daire Kesim Planı

> **Canlı Uygulama (Kurulumsuz, Telefon & Bilgisayar Uyumlu):** https://ahmetblsvr.github.io/kesim-plani/

Mobilyacılar, marangozhaneler ve panel ebatlama atölyeleri için geliştirilmiş; **Yatar Daire (Sabit Siper)** ve **Panel Ebatlama / CNC** çalışma alışkanlıklarına birebir uyumlu, %100 tarayıcı içi (internetsiz çalışabilen) kesim planı ve maliyet optimizasyon uygulaması.

## Özellikler

### Kesim Optimizasyonu & Usta Dostu Planlar
- **3 Alternatif Kesim Planı (Anlık Karşılaştırma):**
  1. **Yatar Daire — Sabit Siper:** En az tabaka sayısını koruyarak aynı enli parçaları ortak şeritlerde toplar, siper değişimini ve aynı ölçüye geri dönüşü en aza indirir.
  2. **Minimum Fire — Ebatlama:** En az tabaka ve en yüksek plaka doluluğu (panel ebatlama / CNC için).
  3. **Saf Şerit — 0 Geri Dönüş / Alternatif Yön:** Hiçbir ölçüye geri dönmeyen saf şerit veya alternatif kesim yönü.
- **Son Tabakada Maksimum Fire / Artık:** İlk tabakalar ağzına kadar doldurulur (`%88–95`), kalan boşluk tek büyük kullanılabilir parça olarak **son tabakada** toplanır.
- **Akıllı 2 Kenar L-Traş (Gönyeleme):** 50 kg'lık MDF tabakasını 4 kez çevirmemek için varsayılan olarak sadece **Üst + Sol** referans kenarlarına (`10 mm`) traş uygulanır; kesim değmeyen Alt/Sağ kenarlara gereksiz traş yazılmaz. (İstenirse tek tıkla `5 mm`, `Traşsız` veya `4 Kenar Ebatlama` seçilebilir.)
- **Parça Adlı Kesim Sırası & Aynı Siper İşaretleri:** Her kesim adımında (`K1, K2, ...`) **hangi parçanın/şeridin kaça kesildiği** ve arka arkaya aynı siperde yapılacak kesimler (`🔒 ×2 aynı ayar`, `↳ Ayarı bozma`) açıkça yazar.
- **Aynı Tabakaları Tek Kartta Gruplama:** Birebir aynı kesime sahip tabakalar `×N AYNI` rozetiyle gruplanır.

### Hızlı Veri Girişi & Atölye Araçları
- **Altta Sabit Hızlı Parça Ekleme (`Enter` ile Ekle):** Uzun listelerde yukarı çıkmadan klavyeden seri ölçü girişi + **`Ctrl+Z` Geri Al** geçmişi + hızlı arama.
- **Hazır Dolap Sihirbazı & Kişisel Modül Kütüphanesi:** Kapaklı dolap, teleskopik raylı şifonyer veya kitaplık ölçülerini girip parçaları otomatik çıkarın; kendi sık yaptığınız modülleri tarayıcıya kalıcı kaydedin.
- **Excel / Not Defterinden Toplu Yapıştırma** ve Excel uyumlu `.csv` dışa aktarma.
- **Çoklu Malzeme / Renk / Kalınlık Gruplaması** ve Türkiye standart tabaka şablonları (`2100×2800`, `1830×3660`, `1220×2440`, `2100×2440`, `1700×2100` mm).
- **Desen / Su Yönü Kilidi:** `Döner`, `Boy ↔` veya `En ↕`.
- **Arkalık Kanalı (Lamba) & Ø35 Menteşe Deliği İşaretleme:** Şemada, etiketlerde ve CNC DXF çıktısında parça 90° dönse bile doğru kenarda görünür.
- **Kalıcı Atölye Artık Deposu:** Kullanılabilir artıkları tek tıkla depoya kaydedin; sonraki projelerde uygun artık varsa otomatik önerilir.
- **"Kesildi İşaretle" Atölye Takibi:** Tablette veya bilgisayarda kesilen parçaları şema üzerinden tek tıkla işaretleyin.

### Maliyet, Teklif & Çıktılar
- **Rulo Bazlı PVC Kenar Bandı Hesabı:** `0.4 / 0.8 / 1 / 2 mm` bantlar için rulo fiyatı (`₺`) ve rulo metrajı (`150 m`) girilerek gerçek metre maliyeti, rulo tüketimi ve opsiyonel net ölçüden bant düşümü hesaplanır.
- **Müşteri Teklif PDF'i:** Plaka + PVC + kesim + hırdavat/aksesuar + işçilik + kâr marjı (%) + KDV (%) ile kâr oranını gizleyen profesyonel A4 teklif çıktısı.
- **Yazdırılabilir A4 Kesim Planı & Yapışkanlı Parça Etiketleri:** 4 kenar PVC bant şeması, kanal ve menteşe bilgisiyle kesilip yapıştırılabilir etiketler.
- **CNC / AutoCAD 1:1 mm DXF Çıktısı:** `SHEET_OUTLINE`, `TRIM_AREA`, `PARTS`, `CUT_LINES`, `GROOVES`, `HINGES` ve `LABELS` katmanlarıyla doğrudan CAM yazılımlarına aktarılabilir `.dxf` dosyası.

## Kurulum ve Çalıştırma

Gereksinim: [Node.js](https://nodejs.org/) v18+

```bash
npm install
npm run dev
```

Tarayıcıda `http://localhost:5173` adresini açın.

## Testler ve Üretim Derlemesi

```bash
# Birim testlerini çalıştır (Vitest)
npm test

# Üretim paketi oluştur (dist/ klasörüne)
npm run build

# Üretim paketini önizle
npm run preview
```

## Teknolojiler

- **React 19** + **TypeScript 5**
- **Vite 6** + **Tailwind CSS 4**
- **Vitest** (Giyotin kesim, kerf, traş, su yönü, sabit siper ve DXF birim testleri)
- **Saf Tarayıcı İçi Çalışma:** Sunucu veya veritabanı gerektirmez; projeler, modül kütüphanesi ve artık deposu tarayıcı `localStorage` alanında otomatik saklanır ve `.json` olarak yedeklenebilir.

## Lisans

[MIT](LICENSE)
