# Esnaf Simülasyonu · Faz 0

Tek kafe, tek mahalle (Bahçelievler), 36 aylık simülasyon motoru ve ay sonu raporu.

- `src/kurallar/2026.json` — Türkiye 2026 kuralları (gelir vergisi dilimleri, asgari ücret, SGK, Bağ-Kur, KDV, stopaj, kıdem/ihbar). Kod oran içermez.
- `src/ayarlar/` — denge katsayıları (`denge.json`), kafe ürünleri ve paketleri (`kafe.json`), mahalle, dükkân yerleri ve NPC rakipler (`mahalle.json`).
- `src/engine/` — arayüzden bağımsız, deterministik motor. `ayiKapat(durum, kararlar)` saf fonksiyondur: aynı tohum ve kararlar hep aynı sonucu verir.
- `src/ui/` — React ile basit mobil öncelikli arayüz.
- `scripts/denge.ts` — bot stratejileriyle 20'şer sezon oynatıp denge özeti basar.

```
npm install
npm run dev      # geliştirme sunucusu
npm test         # motor testleri
npm run denge    # denge raporu (--detay ile ay ay)
npm run build    # dist/index.html: tek dosyalık oynanabilir sürüm
```
