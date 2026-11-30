import { expect, test, type Page } from '@playwright/test';

// Reads the live game through the dev-only window.__game hook.
const activeScene = (page: Page) =>
  page.evaluate(() => (window as any).__game.scene.getScenes(true).map((s: any) => s.scene.key)[0]); // eslint-disable-line @typescript-eslint/no-explicit-any
const guard = (page: Page) =>
  page.evaluate(() => (window as any).__game.scene.getScene('game').s.guard); // eslint-disable-line @typescript-eslint/no-explicit-any

test('boots to the menu and plays', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/');
  await expect.poll(() => activeScene(page), { timeout: 15000 }).toBe('menu');

  await page.keyboard.press('Enter'); // JUGAR is selected by default
  await expect.poll(() => activeScene(page)).toBe('game');

  // Any input dismisses the zone intro card.
  const overlay = () => page.evaluate(() => (window as any).__game.scene.getScene('game').overlay?.name ?? null); // eslint-disable-line @typescript-eslint/no-explicit-any
  await expect.poll(overlay).toBe('intro');
  if (isMobile) await page.getByRole('button', { name: 'Arriba' }).tap();
  else await page.keyboard.press('ArrowUp');
  await expect.poll(overlay).toBe(null);

  // Holding a direction moves the guard continuously.
  const before = await guard(page);
  const right = page.getByRole('button', { name: 'Derecha' });
  if (isMobile) await right.dispatchEvent('pointerdown', { pointerId: 1 });
  else await page.keyboard.down('ArrowRight');
  // Held until he has moved: on a slow CI runner the first game frames can take most of a fixed wait.
  await expect.poll(async () => (await guard(page)).x).toBeGreaterThan(before.x + 0.5);
  if (isMobile) await right.dispatchEvent('pointerup', { pointerId: 1 });
  else await page.keyboard.up('ArrowRight');

  if (isMobile) await page.getByRole('button', { name: 'Poner trampa' }).tap();
  else await page.keyboard.press('e');
  await expect
    .poll(() => page.evaluate(() => (window as any).__game.scene.getScene('game').s.traps.filter((t: any) => t.placed).length)) // eslint-disable-line @typescript-eslint/no-explicit-any
    .toBe(1);

  expect(errors).toEqual([]);
});

test('CONFIGURACIÓN turns the effects off and remembers it', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => activeScene(page), { timeout: 15000 }).toBe('menu');
  const labels = () => page.evaluate(() => (window as any).__game.scene.getScene('menu').items.map((it: any) => it.text.text)); // eslint-disable-line @typescript-eslint/no-explicit-any
  // Puts the cursor on the first item starting with `label` (its index depends on whether Firebase is configured), then ENTER.
  const choose = async (label: string) => {
    await page.evaluate((l) => {
      const menu = (window as any).__game.scene.getScene('menu'); // eslint-disable-line @typescript-eslint/no-explicit-any
      menu.select(menu.items.findIndex((it: any) => it.text.text.startsWith(l))); // eslint-disable-line @typescript-eslint/no-explicit-any
    }, label);
    await page.keyboard.press('Enter');
  };

  await choose('CONFIGURACIÓN');
  await expect.poll(labels).toContain('EFECTOS: SÍ');
  await choose('EFECTOS');
  await expect.poll(labels).toContain('EFECTOS: NO');
  expect(await page.evaluate(() => localStorage.getItem('sfx'))).toBe('0');

  await page.keyboard.press('Escape');
  await expect.poll(labels).toContain('JUGAR');
});
