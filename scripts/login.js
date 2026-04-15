const { chromium } = require('playwright');
const fs = require('fs');

const COOKIE_PATH = process.env.COOKIE_PATH || '/tmp/x-state.json';
const EXECUTABLE_PATH = process.env.EXECUTABLE_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';

(async () => {
  console.log('Launching visible browser for X login...');
  const browser = await chromium.launch({
    executablePath: EXECUTABLE_PATH,
    headless: false,
    slowMo: 50
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });

  const page = await context.newPage();
  await page.goto('https://x.com/i/flow/login', { waitUntil: 'networkidle' });

  console.log('\n========================================');
  console.log('请在 X 网页上手动完成登录（账号密码 + 2FA）');
  console.log('登录成功后，请关闭浏览器窗口');
  console.log('或按 Ctrl+C 结束脚本');
  console.log('========================================\n');

  // Wait for manual login (allow up to 2 minutes)
  await page.waitForTimeout(120000);

  // Save state
  await context.storageState({ path: COOKIE_PATH });
  console.log(`Cookie saved to ${COOKIE_PATH}`);

  await browser.close();
})();
