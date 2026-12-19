import { test, expect } from './offline';
import type { Page } from '@playwright/test';
function list(page: Page) {
  return page.getByRole('button', { name: /Открыть список лент/ });
}
async function create(page: Page, title: string) {
  await list(page).click();
  await page.getByLabel('Новая лента').fill(title);
  await page.getByRole('button', { name: 'Создать', exact: true }).click();
}
async function rename(page: Page, title: string) {
  await page.getByRole('button', { name: 'Инструменты и управление' }).click();
  await page.getByRole('button', { name: 'Название и даты' }).click();
  await page.getByLabel('Название хронологии').fill(title);
  await page.keyboard.press('Escape');
  await expect(list(page)).toHaveText(title);
}
function copies(page: Page) {
  return page.evaluate(
    () => Object.keys(localStorage).filter((k) => k.startsWith('timeloom:draft:local:')).length,
  );
}

test('guest drafts survive reload independently in two tabs', async ({ page, context }) => {
  await page.goto('/');
  await create(page, 'История');
  await expect(list(page)).toHaveText('История');
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(list(second)).toHaveText('История');
  await rename(page, 'Первая');
  await rename(second, 'Вторая');
  await expect.poll(() => copies(page)).toBe(2);
  for (const [tab, title] of [
    [page, 'Первая'],
    [second, 'Вторая'],
  ] as const) {
    tab.once('dialog', (dialog) => dialog.accept());
    await tab.reload();
    await expect(list(tab)).toHaveText(title);
  }
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect.poll(() => copies(page)).toBe(1);
  await expect(list(second)).toHaveText('Вторая');
  await second.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(second.getByText(/Лента изменилась в другой вкладке/)).toBeVisible();
  await expect.poll(() => copies(page)).toBe(1);
  await page.reload();
  await expect(list(page)).toHaveText('Первая');
});
test('cancel or discard a switch without touching another project', async ({ page }) => {
  await page.goto('/');
  await create(page, 'История');
  await expect(list(page)).toHaveText('История');
  await rename(page, 'Правка');
  await create(page, 'Другая');
  await page.getByRole('button', { name: 'Остаться' }).click();
  await expect(list(page)).toHaveText('Правка');
  await create(page, 'Другая');
  await page.getByRole('button', { name: 'Отменить изменения' }).click();
  await expect(list(page)).toHaveText('Другая');
  await expect.poll(() => copies(page)).toBe(0);
});

test('quota errors keep the draft and block switching until a save succeeds', async ({ page }) => {
  await page.goto('/');
  await create(page, 'Исходная');
  await expect(list(page)).toHaveText('Исходная');
  await rename(page, 'Новая версия');
  await expect.poll(() => copies(page)).toBe(1);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'lenta_local_timelines_v1') throw new DOMException('quota', 'QuotaExceededError');
      set.call(this, key, value);
    };
  });
  await create(page, 'Следующая');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).last().click();
  await expect(page.getByText(/Браузеру не хватает места/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Остаться' })).toBeVisible();
  await expect(list(page)).toHaveText('Новая версия');
  await expect.poll(() => copies(page)).toBe(1);
});

test('importing content can keep private access and undo the import', async ({ page }) => {
  await page.goto('/');
  await create(page, 'До импорта');
  await expect(list(page)).toHaveText('До импорта');
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const timeline = { title: 'После импорта', stories: [], privacy: 'public', groupEditEnabled: true };
  let message = '';
  page.once('dialog', async (dialog) => {
    message = dialog.message();
    await dialog.dismiss();
  });
  await page.locator('input[type=file][accept*="json"]').setInputFiles({
    name: 'export.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, timeline })),
  });
  await expect(list(page)).toHaveText('После импорта');
  expect(message).toContain('Заменить настройки доступа');
  await expect.poll(() => copies(page)).toBe(1);
  const current = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('timeloom:draft:local:'));
    return key && JSON.parse(localStorage.getItem(key)!).current;
  });
  expect(current).toMatchObject({ privacy: 'private', groupEditEnabled: false });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Отменить правку' }).click();
  await expect(list(page)).toHaveText('До импорта');
  await expect.poll(() => copies(page)).toBe(0);
});

test('an unreadable copy survives recovery and the next edit still reloads', async ({ page }) => {
  await page.goto('/');
  await create(page, 'Лента');
  await expect(list(page)).toHaveText('Лента');
  await page.evaluate(() => {
    const id = new URL(location.href).searchParams.get('timeline');
    const page = sessionStorage.getItem('timeloom:page');
    localStorage.setItem('timeloom:draft:local:' + id + ':' + page, 'broken');
  });
  await page.reload();
  await expect(page.getByText(/Не удалось прочитать черновик/)).toBeVisible();
  await rename(page, 'Исправлено');
  await expect.poll(() => copies(page)).toBe(1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.reload();
  await expect(list(page)).toHaveText('Исправлено');
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).some(
        (k) => k.startsWith('timeloom:unreadable:') && localStorage.getItem(k) === 'broken',
      ),
    ),
  ).toBe(true);
});

test('guest editing defers cloud dependencies and the command wheel until requested', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  await page.goto('/');
  await create(page, 'Проверка загрузки');
  await rename(page, 'Локальный проект');
  expect(requests.filter(url => /firestore|services\/cloud|CommandWheel/.test(url))).toEqual([]);
  await page.keyboard.press('Control+k');
  const wheel = page.getByRole('menu', { name: 'Круговое меню' });
  await expect(wheel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(wheel).toBeHidden();
  expect(requests.some(url => url.includes('CommandWheel'))).toBe(true);
  expect(requests.some(url => url.includes('firestore'))).toBe(false);
});
