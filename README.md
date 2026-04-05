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

```bash
npm start
```

The agent will autonomously browse https://quotes.toscrape.com/ and decide what actions to take.

## How It Works

1. Agent takes a screenshot of the current page
2. LLM analyzes the screenshot and page content
3. LLM decides the next action (click, type, navigate, etc.)
4. Action is executed via Playwright
5. Process repeats until goal is achieved or max steps reached
