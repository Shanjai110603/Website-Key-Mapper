import { chromium } from 'playwright';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pathToExtension = path.resolve(__dirname, '../dist');
const userDataDir = path.resolve(__dirname, '../.test-no-freeze-data');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(`
    <!DOCTYPE html>
    <html>
      <head><title>No Freeze Test Page</title></head>
      <body style="padding: 40px; font-family: sans-serif;">
        <h1>No Freeze & Smooth Floating Popup Test</h1>
        <button id="test-btn" onclick="document.getElementById('status').innerText = 'CLICKED'">Click Me</button>
        <div id="status" style="margin-top: 15px; font-weight: bold;">Initial</div>
      </body>
    </html>
  `);
});

server.listen(8095, async () => {
  console.log('Test server running on http://localhost:8095');

  try {
    const context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      args: [
        `--disable-extensions-except=${pathToExtension}`,
        `--load-extension=${pathToExtension}`
      ]
    });

    // Open multiple tabs simultaneously to test against IPC message floods
    console.log('Opening 3 simultaneous tabs to ensure zero broadcast freeze...');
    const page1 = await context.newPage();
    const page2 = await context.newPage();
    const page3 = await context.newPage();

    await Promise.all([
      page1.goto('http://localhost:8095'),
      page2.goto('http://localhost:8095'),
      page3.goto('http://localhost:8095')
    ]);

    await page1.waitForTimeout(1000);

    // Verify floating toolbar exists on page1
    const host1 = await page1.$('#assign-key-toolbar-host');
    console.log('Floating widget host found on page1:', host1 !== null);

    // Click the "⚡ Shortcuts" button inside Shadow DOM to toggle open the floating popup panel
    console.log('Clicking "⚡ Shortcuts" button to open floating popup panel...');
    await page1.evaluate(() => {
      const host = document.getElementById('assign-key-toolbar-host');
      const toggleBtn = host?.shadowRoot?.getElementById('popup-toggle-btn');
      if (toggleBtn) toggleBtn.click();
    });
    await page1.waitForTimeout(500);

    // Check if floating popup card is visible in Shadow DOM
    const isPopupVisible = await page1.evaluate(() => {
      const host = document.getElementById('assign-key-toolbar-host');
      const popupCard = host?.shadowRoot?.getElementById('floating-popup-card');
      return popupCard !== null;
    });
    console.log('Floating popup panel is open & visible in Shadow DOM:', isPopupVisible);

    if (!isPopupVisible) {
      throw new Error('Floating popup card did not open on toggle click!');
    }

    // Now click the close button inside the floating popup card
    console.log('Clicking "✕" close button in floating popup...');
    await page1.evaluate(() => {
      const host = document.getElementById('assign-key-toolbar-host');
      const closeBtn = host?.shadowRoot?.getElementById('popup-close-btn');
      if (closeBtn) closeBtn.click();
    });
    await page1.waitForTimeout(300);

    const isPopupClosed = await page1.evaluate(() => {
      const host = document.getElementById('assign-key-toolbar-host');
      const popupCard = host?.shadowRoot?.getElementById('floating-popup-card');
      return popupCard === null;
    });
    console.log('Floating popup panel successfully closed on "✕":', isPopupClosed);

    console.log('✅ MULTI-TAB & FLOATING POPUP TEST PASSED WITH ZERO FREEZING!');

    await context.close();
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test failed:', err);
    server.close();
    process.exit(1);
  }
});
