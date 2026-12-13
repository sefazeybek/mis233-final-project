import { test, expect } from '@grafana/plugin-e2e';

// Bu testler tarayıcıda çalışır ve şunların açık olmasını bekler:
// Grafana (docker compose up), demo-api.mjs ve sentinel.mjs.

test('shows the developer name inside the panel', async ({ gotoPanelEditPage, readProvisionedDashboard }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '1' });

  await expect(panelEditPage.panel.locator).toContainText('Developed by Sefa İsmail Zeybek');
});

test('shows the rule comparison table', async ({ gotoPanelEditPage, readProvisionedDashboard }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '1' });

  await expect(panelEditPage.panel.locator).toContainText('Rule comparison');
  await expect(panelEditPage.panel.locator).toContainText('Rule A');
  await expect(panelEditPage.panel.locator).toContainText('Rule B');
});

test('updates the summary when the slow threshold option changes', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '1' });
  const options = panelEditPage.getCustomOptions('Alert rules');

  await options.getNumberInput('Slow threshold (ms)').fill('750');

  await expect(panelEditPage.panel.locator).toContainText('Above 750 ms');
});
