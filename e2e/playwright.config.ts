import { defineConfig, devices } from '@playwright/test';

// Lokal ohne heruntergeladene Browser: Pfad zu einem vorhandenen Chromium
const executablePath = process.env.CHROMIUM_PATH || undefined;

export default defineConfig({
	testDir: './tests',
	workers: 1,
	retries: process.env.CI ? 1 : 0,
	forbidOnly: !!process.env.CI,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		locale: 'de-DE',
		timezoneId: 'Europe/Berlin',
		launchOptions: { executablePath }
	},
	projects: [
		{ name: 'pc', use: { ...devices['Desktop Chrome'] } },
		{ name: 'tablet', use: { ...devices['iPad (gen 7)'], browserName: 'chromium' } },
		{ name: 'handy', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
		{
			name: 'schmal',
			use: { browserName: 'chromium', viewport: { width: 320, height: 640 }, isMobile: true }
		}
	]
});
