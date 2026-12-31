# Universal Website Shortcut & Button Mapper (Assign Key)

> A privacy-first, local-only Chrome Extension (Manifest V3) that empowers users to assign custom keyboard shortcuts and floating action buttons to existing website elements without writing code.

---

## ⚡ Core Capabilities

- **Interactive Shortcut Recorder**: Normalize modifiers (`Ctrl`, `Alt`, `Shift`, `Meta` / `Cmd`) across Windows, macOS, and Linux. Automatically flags browser-reserved shortcuts (e.g. `Ctrl+W`, `Ctrl+T`, `Ctrl+Shift+I`) that cannot be intercepted.
- **Smart Typing-Field Awareness**: Configurable shortcut behavior when typing in inputs, textareas, `contenteditable` elements, Monaco/CodeMirror editors, and rich-text controls (`ignore` by default, `allow`, or `requireModifier`).
- **Visual Website Element Picker**: Activate inspection overlay with hover highlighting, accessible name and tag inspection, and one-click selector generation with Escape key cancellation.
- **Stable Locator Generation & Validation Engine**: Prioritizes persistent IDs (filtering framework auto-generated IDs such as `radix-`, `:r1:`, `ember-`), test attributes (`data-testid`, `data-action`, `data-qa`), accessible attributes (`aria-label`, `role`), and form controls before structural CSS fallbacks. Includes ambiguity detection and live target verification.
- **Allowlisted Typed Action Registry**: Strictly validated actions for `click`, `focus`, `scroll`, `enterText` (with React 16+ input event synthesis), `navigate` (strict `http://` / `https://` protocol validation), `toggle`, `copySelection`, and sequential execution chains (`sequence`).
- **Floating Page Toolbar (Shadow DOM)**: Isolated from host website styling using Shadow DOM. Supports draggable positioning, collapse/expand states, keyboard badges, and an instant disable switch.
- **Deterministic Profile Precedence**: Hierarchy resolves `Page Pattern Specific` > `Domain Specific` > `Universal`. Overrides duplicate shortcuts deterministically and alerts users to collisions.
- **Local-First Privacy**: Uses `chrome.storage.local` exclusively. Zero tracking, zero remote network calls, no mandatory accounts, no analytics, no `eval` or remote executable code.

---

## 📦 Project Architecture

