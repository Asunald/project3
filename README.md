# Agentic Web Browser

An AI-powered web browsing agent that uses Playwright + LLM to dynamically explore websites.

## Features

- **Dynamic Action Generation**: The LLM decides what to do based on page content
- **Vision-based Navigation**: Uses screenshots to understand the page
- **Autonomous Exploration**: No pre-defined actions, fully agentic behavior

## Setup

1. Install dependencies:
```bash
npm install
```

2. Install Playwright browsers:
```bash
npx playwright install
```

3. Create `.env` file with your GLM API key:
```bash
cp .env.example .env
# Edit .env and add your GLM_API_KEY
```

## Usage

### 自动模式（Claude-like）
智能体自动运行，无需人工干预：
```bash
npm start
```

### 交互模式（GPT-chat-like）
每一步后都可以给 AI 指令或让它自动决定：
```bash
npm run interactive
```

**交互模式使用：**
- 按 Enter：让 AI 自动决定下一步
- 输入指令：例如 "点击 love 标签"、"查找关于爱情的名言"
- 输入 "quit"：退出程序

## How It Works

1. Agent takes a screenshot of the current page
2. LLM analyzes the screenshot and page content
3. LLM decides the next action (click, type, navigate, etc.)
4. Action is executed via Playwright
5. Process repeats until goal is achieved or max steps reached
