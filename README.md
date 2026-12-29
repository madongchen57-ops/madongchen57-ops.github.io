# 谱间 · 公开静态版

在线地址：https://madongchen57-ops.github.io/studio

- 原站（https://pujian-score-studio.madongchen57.chatgpt.site/studio）的公开免登录镜像；
  页面 + alphaTab / Bravura / SONiVOX / pdf.js 等均为本地静态资源。
- `/api/*` 由 `api-shim.js` 在浏览器模拟：自动是「访客」，**无需登录**。
  「保存云端副本 / 我的谱库」存在浏览器 localStorage（不跨设备共享）。
- 「音频转谱」需要用户在本机下载并启动「谱间本机音频助手」（http://127.0.0.1:8787）。
  助手启动后会显示六位**配对码**（随机生成，不是登录）；那是为了让本机助手只接受
  本站页面调用。包内 `server.py` 已把本站域名加入 CORS 白名单。
  下载：https://madongchen57-ops.github.io/downloads/pujian-audio-assistant.zip
