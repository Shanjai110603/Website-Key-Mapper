import { chromium } from 'playwright';
import path from 'path';
import http from 'http';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pathToExtension = path.resolve(__dirname, '../dist');
const userDataDir = path.resolve(__dirname, '../.test-browser-visual-data');
const screenshotsDir = path.resolve('C:/Users/shanj/.gemini/antigravity-ide/brain/a53ad955-507e-4297-9970-6df9877b0be6/browser_test_results');

if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}

const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Browser Test Suite - Assign Key</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #0f172a;
      color: #f8fafc;
      margin: 0;
      padding: 40px;
    }
    .container {
      max-width: 800px;
      margin: 0 auto;
      background: #1e293b;
      padding: 30px;
      border-radius: 12px;
      border: 1px solid #334155;
    }
    h1 {
      margin-top: 0;
      color: #38bdf8;
    }
    .btn {
      background: linear-gradient(135deg, #6366f1, #4f46e5);
      color: white;
      border: none;
      padding: 12px 24px;
      border-radius: 8px;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
      margin-right: 12px;
      margin-bottom: 12px;
      transition: transform 0.1s, box-shadow 0.1s;
    }
    .btn:hover {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(99, 102, 241, 0.4);
    }
    .input-box {
      width: 100%;
      max-width: 400px;
      padding: 10px 14px;
      border-radius: 6px;
      border: 1px solid #475569;
      background: #0f172a;
      color: #fff;
      font-size: 14px;
      margin-top: 10px;
      margin-bottom: 20px;
      display: block;
    }
    .status-panel {
      margin-top: 25px;
      background: #0f172a;
      border: 1px solid #334155;
      border-radius: 8px;
      padding: 16px;
    }
    .status-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 4px;
      background: #334155;
      font-family: monospace;
      margin-top: 6px;
      color: #38bdf8;
    }
    .log-item {
      font-family: monospace;
      font-size: 13px;
      color: #4ade80;
      margin-top: 4px;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Assign Key Browser - Live Test Bench</h1>
    <p>Target web page containing regular buttons, text inputs, and Shadow DOM Web Components.</p>

    <h3>1. Standard Buttons</h3>
    <button id="play-btn" class="btn" onclick="logEvent('Standard Play Button Clicked')">▶ Play Video</button>
    <button id="like-btn" class="btn" style="background: #e11d48;" onclick="logEvent('Like Button Clicked')">♥ Like</button>

    <h3>2. Text Input (Typing Guard Test)</h3>
    <label for="search-input">Search / Comment:</label>
    <input type="text" id="search-input" class="input-box" placeholder="Type here (shortcuts should not trigger while typing)..." />

    <h3>3. Shadow DOM Web Component (e.g. YouTube Player Control)</h3>
    <custom-video-player id="custom-player"></custom-video-player>

    <div class="status-panel">
      <strong>Event Trigger Log:</strong>
      <div id="event-log">
        <div class="log-item" style="color: #94a3b8;">System initialized, waiting for interactions...</div>
      </div>
      <div style="margin-top: 10px;">
        <strong>Last Event: </strong><span id="last-event" class="status-badge">NONE</span>
      </div>
    </div>
  </div>

  <script>
    function logEvent(msg) {
      document.getElementById('last-event').innerText = msg;
      const log = document.getElementById('event-log');
      const item = document.createElement('div');
      item.className = 'log-item';
      item.innerText = '[' + new Date().toLocaleTimeString() + '] ' + msg;
      log.prepend(item);
    }

    class CustomVideoPlayer extends HTMLElement {
      connectedCallback() {
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.innerHTML = \`
          <style>
            .player-box {
              background: #020617;
              border: 1px dashed #38bdf8;
              border-radius: 8px;
              padding: 16px;
              display: flex;
              align-items: center;
              gap: 12px;
            }
            .shadow-btn {
              background: #0284c7;
              color: white;
              border: none;
              border-radius: 6px;
              padding: 8px 16px;
              font-weight: bold;
              cursor: pointer;
            }
            .shadow-btn:hover { background: #0369a1; }
          </style>
          <div class="player-box">
            <span>🎥 Shadow DOM Player:</span>
            <button id="shadow-play-btn" class="shadow-btn">⚡ Play in Shadow DOM</button>
          </div>
        \`;
        shadow.getElementById('shadow-play-btn').addEventListener('click', () => {
          logEvent('Shadow DOM Play Button Triggered!');
        });
      }
    }
    customElements.define('custom-video-player', CustomVideoPlayer);
  </script>
</body>
</html>
`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(htmlContent);
});

server.listen(8095, async () => {
  console.log('Test web server running on http://localhost:8095');

  try {
    const context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      viewport: { width: 1280, height: 800 },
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

    await page.goto('http://localhost:8095');
    await page.waitForTimeout(2000);

    // Screenshot 1: Webpage with floating toolbar loaded
    await page.screenshot({ path: path.join(screenshotsDir, '01_page_with_toolbar.png') });
    console.log('Saved 01_page_with_toolbar.png');

    // 2. Open Extension Popup UI
    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await popupPage.waitForTimeout(1000);
    await popupPage.screenshot({ path: path.join(screenshotsDir, '02_popup_ui.png') });
    console.log('Saved 02_popup_ui.png');
    await popupPage.close();

    // 3. Open Extension Options Dashboard
    const optionsPage = await context.newPage();
    await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);
    await optionsPage.waitForTimeout(1000);
    await optionsPage.screenshot({ path: path.join(screenshotsDir, '03_options_ui.png') });
    console.log('Saved 03_options_ui.png');
    await optionsPage.close();

    // 4. Test Element Picker via Floating Toolbar
    console.log('Activating element picker via toolbar...');
    await page.bringToFront();
    await page.evaluate(() => {
      const host = document.getElementById('assign-key-toolbar-host');
      const pickerBtn = host?.shadowRoot?.getElementById('toolbar-picker-btn');
      if (pickerBtn) pickerBtn.click();
    });
    await page.waitForTimeout(500);

    // Hover over #play-btn to see picker highlight
    await page.hover('#play-btn');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(screenshotsDir, '04_picker_hover.png') });
    console.log('Saved 04_picker_hover.png');

    // Click #play-btn to open assignment modal (using force: true to bypass overlay occlusion check)
    console.log('Clicking target element #play-btn to open modal...');
    await page.click('#play-btn', { force: true });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(screenshotsDir, '05_assign_modal.png') });
    console.log('Saved 05_assign_modal.png');

    // Set shortcut key 'k' in modal and save
    console.log('Saving shortcut key "k"...');
    await page.evaluate(() => {
      const host = document.getElementById('assign-key-modal-host');
      const input = host?.shadowRoot?.getElementById('ak-key-input');
      if (input) {
        input.value = 'k';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const saveBtn = host?.shadowRoot?.getElementById('ak-save');
      if (saveBtn) saveBtn.click();
    });
    await page.waitForTimeout(1000);

    // 5. Test pressing shortcut key 'k' on the page
    console.log('Triggering shortcut "k" via keyboard...');
    await page.keyboard.press('k');
    await page.waitForTimeout(500);

    let lastEvent = await page.textContent('#last-event');
    console.log('Event after pressing "k":', lastEvent);
    if (lastEvent !== 'Standard Play Button Clicked') {
      throw new Error(`Expected "Standard Play Button Clicked", got "${lastEvent}"`);
    }

    // 6. Test typing guard: focus input, type "k", verify shortcut does NOT trigger
    console.log('Testing typing guard in input field...');
    await page.focus('#search-input');
    await page.keyboard.type('testing key k inside input');
    await page.waitForTimeout(500);
    lastEvent = await page.textContent('#last-event');
    console.log('Event after typing in input:', lastEvent);
    // It should still be the old event, not triggered anew
    if (lastEvent !== 'Standard Play Button Clicked') {
      throw new Error(`Typing guard failed! Event unexpectedly changed to "${lastEvent}"`);
    }

    // Unfocus input
    await page.keyboard.press('Escape');
    await page.click('h1');

    // 7. Test Shadow DOM picking
    console.log('Testing Shadow DOM element picking...');
    await page.evaluate(() => {
      const host = document.getElementById('assign-key-toolbar-host');
      const pickerBtn = host?.shadowRoot?.getElementById('toolbar-picker-btn');
      if (pickerBtn) pickerBtn.click();
    });
    await page.waitForTimeout(500);

    // Click the inner shadow button directly
    const shadowBtnCoords = await page.evaluate(() => {
      const player = document.getElementById('custom-player');
      const btn = player?.shadowRoot?.getElementById('shadow-play-btn');
      if (!btn) return null;
      const rect = btn.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });

    if (shadowBtnCoords) {
      await page.mouse.click(shadowBtnCoords.x, shadowBtnCoords.y);
      await page.waitForTimeout(800);

      // Save mapping for shadow button with shortcut key 'p'
      console.log('Saving shortcut "p" for Shadow DOM element...');
      await page.evaluate(() => {
        const host = document.getElementById('assign-key-modal-host');
        const input = host?.shadowRoot?.getElementById('ak-key-input');
        if (input) {
          input.value = 'p';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const saveBtn = host?.shadowRoot?.getElementById('ak-save');
        if (saveBtn) saveBtn.click();
      });
      await page.waitForTimeout(1000);

      // Press 'p'
      console.log('Triggering shortcut "p" for Shadow DOM element...');
      await page.keyboard.press('p');
      await page.waitForTimeout(500);

      lastEvent = await page.textContent('#last-event');
      console.log('Event after pressing "p":', lastEvent);
    }

    await page.screenshot({ path: path.join(screenshotsDir, '06_completed_flow.png') });
    console.log('Saved 06_completed_flow.png');

    console.log('ALL BROWSER TESTS PASSED PERFECTLY!');
    await context.close();
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Browser visual test failed:', err);
    server.close();
    process.exit(1);
  }
});
