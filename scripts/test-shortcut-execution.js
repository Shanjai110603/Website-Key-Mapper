import { chromium } from 'playwright';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pathToExtension = path.resolve(__dirname, '../dist');
const userDataDir = path.resolve(__dirname, '../.test-shortcut-flow-data');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(`
    <!DOCTYPE html>
    <html>
      <head><title>Shortcut Test Page</title></head>
      <body style="padding: 40px; font-family: sans-serif;">
        <h1>Keyboard Shortcut Trigger Test</h1>
        <button id="target-btn" onclick="document.getElementById('shortcut-res').innerText = 'SHORTCUT_SUCCESS'">Target Button</button>
        <div id="shortcut-res" style="margin-top: 20px; font-size: 18px; font-weight: bold;">Waiting</div>
      </body>
    </html>
  `);
});

server.listen(8092, async () => {
  console.log('Server running on http://localhost:8092');

  try {
    const context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      args: [
        `--disable-extensions-except=${pathToExtension}`,
        `--load-extension=${pathToExtension}`
      ]
    });

    const page = await context.newPage();
    await page.goto('http://localhost:8092');
    await page.waitForTimeout(2000);

    // Click "+ Add Shortcut" on toolbar
    await page.evaluate(() => {
      const host = document.getElementById('assign-key-toolbar-host');
      const addBtn = host?.shadowRoot?.getElementById('add-shortcut-btn');
      if (addBtn) addBtn.click();
    });
    await page.waitForTimeout(500);

    // Pick target button
    await page.click('#target-btn');
    await page.waitForTimeout(500);

    // Focus recorder and press Alt+K
    await page.evaluate(() => {
      const host = document.getElementById('assign-key-modal-host');
      const recorder = host?.shadowRoot?.getElementById('ak-recorder');
      if (recorder) {
        recorder.click();
        const event = new KeyboardEvent('keydown', {
          key: 'k',
          code: 'KeyK',
          altKey: true,
          bubbles: true
        });
        recorder.dispatchEvent(event);
      }
    });
    await page.waitForTimeout(500);

    // Click Save
    await page.evaluate(() => {
      const host = document.getElementById('assign-key-modal-host');
      const saveBtn = host?.shadowRoot?.getElementById('ak-save');
      if (saveBtn) saveBtn.click();
    });
    await page.waitForTimeout(1500);

    // Now press Alt+K on the page
    console.log('Pressing Alt+K on the page...');
    await page.keyboard.press('Alt+k');
    await page.waitForTimeout(1000);

    const res = await page.textContent('#shortcut-res');
    console.log('Page result after shortcut press:', res);

    if (res === 'SHORTCUT_SUCCESS') {
      console.log('🎉 KEYBOARD SHORTCUT TRIGGER VERIFIED PERFECTLY!');
    } else {
      throw new Error(`Expected SHORTCUT_SUCCESS but got "${res}"`);
    }

    await context.close();
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Shortcut test failed:', err);
    server.close();
    process.exit(1);
  }
});
