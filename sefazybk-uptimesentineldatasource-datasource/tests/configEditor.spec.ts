import { test, expect } from '@grafana/plugin-e2e';

const API_URL = 'http://host.docker.internal:3200';

test('renders the API URL field and developer name', async ({
  createDataSourceConfigPage,
  readProvisionedDataSource,
  page,
}) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });

  await createDataSourceConfigPage({ type: ds.type });

  await expect(page.locator('#config-editor-api-url')).toBeVisible();

  await expect(page.getByText('Developed by Sefa İsmail Zeybek')).toBeVisible();
});

test('Save & test succeeds with the real measurement API', async ({
  createDataSourceConfigPage,
  readProvisionedDataSource,
  selectors,
  page,
}) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  const configPage = await createDataSourceConfigPage({ type: ds.type });

  await page.locator('#config-editor-api-url').fill(API_URL);

  const healthPath = `${selectors.apis.DataSource.proxy(
    configPage.datasource.uid,
    configPage.datasource.id.toString()
  )}/api/health`;

  await expect(configPage.saveAndTest({ path: healthPath })).toBeOK();
  await expect(configPage).toHaveAlert('success');

  await expect(page.getByText('Connected to the Uptime Sentinel API')).toBeVisible();
});

test('Save & test shows a helpful error when the API is unreachable', async ({
  createDataSourceConfigPage,
  readProvisionedDataSource,
  selectors,
  page,
}) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  const configPage = await createDataSourceConfigPage({ type: ds.type });

  await page.locator('#config-editor-api-url').fill(API_URL);

  const healthPath = `${selectors.apis.DataSource.proxy(
    configPage.datasource.uid,
    configPage.datasource.id.toString()
  )}/api/health`;

  // Simulate an unavailable measurement API.
  await page.route(healthPath, async (route) => {
    await route.fulfill({
      status: 502,
      json: { message: 'Bad Gateway' },
    });
  });

  await expect(configPage.saveAndTest({ path: healthPath })).not.toBeOK();
  await expect(configPage).toHaveAlert('error');

  await expect(
    page.getByText('Grafana could not reach the Uptime Sentinel API. Is sentinel.mjs running?')
  ).toBeVisible();
});
