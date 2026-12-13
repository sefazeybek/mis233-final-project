import { test, expect } from '@grafana/plugin-e2e';

test.use({ viewport: { width: 1920, height: 1080 } });

// Register the mock before Grafana opens the panel editor.
test.beforeEach(async ({ context }) => {
  await context.route(
    (url) => url.pathname.endsWith('/api/measurements'),
    async (route) => {
      await route.fulfill({
        status: 200,
        json: [
          {
            time: new Date(Date.now() - 10000).toISOString(),
            target: 'demo-api',
            responseMs: 1250,
            status: 200,
            ok: true,
            chaos: 'slowdown',
            error: null,
          },
        ],
      });
    }
  );
});

test('renders the target field and ground-truth labels switch', async ({
  panelEditPage,
  readProvisionedDataSource,
  page,
}) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });

  await panelEditPage.datasource.set(ds.name);

  await expect(page.locator('#query-editor-target')).toBeVisible();
  await expect(page.locator('#query-editor-target')).toHaveValue('demo-api');
  await expect(page.locator('#query-editor-include-labels')).toBeChecked();
});

test('converts REST API measurements into Grafana table fields', async ({
  panelEditPage,
  readProvisionedDataSource,
}) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });

  await panelEditPage.datasource.set(ds.name);
  await panelEditPage.setVisualization('Table');

  await expect(panelEditPage.panel.fieldNames).toContainText(['time', 'responseMs', 'ok', 'status', 'error', 'chaos']);

  await expect(panelEditPage.panel.data).toContainText(['slowdown']);
});

test('removes the chaos column when ground-truth labels are disabled', async ({
  panelEditPage,
  readProvisionedDataSource,
  page,
}) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });

  await panelEditPage.datasource.set(ds.name);
  await panelEditPage.setVisualization('Table');

  await expect(panelEditPage.panel.fieldNames).toContainText(['chaos']);

  const labelsSwitch = page.locator('#query-editor-include-labels');

  await labelsSwitch.focus();
  await labelsSwitch.press('Space');

  await expect(labelsSwitch).not.toBeChecked();

  await expect(panelEditPage.panel.fieldNames).toContainText(['time', 'responseMs', 'ok', 'status', 'error']);

  await expect(panelEditPage.panel.fieldNames).not.toContainText(['chaos']);
});
