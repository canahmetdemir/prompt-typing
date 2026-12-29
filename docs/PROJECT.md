# Prompt Typing: proje dokümanı

Durum: 29 Aralık 2026. Ürün yönü onaylandı, görsel yön seçildi, ekranlar ve görev metinleri onaylandı. Teknik sözleşmeler `ARCHITECTURE.md`, pazar kontrolü `research/market.md` dosyasındadır.

## 1. Ürün

Prompt Typing, yapay zekâya ne istediğini kendi cümlelerinle, açık ve akıcı biçimde yazma pratiğidir.

Kullanıcı gerçek hayattan bir durum alır, prompt'unu yazar ve iyi bir örnekle karşılaştırır. İsterse kendi yapay zekâ anahtarını ekleyip yorum alır veya prompt'unu çalıştırıp modelin ne ürettiğini görür.

### Bir tur

1. **Isınma (atlanabilir):** Aynı konudan iyi bir örnek prompt'u aynen yazar. Parmaklar ısınır, iyi bir istek nasıl kurulur görülür.
2. **Görev:** Farklı bir durum için kendi prompt'unu yazar.
3. **İşaretleme:** Cümlelerine dokunup her birinin ne söylediğini seçer: ne yapılacak, durum, beklediğin sonuç, dil ve biçim, sınırlar.
4. **Karşılaştırma:** Metnini örnekle parça parça yan yana görür; işaretlemediği parça boş kalır.
5. **Yorum (isteğe bağlı):** Yapay zekâ neyin açık, neyin eksik olduğunu söyler. Kullanıcı düzeltip yeni sürümünü öncekiyle karşılaştırır.

### Kimin için?

| Kitle | Geliş nedeni | Dönüş nedeni |
| :--- | :--- | :--- |
| Yapay zekâyı işinde kullananlar | Daha az düzeltme turuyla sonuç almak | Kendi işine benzeyen yeni görevler |
| Yeni başlayanlar | Ne yazacağını bilememek | Örneklerle ilerlediğini görmek |
| Öğrenciler ve öğretmenler | Uygulamalı alıştırma | Kısa, tek oturumluk turlar |

### Vaat etmediklerimiz

Ölçülmüş bir "prompt puanı", kanıtlanmış verim artışı veya tek doğru prompt. Aynı işi yapan çok farklı iyi prompt'lar vardır; örnek yalnızca bir örnektir.

## 2. Kararlar

| No | Karar | Gerekçe | Veren |
| :--- | :--- | :--- | :--- |
| K1 | Ürün doğal dilde prompt pratiğidir; örnek yazma ve kendi prompt'unu yazma birlikte | İnsanlar modellere düz cümleyle yazıyor | Can |
| K2 | Backend yok. Yapay zekâ kullanıcının kendi API anahtarıyla, tarayıcıdan doğrudan çağrılır | Sunucu, maliyet ve hesap yönetimi gerekmez | Can |
| K3 | Uygulama anahtarsız da eksiksiz çalışır | Ziyaretçilerin çoğunda API anahtarı yok | Can |
| K4 | Anahtarsız kullanıcı, değerlendirme metnini kopyalayıp kendi sohbetine yapıştırabilir | ChatGPT Plus ve Claude Pro aboneliği API anahtarı vermiyor | Can |
| K5 | Yapay zekâ puan vermez, yorum yazar | Modeller arasında puan karşılaştırılamaz | Can |
| K6 | Başlangıç sağlayıcıları Claude, OpenAI ve Gemini | Üçü de tarayıcıdan çağrıya izin veriyor (denendi) | Can |
| K7 | Anahtar varsayılan olarak sekme kapanınca silinir; kullanıcı isterse cihazda kalır | Tarayıcıda duran anahtar tamamen güvenli olamaz | Can |
| K8 | Her istek bir düğmeyle başlar; otomatik istek yok | Ücreti kullanıcı öder, metin sağlayıcıya gider | Can |
| K9 | Svelte 5, TypeScript, Vite; tek statik container | Küçük paket, tek küçük VPS | Can |
| K10 | Rekorlar yalnızca ısınmada; aynı metin 14 gün sonra yeniden sayılır | Serbest yazıda hız hedef değildir | Can |
| K11 | Tuş zamanları saklanmaz, yalnızca özet sayılar saklanır | Daha az veri, daha az gizlilik riski | Varsayılan |
| K12 | Örneklerde Türkçe karakter ve olağan noktalama var; düz çift tırnak, kod ve biçim işareti yok | Doğal dil; her klavyede yazılabilir | Varsayılan |
| K13 | Kod MIT, içerik CC BY 4.0 | Açık vitrin projesi | Varsayılan |
| K14 | Görsel yön: isteğin her parçası bir renktir, eksik parça kesik çizgiyle görünür; büyük başlıklar ve konu çizimleri eşlik eder | Renk süs değil, geri bildirimin kendisi | Can |
| K15 | Çizimler görev başına değil, beş konu başınadır | Yeni görev eklemek çizim gerektirmez | Varsayılan |
| K16 | Görev ile karşılaştırma arasında işaretleme adımı var; boş bırakılabilir | Anahtarsız kullanıcı da neyi söylemediğini kendi görür | Can |
| K17 | NVIDIA, OpenRouter, Groq, Mistral ve kendi sunucun (vLLM, Ollama) da bağlanabilir | Daha çok anahtar kaynağı | Can |
| K18 | NVIDIA yalnızca uygulamayı kendi bilgisayarında çalıştıranlara açık, yayındaki sitede kapalı | NVIDIA tarayıcıdan doğrudan çağrılamıyor; ziyaretçinin anahtarı VPS'ten geçmesin | Can |
| K19 | GitHub'da CI yok; kontroller push'tan önce yerelde `npm run check` ile koşar | Bu ölçekte yerel kontrol yeterli | Can |

