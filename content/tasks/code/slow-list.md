---
rev: 1
status: approved
title.tr: Liste uzadıkça sayfa ağırlaşıyor
title.en: The longer the list, the slower
summary.tr: On saniyelik bekleyişi çöz
summary.en: Get rid of a ten-second wait
point.goal.tr: Hangi sorunu çözsün?
point.goal.en: Which problem should it solve?
point.context.tr: Ne zaman yavaş, ne kadar veri var?
point.context.en: When is it slow, with how much data?
point.result.tr: Ne zaman tamam diyeceksin?
point.result.en: When will you call it done?
point.limits.tr: Neleri değiştirmesin?
point.limits.en: What must stay as it is?
---
## situation.tr
Küçük dükkânının sipariş sayfası ilk ay hızlıydı. Şimdi beş bin sipariş var ve açılması on saniye sürüyor. Yapay zekâdan yavaşlığın nedenini bulup düzeltmesini iste.

## situation.en
Your small shop's order page was fast in the first month. Now there are five thousand orders and it takes ten seconds to open. Ask the AI to find out why and fix it.

## example.tr
{goal}Sipariş sayfasının neden yavaş açıldığını bul ve düzelt. {context}Beş bin sipariş var, sayfa on saniyede geliyor; elli siparişli deneme hesabında ise hemen açılıyor. Yani sorun veri miktarıyla ilgili görünüyor. {result}Aynı veriyle iki saniyenin altında açılsın, değişiklikten önceki ve sonraki süreyi ölçüp bana göster. {limits}Arama ve sıralama bugünkü gibi çalışmaya devam etsin, yeni bir paket ekleyeceksen önce sor.

## example.en
{goal}Find out why the order page opens so slowly and fix it. {context}There are five thousand orders and it takes ten seconds to load, while a test account with fifty orders opens at once, so it seems to depend on the amount of data. {result}It should open in under two seconds with the same data; measure it before and after, and show me both numbers. {limits}Search and sorting must keep working as they do now, and ask me before adding any new package.
