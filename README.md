# 记一下 — AI 对话记账小程序

> 用自然语言记账，如"午饭35元"，AI 自动解析分类。

---

## 目录结构

```
miniprogram/
├── app.js              全局入口（globalData、本地存储、云同步）
├── app.json            页面注册 + 自定义 tabBar 配置
├── app.wxss            全局基础样式
├── sitemap.json
├── project.config.json 微信开发者工具配置
│
├── utils/
│   ├── cats.js         消费分类配置（9 类 + 关键词）
│   ├── parse.js        自然语言解析（金额 + 分类 + 查询）
│   └── api.js          服务端 HTTP 封装（wx.request）
│
├── custom-tab-bar/     自定义底部导航（无需 PNG 图标）
│   ├── index.js
│   ├── index.json
│   ├── index.wxml
│   └── index.wxss
│
└── pages/
    ├── home/           首页（账单列表 + FAB 记账 + 预算卡）
    │   ├── home.js
    │   ├── home.json
    │   ├── home.wxml
    │   └── home.wxss
    └── stats/          统计页（甜甜圈图 + 分类明细）
        ├── stats.js
        ├── stats.json
        ├── stats.wxml
        └── stats.wxss

server/
├── app.js              Express 入口
├── db.js               SQLite 初始化（WAL 模式）
├── package.json
├── .env.example        环境变量模板
├── middleware/
│   └── auth.js         JWT 鉴权中间件
└── routes/
    ├── auth.js         POST /api/auth/login
    ├── records.js      GET/POST/DELETE /api/records
    ├── budget.js       GET/PUT /api/budget
    └── stats.js        GET /api/stats
```

---

## 快速启动

### 1. 前端小程序

1. 安装 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. 导入 `miniprogram/` 目录
3. 在 `project.config.json` 中填写真实 `appid`（微信公众平台获取）
4. 若暂不使用后端，保持 `utils/api.js` 中 `API_BASE = ''` 即可纯本地运行

### 2. 后端服务器（可选，阿里云 ECS）

```bash
cd server
cp .env.example .env
# 编辑 .env，填写 JWT_SECRET、WX_APPID、WX_APPSECRET
npm install
node app.js
```

**环境变量说明（`.env`）：**

| 变量           | 说明                        |
|----------------|-----------------------------|
| PORT           | 端口，默认 3000              |
| JWT_SECRET     | JWT 签名密钥，随机长字符串   |
| WX_APPID       | 微信小程序 AppID             |
| WX_APPSECRET   | 微信小程序 AppSecret         |
| DB_PATH        | SQLite 文件路径，默认 ./jz.db |

### 3. 联调

1. 在 `utils/api.js` 第 7 行填写服务器地址：
   ```js
   var API_BASE = 'https://your-server.com';
   ```
2. 在微信公众平台 → 开发 → 开发设置 → 服务器域名，添加该域名到 `request 合法域名`

---

## 功能说明

| 功能 | 说明 |
|------|------|
| AI 记账 | 输入"午饭35元"自动解析金额和分类 |
| 快捷分类 | 点击分类 chip 输入金额快速记账 |
| 月预算 | 设置预算后显示进度条和提示语 |
| 编辑/删除 | 点击账单条目可修改名称、金额、分类 |
| 重复检测 | 同天同分类近似金额时弹出确认 |
| 统计图表 | 甜甜圈图按分类展示支出占比 |
| 云同步 | 配置后端后自动同步到服务器 |

---

## 技术栈

- **前端**：微信小程序原生框架（WXML / WXSS / JS），无第三方 UI 库
- **后端**：Node.js + Express + better-sqlite3 + jsonwebtoken
- **存储**：本地 wx.storage + 服务端 SQLite（WAL 模式）
- **图表**：Canvas type="2d" 手绘甜甜圈图
