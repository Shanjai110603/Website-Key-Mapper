import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pathToExtension = path.resolve(__dirname, '../dist');
const userDataDir = path.resolve(__dirname, '../.test-diag-data');

async function diagnose() {
  console.log('Launching browser to diagnose floating popup...');
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    args: [
      `--disable-extensions-except=${pathToExtension}`,
      `--load-extension=${pathToExtension}`
    ]
  });

  const page = await context.newPage();
  page.on('console', msg => console.log('PAGE LOG:', msg.type(), msg.text()));
  page.on('pageerror', err => console.error('PAGE ERROR:', err.message));

  // Test on example.com
  console.log('Navigating to https://example.com...');
  await page.goto('https://example.com');
  await page.waitForTimeout(2000);

  // Check if floating host is present
  const host = await page.$('#assign-key-toolbar-host');
  console.log('Host present on example.com:', host !== null);

  if (host) {
    const boundingBox = await host.boundingBox();
    console.log('Host bounding box:', boundingBox);

    const hostStyles = await page.evaluate(() => {
      const el = document.getElementById('assign-key-toolbar-host');
      if (!el) return null;
      const computed = window.getComputedStyle(el);
      return {
        display: computed.display,
        visibility: computed.visibility,
        opacity: computed.opacity,
        zIndex: computed.zIndex,
        position: computed.position,
        bottom: computed.bottom,
        right: computed.right,
        top: computed.top,
        left: computed.left,
        width: computed.width,
        height: computed.height,
        shadowRootChildren: el.shadowRoot ? el.shadowRoot.children.length : 0,
        shadowHtml: el.shadowRoot ? el.shadowRoot.innerHTML.slice(0, 300) : null
      };
    });
    console.log('Host computed styles:', JSON.stringify(hostStyles, null, 2));
  }

  // Check popup page
  let [background] = context.serviceWorkers();
  if (!background) {
    background = await context.waitForEvent('serviceworker', { timeout: 5000 }).catch(() => null);
  }
  const extensionId = background ? background.url().split('/')[2] : '';
  console.log('Extension ID:', extensionId);

  if (extensionId) {
    const popup = await context.newPage();
    popup.on('console', msg => console.log('POPUP LOG:', msg.type(), msg.text()));
    popup.on('pageerror', err => console.error('POPUP ERROR:', err.message));
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await popup.waitForTimeout(1500);

    const popupHtml = await popup.content();
    console.log('Popup HTML length:', popupHtml.length);
  }

  await context.close();
  console.log('Diagnosis complete.');
}

diagnose().catch(console.error);
