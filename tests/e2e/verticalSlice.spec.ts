import { expect, test } from '@playwright/test';

test.describe('SAFETY UNIVERSE — Вертикальный срез «Охрана труда»', () => {
  test('QA-01 / QA-21: прямой вход на урок не блокируется прелодером и работает без ошибок консоли', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('./#/courses/workplace-risks-and-ppe/lessons/pre-shift-check-and-ppe');

    await expect(page.locator('.preloader-overlay')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: /Предсменный осмотр рабочего места/i }),
    ).toBeVisible();

    await page
      .getByLabel(/Не приступать к работе в опасной зоне, вывести каску из эксплуатации/i)
      .check();
    await page.getByRole('button', { name: 'Проверить ответ' }).click();
    await expect(page.getByText(/Урок отмечен как завершённый/i)).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('QA-03 / QA-22: потеря WebGL-контекста во время тренажёра не сбрасывает прогресс', async ({
    page,
  }) => {
    await page.goto('./#/simulators/sim-ot-zone-check');

    await page.getByRole('button', { name: 'Осмотреть рабочую зону и ограждения' }).click();
    await expect(page.getByText(/Баллы: 30 \/ 100/i)).toBeVisible();

    await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      if (!canvas) return;
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      const ext = gl?.getExtension('WEBGL_lose_context');
      ext?.loseContext();
    });

    await page.getByRole('button', { name: 'Проверить каску и защитные очки' }).click();
    await expect(page.getByText(/Баллы: 60 \/ 100/i)).toBeVisible();
  });

  test('QA-04 / QA-13: STATIC + FOCUS MODE и отсутствие горизонтального скролла на 320px', async ({
    page,
  }) => {
    await page.goto('./#/settings');

    await page.getByLabel(/Качество графики/i).selectOption('STATIC');
    await page.getByLabel(/FOCUS MODE \(спокойное обучение\)/i).check();

    await expect(page.locator('#experience-stage-root canvas')).toHaveCount(0);

    await page.goto('./#/');
    await expect(
      page.getByRole('heading', { name: 'Безопасность начинается со знаний.' }),
    ).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test('Меню открывается с клавиатуры, закрывается по Escape и возвращает фокус', async ({
    page,
  }) => {
    await page.goto('./#/');

    const skipBtn = page.getByRole('button', { name: /Войти в центр знаний/i });
    try {
      await skipBtn.waitFor({ state: 'visible', timeout: 1500 });
      await skipBtn.click();
    } catch {
      // Прелодер не запускался (например, при reduced-motion)
    }

    const menuTrigger = page.getByRole('button', { name: 'Меню' });
    await menuTrigger.click();

    const dialog = page.getByRole('dialog', { name: /НАВИГАЦИЯ/i });
    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(menuTrigger).toBeFocused();
  });
});
