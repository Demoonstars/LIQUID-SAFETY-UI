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

  test('Меню открывается с клавиатуры после заставки, закрывается по Escape и возвращает фокус', async ({
    page,
  }) => {
    await page.goto('./#/');

    await page.locator('.preloader-overlay').waitFor({ state: 'detached', timeout: 10000 });

    const menuTrigger = page.getByRole('button', { name: 'Меню' });
    await menuTrigger.click();

    const dialog = page.getByRole('dialog', { name: /НАВИГАЦИЯ/i });
    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(menuTrigger).toBeFocused();
  });

  test('3D-сцена стартует на главной самостоятельно без клика по FOCUS MODE и корректно отключается', async ({
    page,
  }) => {
    await page.goto('./#/');
    await page.locator('.preloader-overlay').waitFor({ state: 'detached', timeout: 10000 });

    const hasWebgl2 = await page.evaluate(() =>
      Boolean(document.createElement('canvas').getContext('webgl2')),
    );

    const focusBtn = page.getByRole('button', { name: /FOCUS/i });
    await expect(focusBtn).toHaveAttribute('aria-pressed', 'false');

    if (hasWebgl2) {
      await expect(page.locator('#experience-stage-root canvas')).toHaveCount(1, { timeout: 6000 });
    }

    await focusBtn.click();
    await expect(focusBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#experience-stage-root canvas')).toHaveCount(0);

    await focusBtn.click();
    await expect(focusBtn).toHaveAttribute('aria-pressed', 'false');
    if (hasWebgl2) {
      await expect(page.locator('#experience-stage-root canvas')).toHaveCount(1, { timeout: 6000 });
    }
  });

  test('Переход в «Охрану труда» и возврат на главную завершают прелоадер перехода без наложения canvas', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('./#/');
    await page.locator('.preloader-overlay').waitFor({ state: 'detached', timeout: 10000 });

    await page.getByRole('button', { name: 'Открыть направление' }).first().click();

    await expect(page).toHaveURL(/#\/directions\/occupational-safety/, { timeout: 6000 });
    await expect(page.locator('.world-transition-veil')).toHaveCount(0, { timeout: 6000 });
    await expect(page.locator('main h1')).toBeVisible();

    await page.locator('header a.brand-link').click();

    await expect(
      page.getByRole('heading', { name: 'Безопасность начинается со знаний.' }),
    ).toBeVisible();
    await expect(page.locator('.world-transition-veil')).toHaveCount(0, { timeout: 6000 });

    const canvasCount = await page.locator('#experience-stage-root canvas').count();
    expect(canvasCount).toBeLessThanOrEqual(1);
    expect(consoleErrors).toEqual([]);
  });

  test('Вёрстка главной, бейджей с орбитальными глифами и футера не переполняет экран', async ({
    page,
  }) => {
    await page.goto('./#/');
    await page.locator('.preloader-overlay').waitFor({ state: 'detached', timeout: 10000 });

    const layoutMetrics = await page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth > window.innerWidth;
      const cards = Array.from(document.querySelectorAll('.directions-grid-5 article'));
      const misalignedBadges = cards.filter((card) => {
        const badge = card.querySelector('.badge');
        const glyph = card.querySelector('.direction-orbit-glyph');
        if (!badge || !glyph) return true;
        const cardRect = card.getBoundingClientRect();
        const bRect = badge.getBoundingClientRect();
        const gRect = glyph.getBoundingClientRect();
        const bCenter = bRect.top + bRect.height / 2;
        const gCenter = gRect.top + gRect.height / 2;
        return Math.abs(bCenter - gCenter) > 10 || gRect.right > cardRect.right + 1;
      }).length;

      return { overflow, cardsCount: cards.length, misalignedBadges };
    });

    expect(layoutMetrics.overflow).toBe(false);
    expect(layoutMetrics.cardsCount).toBe(5);
    expect(layoutMetrics.misalignedBadges).toBe(0);
    await expect(
      page.locator('footer.app-footer').getByText(/v0\.7 SOLARIS GENESIS/i),
    ).toBeVisible();
  });

  test('Прогресс обучения сохраняется в IndexedDB и отображает кнопку «Продолжить обучение» на главной', async ({
    page,
  }) => {
    await page.goto('./#/courses/workplace-risks-and-ppe/lessons/pre-shift-check-and-ppe');

    await page
      .getByLabel(/Не приступать к работе в опасной зоне, вывести каску из эксплуатации/i)
      .check();
    await page.getByRole('button', { name: 'Проверить ответ' }).click();
    await expect(page.getByText(/Урок отмечен как завершённый/i)).toBeVisible();

    await page.goto('./#/');
    await page.locator('.preloader-overlay').waitFor({ state: 'detached', timeout: 10000 });
    await expect(page.getByRole('link', { name: 'Продолжить обучение' })).toBeVisible();
  });
});
