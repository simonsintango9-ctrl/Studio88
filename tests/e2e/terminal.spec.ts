import { test, expect } from '@playwright/test';

test.describe('DERIV QUANT AI Terminal E2E', () => {
  test('renders terminal, switches to simulation mode, runs scanner and backtest, and adapts to mobile', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText('DERIV QUANT AI').first()).toBeVisible();

    // Switch to Simulation Mode for deterministic offline verification
    await page.getByRole('button', { name: /Simulation Mode/i }).click();
    await expect(page.getByText(/SIMULATION MODE ACTIVE/i)).toBeVisible();

    // Verify Live Price Hero & Digit Frequency Distribution populate
    await expect(page.getByText(/Digit Frequency Distribution/i)).toBeVisible();
    await expect(page.getByText(/Matches & Differs Analytical Intelligence/i)).toBeVisible();

    // Navigate to Scanner and trigger Scan Now
    await page.getByRole('button', { name: 'Scanner' }).first().click();
    await expect(page.getByText(/Multi-Market Digit Intelligence Scanner/i)).toBeVisible();
    await page.getByRole('button', { name: /Scan Now/i }).click();
    await expect(page.getByText(/Market Statistical Ranking/i)).toBeVisible();

    // Navigate to Backtest and run a simulated walk-forward backtest
    await page.getByRole('button', { name: 'Backtest' }).first().click();
    await page.getByRole('button', { name: /Run Simulated Backtest/i }).click();
    await expect(page.getByText(/Walk-Forward Evaluation Report/i)).toBeVisible();

    // Navigate to Diagnostics & Settings
    await page.getByRole('button', { name: 'Diagnostics' }).first().click();
    await expect(page.getByText(/WebSocket & Engine Diagnostics/i)).toBeVisible();

    await page.getByRole('button', { name: 'Settings' }).first().click();
    await expect(page.getByText(/Analytical Evidence Scoring Weights/i)).toBeVisible();

    // Check mobile viewport responsiveness
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Terminal' }).first().click();
    await expect(page.getByText('DERIV QUANT AI').first()).toBeVisible();
  });
});
