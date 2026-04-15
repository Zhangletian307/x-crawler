const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const COOKIE_PATH = process.env.COOKIE_PATH || '/tmp/x-state.json';
const OUTPUT_DIR = process.env.OUTPUT_DIR || './';
const EXECUTABLE_PATH = process.env.EXECUTABLE_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
const COMMAND_FILE = process.env.COMMAND_FILE || path.join(process.cwd(), 'x_command.json');
const RESULT_FILE = process.env.RESULT_FILE || path.join(process.cwd(), 'x_result.json');

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function writeResult(result) {
  fs.writeFileSync(RESULT_FILE, JSON.stringify(result, null, 2));
}

(async () => {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log('Launching visible browser controller for X...');

  const browser = await chromium.launch({
    executablePath: EXECUTABLE_PATH,
    headless: false,
    slowMo: 50
  });

  const contextOpts = { viewport: { width: 1440, height: 900 } };
  if (fs.existsSync(COOKIE_PATH)) {
    contextOpts.storageState = COOKIE_PATH;
  }
  const context = await browser.newContext(contextOpts);
  const page = await context.newPage();

  await page.goto('https://x.com/home', { waitUntil: 'networkidle' });
  console.log('X home loaded. Waiting for commands via', COMMAND_FILE);

  let lastCommand = '';

  while (true) {
    await sleep(1000);

    if (!fs.existsSync(COMMAND_FILE)) continue;
    const content = fs.readFileSync(COMMAND_FILE, 'utf-8').trim();
    if (!content || content === lastCommand) continue;

    let cmd;
    try {
      cmd = JSON.parse(content);
    } catch (e) {
      console.log('Invalid command JSON:', e.message);
      continue;
    }

    lastCommand = content;
    console.log('Received command:', cmd.action);

    const result = { action: cmd.action, timestamp: new Date().toISOString(), success: true, data: null, error: null };

    try {
      switch (cmd.action) {
        case 'scroll': {
          const distance = cmd.distance || 800;
          await page.evaluate(d => window.scrollBy(0, d), distance);
          await sleep(1500);
          result.data = { scrolled: distance };
          break;
        }

        case 'screenshot': {
          const filename = cmd.filename || `x_controller_${Date.now()}.png`;
          const filepath = path.join(OUTPUT_DIR, filename);
          await page.screenshot({ path: filepath, fullPage: cmd.fullPage || false });
          result.data = { filename, filepath };
          break;
        }

        case 'extract_posts': {
          const tweets = await page.evaluate(() => {
            const results = [];
            const seen = new Set();
            const articles = document.querySelectorAll('article[data-testid="tweet"]');
            articles.forEach(article => {
              const textEl = article.querySelector('div[data-testid="tweetText"]');
              const text = textEl ? textEl.innerText.trim() : '';
              const timeEl = article.querySelector('time');
              const time = timeEl ? timeEl.getAttribute('datetime') || timeEl.innerText.trim() : '';
              const linkEl = article.querySelector('a[href*="/status/"]');
              const href = linkEl ? linkEl.href : '';
              let author = '';
              let handle = '';
              const userNames = article.querySelector('div[data-testid="User-Names"]');
              if (userNames) {
                const spans = userNames.querySelectorAll('span');
                if (spans.length > 0) author = spans[0].innerText.trim();
                for (const span of spans) {
                  const t = span.innerText.trim();
                  if (t.startsWith('@')) { handle = t; break; }
                }
              }
              const replyBtn = article.querySelector('button[data-testid="reply"]');
              const retweetBtn = article.querySelector('button[data-testid="retweet"]');
              const likeBtn = article.querySelector('button[data-testid="like"]');
              const replies = replyBtn ? replyBtn.getAttribute('aria-label') || '' : '';
              const retweets = retweetBtn ? retweetBtn.getAttribute('aria-label') || '' : '';
              const likes = likeBtn ? likeBtn.getAttribute('aria-label') || '' : '';
              const id = href || text.slice(0, 50);
              if (!id || seen.has(id)) return;
              seen.add(id);
              results.push({ href, text, author, handle, time, replies, retweets, likes });
            });
            return results;
          });
          result.data = { count: tweets.length, tweets };
          break;
        }

        case 'click_by_text': {
          if (!cmd.text) {
            result.success = false;
            result.error = 'Missing "text" parameter';
            break;
          }
          const locator = page.locator('text=' + cmd.text).first();
          const count = await locator.count();
          if (count > 0) {
            await locator.click();
            await sleep(3000);
            result.data = { clicked: true, text: cmd.text };
          } else {
            result.success = false;
            result.error = `Text "${cmd.text}" not found`;
          }
          break;
        }

        case 'back': {
          await page.goBack();
          await sleep(2000);
          result.data = { back: true };
          break;
        }

        case 'extract_detail': {
          const detail = await page.evaluate(() => {
            const textEl = document.querySelector('div[data-testid="tweetText"]');
            const timeEl = document.querySelector('time');
            const userNames = document.querySelector('div[data-testid="User-Names"]');
            let author = '';
            let handle = '';
            if (userNames) {
              const spans = userNames.querySelectorAll('span');
              if (spans.length > 0) author = spans[0].innerText.trim();
              for (const span of spans) {
                const t = span.innerText.trim();
                if (t.startsWith('@')) { handle = t; break; }
              }
            }
            return {
              text: textEl ? textEl.innerText.trim() : '',
              author,
              handle,
              time: timeEl ? timeEl.getAttribute('datetime') || timeEl.innerText.trim() : ''
            };
          });
          result.data = detail;
          break;
        }

        case 'goto': {
          if (!cmd.url) {
            result.success = false;
            result.error = 'Missing "url" parameter';
            break;
          }
          await page.goto(cmd.url, { waitUntil: 'networkidle' });
          await sleep(3000);
          result.data = { url: cmd.url };
          break;
        }

        case 'evaluate': {
          if (!cmd.script) {
            result.success = false;
            result.error = 'Missing "script" parameter';
            break;
          }
          const evalResult = await page.evaluate(new Function(cmd.script));
          result.data = { result: evalResult };
          break;
        }

        case 'exit': {
          writeResult(result);
          console.log('Exiting controller...');
          await browser.close();
          process.exit(0);
        }

        default:
          result.success = false;
          result.error = `Unknown action: ${cmd.action}`;
      }
    } catch (err) {
      result.success = false;
      result.error = err.message;
    }

    writeResult(result);
    console.log('Result:', result.success ? 'success' : 'failed', result.data ? JSON.stringify(result.data).slice(0, 100) : '');
  }
})();
