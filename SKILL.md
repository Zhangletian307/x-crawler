# X 调研助手 .skill

一个基于 Playwright + Edge/Chromium 的 X (Twitter) 自动化采集工具包，支持扫码/手动登录、时间线刷取、关键词搜索采集、步进式远程控制四种核心能力。

## 前置条件

1. 安装 Node.js 和 Playwright
2. 系统已安装 Microsoft Edge（macOS 默认路径 `/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`）
3. 如使用 Chromium，修改脚本中的 `executablePath`

## 核心能力

### 1. 手动登录（`scripts/login.js`）
启动可见浏览器打开 X，等待你手动输入账号密码+2FA 登录，自动保存 cookie 到 `/tmp/x-state.json`。

```bash
node scripts/login.js
```

### 2. 时间线自动采集（`scripts/feed_crawl.js`）
自动刷 X 主页时间线，按关键词+互动量阈值筛选推文，点击进入详情页截图并提取正文。

```bash
OUTPUT_DIR=./x_data node scripts/feed_crawl.js
```

### 3. 关键词搜索采集（`scripts/search_crawl.js`）
搜索指定关键词，自动筛选高相关/高互动推文，逐一点击详情页采集。

```bash
KEYWORD=AI OUTPUT_DIR=./x_data node scripts/search_crawl.js
```

### 4. 步进式控制器（`scripts/controller.js`）
启动可见浏览器并保持打开，通过读写 `x_command.json` 实现远程步进控制（滚动、截图、点击、返回等）。

```bash
node scripts/controller.js
```

发送命令示例：
```bash
echo '{"action":"scroll","distance":900}' > x_command.json
echo '{"action":"screenshot","filename":"step1.png"}' > x_command.json
echo '{"action":"extract_posts"}' > x_command.json
echo '{"action":"click_by_text","text":"推文中的关键词"}' > x_command.json
echo '{"action":"back"}' > x_command.json
```

## 反爬策略

- **Cookie 复用**：手动登录一次后复用 Cookie，减少登录频次
- **随机延迟**：每次滚动和点击后增加 3-8 秒随机等待
- **可见浏览器更稳**：X 对 headless 检测较严，首次运行或 cookie 过期时建议用 visible 模式
- **避免高频操作**：单次滚动距离控制在 600-1200px，模拟真实阅读节奏
- **直接跳转详情页**：对 X 而言直接 `goto` 单条推文链接通常比模拟点击更稳

## 输出文件

每个采集脚本会生成：
- `x_*.png` — 页面截图
- `x_*.json` — 结构化推文数据（内容、作者、时间、互动数、标签等）

## 自定义配置

环境变量：
- `COOKIE_PATH` — cookie 文件路径，默认 `/tmp/x-state.json`
- `OUTPUT_DIR` — 输出目录，默认 `./`
- `KEYWORD` — 搜索关键词（仅 search_crawl.js）
- `EXECUTABLE_PATH` — 浏览器可执行文件路径

## 常见工作流

### 工作流 A：全自动采集时间线
1. `node scripts/login.js`（首次使用或 cookie 过期）
2. `OUTPUT_DIR=./data node scripts/feed_crawl.js`

### 工作流 B：全自动搜索采集
1. 确保 cookie 已保存
2. `KEYWORD=OpenAI OUTPUT_DIR=./data node scripts/search_crawl.js`

### 工作流 C：人机协同步进控制
1. `node scripts/controller.js`
2. 通过 `x_command.json` 逐步发送指令，实时观察浏览器窗口
