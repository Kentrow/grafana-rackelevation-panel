import { test, expect } from '@grafana/plugin-e2e';

// The provisioned dashboard.json feeds the panel tests/fixtures through TestData (CSV content).

test('should display "No data" when the query returns nothing', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  await expect(dashboardPage.getPanelByTitle('No data').locator).toContainText('No data');
});

test('should draw the rack of basic.csv', async ({ gotoDashboardPage, readProvisionedDashboard }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const rack = dashboardPage.getPanelByTitle('Basic rack').locator.getByTestId('rack-RACK-HQ-01');
  await expect(rack.locator('[data-testid^="device-"]')).toHaveCount(6);
  await expect(rack.getByTestId('device-wlc-hq-02')).toHaveAttribute('data-state', 'down');
  await expect(rack.getByTestId('device-wlc-hq-01')).toContainText('62.0 °C');
});

test('should read three Prometheus frames joined by field', async ({ gotoDashboardPage, readProvisionedDashboard }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const raw = dashboardPage.getPanelByTitle('Prometheus, not joined').locator;
  await expect(raw.getByTestId('device-fw-hq-01')).toHaveAttribute('data-state', 'unknown');
  const joined = dashboardPage.getPanelByTitle('Prometheus, joined').locator;
  await expect(joined.getByTestId('device-fw-hq-01')).toHaveAttribute('data-state', 'up');
  await expect(joined.getByTestId('device-wlc-hq-02')).toHaveAttribute('data-state', 'down');
  await expect(joined.getByTestId('device-fw-hq-01')).toContainText('41.0 °C');
});

test('should offer only the standard options that the panel uses', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '2' });
  const standard = panelEditPage.getStandardOptions();
  await standard.expand();
  // Min and max place percent thresholds and continuous colour schemes; no value is never drawn.
  await expect(standard.element).toContainText('Min');
  await expect(standard.element).toContainText('Display name');
  await expect(standard.element).not.toContainText('No value');
});

test('should change the display only with a preset', async ({ gotoPanelEditPage, readProvisionedDashboard, page }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'demo.json' });
  await gotoPanelEditPage({ dashboard, id: '2' });
  const panel = page.getByTestId('rack-panel').filter({ has: page.getByTestId('rack-legend') });
  // The panel comes first in the page, then the previews of the presets.
  const svg = panel.first().getByTestId('rack-svg');
  await expect(svg.locator('[data-face="rear"]').first()).toBeAttached();
  const label = await svg.getByTestId('device-sw-a3-tor-01').first().getAttribute('aria-label');
  await page.getByTestId('data-testid suggestion-Room').click();
  await expect(svg).toHaveAttribute('viewBox', /.+/);
  await expect(svg.locator('[data-face="rear"]')).toHaveCount(0);
  await expect(svg.getByTestId('device-sw-a3-tor-01').first()).toHaveAttribute('aria-label', label!);
});
