import { test, expect } from '@grafana/plugin-e2e';

test('shows reproducible AI results with automatic threshold selection', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
}) => {
  const dashboard = await readProvisionedDashboard({
    fileName: 'ai-experiment.json',
  });

  const editor = await gotoPanelEditPage({
    dashboard,
    id: '1',
  });

  const panel = editor.panel.locator;

  await expect(panel).toContainText('656 measurements');
  await expect(panel).toContainText('Auto threshold');
  await expect(panel).toContainText('0.85');
  await expect(panel).toContainText('Initial fit 294');
  await expect(panel).toContainText('Validation 99');
  await expect(panel).toContainText('Refit 393');
  await expect(panel).toContainText('Test samples 263');
  await expect(panel).toContainText('89.5%');
  await expect(panel).toContainText('85.0%');

  const aiRow = panel.getByRole('row').filter({
    hasText: 'AI · Auto',
  });

  await expect(aiRow).toHaveCount(1);

  await expect(aiRow.getByRole('cell')).toHaveText(['12', '8 / 8', '0', '4', '1.5 s']);

  await panel.getByText('Learned weights').click();

  await expect(panel).toContainText('Request failure');
  await expect(panel).toContainText('Bad measurement streak');
  await expect(panel).toContainText('Intercept');
});

test('switches to the manual AI threshold and reproduces Rule A results', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
}) => {
  const dashboard = await readProvisionedDashboard({
    fileName: 'ai-experiment.json',
  });

  const editor = await gotoPanelEditPage({
    dashboard,
    id: '1',
  });

  const panel = editor.panel.locator;

  await expect(panel).toContainText('AI · Auto');

  const options = editor.getCustomOptions('AI experiment');

  await options.getSwitch('Auto threshold (validation)').uncheck();

  const aiRow = panel.getByRole('row').filter({
    hasText: 'AI · Manual',
  });

  await expect(aiRow).toContainText('0.50');

  await expect(aiRow.getByRole('cell')).toHaveText(['15', '8 / 8', '0', '7', '0.0 s']);

  const ruleA = panel.getByRole('row').filter({
    hasText: 'Rule A',
  });

  await expect(ruleA.getByRole('cell')).toHaveText(['15', '8 / 8', '0', '7', '0.0 s']);
});

test('disabling AI restores full-range baseline evaluation', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
}) => {
  const dashboard = await readProvisionedDashboard({
    fileName: 'ai-experiment.json',
  });

  const editor = await gotoPanelEditPage({
    dashboard,
    id: '1',
  });

  const panel = editor.panel.locator;

  await expect(panel).toContainText('AI · Auto');

  const options = editor.getCustomOptions('AI experiment');

  await options.getSwitch('Compare with logistic regression').uncheck();

  await expect(panel).not.toContainText('Logistic regression');
  await expect(panel).not.toContainText('Learned weights');
  await expect(panel).not.toContainText('Test period only');

  const ruleA = panel.getByRole('row').filter({
    hasText: 'Rule A',
  });

  const ruleB = panel.getByRole('row').filter({
    hasText: 'Rule B',
  });

  await expect(ruleA.getByRole('cell')).toHaveText(['35', '20 / 20', '0', '15', '0.0 s']);

  await expect(ruleB.getByRole('cell')).toHaveText(['15', '15 / 20', '5', '0', '4.0 s']);
});
