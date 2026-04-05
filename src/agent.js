import { chromium } from 'playwright';
import dotenv from 'dotenv';
import fs from 'fs';

dotenv.config();

const GLM_API_KEY = process.env.GLM_API_KEY;
const GLM_API_URL = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';

class WebBrowsingAgent {
  constructor(url, goal) {
    this.url = url;
    this.goal = goal;
    this.browser = null;
    this.page = null;
    this.maxSteps = 20;
    this.history = [];
    this.clickedLinks = new Set();
  }

  async initialize() {
    this.browser = await chromium.launch({ headless: false });
    this.page = await this.browser.newPage();
    await this.page.goto(this.url);
    await this.page.waitForLoadState('networkidle');
    
    if (!fs.existsSync('screenshots')) {
      fs.mkdirSync('screenshots');
    }
  }

  async getPageState() {
    const screenshot = await this.page.screenshot({ fullPage: false });
    const url = this.page.url();
    const title = await this.page.title();
    
    const pageInfo = await this.page.evaluate(() => {
      const getText = () => document.body.innerText.slice(0, 3000);
      const getLinks = () => Array.from(document.querySelectorAll('a'))
        .map((a, i) => ({ 
          originalIndex: i, 
          text: a.innerText.trim(), 
          href: a.href 
        }))
        .filter(l => l.text);
      const getButtons = () => Array.from(document.querySelectorAll('button, input[type="submit"]'))
        .map((b, i) => ({ index: i, text: b.innerText || b.value }));
      
      return { text: getText(), links: getLinks(), buttons: getButtons() };
    });

    const blockKeywords = ['login', 'signup', 'sign in', 'sign up', 'register', 'goodreads', 'terms', 'privacy', 'zyte'];
    const filteredLinks = pageInfo.links.filter(link => {
      const lowerText = link.text.toLowerCase();
      const lowerHref = link.href.toLowerCase();
      
      const shouldBlock = blockKeywords.some(keyword => 
        lowerText.includes(keyword) || lowerHref.includes(keyword)
      );
      
      const isExternal = link.href.startsWith('http') && !link.href.includes('quotes.toscrape.com');
      const isAlreadyClicked = this.clickedLinks.has(link.text);
      
      // 在首页时阻止"Quotes to Scrape"链接
      const isHomePage = url.endsWith('quotes.toscrape.com/');
      const isHomeLink = link.text === 'Quotes to Scrape';
      const shouldBlockHome = isHomePage && isHomeLink;
      
      return !shouldBlock && !isExternal && !isAlreadyClicked && !shouldBlockHome;
    }).map((link, newIndex) => ({
      index: link.originalIndex,
      displayIndex: newIndex,
      text: link.text,
      href: link.href
    }));

    return { screenshot, url, title, text: pageInfo.text, links: filteredLinks, buttons: pageInfo.buttons };
  }

