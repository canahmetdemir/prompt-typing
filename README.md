# Prompt Typing (`prompt-typing`)

GitHub Reposu: `canahmetdemir/prompt-typing`  
Hedef Domain: `https://prompt-typing.example.com`

---

## 1. MVP Vizyonu

Standart klavye hız testleri düz düzyazı kelimelerine odaklanır; ancak AI ile çalışan geliştiricilerin günlük yazım pratiği **yapılandırılmış prompt'lar, özel ayraçlar (`{}`, `[]`, ` ``` `, `<>`, `"`), JSON şemaları, hata çıktıları ve Türkçe–İngilizce teknik terim geçişlerinden** oluşur.

**Prompt Typing**, AI mühendisliği ve günlük prompt yazım pratiğine özel tasarlanmış bir **klavye hız, doğruluk ve ritim testi** uygulamasıdır.

> **Mimari Prensip (v1 / MVP):** İlk sürüm **%100 istemci taraflıdır (client-side)**. Herhangi bir backend, veritabanı veya harici LLM API çağrısı yoktur. Tüm prompt havuzu statik JSON/TS modüllerinden yüklenir, geçmiş skorlar tarayıcıda (`localStorage`) tutulur.

---

## 2. Ölçülecek Temel Metrikler

1. **Net & Raw WPM (Words Per Minute):** Düz metin ve özel sembol yoğunluğuna göre normalize edilmiş gerçek yazım hızı.
2. **Delimiter & Syntax Hatası Analizi:** Süslü parantez `{}`, köşeli parantez `[]`, backtick `` ` ``, XML etiketleri `<tag>`, tırnak `"` ve iki nokta `:` karakterlerindeki hata sayısının ayrı raporlanması.
3. **Backspace Oranı (`Backspace %`):** Toplam tuş vuruşuna kıyasla silme/düzeltme oranı; kullanıcının yazarken ne kadar tereddüt ettiğini gösterir.
4. **Ritim ve Akış Tutarlılığı:** Tuş vuruşları arası gecikme varyansı (düz metinden kod/şema bloğuna geçerken yaşanan hız düşüşlerinin tespiti).

---

## 3. Pratik Modları

- **System Prompt Modu:** Rol tanımı, kısıtlar, adım adım talimatlar ve XML/Markdown blokları (`<context>`, `### Kurallar`, `- `) içeren gerçekçi sistem prompt'ları.
- **JSON / Schema Modu:** Structured output şemaları, tool/function tanımları, tip kısıtları ve yoğun süslü parantez / tırnak pratikleri.
- **Debug / Context Modu:** Stack trace parçaları, dosya yolları, CLI bayrakları ve beklenen/gerçekleşen davranışı açıklayan hata ayıklama prompt'ları.
- **TR–EN Karışık Mod:** Günlük pratikte olduğu gibi Türkçe cümle yapısı içinde İngilizce teknik terimler (`latency`, `idempotent`, `reverse proxy`, `schema validation`, `edge case`) barındıran hibrit metinler.

---

## 4. Teknik Yığın ve Dağıtım Hedefi

- **Önerilen Yığın:** Vite + React (veya Preact/Svelte) + TypeScript + Tailwind CSS
- **Veri Saklama:** Statik veri seti (`src/data/prompts/*.json`) + `localStorage` (son testler, kişisel rekorlar, en sık hata yapılan semboller)
- **Yerel Geliştirme Portu:** `http://localhost:5173`
- **Prod Dağıtımı:** Statik derleme (`dist/`) hafif bir Nginx/Caddy static container içinde `80` portundan sunulur ve VPS'te `prompt-typing.example.com` üzerinden yayınlanır.

---

## 5. MVP Yol Haritası

- [ ] Klavye olaylarını (keystroke zamanlaması, backspace, özel karakter eşleşmesi) yakalayan çekirdek typing engine
- [ ] 4 ana mod için başlangıç seviyesinde küratörlü statik prompt veri seti (her modda en az 10 gerçekçi örnek)
- [ ] Test sonu özet ekranı (Net WPM, Doğruluk %, Delimiter Hata Dağılımı, Backspace Oranı)
- [ ] `localStorage` tabanlı yerel istatistik geçmişi ve klavye kısayolu (`Tab + Enter` ile hızlı yeniden başlatma)
- [ ] Statik prod sunumu için hafif `Dockerfile`
