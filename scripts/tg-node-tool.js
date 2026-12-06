/* Loon Telegram 节点测试与记录 V1.0 — 第一阶段
 * Generic script; long-press on a concrete node.
 * Modes: quick / standard / history / trial
 * All HTTP requests explicitly use selected node; no silent policy change.
 */
(function () {
  'use strict';
  var STORE_KEY = 'tg-node-test-history-v1';
  var MAX_RECORDS = 40;
  var params = (typeof $environment !== 'undefined' && $environment && $environment.params) || {};
  var mode = typeof $argument === 'string' ? $argument.trim() : 'quick';
  var finished = false;
  function str(v) { return typeof v === 'string' ? v.trim() : ''; }
  function fromInfo(info) {
    if (!info) return '';
    if (typeof info === 'string') {
      var s = info.trim();
      if (s.charAt(0) === '{') { try { return fromInfo(JSON.parse(s)); } catch (_) {} }
      return s;
    }
    if (typeof info === 'object') return str(info.name) || str(info.node) || str(info.tag) || str(info.nodeName);
    return '';
  }
  var node = str(params.node) || fromInfo(params.nodeInfo);
  function finish(title, msg) {
    if (finished) return;
    finished = true;
    console.log(title + '\n' + msg);
    if (typeof $notification !== 'undefined' && $notification && $notification.post) {
      try { $notification.post(title, '', msg); } catch (_) {}
    }
    $done({title:title,content:msg});
  }
  function storeRead() {
    try {
      var raw = $persistentStore.read(STORE_KEY);
      var a = raw ? JSON.parse(raw) : [];
      return Array.isArray(a) ? a : [];
    } catch (_) { return []; }
  }
  function storeWrite(list) {
    try { return $persistentStore.write(JSON.stringify(list.slice(0, MAX_RECORDS)), STORE_KEY) === true; }
    catch (_) { return false; }
  }
  function save(record) {
    var all = storeRead();
    all.unshift(record);
    return storeWrite(all);
  }
  function fmt(n) { return Number(n).toFixed(2); }
  function http(url, timeout, binary, cb) {
    try {
      $httpClient.get({
        url:url, timeout:timeout, node:node,
        'binary-mode':!!binary, 'auto-redirect':false, 'auto-cookie':false,
        insecure:false,
        headers:{'Cache-Control':'no-store', 'Pragma':'no-cache', 'Accept-Encoding':'identity', 'User-Agent':'Loon-TG-Node-Test/1.0'}
      }, cb);
    } catch(e) { cb(String(e), null, null); }
  }
  function status(r) { return r ? Number(r.status) : 0; }
  function bytes(body) { return body && typeof body.byteLength === 'number' ? body.byteLength : body && typeof body.length === 'number' ? body.length : 0; }
  function tgCheck(done) {
    // Public HTTPS endpoints; HTTP success is NOT an MTProto or real Telegram-file-speed test.
    var urls = ['https://telegram.org/?loon_test=' + Date.now(), 'https://web.telegram.org/?loon_test=' + Date.now()];
    var outcomes = [];
    var index = 0;
    function next() {
      if (index >= urls.length) { done(outcomes); return; }
      var url = urls[index++];
      var begin = Date.now();
      http(url, 10000, false, function(error, response) {
        var code = status(response);
        var ok = !error && code >= 200 && code < 500; // 3xx/4xx means HTTPS endpoint reachable, not service login success.
        outcomes.push({host:url.split('/')[2],ok:ok,code:code,ms:Date.now()-begin,error:error ? String(error).slice(0,110) : ''});
        next();
      });
    }
    next();
  }
  function runTest() {
    var plan = mode === 'standard' ? 20 : 5;
    tgCheck(function(tg) {
      var expected = plan * 1000000;
      var url = 'https://speed.cloudflare.com/__down?bytes=' + expected + '&loon_tg=' + Date.now();
      var started = Date.now();
      http(url, 60000, true, function(err, resp, body) {
        var seconds = Math.max(0.001, (Date.now() - started) / 1000);
        var actual = bytes(body), code = status(resp);
        var downloadOk = !err && code === 200 && actual >= expected * 0.9 && actual <= expected * 1.1;
        var speed = downloadOk ? actual / 1000000 / seconds : null; // MB/s, NOT Mb/s
        var record = {node:node,ts:new Date().toISOString(),mode:mode,tg:tg,mb:actual/1000000,seconds:seconds,speedMBs:speed};
        var saved = save(record);
        var tgLines = tg.map(function(t) { return '· '+t.host+': '+(t.ok?'HTTPS可达':'失败')+' ('+(t.code || t.error || '未知')+', '+t.ms+' ms)'; });
        var lines = [
          '节点：'+node,
          'Telegram 公共 HTTPS 连通性：',
          tgLines.join('\n'),
          '下载：'+(downloadOk?fmt(actual/1000000)+' MB / '+fmt(seconds)+' 秒':'失败'),
          '下载速度：'+(downloadOk?fmt(speed)+' MB/s':'无有效结果'),
          '记录保存：'+(saved?'成功':'失败，请检查脚本存储权限'),
          '注意：Telegram HTTPS 可达≠MTProto 可用；下载速度来自 Cloudflare，不代表 Telegram 文件下载速度。'
        ];
        if (!downloadOk) lines.splice(5,0,'测速错误：'+(err ? String(err).slice(0,160) : 'HTTP '+code+'，返回 '+fmt(actual/1000000)+' MB'));
        finish('TG 节点测试 · '+(downloadOk?'完成':'部分完成'),lines.join('\n'));
      });
    });
  }
  function history() {
    var all = storeRead(), filtered = node ? all.filter(function(r){return r.node === node;}) : all;
    if (!filtered.length) { finish('TG 测试记录', '尚无'+(node?'此节点的':'')+'记录。请先运行 TG 测试。'); return; }
    var lines = [(node?'节点：'+node:'全部节点'),'记录 '+filtered.length+' 条（最多显示最近 8 条）：'];
    filtered.slice(0,8).forEach(function(r,i) {
      var ok = (r.tg||[]).filter(function(t){return t.ok;}).length;
      lines.push((i+1)+'. '+r.ts.slice(0,16).replace('T',' ')+' | '+(r.speedMBs === null?'下载失败':fmt(r.speedMBs)+' MB/s')+' | TG HTTPS '+ok+'/'+(r.tg||[]).length+(node?'':' | '+r.node));
    });
    finish('TG 测试历史',lines.join('\n'));
  }
  function trial() {
    // Never change unrelated groups: only direct child of Telegram is safe for this V3.1 profile.
    if (typeof $config === 'undefined' || typeof $config.getSubPolicies !== 'function') {
      finish('TG 试用不可用','当前 Loon 未提供策略检查接口；未修改配置。'); return;
    }
    try {
      $config.getSubPolicies('Telegram', function(raw){
        var options=[];
        try {options = raw ? JSON.parse(raw) : [];} catch (_) {}
        if (!Array.isArray(options)) options=[];
        var choices=options.map(function(p){return typeof p === 'string'?p : p && (p.name || p.policy || p.tag) || '';});
        if (choices.indexOf(node) === -1) {
          finish('TG 试用需要手动选择','此节点不是 Telegram 策略的直接可选项，脚本没有修改任何策略。\n节点：'+node+'\n目前的 V3.1 Telegram 策略只列出地区/策略组。可到 Telegram → 全部节点 → 对应机场手动选节点。\n后续可通过配置增设“TG试用”入口实现一键切换。');
          return;
        }
        var previous = $config.getSelectedPolicy('Telegram');
        var ok = $config.setSelectPolicy('Telegram', node);
        finish(ok?'TG 试用切换成功':'TG 试用切换失败',ok?'Telegram 已选择：'+node+'\n原选择：'+previous+'\n这是临时策略变更，不会添加 [TG] 标签。':'设置被 Loon 拒绝，未自动调整其他策略。');
      });
    } catch(e) {finish('TG 试用不可用','读取策略失败：'+String(e));}
  }
  if (!node) {finish('请选择具体节点','请在 Loon 节点列表长按单个节点运行此脚本，不要从插件列表直接运行。');return;}
  if (mode === 'history') history();
  else if (mode === 'trial') trial();
  else runTest();
})();
