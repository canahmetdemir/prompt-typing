# Pazar kontrolü

29 Aralık 2026, dört web araması. Araçlar tek tek denenmedi; bilgiler arama sonuçlarındaki tanıtımlara dayanır.

## Sonuç

"Prompt alıştırması" yeni bir fikir değil. Bulunan araçların çoğu görsel tahmin oyunu, günlük bulmaca veya kurs. Gündelik bir durumdan yola çıkıp kendi prompt'unu yazdıran, sürümlerini karşılaştıran ve Türkçe çalışan bir araca bu aramalarda rastlanmadı. Bu, olmadığı anlamına gelmez.

| Araç | Ne yapıyor? | Bizden farkı |
| :--- | :--- | :--- |
| [DataCamp Learn to Prompt](https://www.datacamp.com/blog/new-learn-to-prompt-experience) | Prompt'u alanlara göre puanlayıp öneri veriyor | En yakın benzer; kurs platformunun parçası, puan odaklı |
| [Luna Prompts](https://www.trendhunter.com/trends/luna-prompts) | Uygulamalı görevler | Prompt mühendisliği odaklı |
| [Promptle](https://dev.to/nithya_subramaniam_223c76/promptle-the-daily-ai-prompt-challenge-14fm), [Secret Prompter](https://www.trendhunter.com/trends/secret-prompter) | Günlük bulmaca | Oyun; gerçek iş durumu değil |
| [PromptMatch](https://www.producthunt.com/products/promptmatch/reviews) | Üretilen görseli hedefe benzetme | Görsel prompt'ları |

## Pratiğin dayanağı

- 30 yeni başlayanla yapılan kontrollü bir çalışmada, gereksinimleri yazma eğitimi ele alınmış; prompt'taki gereksinimlerin niteliği ile çıktının niteliği arasında güçlü ilişki bildirilmiş ([ROPE, arXiv 2409.08775](https://arxiv.org/html/2409.08775v3)).
- Modeller yazılmayan gereksinimleri çoğu zaman tahmin ediyor, ama tutarsız biçimde. Yazarlar bunun tek seferlik prompt yazan son kullanıcıyı daha az etkilediğini de belirtiyor ([arXiv 2505.13360](https://arxiv.org/html/2505.13360v2)).
- Bu yüzden kontrol listesi biçim kurallarına değil, istenen şeyin belirtilip belirtilmediğine bakar.

## Kullanıcının kendi anahtarı

- Tarayıcıda saklanan anahtarı sayfada çalışan her script okuyabilir; şifrelemek bunu çözmez ([ör. byok-vault belgeleri](https://floaredor.github.io/byok-vault/guide/security.html)).
- OpenAI forumunda personel, bu tür uygulamaların yasak olmadığını ama kullanıcılara anahtarlarını kendi altyapıları dışında kullanmamalarının önerildiğini yazmış ([forum](https://community.openai.com/t/openais-bring-your-own-key-policy/14538?page=3)). Resmi politika metni değildir.
- Claude, OpenAI ve Gemini uçlarına tarayıcı kökeniyle ön istek ve geçersiz anahtarlı gerçek istek gönderildi; üçü de CORS izni döndürdü. Geçerli anahtarla deneme yapılmadı.
