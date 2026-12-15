import { test as rawTest } from 'playwright/test';
import { test, expect } from './fixtures';

test('Lineup analysis renders the same squad as the Managers HTTP contract', async ({
  page,
}, info) => {
  test.skip(!process.env.BIWENGER_E2E_DISPOSABLE, 'Requires synthetic local league.');
  test.skip(
    !info.project.name.startsWith('iphone') &&
      !info.project.name.startsWith('android') &&
      info.project.name !== 'pixel-7',
    'Mobile-only section.'
  );
  await page.route('**/api/users/lineup', () => {
    throw new Error('Squad read verification must never submit a provider lineup.');
  });
  await page.goto('/login?callbackUrl=%2Flineup%2Fanalysis');
  await page.getByLabel('Manager').fill(process.env.E2E_USERNAME!);
  await page.locator('#login-password').fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/lineup\/analysis$/);
  await expect(page.getByRole('heading', { name: 'Análisis', exact: true })).toBeVisible();
  const response = await page.request.get('/api/player/squad');
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toContain('no-store');
  const { success, data } = await response.json();
  expect(success).toBe(true);
  expect(data.players.length).toBeGreaterThan(0);
  for (const player of data.players.slice(0, 20)) {
    await expect(
      page.locator(`a[href="/player/${player.id}"]`).filter({ hasText: player.name }).first()
    ).toBeVisible();
  }
  await expect(
    page.getByText(`${Number(data.total_value).toLocaleString('es-ES')}€`, { exact: true })
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  );
});

for (const scenario of ['pending', 'stale', 'unknown', 'confirmed'] as const) {
  const confirmed = scenario === 'confirmed';
  const stale = scenario === 'stale';
  const unknown = scenario === 'unknown';
  // The shared success fixture rejects the intentional validation response.
  const offerTest = stale || unknown ? rawTest : test;
  offerTest(
    {
      unknown: 'Desktop Lineup never resends an uncertain acceptance on reload',
      stale: 'Desktop Lineup refreshes a withdrawn offer without resending',
      pending: 'Desktop Lineup offer table and confirmation preserve financial projections',
      confirmed: 'Desktop Lineup removes a confirmed departure while history is pending',
    }[scenario],
    async ({ page }, info) => {
      offerTest.skip(!process.env.BIWENGER_E2E_DISPOSABLE, 'Requires synthetic local league.');
      offerTest.skip(info.project.name !== 'desktop-1440', 'Desktop offers composition.');
      const failures: string[] = [];
      if (stale || unknown) {
        page.on('pageerror', (error) => failures.push(error.message));
        page.on('response', (response) => {
          const path = new URL(response.url()).pathname;
          if (path.startsWith('/api/') && response.status() >= 400)
            failures.push(response.status() + ' ' + path);
        });
      }
      let sent = 0;
      const player = {
        id: 99101,
        name: 'Offer Fixture',
        position: 'Base',
        price: 90,
        price_increment: 0,
        average: 10,
        points: 100,
        recent_scores: '10,10',
        img: '/icons/icon-192.png',
      };
      await page.route('**/api/users/lineup/workspace', (route) =>
        route.fulfill({
          json: {
            success: true,
            data: {
              players: [player],
              baseline: 'fixture-baseline',
              checkedAt: new Date().toISOString(),
              provider: {
                lineup: { type: '2-2-1', playersID: [], reservesID: [], captain: null },
                players: [{ id: 99101, owner: { price: 80 } }],
                market: [],
                offers:
                  stale && sent
                    ? []
                    : [
                        {
                          id: 99199,
                          amount: 100,
                          requestedPlayers: [99101],
                          until: Math.floor(Date.now() / 1000) + 86400,
                        },
                      ],
              },
            },
          },
        })
      );
      await page.route('**/api/users/lineup', () => {
        throw new Error('Offer projection verification must never save a lineup');
      });
      await page.route('**/api/market/**', (route) => {
        if (route.request().method() !== 'GET')
          throw new Error('Financial projection verification must never submit a market command.');
        return route.fallback();
      });
      await page.goto('/login?callbackUrl=%2Flineup');
      await page.getByLabel('Manager').fill(process.env.E2E_USERNAME!);
      await page.locator('#login-password').fill(process.env.E2E_PASSWORD!);
      await page.getByRole('button', { name: 'Entrar' }).click();
      await expect(page).toHaveURL(/\/lineup$/);
      await page.getByTitle('Vista de Tabla').click();
      const row = page.getByRole('row').filter({ has: page.getByTitle('Aceptar Oferta') });
      await expect(row).toContainText('Offer Fixture');
      await expect(row).toContainText('+10 €');
      await expect(row).toContainText('+20 €');
      await row.getByTitle('Aceptar Oferta').click();
      await expect(
        page.getByRole('heading', { name: 'Aceptar Oferta', exact: true })
      ).toBeVisible();
      await expect(page.getByText('Beneficio Real', { exact: true }).locator('..')).toContainText(
        '20 €'
      );
      await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Aceptar Oferta', exact: true })).toHaveCount(
        0
      );

      await page.route('**/api/market/offers/accept', (route) => {
        sent++;
        if (unknown)
          return route.fulfill({
            status: 500,
            json: { success: false, error: 'Error al aceptar la oferta' },
          });
        if (stale)
          return route.fulfill({ status: 400, json: { success: false, error: 'Oferta caducada' } });
        return route.fulfill({
          json: {
            success: true,
            data: {
              status: 'completed',
              ownership: confirmed ? 'departed' : 'pending',
              persistence: confirmed ? 'updated' : 'pending',
              history: 'pending',
            },
          },
        });
      });
      await row.getByTitle('Aceptar Oferta').click();
      await page.getByRole('button', { name: 'Confirmar Venta' }).click();
      if (unknown) {
        await expect(
          page.getByRole('status').filter({ hasText: 'No se pudo confirmar la aceptación' })
        ).toBeVisible();
        await expect(
          page.getByRole('heading', { name: 'Aceptar Oferta', exact: true })
        ).toHaveCount(0);
        expect(failures).toEqual(['500 /api/market/offers/accept']);
        await page.reload();
        await expect(page.getByTitle('Vista de Tabla')).toBeVisible();
        expect(sent).toBe(1);
        return;
      }
      if (stale) {
        await expect(page.getByTitle('Aceptar Oferta')).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Sin ofertas activas' })).toBeVisible();
        expect(failures).toEqual(['400 /api/market/offers/accept']);
        expect(sent).toBe(1);
        return;
      }
      await expect(
        page.getByRole('status').filter({ hasText: 'El historial se actualizará' })
      ).toContainText(confirmed ? 'Salida del jugador confirmada' : 'aún no ha confirmado');
      if (confirmed) await expect(page.getByTitle('Aceptar Oferta')).toHaveCount(0);
      expect(sent).toBe(1);
    }
  );
}
