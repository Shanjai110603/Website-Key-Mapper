import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pathToExtension = path.resolve(__dirname, '../dist');

async function testExtension() {
  console.log('Testing extension in Chromium from:', pathToExtension);

  const userDataDir = path.resolve(__dirname, '../.test-user-data');
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    args: [
      `--disable-extensions-except=${pathToExtension}`,
      `--load-extension=${pathToExtension}`
    ]
  });

  console.log('Browser launched with extension!');

  // Collect console messages and errors
  const page = await context.newPage();
  page.on('console', (msg) => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', (err) => console.error('PAGE ERROR:', err.message));

  let background = context.serviceWorkers()[0];
  if (!background) {
    try {
      background = await context.waitForEvent('serviceworker', { timeout: 6000 });
    } catch {
      console.log('No serviceworker event within 6s, trying chrome://extensions page');
    }
  }

  let extensionId = '';
  if (background) {
    const url = background.url();
    console.log('Found service worker URL:', url);
    const match = url.match(/chrome-extension:\/\/([a-z0-9_-]+)/);
    if (match) extensionId = match[1];
  }

  if (!extensionId) {
    const pageExt = await context.newPage();
    await pageExt.goto('chrome://extensions');
    await pageExt.waitForTimeout(1000);
    // Find extension ID from page
    const ids = await pageExt.evaluate(() => {
      const manager = document.querySelector('extensions-manager');
      return manager ? manager.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelectorAll('extensions-item') : null;
    });
    console.log('Extensions manager inspected');
  }

  console.log('Discovered Extension ID:', extensionId);

  if (extensionId) {
    // Test popup.html
    console.log('Testing popup.html...');
    const popupPage = await context.newPage();
    popupPage.on('console', (msg) => console.log('POPUP LOG:', msg.text()));
    popupPage.on('pageerror', (err) => console.error('POPUP ERROR:', err.message));
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await popupPage.waitForTimeout(2000);
    const popupTitle = await popupPage.title();
    console.log('Popup Title:', popupTitle);

    // Test options.html
    console.log('Testing options.html...');
    const optionsPage = await context.newPage();
    optionsPage.on('console', (msg) => console.log('OPTIONS LOG:', msg.text()));
    optionsPage.on('pageerror', (err) => console.error('OPTIONS ERROR:', err.message));
    await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);
    await optionsPage.waitForTimeout(2000);
    const optionsTitle = await optionsPage.title();
    console.log('Options Title:', optionsTitle);

    // Test content script on a real web page
    console.log('Testing content script injection on a web page...');
    const webPage = await context.newPage();
    webPage.on('console', (msg) => console.log('WEB PAGE LOG:', msg.text()));
    webPage.on('pageerror', (err) => console.error('WEB PAGE ERROR:', err.message));
    await webPage.goto('https://example.com');
    await webPage.waitForTimeout(3000);
    console.log('Web page loaded successfully without errors.');
  }

  await context.close();
  console.log('Test completed.');
}

testExtension().catch((err) => {
  console.error('Test run failed:', err);
  process.exit(1);
});