"Varsayılan" kararlar Can itiraz ederse değişir.

## 3. Kapsam

### 1.0

- **Görevler:** Beş konuda en az 30 görev, her biri Türkçe ve İngilizce. Konular: Yazışma, Öğrenme, Planlama, İş, Yazılım.
- **Isınma:** Örneği yazma; net WPM, basış doğruluğu, ritim ve takılınan kelimeler.
- **Yazma alanı:** Serbest düzenleme, taslağın otomatik saklanması, sürümler.
- **İşaretleme:** Cümlelere parça verme; dokunma, fare ve klavyeyle.
- **Karşılaştırma:** Parça parça iki metin, yazma akışı özeti (ne kadar düşündün, nerede durdun, ne kadarını sildin).
- **Yapay zekâ:** Bağlantı kurma ve sınama, yorum alma, prompt'u çalıştırma, iki sürümün çıktısını karşılaştırma, yorum metnini kopyalama.
- **Geçmiş:** Denemeler, sürümler, ısınma eğilimi ve rekorlar.
- **Genel:** TR/EN arayüz, açık ve koyu tema, klavyeyle tam kullanım, çevrimdışı çalışma, dışa/içe aktarma, tüm veriyi silme.

### Sonra

Kendi durumunu ekleme, yerel model (Ollama), görev paketi paylaşma, öğretmenler için sınıf bağlantısı. Hiçbiri 1.0'ı beklemez ve talep görülmeden başlamaz.

### Yapılmayacaklar

Sıralama tablosu, seri baskısı, zorunlu hesap, reklam, üçüncü taraf izleyici, prompt puanı.

## 4. Ekranlar

| Ekran | Kullanıcının işi | Ana öğeler |
| :--- | :--- | :--- |
| Başlangıç | Hemen bir göreve girmek | Önerilen görev, konu seçimi, kaldığın yer |
| Isınma | Örneği akıcı yazmak | Metin, imleç, ilerleme; bitince kısa özet ve göreve geçiş |
| Görev | Kendi prompt'unu yazmak | Durum, yazma alanı, parça soruları, "Bitirdim" |
| İşaretle | Hangi cümlenin neyi söylediğini görmek | Beş parçadan görevde olanlar, cümleler |
| Karşılaştırma | Neyi eksik bıraktığını görmek | Parçalara ayrılmış iki metin, yazma akışı, "Düzelt", "Yapay zekâya sor" |
| Yorum | Tek en önemli eksiği anlamak | Büyük soru, işaretli metin, açık ve eksik olanlar |
| Çalıştırma | Prompt'un etkisini görmek | Model yanıtı; iki sürüm varsa yan yana |
| Geçmiş | İlerlemeyi görmek | Denemeler, ısınma eğilimi |
| Ayarlar | Uyarlamak | Dil, tema, yapay zekâ bağlantısı, veri |
| Hakkında | Sayılara ve gizliliğe güvenmek | Ölçümler, sınırlar, anahtarın ve metnin nereye gittiği |

Tasarlanacak durumlar: ilk ziyaret, anahtar yok, anahtar geçersiz, kota veya hız sınırı, yanıt yarıda kesildi, çevrimdışı, boş geçmiş, depolama kapalı, güncelleme hazır.

## 5. Yapay zekâ kuralları

