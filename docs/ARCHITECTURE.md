# Prompt Typing: mimari

Türlerin tek kaynağı `src/contracts/`, eşiklerin tek kaynağı `src/contracts/limits.ts` dosyasıdır. Bu doküman türleri tekrarlamaz; davranışı ve sınırları tanımlar. Kapsam `PROJECT.md` dosyasındadır.

## 1. Bir bakışta

```
Tarayıcı
 ├─ Isınma:  input → engine → surface → özet
 ├─ Görev:   textarea → domain/compose → sürüm → işaretler
 ├─ Depo:    IndexedDB (sonuçlar), localStorage (ayarlar)
 └─ ai ────────────► sağlayıcı veya kullanıcının kendi sunucusu (vLLM, Ollama)
                      NVIDIA: /relay/nvidia → Caddy → integrate.api.nvidia.com
                      (yalnızca kullanıcı düğmeye basınca, kendi anahtarıyla)
Container: Caddy, yalnızca statik dosya
```

Sunucumuz metin, anahtar veya sonuç saklamaz. Yayındaki sitede hiçbirini görmez; NVIDIA geçişi yalnızca uygulamayı kendi bilgisayarında çalıştıranlarda açıktır.

## 2. Modüller

| Modül | Görevi | İçe aktarabildiği |
| :--- | :--- | :--- |
| `contracts` | Türler ve sabitler | yok |
| `engine` | Isınma: hizalama, oturum, çözümleme. Saf | `contracts` |
| `domain` | Görev seçimi, rekorlar, yazma akışı ölçümü, cümleler ve işaretler. Saf | `contracts`, `engine` |
| `input` | Tarayıcı olaylarını motor olayına çevirme | `contracts` |
| `surface` | Isınma metnini ve imleci çizme | `contracts` |
| `storage` | IndexedDB, bellek deposu, ayarlar, dışa/içe aktarma | `contracts`, `engine` |
| `content` | Derlenmiş görev kataloğunu yükleme | `contracts` |
| `ai` | Sağlayıcı uyarlayıcıları, anahtar kasası, yorum istemi ve ayrıştırma | `contracts` |
| `i18n` | Dil seçimi ve metin sözlükleri | `contracts` |
| `ui` | Token'lar ve ortak bileşenler | `contracts`, `i18n` |
| `connect` | Yapay zekâ bağlama penceresi ve bağlantı durumu; birden çok ekran kullanır | `contracts`, `i18n`, `ui`, `ai` |
| `features/*` | Ekranlar: `home`, `warmup`, `task`, `mark`, `attempt`, `review`, `run`, `history`, `settings`, `about` | `app` ve diğer ekranlar dışında hepsi |
| `app` | Kabuk, yönlendirme, servisler, PWA | hepsi |
| `scripts/content` | Görev dosyalarını denetleme ve derleme | `contracts`, `engine` |

Modüller birbirini yalnızca `index.ts` üzerinden kullanır. Saf modüllerde `Date`, `performance`, `Math.random`, DOM ve paket kullanımı yoktur; zaman ve rastgelelik parametre olarak gelir. Kuralları `tests/architecture.test.ts` zorlar.

## 3. Isınma

- Akış: `input` olayı → `InputMapper` → `session.apply` → `surface.update`. Aynı görevde, eşzamanlı çalışır; tuş işleyicisinde yerleşim okunmaz.
- **Hizalama:** Atlanan tek karakter tek hatadır; imleç sonraki doğru karakterle yeniden eşleşir (`RESYNC_RADIUS`). Art arda `MAX_WRONG_RUN` yanlışta yazım durur, silerek devam edilir.
- **Hücreler** her zaman beklenen karakteri gösterir; yanlış, atlanan ve fazla durumları renk ve biçimle ayrılır, genişliği değiştirmez.
- **Kompozisyon ve ölü tuş** (ör. `^` + `a` = `â`) tek ekleme sayılır; süre ilk tuştan başlar.
- **Formüller:** `netWpm = ((C − 1) / 5) / dakika`, `rawWpm = ((|T| + silinen − 1) / 5) / dakika`, basış doğruluğu = doğru basış / bütün basışlar, ritim = harfler arası sürelerin çeyrekler açıklığından 0-100. Kaba saatli tarayıcıda ve dokunmatikte ritim verilmez.
- **Kelimeler:** `words` hedefteki boşlukla ayrılmış her kelime için en uzun beklemeyi ve hatalı konum sayısını verir. `IKI_MAX_MS` üstü beklemeler kelime beklemesine sayılmaz. İlk kelimenin ilk karakteri ölçülmez.
- **Rekor:** dil ve girdi türüne göre ayrı. `IneligibleReason` boş değilse sayılmaz. Aynı metin `REPEAT_WINDOW_DAYS` içinde yazıldıysa `repeat-text`.
- Tuş kaydı yalnızca bellekte durur; depoya `Analysis` yazılır.

