/* 谱间 · 公开静态版：在浏览器里模拟原来那几个需要服务端的接口。
 * 登录永远是「访客」，谱库保存在本浏览器的 localStorage 里（不再需要服务器）。
 * 必须在页面其他脚本之前加载。
 */
(function () {
  'use strict';
  if (window.__PUJIAN_STATIC_API__) return;
  window.__PUJIAN_STATIC_API__ = true;

  // 公开版只保留制谱功能：隐藏「音频转谱 MP3」（本机助手入口）。
  try {
    var st = document.createElement('style');
    st.textContent = '.audio-transcription-entry{display:none !important}';
    document.head.appendChild(st);
  } catch (e) {}


  var K = 'pujian.public.scores.v1';   // 我的谱库（这个浏览器）
  var FK = 'pujian.public.files.v1';    // 上传文件（小文件内嵌为 data URL）
  var USER = { id: 'public', nickname: '访客', role: 'user' };
  var CSRF = 'public-static-csrf';

  function read(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function all() { return read(K, {}); }
  function files() { return read(FK, {}); }
  function uid(p) { return p + '_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  function now() { return new Date().toISOString(); }
  function res(obj, status) {
    return new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  }

  function listItem(s) {
    return {
      id: s.id, kind: s.kind || 'editable', title: s.title || '未命名乐谱', version: s.version || 1,
      state: s.state || 'draft', reason: s.reason || undefined, pending: !!s.pending,
      published: s.state === 'published', draftChanged: !!s.draftChanged,
      createdAt: s.createdAt, updatedAt: s.updatedAt, description: s.description || '',
      copyrightSource: s.copyrightSource || '', credits: s.credits || '', thumbnail: s.thumbnail || null
    };
  }
  function fullItem(s) {
    var fs = files();
    return Object.assign({}, listItem(s), {
      project: s.project || null, attachmentIds: s.attachmentIds || [],
      attachments: (s.attachmentIds || []).map(function (id) { return fs[id] || null; }).filter(Boolean),
      sourceFileId: s.sourceFileId || null, media: s.media || null
    });
  }
  function headerOf(init, name) {
    try {
      if (init.headers instanceof Headers) return init.headers.get(name) || '';
      if (init.headers) {
        for (var k in init.headers) if (k.toLowerCase() === name) return init.headers[k];
      }
    } catch (e) {}
    return '';
  }
  async function bodyJson(init) {
    var b = init.body;
    if (b == null) return {};
    if (typeof b === 'string') { try { return JSON.parse(b); } catch (e) { return {}; } }
    if (b instanceof Blob) { try { return JSON.parse(await b.text()); } catch (e) { return {}; } }
    return {};
  }
  function blobToDataURL(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
      r.readAsDataURL(blob);
    });
  }

  async function handle(pathname, search, method, init) {
    var q = new URLSearchParams(search || '');

    if (pathname === '/api/auth/me') return res({ configured: true, codeLength: 8, user: USER, csrf: CSRF, canRefresh: false });
    if (pathname === '/api/auth/refresh' || pathname === '/api/auth/logout') return res({ ok: true });
    if (pathname === '/api/auth/send-code' || pathname === '/api/auth/verify') {
      return res({ error: '这是公开免登录版，直接进入制谱工作台即可。', code: 'PUBLIC_NO_LOGIN' }, 400);
    }

    if (pathname === '/api/my/scores') {
      if (method === 'GET') {
        var db = all();
        var items = Object.keys(db).map(function (k) { return listItem(db[k]); })
          .sort(function (a, b) { return String(b.updatedAt).localeCompare(String(a.updatedAt)); });
        return res({ items: items, total: items.length, page: 1, pageSize: Math.max(items.length, 12) });
      }
      if (method === 'POST') {
        var body = await bodyJson(init);
        var t = now();
        var s = {
          id: uid('s'), kind: body.kind || 'editable', title: body.title || '未命名乐谱',
          description: body.description || '', copyrightSource: body.copyrightSource || '',
          credits: body.credits || '', sourceFileId: body.sourceFileId || null,
          attachmentIds: Array.isArray(body.attachmentIds) ? body.attachmentIds : [],
          project: body.project || null, version: 1, state: 'draft', createdAt: t, updatedAt: t
        };
        var d = all(); d[s.id] = s; write(K, d);
        return res(listItem(s));
      }
      return res({ error: 'Method Not Allowed' }, 405);
    }

    if (pathname.indexOf('/api/my/scores/') === 0) {
      var rest = pathname.slice('/api/my/scores/'.length).split('/').map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } });
      var id = rest[0], action = rest[1];
      var db2 = all(), sc = db2[id];
      if (!sc) return res({ error: '找不到该作品。', code: 'NOT_FOUND' }, 404);
      if (action) {
        if (action === 'submit') { sc.state = 'pending'; sc.updatedAt = now(); write(K, db2); return res(listItem(sc)); }
        if (action === 'withdraw' || action === 'unpublish') { sc.state = 'draft'; sc.updatedAt = now(); write(K, db2); return res(listItem(sc)); }
        if (action === 'delete') { delete db2[id]; write(K, db2); return res({ ok: true }); }
        if (action === 'publish') { sc.state = 'published'; sc.updatedAt = now(); write(K, db2); return res(listItem(sc)); }
        return res({ ok: true });
      }
      if (method === 'GET') return res(fullItem(sc));
      if (method === 'PUT') {
        var b2 = await bodyJson(init);
        ['kind', 'title', 'description', 'copyrightSource', 'credits', 'sourceFileId',
         'attachmentIds', 'project', 'media', 'thumbnail'].forEach(function (k) { if (k in b2) sc[k] = b2[k]; });
        sc.version = (sc.version || 1) + 1; sc.updatedAt = now(); write(K, db2);
        return res(listItem(sc));
      }
      if (method === 'DELETE') { delete db2[id]; write(K, db2); return res({ ok: true }); }
      return res({ error: 'Method Not Allowed' }, 405);
    }

    if (pathname === '/api/uploads' && method === 'POST') {
      var blob = init.body;
      var name = 'upload';
      try { name = decodeURIComponent(headerOf(init, 'x-file-name') || 'upload'); } catch (e) {}
      var kind = q.get('kind') || 'file';
      var fid = uid('f');
      var f = files();
      var url = '';
      try {
        if (blob && blob.size <= 1500000) url = await blobToDataURL(blob);
        else if (blob) url = URL.createObjectURL(blob);
      } catch (e) {}
      var meta = { id: fid, name: name, kind: kind, size: (blob && blob.size) || 0, url: url, createdAt: now() };
      f[fid] = meta; write(FK, f);
      return res(meta);
    }
    if (pathname.indexOf('/api/files/') === 0) {
      var ff = files()[pathname.slice('/api/files/'.length)];
      if (!ff || !ff.url) return res({ error: '找不到该文件。' }, 404);
      try { return await window.__pujianRealFetch(ff.url); } catch (e) { return res({ error: '找不到该文件。' }, 404); }
    }

    if (pathname === '/api/public/scores') return res({ items: [], total: 0, page: 1, pageSize: 12 });
    if (pathname.indexOf('/api/public/scores/') === 0) return res({ error: '公开谱库在静态版中为空。', code: 'NOT_FOUND' }, 404);
    if (pathname.indexOf('/api/admin/') === 0) return res({ error: '静态公开版不提供管理后台。', code: 'FORBIDDEN' }, 403);

    return res({ error: '接口不存在：' + pathname, code: 'NOT_FOUND' }, 404);
  }

  var realFetch = window.fetch.bind(window);
  window.__pujianRealFetch = realFetch;
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    try {
      var u = new URL(url, location.href);
      if (u.origin === location.origin && u.pathname.indexOf('/api/') === 0) {
        return handle(u.pathname, u.search, method, init || {});
      }
    } catch (e) {}
    return realFetch(input, init);
  };

  // 静态托管没有 RSC 端点：站内链接一律走整页跳转（阻止框架的路由拦截）
  try {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      var h = a.getAttribute('href') || '';
      if (a.target || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (h.charAt(0) !== '/' || h.charAt(1) === '/') return;
      e.stopPropagation();
    }, true);

    // 公开版没有登录概念：隐藏右上角的「退出」
    var hideLogout = function () {
      var els = document.querySelectorAll('button');
      for (var i = 0; i < els.length; i++) {
        var b = els[i];
        if (b.children.length === 0 && (b.textContent || '').trim() === '退出') b.style.display = 'none';
      }
    };
    try { new MutationObserver(hideLogout).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hideLogout); else hideLogout();
  } catch (e) {}
})();