- Anahtar uygulamanın sunucusuna, dışa aktarma dosyasına, adrese veya günlüğe yazılmaz; yalnızca seçilen sağlayıcıya gider.
- İlk istekten önce metnin hangi sağlayıcıya gideceği ve ücretin kullanıcıya ait olduğu yazılır.
- Kullanıcıya bu uygulama için ayrı ve harcama limitli bir anahtar açması önerilir. OpenAI personeli, anahtarların başka uygulamalara girilmesini önermiyor; bunu gizlemeyiz.
- Model listesi sağlayıcıdan okunur, koda sabit model adı yazılmaz.
- Yanıt düz metin olarak gösterilir, HTML olarak işlenmez.
- Yorum şunları içerir: anlaşılan istek, açık olanlar, eksik veya belirsiz olanlar, en önemli tek öneri. Hazır "düzeltilmiş prompt" yalnızca istenirse gelir; amaç kullanıcının yazmasıdır.

## 6. Ölçüm

- **Isınma:** net WPM, basış doğruluğu, ritim, en çok beklenen üç kelime.
- **Görev:** ilk tuşa kadar geçen süre, etkin yazma süresi, 2 saniyeyi aşan duraklar, silinen karakter oranı, kelime sayısı. Bunlar iyi veya kötü diye etiketlenmez; hız hedef gösterilmez.
- 100 karakterden veya 15 saniyeden kısa, odağı kaybolan, 30 saniye hareketsiz kalan ya da yapıştırma içeren ısınma rekor sayılmaz.

## 7. İçerik

- Her görevde: iki dilde durum (en çok 320 karakter), kısa başlık, 3-5 parça sorusu, iki dilde örnek prompt (200-500 karakter).
- Durumlar sıradan ve somuttur: gecikmiş kargo, ilk kez kira sözleşmesi okuma, toplantı özeti, çalışmayan form.
- Örnekler konuşur gibi yazılır; "Sen uzman bir..." kalıbı kullanılmaz. Gerçek kişi, şirket ve ürün adı geçmez.
- Türkçe ve İngilizce sürümler birbirinin çevirisi değil, aynı işin doğal karşılığıdır.
- Metinleri Can okuyup onaylar.

## 8. Kalite hedefleri

| Alan | Hedef |
| :--- | :--- |
| Isınmada tuştan çizime, p95 | en fazla 32 ms |
| İlk yük JavaScript, gzip | en fazla 60 KB (içerik ve yapay zekâ kodu hariç) |
| Erişilebilirlik | WCAG 2.2 AA; axe taraması ve elle klavye testi |
| Tarayıcılar | Chromium, Firefox, WebKit güncel sürümleri |
| Dağıtım | Tek statik Caddy container'ı; RAM yayından önce ölçülür |
| Güvenlik | Dış script yok; bağlantı izni yalnızca kendi adresimiz, desteklenen sağlayıcılar ve yerel makine |

## 9. Riskler

| Risk | Önlem |
| :--- | :--- |
| Benzer araçların olması | Kendi durumundan yazma, sürüm karşılaştırma, Türkçe içerik, hesapsız kullanım |
| Anahtarın çalınması | Sıkı CSP, dış script yok, sekme ömürlü saklama, limitli anahtar önerisi |
| Sağlayıcının tarayıcıdan çağrıyı kapatması | Sağlayıcılar ayrı uyarlayıcılarda; kopyala-yapıştır yolu her zaman açık |
| Yorumların tutarsız olması | Puan yok, yorumu hangi modelin yazdığı görünür |
| Talebin düşük olması | Yayından önce 5-10 kişiyle deneme |

## 10. Geliştirme akışı

| Aşama | Çıktı | Can'ın onayı |
| :--- | :--- | :--- |
| 1. Tanım ve mimari | Bu doküman, `ARCHITECTURE.md` | Yön onaylandı |
| 2. Görsel yön | Tuvalde üç yön | Seçildi (K14) |
| 3. Çekirdek | Motor, depo, içerik denetimi, yapay zekâ katmanı | Gerekmez |
| 4. Ayrıntılı ekranlar | Seçilen yönde bütün ekranlar ve durumlar | Onaylandı |
| 5. Arayüz ve içerik | Çalışan ekranlar, 30 görev | Onaylandı |
| 6. Doğrulama | Testler, erişilebilirlik, gerçek anahtarlarla deneme, kullanıcı denemesi | localhost sürümü denendi |
| 7. Yayın | README, push, infra kaydı | GitHub tamam, VPS yayını bekleniyor |

Commit'ler yerelde birikir; push yalnızca sonda ve onayla yapılır.