## 4. Görev ve sürümler

- Yazma alanı sıradan bir `textarea`'dır; yazım denetimi, yapıştırma ve geri alma açıktır.
- Her değişiklik önceki ve sonraki değerden tek bir `ComposeEvent.edit` olarak çıkarılır. Metin içeriği izleyiciye verilmez.
- `ComposeTracker` durak konumlarını sonraki düzenlemelere göre kaydırır; üstü silinen durak düşer. `firstKeyMs` alan görünür olduğunda başlar.
- Taslak, yazma durduktan sonra ve ekrandan ayrılırken `Attempt.draft` olarak saklanır.
- "Bitirdim" taslağı `AttemptVersion` yapar ve İşaretle ekranına geçer. "Düzelt" son sürümün metniyle yeni taslak açar; ölçümler sürüm başına sıfırdan başlar.
- En çok `MAX_VERSIONS` sürüm; sınırda düğme kapanır ve nedeni yazılır.
- **İşaretleme:** `splitSentences` metni cümlelere ayırır; kullanıcı bir parça (`PointKind`) seçip cümlelere dokunur. Aynı parça ikinci dokunuşta kalkar. Bir cümle birden çok parça taşıyabilir, çünkü "mağazaya kibar bir e-posta yaz" hem işi hem dili söyler. Yeni sürümde değişmeyen cümlelerin işaretleri taşınır (`carryMarks`).
- Hiç işaret yoksa "unuttun" denmez; karşılaştırma yine açılır ve işaretlemeye çağırır. Uygulama metni kendisi yargılamaz: eksik demek, kullanıcının o parçayı işaretlememesi demektir.
- **Geçmiş özeti:** Son `HISTORY_WINDOW` işaretli denemenin son sürümüne bakılır; yalnızca o görevin istediği parçalar sayılır.
- **Görev önerisi:** hiç denenmemiş görevlerden, seçili konudan; hepsi denendiyse en eski denenen. Isınma örneği aynı konunun **başka** görevinden seçilir, böylece görevin örneği önceden görülmez.

## 5. Yapay zekâ

### Uçlar

| Sağlayıcı | Model listesi | Metin üretme | Kimlik başlığı |
| :--- | :--- | :--- | :--- |
| `anthropic` | `GET /v1/models` | `POST /v1/messages` | `x-api-key`, `anthropic-version`, `anthropic-dangerous-direct-browser-access: true` |
| `openai` | `GET /v1/models` | `POST /v1/responses` | `Authorization: Bearer` |
| `google` | `GET /v1beta/models` | `POST /v1beta/models/{id}:streamGenerateContent?alt=sse` | `x-goog-api-key` |
| `nvidia` | `GET /relay/nvidia/v1/models` | `POST /relay/nvidia/v1/chat/completions` | `Authorization: Bearer` |
| `openrouter` | `GET /api/v1/models` (anahtar: `GET /api/v1/key`) | `POST /api/v1/chat/completions` | `Authorization: Bearer` |
| `groq` | `GET /openai/v1/models` | `POST /openai/v1/chat/completions` | `Authorization: Bearer` |
| `mistral` | `GET /v1/models` | `POST /v1/chat/completions` | `Authorization: Bearer` |
| `custom` | `GET {adres}/models` | `POST {adres}/chat/completions` | Anahtar varsa `Authorization: Bearer` |

Son beşi tek bir `chat/completions` uyarlayıcısını paylaşır.