  async decideNextAction(pageState) {
    const recentActions = this.history.slice(-3).map(h => `${h.action}(${h.target})`).join(' -> ');
    const visitedUrls = [...new Set(this.history.map(h => h.url))];
    const clickedLinksArray = Array.from(this.clickedLinks);
    
    const systemPrompt = `你是一个自主网页浏览智能体。你的目标：${this.goal}

重要规则：
1. 优先点击 "Next" 或 "→" 按钮浏览下一页
2. 点击作者名字和标签(tags)探索内容
3. 如果没有新链接，使用 go_back 返回继续探索
4. 不要重复点击已点击的链接
5. 探索至少 15 个页面后才能 done

操作：
- click_link: 点击链接（target=displayIndex）
- scroll: 滚动
- go_back: 返回（target=0）
- done: 完成

返回 JSON：{"action": "操作", "target": 数字, "reasoning": "原因"}

已访问: ${visitedUrls.length} 个页面
最近操作：${recentActions}`;

    const userPrompt = `当前：${pageState.title} (${pageState.url})

可点击链接：
${pageState.links.slice(0, 20).map(l => `[${l.displayIndex}] ${l.text}`).join('\n')}

${pageState.links.length === 0 ? '⚠️ 无新链接！使用 go_back 返回' : '选择链接（优先：Next > 作者 > 标签）'}`;


    const messages = [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: userPrompt },
          {
            type: 'image_url',
            image_url: { url: `data:image/png;base64,${pageState.screenshot.toString('base64')}` }
          }
        ]
      }
    ];

    try {
      const response = await fetch(GLM_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${GLM_API_KEY}`
        },
        body: JSON.stringify({
          model: 'glm-4v-flash',
          messages: messages,
          max_tokens: 500,
          temperature: 0.7
        })
      });

      const data = await response.json();
      
      if (!response.ok || !data.choices) {
        console.error('❌ API 错误:', JSON.stringify(data, null, 2));
        return { action: 'go_back', target: 0, reasoning: 'API 错误，返回' };
      }

      const content = data.choices[0].message.content;
      console.log('🤖 AI 响应:', content);
      
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      return jsonMatch ? JSON.parse(jsonMatch[0]) : { action: 'go_back', target: 0, reasoning: '解析失败' };
    } catch (error) {
      console.error('❌ 决策错误:', error.message);
      return { action: 'go_back', target: 0, reasoning: '发生错误' };
    }
  }

  async executeAction(decision, pageState) {
    console.log(`\n🤖 操作: ${decision.action}`);
    console.log(`💭 原因: ${decision.reasoning}`);

    try {
      switch (decision.action) {
        case 'click_link':
          const displayIndex = parseInt(decision.target);
          const linkInfo = pageState.links.find(l => l.displayIndex === displayIndex);
          
          if (!linkInfo) {
            console.log(`⚠️ 链接 [${displayIndex}] 不存在`);
            break;
          }
          
          const links = await this.page.$$('a');
          console.log(`🔗 点击 [${displayIndex}] "${linkInfo.text}"`);
          
          if (links[linkInfo.index]) {
            this.clickedLinks.add(linkInfo.text);
            await links[linkInfo.index].click();
            await this.page.waitForLoadState('networkidle');
            console.log('✅ 成功');
          }
          break;

        case 'go_back':
          console.log('⬅️ 返回上一页');
          await this.page.goBack();
          await this.page.waitForLoadState('networkidle');
          break;

        case 'scroll':
          console.log('📜 滚动');
          await this.page.evaluate(() => window.scrollBy(0, window.innerHeight));
          await this.page.waitForTimeout(1000);
          break;

        case 'done':
          return true;
      }
    } catch (error) {
      console.error(`❌ 错误: ${error.message}`);
    }

    return false;
  }

  async run() {
    await this.initialize();
    console.log(`🚀 启动智能体，目标: ${this.goal}`);
    console.log(`🌐 初始 URL: ${this.url}\n`);

    for (let step = 0; step < this.maxSteps; step++) {
      console.log(`\n--- 步骤 ${step + 1}/${this.maxSteps} ---`);
      
      const pageState = await this.getPageState();
      await this.page.screenshot({ path: `screenshots/step_${step}.png` });
      
      console.log(`📍 当前 URL: ${pageState.url}`);
      console.log(`📊 已访问 ${new Set(this.history.map(h => h.url)).size} 个不同页面`);
      
      const decision = await this.decideNextAction(pageState);
      this.history.push({ step, ...decision, url: pageState.url });
      
      const isDone = await this.executeAction(decision, pageState);
      
      if (isDone) {
        console.log('\n✅ 智能体完成任务!');
        break;
      }

      await this.page.waitForTimeout(2000);
    }

    console.log('\n📊 总结:');
    console.log(`访问了 ${new Set(this.history.map(h => h.url)).size} 个不同页面`);
    console.log(`点击了 ${this.clickedLinks.size} 个不同链接`);
    this.history.forEach(h => {
      console.log(`  ${h.step + 1}. ${h.action} - ${h.reasoning}`);
    });

    await this.browser.close();
  }
}

const agent = new WebBrowsingAgent(
  'https://quotes.toscrape.com/',
  '探索网站，查找有趣的名言，浏览不同的页面和标签'
);

agent.run().catch(console.error);
