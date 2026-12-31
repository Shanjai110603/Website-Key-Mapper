import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pathToExtension = path.resolve(__dirname, '../dist');
const userDataDir = path.resolve(__dirname, '../.test-inspect-data');

async function inspectExtension() {
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    args: [
      `--disable-extensions-except=${pathToExtension}`,
      `--load-extension=${pathToExtension}`
    ]
  });

  const page = await context.newPage();
  await page.goto('chrome://extensions');
  await page.waitForTimeout(2000);

  // Check errors in shadow DOM of chrome://extensions
  const info = await page.evaluate(() => {
    const manager = document.querySelector('extensions-manager');
    if (!manager) return { error: 'No extensions manager' };
    const itemList = manager.shadowRoot?.querySelector('extensions-item-list');
    if (!itemList) return { error: 'No extensions item list' };
    const items = itemList.shadowRoot?.querySelectorAll('extensions-item');
    if (!items || items.length === 0) return { error: 'No items' };
    
    const results = [];
    for (const item of items) {
      const name = item.shadowRoot?.querySelector('#name')?.textContent;
      const id = item.id;
      const errors = item.shadowRoot?.querySelector('#errors-button')?.textContent;
      const warnings = item.shadowRoot?.querySelectorAll('.warning-text');
      results.push({ name, id, errors, warningsCount: warnings?.length });
    }
    return results;
  });

  console.log('Extensions on chrome://extensions:', JSON.stringify(info, null, 2));

  await context.close();
}

inspectExtension().catch(console.error);
