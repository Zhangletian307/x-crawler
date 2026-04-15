# X 调研助手 .skill

基于 Playwright + Edge/Chromium 的 X (Twitter) 自动化采集工具包。支持手动登录、时间线刷取、关键词搜索采集、步进式远程控制四种核心能力。

> ⚠️ **声明**：本工具仅供学习研究使用，请遵守 X 平台规则及相关法律法规，勿用于商业爬虫或数据贩卖。

---

## 特性

- 🔐 **手动登录**：自动保存/复用 Cookie，避免频繁登录
- 📰 **时间线采集**：自动刷主页时间线，按关键词+互动量阈值智能筛选推文
- 🔍 **搜索采集**：指定关键词搜索，自动过滤高互动/高相关推文并采集详情
- 🎮 **步进式控制器**：可见浏览器人机协同，通过 JSON 文件远程控制每一步操作
- 🛡️ **稳定反爬**：Cookie 复用 + 随机延迟 + 可见浏览器 fallback

---

## 前置条件

1. [Node.js](https://nodejs.org/) >= 16
2. [Playwright](https://playwright.dev/)
   ```bash
   npm install
   npx playwright install
   ```
3. 系统已安装 **Microsoft Edge**（macOS 默认路径已内置）或 Chromium

---

## 安装

```bash
git clone https://github.com/zhangwenhao/x-crawler.git
cd x-crawler
npm install
```

---

## 使用指南

### 1. 手动登录 (`scripts/login.js`)

启动可见浏览器打开 X，等待你输入账号密码+2FA 登录，自动保存 Cookie 到 `/tmp/x-state.json`。

```bash
node scripts/login.js
```

> 登录成功后关闭浏览器窗口即可，Cookie 已自动保存。

---

### 2. 时间线自动采集 (`scripts/feed_crawl.js`)

自动刷 X 主页时间线，内置关键词库（AI、影视、导演、剪辑、AIGC 等），只采集相关高互动推文。

```bash
OUTPUT_DIR=./x_data node scripts/feed_crawl.js
```

---

### 3. 关键词搜索采集 (`scripts/search_crawl.js`)

自动搜索指定关键词，自动筛选高相关/高互动推文，逐一点击详情页采集。

```bash
KEYWORD=OpenAI OUTPUT_DIR=./x_data node scripts/search_crawl.js
```

---

### 4. 步进式控制器 (`scripts/controller.js`)

启动可见浏览器并保持打开，通过读写 `x_command.json` 实现远程步进控制。

```bash
# 启动控制器
node scripts/controller.js
```

在另一个终端发送指令：

```bash
# 滚动页面
echo '{"action":"scroll","distance":900}' > x_command.json

# 截图
echo '{"action":"screenshot","filename":"step1.png"}' > x_command.json

# 提取推文列表
echo '{"action":"extract_posts"}' > x_command.json

# 点击包含指定文本的推文
echo '{"action":"click_by_text","text":"推文中的关键词"}' > x_command.json

# 返回上一页
echo '{"action":"back"}' > x_command.json

# 提取详情页内容
echo '{"action":"extract_detail"}' > x_command.json

# 退出
echo '{"action":"exit"}' > x_command.json
```

每次执行后，结果会写入 `x_result.json`。

---

## 反爬策略

| 策略 | 说明 |
|------|------|
| **Cookie 复用** | 手动登录一次后复用 Cookie，减少登录频次，降低风控概率 |
| **随机延迟** | 每次滚动和点击后增加 3-8 秒随机等待，模拟真实阅读节奏 |
| **可见浏览器更稳** | X 对 headless 检测较严，首次运行或 cookie 过期时建议用 visible 模式 |
| **直接跳转详情页** | 对 X 而言直接 `goto` 单条推文链接通常比模拟点击更稳 |

---

## 输出文件

每个采集脚本会生成：

- `x_*.png` — 页面截图
- `x_*.json` — 结构化推文数据（内容、作者、handle、时间、互动数等）

默认输出到 `./`，可通过 `OUTPUT_DIR` 环境变量修改。

---

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `COOKIE_PATH` | `/tmp/x-state.json` | Cookie 存储路径 |
| `OUTPUT_DIR` | `./` | 输出目录 |
| `KEYWORD` | `AI` | 搜索关键词（仅 `search_crawl.js`） |
| `EXECUTABLE_PATH` | Edge macOS 默认路径 | 浏览器可执行文件路径 |

---

## 项目结构

```
x-crawler/
├── scripts/
│   ├── login.js        # 手动登录
│   ├── feed_crawl.js   # 时间线采集
│   ├── search_crawl.js # 搜索采集
│   └── controller.js   # 步进式控制器
├── package.json
├── README.md
├── SKILL.md            # WorkBuddy Skill 文档
└── LICENSE
```

---

## 常见工作流

### 工作流 A：全自动采集时间线
1. `node scripts/login.js`（首次使用或 cookie 过期）
2. `OUTPUT_DIR=./data node scripts/feed_crawl.js`

### 工作流 B：全自动搜索采集
1. 确保 Cookie 已保存
2. `KEYWORD=OpenAI OUTPUT_DIR=./data node scripts/search_crawl.js`

### 工作流 C：人机协同步进控制
1. `node scripts/controller.js`
2. 通过 `x_command.json` 逐步发送指令，实时观察浏览器窗口

---

## License

MIT © zhangwenhao
