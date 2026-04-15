const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const COOKIE_PATH = process.env.COOKIE_PATH || '/tmp/x-state.json';
const OUTPUT_DIR = process.env.OUTPUT_DIR || './';
const EXECUTABLE_PATH = process.env.EXECUTABLE_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function parseCount(label) {
  if (!label) return 0;
  const match = label.match(/([\d,.]+)\s*[KkMm万]?/);
  if (!match) return 0;
  let num = parseFloat(match[1].replace(/,/g, ''));
  if (/[Kk]/.test(label)) num *= 1000;
  if (/[Mm]/.test(label)) num *= 1000000;
  if (/万/.test(label)) num *= 10000;
  return isNaN(num) ? 0 : num;
}

(async () => {
  if (!fs.existsSync(COOKIE_PATH)) {
    console.error(`Cookie not found at ${COOKIE_PATH}. Run login.js first.`);
    process.exit(1);
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const browser = await chromium.launch({
    executablePath: EXECUTABLE_PATH,
    headless: true,
    slowMo: 50
  });

  const context = await browser.newContext({
    storageState: COOKIE_PATH,
    viewport: { width: 1440, height: 900 }
  });
  const page = await context.newPage();

  console.log('Opening X home timeline...');
  await page.goto('https://x.com/home', { waitUntil: 'networkidle' });
  await sleep(6000);

  // Wait for tweets to appear
  try {
    await page.waitForSelector('article[data-testid="tweet"]', { timeout: 15000 });
  } catch (e) {
    console.log('No tweets loaded, possibly blocked or cookie expired. Screenshot saved for debug.');
    await page.screenshot({ path: path.join(OUTPUT_DIR, `x_feed_debug_${Date.now()}.png`), fullPage: false });
    await browser.close();
    process.exit(1);
  }

  // Scroll to load content
  console.log('Scrolling timeline...');
  for (let i = 0; i < 5; i++) {
    await page.evaluate(() => window.scrollBy(0, 800 + Math.random() * 400));
    await sleep(3000 + Math.random() * 2000);
  }
  await sleep(3000);

  // Extract tweets
  const rawTweets = await page.evaluate(() => {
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

  console.log(`Found ${rawTweets.length} tweets`);

  // Filter relevant
  const keywords = ['AI', 'AIGC', '导演', '影视', '电影', '美学', '智能体', 'Agent', '剪辑', '达芬奇', '摄影', '设计', 'Vibe', '短片', '预告片', '视频', '渲染', '调色', '后期', '剧本', '创意', '视觉', '制片', 'filmmaking', 'cinematography'];
  const relevantTweets = rawTweets.filter(t => {
    const fullText = `${t.text} ${t.author}`.toLowerCase();
    return keywords.some(kw => fullText.includes(kw.toLowerCase()));
  });

  console.log(`Filtered ${relevantTweets.length} relevant tweets`);

  const ts = Date.now();
  fs.writeFileSync(
    path.join(OUTPUT_DIR, `x_feed_${ts}.json`),
    JSON.stringify({ timestamp: new Date().toISOString(), all: rawTweets, relevant: relevantTweets }, null, 2)
  );

  // Visit top relevant tweets
  const toVisit = relevantTweets.slice(0, 6);
  for (let idx = 0; idx < toVisit.length; idx++) {
    const tweet = toVisit[idx];
    const likeNum = parseCount(tweet.likes);
    if (likeNum < 50) {
      console.log(`Skipping low-engagement tweet: ${tweet.text.slice(0, 40)} (${tweet.likes})`);
      continue;
    }

    console.log(`\n[${idx + 1}/${toVisit.length}] Opening: ${tweet.text.slice(0, 40)}...`);
    try {
      if (tweet.href) {
        await page.goto(tweet.href, { waitUntil: 'networkidle' });
      } else {
        console.log('  -> No href available, skipping');
        continue;
      }
      await sleep(5000);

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

      const safeTitle = (detail.text || tweet.text).replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_').slice(0, 25);
      await page.screenshot({ path: path.join(OUTPUT_DIR, `x_feed_detail_${ts}_${idx + 1}_${safeTitle}.png`), fullPage: false });
      fs.writeFileSync(
        path.join(OUTPUT_DIR, `x_feed_detail_${ts}_${idx + 1}_${safeTitle}.json`),
        JSON.stringify({ source: tweet, detail }, null, 2)
      );
      console.log(`  ✅ Saved: ${detail.text.slice(0, 50)}`);

      await page.goBack();
      await sleep(3000);
    } catch (err) {
      console.log(`  ❌ Error: ${err.message}`);
      try { await page.goBack(); await sleep(2000); } catch (e) {}
    }
  }

  console.log('\nFeed crawl complete!');
  await browser.close();
})();
