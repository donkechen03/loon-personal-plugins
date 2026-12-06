/* Loon 节点平台可达性与解锁初筛 V1.0
 * 通过长按具体节点启动。检查 URL 访问/HTTP 状态，不声称能验证付费视频实际播放。
 * 所有请求使用当前长按节点，忽略全局默认策略；不修改配置或 MITM。
 */
(function () {
  'use strict';
  var params = (typeof $environment !== 'undefined' && $environment && $environment.params) || {};
  var mode = typeof $argument === 'string' ? $argument.trim() : 'quick';
  var completed = false;
  var KEY = 'loon-platform-diagnostics-v1';
  var info = params.nodeInfo;
  function s(x) { return typeof x === 'string' ? x.trim() : ''; }
  function nodeFromInfo(x) {
    if (typeof x === 'string') {
      try { var o = JSON.parse(x); return nodeFromInfo(o); } catch (_) { return x.trim(); }
    }
    if (x && typeof x === 'object') return s(x.name) || s(x.node) || s(x.nodeName) || s(x.tag);
    return '';
  }
  var node = s(params.node) || nodeFromInfo(info);
  function finish(title, body) {
    if (completed) return;
    completed = true;
    console.log(title + '\n' + body);
    try { $notification.post(title, '', body); } catch (_) {}
    $done({title:title, content:body});
  }
  function safeStoreGet() {
    try { var x = JSON.parse($persistentStore.read(KEY) || '{}'); return x && typeof x === 'object' ? x : {}; }
    catch (_) { return {}; }
  }
  function safeStorePut(v) {
    try { $persistentStore.write(JSON.stringify(v), KEY); } catch (_) {}
  }
  var groups = {
    '影音': [
      ['Netflix', 'https://www.netflix.com/title/81215567'],
      ['Disney+', 'https://www.disneyplus.com/'],
      ['Prime Video', 'https://www.primevideo.com/'],
      ['YouTube', 'https://www.youtube.com/'],
      ['YouTube Premium', 'https://www.youtube.com/premium'],
      ['Hulu', 'https://www.hulu.com/'],
      ['HBO Max', 'https://www.hbomax.com/'],
      ['Paramount+', 'https://www.paramountplus.com/'],
      ['Apple TV+', 'https://tv.apple.com/'],
      ['Peacock', 'https://www.peacocktv.com/'],
      ['Discovery+', 'https://www.discoveryplus.com/'],
      ['DAZN', 'https://www.dazn.com/'],
      ['BBC iPlayer', 'https://www.bbc.co.uk/iplayer'],
      ['Abema', 'https://abema.tv/'],
      ['TVer', 'https://tver.jp/'],
      ['U-NEXT', 'https://video.unext.jp/'],
      ['巴哈姆特动画疯', 'https://ani.gamer.com.tw/'],
      ['Spotify', 'https://open.spotify.com/'],
      ['TIDAL', 'https://tidal.com/']
    ],
    'AI': [
      ['ChatGPT', 'https://chatgpt.com/'],
      ['OpenAI API', 'https://api.openai.com/v1/models'],
      ['Gemini', 'https://gemini.google.com/'],
      ['Claude', 'https://claude.ai/'],
      ['Microsoft Copilot', 'https://copilot.microsoft.com/'],
      ['Perplexity', 'https://www.perplexity.ai/'],
      ['Grok', 'https://grok.com/']
    ]
  };
  var quickNames = {'Netflix':true,'Disney+':true,'Prime Video':true,'YouTube':true,'HBO Max':true,'Paramount+':true,'ChatGPT':true,'Gemini':true,'Claude':true,'Microsoft Copilot':true};
  var all = [];
  Object.keys(groups).forEach(function (category) { groups[category].forEach(function (item) { all.push({category:category, name:item[0], url:item[1]}); }); });
  if (mode === 'quick') all = all.filter(function (x) { return !!quickNames[x.name]; });
  if (mode === 'media') all = all.filter(function (x) { return x.category === '影音'; });
  if (mode === 'ai') all = all.filter(function (x) { return x.category === 'AI'; });
  if (mode === 'history') {
    var record = safeStoreGet()[node];
    return finish('节点平台检测历史', !node ? '请从具体节点长按运行。' : !record ? node + '\n没有保存的记录。' : node + '\n' + record.date + '\n' + record.summary);
  }
  if (!node) return finish('节点平台检测', '未获取到长按的具体节点。请到「所有节点」长按某个节点运行，不要从普通脚本页面启动。');
  var results = [];
  function http(p, callback) {
    var t = Date.now();
    try {
      $httpClient.get({
        url:p.url,
        node:node,
        timeout:7000,
        'auto-redirect':false,
        'auto-cookie':false,
        insecure:false,
        headers:{'Accept':'text/html,application/json;q=0.8,*/*;q=0.5','Cache-Control':'no-cache','User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'}
      }, function (error, response) {
        var code = response && Number(response.status) || 0;
        var label;
        if (error) label = '❌ 连接失败';
        else if (code >= 200 && code < 400) label = '✅ 可访问';
        else if (code === 401 || code === 403 || code === 451) label = '⚠️ 访问受限';
        else if (code === 429) label = '⚠️ 限流';
        else if (code >= 400 && code < 500) label = '❓ HTTP ' + code;
        else if (code >= 500) label = '⚠️ 服务错误';
        else label = '❓ 未知响应';
        callback({category:p.category,name:p.name,status:label,code:code,ms:Date.now()-t,error:error ? String(error).slice(0,80) : ''});
      });
    } catch (e) {
      callback({category:p.category,name:p.name,status:'❌ 请求异常',code:0,ms:Date.now()-t,error:String(e).slice(0,80)});
    }
  }
  var cursor = 0, active = 0, ended = 0, limit = 4;
  function launch() {
    while (active < limit && cursor < all.length) {
      (function (p) {
        active++;
        http(p, function (r) {
          results.push(r); ended++; active--;
          if (ended === all.length) show(); else launch();
        });
      })(all[cursor++]);
    }
  }
  function show() {
    var rows = ['节点：' + node, '共 ' + results.length + ' 项 · HTTP 可达性初筛（非真正影片解锁）'];
    ['影音','AI'].forEach(function (cat) {
      var r = results.filter(function (x) { return x.category === cat; });
      if (!r.length) return;
      rows.push('— ' + cat + ' —');
      r.forEach(function (x) { rows.push(x.name + '：' + x.status + (x.code ? ' (' + x.code + ')' : '')); });
    });
    rows.push('说明：✅仅代表网页/接口可访问，不证明会员、地区版权或 DRM 播放解锁。403可能是认证、WAF或地区限制。');
    rows.push('所有请求强制经此节点；请用官方 App 实播确认。');
    var summary = rows.join('\n');
    var store = safeStoreGet();
    store[node] = {date:new Date().toISOString().replace('T',' ').slice(0,19)+' UTC',summary:summary};
    var keys = Object.keys(store);
    if (keys.length > 30) keys.slice(0,keys.length-30).forEach(function (k) { delete store[k]; });
    safeStorePut(store);
    finish('节点平台检测 ' + mode + ' / ' + results.length + '项', summary);
  }
  if (!all.length) return finish('节点平台检测','没有可用的检测项目。');
  launch();
})();