```
assign-key-browser/
├── public/
│   ├── icons/                 # Crisp PNG extension icons (16, 32, 48, 128px)
│   └── manifest.json          # Chrome Extensions Manifest V3
├── src/
│   ├── background/
│   │   └── serviceWorker.ts   # MV3 background service worker with event-driven lifecycle
│   ├── content/
│   │   ├── index.ts           # Content script bootstrap and message dispatcher
│   │   ├── shortcutEngine.ts  # Keyboard listener, typing guard, and action runner
│   │   ├── picker/
│   │   │   └── elementPicker.ts # Visual element picker overlay and inspector
│   │   └── toolbar/
│   │       └── floatingToolbar.ts # Shadow DOM floating toolbar with draggable handle
│   ├── core/
│   │   ├── actions/           # Action executor and registry (click, focus, enterText, etc.)
│   │   ├── diagnostics/       # Diagnostics ring buffer and logger
│   │   ├── importExport/      # JSON backup export and Zod-validated import
│   │   ├── locator/           # Stable selector generator and DOM validator
│   │   ├── permissions/       # Optional host permissions and activeTab manager
│   │   ├── profiles/          # Profile resolver, glob matcher, and conflict detector
│   │   ├── shortcuts/         # Keyboard event normalizer and reserved key detector
│   │   └── storage/           # chrome.storage.local repository and schema migrations
│   ├── popup/
│   │   ├── main.tsx           # Extension popup entry point
│   │   └── PopupApp.tsx       # Compact popup UI
│   ├── options/
│   │   ├── main.tsx           # Full options dashboard entry point
│   │   └── OptionsApp.tsx     # Dashboard for mappings, profiles, import/export, settings
│   ├── components/            # Reusable UI components (ShortcutRecorder, Toggle, Badge)
│   ├── styles/
│   │   └── theme.css          # Design system tokens (glassmorphism, dark/light themes)
│   └── types/                 # Zod schemas and TypeScript interfaces
├── tests/
│   ├── unit/                  # Unit test suites (shortcuts, profiles, locator, actions, storage, import)
│   ├── integration/           # Integration tests for PopupApp and OptionsApp
│   └── setup.ts               # In-memory chrome API mocks for Vitest & Testing Library
├── scripts/
│   ├── build.js               # Dual-stage build script (Vite + standalone IIFE content script)
│   └── generate-icons.js      # Pixel-perfect PNG icon generator
├── dist/                      # Production extension package ready to load into Chrome
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 🚀 Setup, Test, and Build Commands

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Test Suite
Executes all 46 automated unit and integration tests using Vitest and React Testing Library:
```bash
npm test
```

### 3. Type Checking
Verifies TypeScript types across all source files:
```bash
npm run lint
```

### 4. Build Production Extension
Compiles the extension into the `dist/` directory:
```bash
npm run build
```

---

## 🌐 Loading into Google Chrome

1. Open Google Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** in the top right corner.
3. Click the **Load unpacked** button.
4. Select the `dist` folder located in this repository (`c:\Users\shanj\OneDrive\Desktop\Assign Key Browser\dist`).
5. The extension **Universal Website Shortcut & Button Mapper** will appear in your toolbar.
6. Click the extension icon on any webpage to open the quick popup, or click **Settings** to open the full dashboard.

---

## 🔒 Security & Privacy Guarantees

1. **No External Network Requests**: The extension contains no third-party tracking scripts, analytics, or remote CDNs.
2. **Minimal Permissions**:
   - `storage`: Required for local configuration storage (`chrome.storage.local`).
   - `activeTab`: Used to access the current webpage temporarily when the user clicks the popup.
   - `scripting`: Used to inject the visual element picker and content script on user gesture.
   - `optional_host_permissions`: Allows users to grant per-domain access on demand, without granting scary broad permissions at install time.
3. **Zero Arbitrary Execution**: No `eval()`, `new Function()`, or dynamic code execution. All actions follow a strictly typed, allowlisted registry validated by Zod schemas.
4. **Import Sanitization**: Imported configurations have strict size limits (5 MB max), record count bounds (50 profiles, 500 mappings), and HTML/script tag stripping.

---

## 📋 Requirements Traceability Report

| Requirement | Implementation Module | Automated Tests |
|---|---|---|
| Shortcut Normalization & Reserved Keys | `src/core/shortcuts/keyNormalizer.ts` | `tests/unit/shortcuts.test.ts` |
| Typing Field Behavior (`ignore`/`allow`) | `src/core/shortcuts/keyNormalizer.ts` | `tests/unit/shortcuts.test.ts` |
| Repeat Key Prevention (`e.repeat`) | `src/core/shortcuts/keyNormalizer.ts` | `tests/unit/shortcuts.test.ts` |
| Profile Precedence (`page > domain > uni`) | `src/core/profiles/profileResolver.ts` | `tests/unit/profiles.test.ts` |
| URL & Wildcard Pattern Matching | `src/core/profiles/profileResolver.ts` | `tests/unit/profiles.test.ts` |
| Conflict Detection & Hierarchy | `src/core/profiles/profileResolver.ts` | `tests/unit/profiles.test.ts` |
| Stable Locator Generation | `src/core/locator/generator.ts` | `tests/unit/locator.test.ts` |
| Target Validation & Ambiguity Detection | `src/core/locator/validator.ts` | `tests/unit/locator.test.ts` |
| Typed Action Registry & Execution | `src/core/actions/actionExecutor.ts` | `tests/unit/actions.test.ts` |
| High-Impact Confirmation Guard | `src/content/shortcutEngine.ts` | `src/core/actions/actionExecutor.ts` |
| Floating Toolbar (Shadow DOM) | `src/content/toolbar/floatingToolbar.ts` | `dist/content.js` |
| Visual Element Picker Overlay | `src/content/picker/elementPicker.ts` | `dist/content.js` |
| Local Storage & Versioned Migration | `src/core/storage/storageRepo.ts` | `tests/unit/storage.test.ts` |
| Configuration Import / Export | `src/core/importExport/importExportManager.ts` | `tests/unit/importExport.test.ts` |
| Extension Popup Interface | `src/popup/PopupApp.tsx` | `tests/integration/PopupApp.test.tsx` |
| Full Dashboard & Profile Manager | `src/options/OptionsApp.tsx` | `tests/integration/OptionsApp.test.tsx` |
| Diagnostic Logging & Error Buffer | `src/core/diagnostics/logger.ts` | `src/options/OptionsApp.tsx` |
| MV3 Production Build | `scripts/build.js`, `vite.config.ts` | `dist/manifest.json`, `dist/content.js` |
