---
rev: 1
status: approved
title.tr: Toplam hep bir kuruş eksik
title.en: The total is always a cent off
summary.tr: Küçük farkın kaynağını buldur
summary.en: Track down a tiny difference
point.goal.tr: Ne yapmasını istiyorsun?
point.goal.en: What do you want it to do?
point.context.tr: Hangi durumda yanlış çıkıyor?
point.context.en: When does it come out wrong?
point.result.tr: Düzeldiğini nasıl anlayacaksın?
point.result.en: How will you know it's fixed?
point.limits.tr: Nereye kadar değiştirebilir?
point.limits.en: How far may it go?
---
## situation.tr
Yazdığın bütçe uygulaması bazı aylarda toplamı bir kuruş eksik gösteriyor. Tek tek toplayınca doğru çıkıyor. Yapay zekâdan hatayı bulmasını iste.

## situation.en
The budget app you wrote shows a total that is one cent short in some months. When you add the items by hand, it's right. Ask the AI to find the bug.

## example.tr
{goal}Bütçe uygulamamdaki toplam hatasının nedenini bul ve düzelt. {context}Bazı aylarda toplam bir kuruş eksik çıkıyor; on dokuz lira doksan kuruşluk üç harcama girince her seferinde oluyor, tam sayılarda hiç olmuyor. {result}Önce bu örneği yakalayan bir test yaz, düzeltmeden sonra o test ve eskileri geçsin. {limits}Yalnızca hesaplama kısmını değiştir. Kayıtlı verinin biçimini değiştirmen gerekiyorsa dur ve bana sor.

## example.en
{goal}Find and fix the cause of the wrong total in my budget app. {context}In some months the total is one cent short; it happens every time I enter three expenses of nineteen ninety, and never with whole numbers. {result}First write a test that catches this example, then make sure it and the old tests pass after the fix. {limits}Only change the calculation. If you need to change how the saved data is stored, stop and ask me.
