import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const FIRST = 'Mağazaya bir e-posta yaz. Masa lambası hâlâ gelmedi. Kibar ama ciddi bir dille yaz.';
const field = (page: Page) => page.getByRole('textbox', { name: 'Yapay zekâya ne yazarsın?' });
const done = (page: Page) => page.getByRole('button', { name: 'Bitirdim' });

async function start(page: Page) {
  await page.goto('/task/late-parcel?lang=tr');
  await expect(field(page)).toBeFocused();
}

async function finishFirst(page: Page) {
  await start(page);
  await field(page).pressSequentially(FIRST);
  await done(page).click();
  await expect(page).toHaveURL(/\/attempt\/[^/]+\/mark\?.*v=1/);
}

const stored = (page: Page) => page.evaluate(() => new Promise<Record<string, unknown>[]>((resolve, reject) => {
  const open = indexedDB.open('prompt-typing');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const all = open.result.transaction('attempts').objectStore('attempts').getAll();
    all.onsuccess = () => {
      open.result.close();
      resolve(all.result);
    };
  };
}));

test('a full round without any AI', async ({ page, baseURL }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith('http') && !r.url().startsWith(new URL(baseURL!).origin)) external.push(r.url());
  });
  await start(page);
  await expect(field(page)).toHaveAccessibleDescription(/masa lambası/);
  await expect(done(page)).toBeDisabled();
  await field(page).pressSequentially(FIRST);
  await expect(page.getByText('14 kelime, taslak saklandı')).toBeVisible();
  await expect(page).toHaveURL(/attempt=/);
  await done(page).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hangi cümle neyi söylüyor?');
  await page.getByRole('button', { name: /Mağazaya bir e-posta yaz/ }).click();
  await page.getByRole('radio', { name: 'Durum' }).check();
  await page.getByRole('button', { name: /Masa lambası/ }).click();
  await page.getByRole('radio', { name: 'Dil ve biçim' }).check();
  await page.getByRole('button', { name: /Kibar ama/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Beklediğin sonuç' })).toBeVisible();
  await page.getByRole('link', { name: 'Örnekle karşılaştır' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ne istediğini söylemeyi unuttun');
  await expect(page.getByRole('link', { name: 'Beklediğin sonuç Buraya bir cümle ekle' })).toBeVisible();
  await expect(page.getByText('Hiçbir cümleyi “Beklediğin sonuç” olarak işaretlemedin.')).toBeVisible();
  expect(external).toEqual([]);
});

test('a reload returns to the same draft', async ({ page }) => {
  await start(page);
  await field(page).pressSequentially('Yarım kalan cümle');
  await expect(page.getByText('taslak saklandı')).toBeVisible();
  const url = page.url();
  await page.reload();
  await expect(field(page)).toHaveValue('Yarım kalan cümle');
  expect(page.url()).toBe(url);
  // Adressiz giriş de aynı taslağı sürdürür.
  await page.goto('/task/late-parcel?lang=tr');
  await expect(field(page)).toHaveValue('Yarım kalan cümle');
  await expect(page).toHaveURL(new RegExp(new URL(url).searchParams.get('attempt')!));
  expect(await stored(page)).toHaveLength(1);
});

test('typing and leaving at once loses nothing', async ({ page }) => {
  await start(page);
  await field(page).fill('Hemen çıkıyorum');
  await page.getByRole('link', { name: 'Geçmiş' }).click();
  await expect(page).toHaveURL(/history/);
  await page.goBack();
  await expect(field(page)).toHaveValue('Hemen çıkıyorum');
  await field(page).pressSequentially(', son ek');
  await page.getByRole('link', { name: 'Prompt Typing' }).click();
  await page.goto('/task/late-parcel?lang=tr');
  await expect(field(page)).toHaveValue('Hemen çıkıyorum, son ek');
});

test('opening the task without writing creates nothing', async ({ page }) => {
  await start(page);
  await field(page).press('Space');
  await page.getByRole('link', { name: 'Geçmiş' }).click();
  expect(await stored(page)).toHaveLength(0);
});

test('a finished draft never comes back, and a second version keeps the marks', async ({ page }) => {
  await finishFirst(page);
  await page.getByRole('button', { name: /Mağazaya bir e-posta yaz/ }).click();
  await page.getByRole('link', { name: 'Örnekle karşılaştır' }).click();
  await page.getByRole('link', { name: 'Prompt’unu düzelt' }).click();
  await expect(field(page)).toHaveValue(FIRST);
  let [attempt] = await stored(page);
  expect(attempt).toMatchObject({ draft: null });

  // Değişmeden bitirmek sürüm eklemez.
  await done(page).click();
  await expect(page).toHaveURL(/mark\?.*v=1/);
  await page.goBack();
  await expect(field(page)).toHaveValue(FIRST);
  await field(page).press('End');
  await field(page).pressSequentially(' Paramı geri istediğimi söyle.');
  await field(page).press('ControlOrMeta+Enter');
  await expect(page).toHaveURL(/mark\?.*v=2/);
  await expect(page.getByRole('button', { name: /Mağazaya bir e-posta yaz.*Ne yapılacak/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Beklediğin sonuç' }).check();
  await page.getByRole('button', { name: /Paramı geri/ }).click();
  await page.getByRole('link', { name: 'Örnekle karşılaştır' }).click();
  await expect(page.getByText('Bu sürümde şunu da söyledin: Beklediğin sonuç.')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Sürümler' }).getByRole('link')).toHaveCount(2);
  await page.getByRole('link', { name: 'Sürüm 1' }).click();
  await expect(page.getByRole('link', { name: 'Sürüm 1' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Paramı geri istediğimi söyle.', { exact: true })).toBeHidden();
  [attempt] = await stored(page);
  expect(attempt).toMatchObject({ draft: null });
  expect((attempt as { versions: unknown[] }).versions).toHaveLength(2);
});

test('browser back and forward keep the text', async ({ page }) => {
  await finishFirst(page);
  await page.goBack();
  await expect(field(page)).toHaveValue(FIRST);
  await page.goForward();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hangi cümle neyi söylüyor?');
  await page.goBack();
  await expect(field(page)).toHaveValue(FIRST);
  const [attempt] = await stored(page);
  expect(attempt).toMatchObject({ draft: null });
});

test('a failing save says so and keeps the text', async ({ page }) => {
  await page.addInitScript(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await start(page);
  await field(page).pressSequentially('Kaybolmasın');
  await expect(page.getByRole('alert').filter({ hasText: 'Taslak saklanamadı' })).toBeVisible();
  await expect(page.getByText('taslak saklandı')).toBeHidden();
  await done(page).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Kaydedilemedi' })).toBeVisible();
  await expect(page).toHaveURL(/\/task\//);
  await expect(field(page)).toHaveValue('Kaybolmasın');
  await expect(field(page)).toBeEditable();
  // Uygulama içinde gidip dönünce de durur.
  await page.getByRole('link', { name: 'Geçmiş' }).click();
  await page.goBack();
  await expect(field(page)).toHaveValue('Kaybolmasın');
});

test('without IndexedDB the round still works and says where the draft is', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('denied', 'SecurityError');
    };
  });
  await start(page);
  await field(page).pressSequentially(FIRST);
  await expect(page.getByText('taslak bu sekmede duruyor')).toBeVisible();
  await done(page).click();
  await page.getByRole('link', { name: 'Örnekle karşılaştır' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Örnekle yan yana bak');
});

test('too long a text is kept whole and cannot be finished', async ({ page }) => {
  await start(page);
  await field(page).fill('a'.repeat(8001));
  await expect(page.getByRole('alert').filter({ hasText: 'Sınır 8.000 karakter' })).toBeVisible();
  await expect(done(page)).toBeDisabled();
  await expect(field(page)).toHaveValue('a'.repeat(8001));
});

test('unknown ids lead somewhere useful', async ({ page }) => {
  await page.goto('/task/late-parcel?lang=tr&attempt=nope');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bu deneme bulunamadı');
  await page.goto('/task/nope?lang=tr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bu görev artık yok');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`task screen passes axe in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await start(page);
    await field(page).pressSequentially('Kısa bir metin.');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

test('task screen fits 390 and 320 pixels', async ({ page }) => {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await start(page);
    await field(page).fill(FIRST);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
