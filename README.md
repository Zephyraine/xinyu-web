# 心屿

一个面向移动端的水彩情绪记录网页。用户可以在六座生活主题岛屿中保存文字、图片、语音、情绪和标签，并在时间线中检索记录。

## 本地运行

```bash
npm ci
npm run dev
```

## GitHub Pages

仓库已包含 `.github/workflows/deploy-pages.yml`。推送到 `main` 后会自动构建并发布 GitHub Pages。

首次发布时，需要在仓库 **Settings → Pages** 中确认 Source 为 **GitHub Actions**。

## 当前范围

- 前端原型，记录保存在浏览器本地。
- “心屿回应”为智能体接入位置的交互演示，尚未连接真实智能体服务。
