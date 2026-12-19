import { test, expect } from '@grafana/plugin-e2e';

test('updates the panel with live WebSocket measurements without refreshing', async ({
  page,
  gotoPanelEditPage,
  readProvisionedDashboard,
}) => {
  const dashboard = await readProvisionedDashboard({
    fileName: 'dashboard.json',
  });

  const history = {
    time: new Date(Date.now() - 10000).toISOString(),
    target: 'demo-api',
    responseMs: 42,
    status: 200,
    ok: true,
    chaos: null,
    error: null,
  };

  await page.route(/\/api\/measurements(?:\?|$)/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([history]),
    });
  });

  let sendMeasurement: (() => void) | undefined;

  await page.routeWebSocket('ws://localhost:3200/api/stream', (socket) => {
    sendMeasurement = () => {
      socket.send(
        JSON.stringify({
          ...history,
          time: new Date(Date.now() - 100).toISOString(),
          responseMs: 1800,
          chaos: 'spike',
        })
      );
    };
  });

  const panelEditPage = await gotoPanelEditPage({
    dashboard,
    id: '1',
  });

  const panel = panelEditPage.panel.locator;

  await expect(panel).toContainText('1 measurements in the selected time range');
  await expect(panel).toContainText('42 ms');

  await expect.poll(() => Boolean(sendMeasurement)).toBe(true);

  if (!sendMeasurement) {
    throw new Error('WebSocket connection was not established');
  }

  sendMeasurement();

  await expect(panel).toContainText('Live');
  await expect(panel).toContainText('2 measurements in the selected time range');
  await expect(panel).toContainText('1800 ms');
});