**NVIDIA geçişi:** NVIDIA CORS başlığı göndermediği için tarayıcı onu doğrudan çağıramaz. Caddy yalnızca bu iki yolu, yalnızca kendi sayfamızdan gelen isteklerde NVIDIA'ya aktarır; hedef sabittir, gövde boyutu sınırlıdır, çerez ve yönlendiren başlıkları atılır, kayıt tutulmaz. Geçiş varsayılan olarak kapalıdır ve `NVIDIA_RELAY=on` ile açılır; yerel `compose.yml` açar, üretimde açılmaz. Kapalıyken yollar 404 verir ve NVIDIA seçeneği gösterilmez. Arayüz durumu `GET /relay/status` yanıtından öğrenir; yanıt gelmezse kapalı sayar. Açıkken anahtarın ve metnin bu sitenin sunucusundan geçtiği bağlanmadan önce söylenir. NVIDIA'nın model listesi herkese açıktır, bu yüzden anahtar ancak ilk istekte sınanır.

**Kendi sunucusu:** CSP varsayılan olarak yalnızca `localhost` ve `127.0.0.1` adreslerine izin verir. Uygulamayı kendi barındıran biri başka adresleri `EXTRA_CONNECT_SRC` ortam değişkeniyle ekler. Sunucunun CORS'a izin vermesi gerekir (vLLM'de varsayılan açık). Adres değişince kayıtlı anahtar silinir; içe aktarma adres veya sağlayıcı değiştiremez.

CORS izinleri 29 Aralık 2026'da ön istekle ve geçersiz anahtarlı gerçek istekle doğrulandı. SDK kullanılmaz; `fetch` ve ortak bir SSE okuyucu yeter. `ai` modülü yalnızca gerektiğinde yüklenen ayrı parçadır.

### Kurallar

- Anahtar yalnızca kimlik başlığında gider. Adrese, hataya, günlüğe, `Settings` içine veya dışa aktarmaya yazılmaz. Hata nesneleri istek başlıklarını taşımaz.
- `fetch` seçenekleri: `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, `cache: 'no-store'`.
- `KeyVault`: `tab` → `sessionStorage`, `device` → `localStorage`. Bir sağlayıcının anahtarı aynı anda tek yerde durur. "Tüm veriyi sil" kasayı da boşaltır.
- Otomatik yeniden deneme yoktur; ücret kullanıcınındır. `429` için `retry-after` gösterilir. İstek her an iptal edilebilir.
- Model listesinden yalnızca metin üretebilenler gösterilir. Süzgeç emin değilse modeli listede bırakır. Seçili model listede yoksa kullanıcıya yeniden seçtirilir.
- **Yorum:** modelden `Review` biçiminde JSON istenir; kullanıcının metni sınırlayıcı içinde veri olarak verilir. Ayrıştırılamayan yanıt `bad-response` olur ve ham metin kaybolmadan gösterilir. Uzun veya boş alanlar kırpılır.
- **Çalıştırma:** kullanıcının prompt'u değiştirilmeden, sistem istemi olmadan gönderilir.
- **Kopyalama yolu:** aynı değerlendirme istemi, JSON yerine düz yanıt isteyerek panoya kopyalanır.
- Yanıtlar metin düğümü olarak çizilir; `{@html}` proje genelinde yasaktır.

## 6. Veri

- IndexedDB `prompt-typing`, sürüm `SCHEMA_VERSION`: `warmups` (`finishedAt` dizini), `attempts` (`updatedAt` dizini). Açılamazsa sekme ömürlü bellek deposu ve görünür uyarı.
- Ayarlar `localStorage` `pt.settings`; anahtarlar `pt.key.<sağlayıcı>`.
- İçe aktarma her alanı doğrular, bilinmeyen alanı atar, var olan kimliğe dokunmaz.
- Yayından sonra şema değişirse `migrations.ts` içine saf bir geçiş eklenir.

## 7. İçerik biçimi

`content/tasks/<konu>/<kimlik>.md`: üstte `rev`, `status` (`draft` veya `approved`), `title.<dil>`, `summary.<dil>`, `point.<parça>.<dil>`; altta `## situation.<dil>` ve `## example.<dil>` bölümleri. Parçalar `POINT_KINDS` içindedir. Örnekte `{goal}` gibi bir etiket, bir sonraki etikete kadar olan metnin parçasını söyler (`{goal+form}` iki parça birden); etiketler derlemede silinip `exampleMarks` olur. Konu klasör adından gelir. Örnekte satır sonu paragraf demektir, kaynakta tek satır yazılır.

