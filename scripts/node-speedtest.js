/* Loon 节点长按下载测速 V1.2
 * 从节点长按菜单启动；请求明确指定 node，不改现有策略。
 * $argument: quick / standard / repeat
 */
(function () {
  'use strict';
  var params = (typeof $environment !== 'undefined' && $environment && $environment.params) || {};
  var mode = (typeof $argument === 'string' && $argument.trim()) || 'standard';
  var sizes = { quick: { mb: 5, count: 1 }, standard: { mb: 20, count: 1 }, repeat: { mb: 5, count: 3 } };
  var plan = sizes[mode] || sizes.standard;
  var completed = false;
  var results = [];
  var ipResult = '未验证';
  var ipNote = '';
  var warmup = null;
  var index = 0;

  function stringVal(v) { return typeof v === 'string' ? v.trim() : ''; }
  function fromInfo(info) {
    if (!info) return '';
    if (typeof info === 'string') {
      var s = info.trim();
      if (s.charAt(0) === '{') { try { return fromInfo(JSON.parse(s)); } catch (_) { return ''; } }
      return s;
    }
    if (typeof info === 'object') {
      return stringVal(info.name) || stringVal(info.node) || stringVal(info.tag) || stringVal(info.nodeName);
    }
    return '';
  }
  var node = stringVal(params.node) || fromInfo(params.nodeInfo);
  function finish(title, msg) {
    if (completed) return;
    completed = true;
    console.log(title + '\n' + msg);
    if (typeof $notification !== 'undefined' && $notification && typeof $notification.post === 'function') {
      $notification.post(title, '', msg);
    }
    $done({ title: title, content: msg });
  }
  if (!node) {
    finish('测速未开始', '无法识别长按的具体节点。请在所有节点列表长按单个节点后运行，避免测错线路。');
    return;
  }
  function req(url, timeout, cb, binary) {
    try {
      $httpClient.get({
        url: url,
        node: node,
        timeout: timeout,
        'binary-mode': !!binary,
        'auto-redirect': false,
        'auto-cookie': false,
        insecure: false,
        headers: { 'Cache-Control': 'no-store', 'Pragma': 'no-cache', 'Accept-Encoding': 'identity' }
      }, cb);
    } catch (e) { cb(String(e), null, null); }
  }
  function bytesOf(body) {
    return body && typeof body.byteLength === 'number' ? body.byteLength :
      body && typeof body.length === 'number' ? body.length : 0;
  }
  function statusOf(r) { return r && Number(r.status); }
  function fmt(n) { return n.toFixed(2); }
  function report() {
    if (!results.length) { finish('测速失败', '节点：' + node + '\n无成功测速记录。'); return; }
    var sum = 0, min = Infinity, max = 0, total = 0;
    for (var i = 0; i < results.length; i++) {
      var v = results[i].mbps;
      sum += v;
      min = Math.min(min, v);
      max = Math.max(max, v);
      total += results[i].n;
    }
    var avg = sum / results.length;
    var lines = [
      '节点：' + node,
      '模式：' + (mode === 'quick' ? '快速 5MB' : mode === 'repeat' ? '稳定性 5MB×3' : '标准 20MB'),
      '出口 IP：' + ipResult + ipNote,
      '预热请求：' + (warmup === null ? '失败/不可用' : fmt(warmup) + ' 秒（含建连及响应）'),
      '平均速度：' + fmt(avg) + ' Mbps / ' + fmt(avg / 8) + ' MB/s',
      '测速次数：' + results.length + '/' + plan.count,
      '累计数据：' + fmt(total / 1000000) + ' MB'
    ];
    if (results.length > 1) lines.push('速度范围：' + fmt(min) + '–' + fmt(max) + ' Mbps');
    for (var j = 0; j < results.length; j++) {
      lines.push('第' + (j + 1) + '次：' + fmt(results[j].mbps) + ' Mbps / ' + fmt(results[j].sec) + ' 秒');
    }
    lines.push('注：下载计时仍包含请求建连及完整接收，不能精确分离首字节耗时。');
    lines.push('IP 只能辅助核对出口；同一节点用于 IP 查询及下载请求。');
    lines.push('本结果不代表具体视频 CDN 的实际速率。');
    finish(results.length === plan.count ? '节点下载测速完成 V1.2' : '节点测速部分完成 V1.2', lines.join('\n'));
  }
  function downloadNext() {
    if (index >= plan.count) { report(); return; }
    var requested = plan.mb * 1000000;
    var url = 'https://speed.cloudflare.com/__down?bytes=' + requested + '&r=' + Date.now() + '_' + index;
    var began = Date.now();
    req(url, 60000, function (err, response, data) {
      var sec = Math.max((Date.now() - began) / 1000, 0.001);
      var n = bytesOf(data);
      if (err || statusOf(response) !== 200 || n < requested * 0.9 || n > requested * 1.1) {
        var reason = err ? String(err) : 'HTTP ' + statusOf(response) + '，返回 ' + fmt(n / 1000000) + ' MB（应约 ' + plan.mb + ' MB）';
        console.log('测速第' + (index + 1) + '次失败：' + reason);
        if (!results.length) {
          finish('节点测速失败 V1.2', '节点：' + node + '\n出口 IP：' + ipResult + '\n错误：' + reason + '\n已停止，避免将异常响应计算为速度。');
        } else { report(); }
        return;
      }
      results.push({ n: n, sec: sec, mbps: n * 8 / sec / 1000000 });
      index++;
      downloadNext();
    }, true);
  }
  function warmupRequest() {
    var began = Date.now();
    req('https://cp.cloudflare.com/generate_204?r=' + Date.now(), 12000, function (err, response) {
      if (!err && (statusOf(response) === 204 || statusOf(response) === 200)) {
        warmup = Math.max((Date.now() - began) / 1000, 0.001);
      } else {
        console.log('预热失败；继续测速：' + String(err || statusOf(response)));
      }
      downloadNext();
    }, false);
  }
  // IP 查询失败不影响下载测速；要求与下载请求均指定相同 node。
  req('https://api.ipify.org?format=json&r=' + Date.now(), 10000, function (err, response, data) {
    if (!err && statusOf(response) === 200) {
      try {
        var json = JSON.parse(typeof data === 'string' ? data : String(data));
        var ip = stringVal(json.ip);
        if (/^[0-9a-fA-F:.]+$/.test(ip) && ip.length <= 45) ipResult = ip;
        else ipNote = '（返回内容异常）';
      } catch (_) { ipNote = '（解析失败）'; }
    } else { ipNote = '（查询失败）'; }
    warmupRequest();
  }, false);
})();
