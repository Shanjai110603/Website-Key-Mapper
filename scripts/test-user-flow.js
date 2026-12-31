import { chromium } from 'playwright';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pathToExtension = path.resolve(__dirname, '../dist');
const userDataDir = path.resolve(__dirname, '../.test-user-flow-data-v2');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(`
    <!DOCTYPE html>
    <html>
      <head><title>Test Target Page</title></head>
      <body style="padding: 40px; font-family: sans-serif;">
        <h1 id="header">Universal Shortcut Target Page</h1>
        <button id="my-action-btn" style="padding: 12px 20px; font-size: 16px;" onclick="document.getElementById('result').innerText = 'BUTTON_CLICKED_SUCCESS'">Click Me</button>
        <div id="result" style="margin-top: 20px; font-weight: bold; font-size: 18px;">Initial State</div>
      </body>
    </html>
  `);
});

server.listen(8091, async () => {
  console.log('Test web server running on http://localhost:8091');

  try {
    const context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      args: [
        `--disable-extensions-except=${pathToExtension}`,
        `--load-extension=${pathToExtension}`
      ]
    });

    let background = context.serviceWorkers()[0];
    if (!background) {
      background = await context.waitForEvent('serviceworker', { timeout: 10000 });
    }

    const extensionId = background.url().split('/')[2];
    console.log('Extension loaded with ID:', extensionId);

    // 1. Open test webpage
    const page = await context.newPage();
    page.on('console', msg => console.log('PAGE CONSOLE:', msg.text()));
    page.on('pageerror', err => console.error('PAGE ERROR:', err));

    await page.goto('http://localhost:8091');
    await page.waitForTimeout(2000);

    // Verify floating toolbar host is present
    const toolbarHost = await page.$('#assign-key-toolbar-host');
    console.log('Toolbar host element found in DOM:', toolbarHost !== null);

    // Click the "+ Add Shortcut" button inside the toolbar shadow root
    await page.evaluate(() => {
      const host = document.getElementById('assign-key-toolbar-host');
      const addBtn = host?.shadowRoot?.getElementById('add-shortcut-btn');
      if (addBtn) addBtn.click();
    });
    console.log('Triggered picker via toolbar "+ Add Shortcut" button');
    await page.waitForTimeout(500);

    // Now click the target button on the page to pick it
    await page.click('#my-action-btn');
    console.log('Target element clicked in picker mode!');
    await page.waitForTimeout(1000);

    // Verify assign modal opened in Shadow DOM
    const modalHost = await page.$('#assign-key-modal-host');
    console.log('Assign modal host found in DOM:', modalHost !== null);

    // Click Save in the modal
    await page.evaluate(() => {
      const host = document.getElementById('assign-key-modal-host');
      const saveBtn = host?.shadowRoot?.getElementById('ak-save');
      if (saveBtn) saveBtn.click();
    });
    console.log('Clicked Save Mapping in assign modal!');
    await page.waitForTimeout(1500);

    // Now click the newly generated button in the toolbar
    const actionExecuted = await page.evaluate(async () => {
      const host = document.getElementById('assign-key-toolbar-host');
      console.log('SHADOW ROOT HTML:', host?.shadowRoot?.innerHTML);
      const actionBtn = host?.shadowRoot?.querySelector('.action-btn:not(#add-shortcut-btn)');
      if (actionBtn) {
        actionBtn.click();
        return true;
      }
      return false;
    });
    console.log('Executed new toolbar action button:', actionExecuted);
    await page.waitForTimeout(1000);

    // Verify target element was triggered
    const resultText = await page.textContent('#result');
    console.log('Result text on web page:', resultText);

    if (resultText === 'BUTTON_CLICKED_SUCCESS') {
      console.log('🎉 END-TO-END FLOW FULLY VERIFIED AND WORKING!');
    } else {
      throw new Error(`Expected BUTTON_CLICKED_SUCCESS but got "${resultText}"`);
    }

    await context.close();
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test user flow failed:', err);
    server.close();
    process.exit(1);
  }
});
