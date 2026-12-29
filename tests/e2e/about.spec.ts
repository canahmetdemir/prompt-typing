import { expect, test } from '@playwright/test';
import { noOverflow, noViolations } from './ai-seed.ts';

test.use({ serviceWorkers: 'block' });

for (const lang of ['tr', 'en']) {
  test(`about is complete and accessible (${lang})`, async ({ page, request }) => {
    await page.goto(`/about?lang=${lang}`);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByRole('link', { name: /GitHub/ })).toHaveAttribute('href', 'https://github.com/canahmetdemir/prompt-typing');
    await expect(page.getByText(/OpenAI (çalışanları|staff)/)).toBeVisible();
    for (const link of await page.locator('a[download]').all()) {
      const response = await request.get((await link.getAttribute('href'))!);
      expect(await response.text()).toContain('SIL OPEN FONT LICENSE');
    }
    await noViolations(page);
    await noOverflow(page);
  });
}
