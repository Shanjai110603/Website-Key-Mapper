import { build } from 'vite';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../dist');

async function runBuild() {
  console.log('1. Building popup.html and options.html (with base: "./")...');
  await build({
    configFile: path.resolve(__dirname, '../vite.config.ts')
  });

  console.log('2. Building standalone background service worker (self-contained)...');
  await build({
    configFile: false,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '../src')
      }
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: path.resolve(__dirname, '../src/background/serviceWorker.ts'),
        name: 'AssignKeyBackground',
        formats: ['iife'],
        fileName: () => 'background.js'
      }
    }
  });

  console.log('3. Building standalone content script (IIFE format)...');
  await build({
    configFile: false,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '../src')
      }
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: path.resolve(__dirname, '../src/content/index.ts'),
        name: 'AssignKeyContentScript',
        formats: ['iife'],
        fileName: () => 'content.js'
      }
    }
  });

  // Post-process HTML files to remove any crossorigin attributes and ensure clean relative script tags
  console.log('4. Post-processing HTML files for Chrome extension compatibility...');
  const htmlFiles = ['popup.html', 'options.html'];
  for (const file of htmlFiles) {
    const filePath = path.resolve(distDir, file);
    if (fs.existsSync(filePath)) {
      let content = fs.readFileSync(filePath, 'utf-8');
      // Remove crossorigin attribute if present
      content = content.replace(/\scrossorigin(="[^"]*")?/g, '');
      fs.writeFileSync(filePath, content, 'utf-8');
      console.log(`Cleaned ${file}`);
    }
  }

  console.log('Production build completed successfully!');
}

runBuild().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