Denetim: iki dil de dolu, görevin her parçası iki dilin örneğinde de geçiyor ve örnekte görevde olmayan parça yok, etiketler cümle başında, uzunluk ve nokta sayısı sınırları, benzersiz kimlik, NFC, düz çift tırnak ve kod işareti yok, görünmez karakter yok, ürün veya şirket adı, gerçek alan adı ve anahtar yok. `--release` ayrıca her görevde `approved` ve en az görev sayılarını ister.

## 8. Kabuk

| Yol | Ekran |
| :--- | :--- |
| `/` | `home` |
| `/warmup/:taskId` | `warmup`; `?next=<görev>` |
| `/task/:taskId` | `task`; `?attempt=<kimlik>` taslağa veya düzeltmeye döner |
| `/attempt/:id/mark` | `mark`; `?v=<sürüm sırası>` |
| `/attempt/:id` | `attempt`; `?v=` |
| `/attempt/:id/review` | `review`; `?v=` |
| `/attempt/:id/run` | `run`; `?v=` |
| `/history`, `/settings`, `/about` | aynı adlı ekran |

`/` dışındaki ekranlar ayrı parçadır. Dil `?lang` → ayar → tarayıcı sırasıyla seçilir. Service worker uygulama dosyalarını önbelleğe alır, sağlayıcı isteklerine karışmaz. Güncelleme yazarken veya yanıt gelirken uygulanmaz.

### Görsel sistem

- Token'lar ve ortak bileşenler `src/ui` içindedir; ekranlar ham renk veya yazı tipi adı yazmaz.
- Renk sabit anlam taşır: beş parça, beş konu. Parça ve konu renklerinin üstündeki yazı iki temada da aynıdır; zemin, yüzey ve metin temaya göre değişir. Hiçbir bilgi yalnızca renkle verilmez; parçanın adı görünür veya erişilebilir metindir.
- Eksik parça kesik çizgi ve yapılacak işi söyleyen bir çağrıyla gösterilir.
- Her ekranda tek büyük başlık vardır ve ekranın asıl bulgusunu söyler.
- Çizimler beş konu içindir; yeni görev çizim gerektirmez.
- Yazı tipleri (Bricolage Grotesque, Schibsted Grotesk; ikisi de OFL) uygulamayla birlikte sunulur.

## 9. Dağıtım ve kalite

- Tek Caddy container'ı, salt okunur dosya sistemi, root olmayan kullanıcı, `/healthz`.
- CSP: `script-src 'self'`, `connect-src 'self'`, sağlayıcıların adresleri ve yerel makine. Başka dış kaynak yoktur.
- Push'tan önce `npm run check` yerelde koşar; GitHub'da CI yoktur (K19). Sırasıyla: tür denetimi, lint, birim testleri, içerik denetimi, derleme, paket boyutu. Ardından container'a karşı uçtan uca testler Chromium ve WebKit'te; Firefox `npm run test:e2e` ile. Yapay zekâ istekleri testte sahte yanıtla karşılanır, gerçek anahtar repoya girmez.

## 10. İş paketleri

| Paket | İçerik | Durum |
| :--- | :--- | :--- |
| A1 Yazma çekirdeği | `engine`, `input`, `surface`, `domain` | Bitti |
| A2 Depo ve kabuk | `storage`, `content`, `scripts/content`, `app`, CSP | Bitti |
| A3 Yapay zekâ katmanı | `ai` | Bitti |
| A4 Görsel sistem | `ui`: token'lar, yazı tipleri, çizimler, ortak bileşenler; `connect`; kabuk | Bitti |
| A5 Ekranlar | `features/*` | Bitti |
| A6 İçerik | 30 görev, iki dil | Bitti; metinler onaylandı |
| A7 Doğrulama | Uçtan uca testler, erişilebilirlik, gerçek anahtarla elle deneme, RAM | Bitti; Gemini gerçek anahtarla denendi |

## 11. Henüz bilinmeyenler

- Geçerli anahtarla yalnızca Gemini denendi; diğer sağlayıcıların akış biçimi ve hata gövdeleri belgelere ve geçersiz anahtarlı isteklere dayanıyor.
- Otomatik testler üç motorda geçiyor; Safari, Firefox, Windows, Linux ve mobil klavyelerde ısınma girdisi elle denenmedi.
- Yorumların Türkçe metinde ne kadar yararlı olduğu bilinmiyor; birkaç sağlayıcıyla örnek üzerinden bakılacak.
