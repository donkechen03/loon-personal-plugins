/* Loon 主流流媒体与 AI 证据分级专项检测 v1.2
 * 无帐号凭据，无 MITM。每个请求通过所长按节点发送。
 * 结果区分：✅地区/平台明确可用信号；⛔明确限制；🟡可访问但未验证；⚠️无法判定。
 * 即便是✅也不是会员影片播放或 AI 登录后功能的证明。
 */
(function(){
'use strict';
var env=(typeof $environment==='object'&&$environment&&$environment.params)||{};
var cmd=typeof $argument==='string'?$argument.trim():'quick';
var STORE='loon-mainstream-unlock-v1.2';
function trim(x){return typeof x==='string'?x.trim():'';}
function nodeFrom(v){if(typeof v==='string'){try{return nodeFrom(JSON.parse(v));}catch(_){return trim(v);}}return v&&typeof v==='object'?(trim(v.name)||trim(v.node)||trim(v.nodeName)||trim(v.tag)):'';}
var node=trim(env.node)||nodeFrom(env.nodeInfo);
var ended=false;
function finish(title,body){if(ended)return;ended=true;console.log(title+'\n'+body);try{$notification.post(title,'','详情已输出到脚本日志；'+body.slice(0,1300));}catch(_){ }try{$done({title:title,content:body.slice(0,12500)});}catch(_){$done();}}
function read(){try{return JSON.parse($persistentStore.read(STORE)||'{}')||{};}catch(_){return {};}}
function save(v){try{$persistentStore.write(JSON.stringify(v),STORE);}catch(_){}}
if(!node){finish('专项检测 V1.2','请在 Loon「所有节点」中长按具体节点后运行。');return;}
if(cmd==='history'){var hist=read()[node];finish('最近检测记录',hist?hist.text:'该节点没有 V1.2 的检测记录');return;}
var list=[
{id:'netflix',name:'Netflix',kind:'media'},
{id:'disney',name:'Disney+',kind:'media'},
{id:'prime',name:'Prime Video',kind:'media'},
{id:'youtube',name:'YouTube Premium',kind:'media'},
{id:'max',name:'Max',kind:'media'},
{id:'apple',name:'Apple TV+',kind:'media'},
{id:'spotify',name:'Spotify',kind:'media'},
{id:'chatgpt',name:'ChatGPT',kind:'ai'},
{id:'gemini',name:'Gemini',kind:'ai'},
{id:'claude',name:'Claude',kind:'ai'},
{id:'copilot',name:'Copilot',kind:'ai'}
];
var choice=list.filter(function(x){return cmd==='all'||(cmd==='media'&&x.kind==='media')||(cmd==='ai'&&x.kind==='ai')||(cmd==='quick'&&['netflix','disney','prime','youtube','chatgpt','gemini','claude','copilot'].indexOf(x.id)>=0);});
if(!choice.length){finish('专项检测 V1.2','未知检测类型 '+cmd);return;}
var UA='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
function request(url,cb){var now=Date.now();var fired=false;
 function done(error,res,body){if(fired)return;fired=true;var status=Number(res&&(res.status||res.statusCode))||0;var headers=res&&res.headers||{};var s=typeof body==='string'?body:'';cb({err:error?String(error):'',status:status,body:s.slice(0,200000),headers:headers,ms:Date.now()-now,url:url});}
 try{$httpClient.get({url:url,node:node,timeout:11500,'auto-redirect':false,'auto-cookie':false,insecure:false,headers:{'User-Agent':UA,'Accept':'text/html,application/json;q=0.8,*/*;q=0.5','Cache-Control':'no-cache'}},done);}catch(e){done(e,null,'');}
}
function h(r,k){var v=r.headers||{},out='';Object.keys(v).some(function(x){if(x.toLowerCase()===k.toLowerCase()){out=String(v[x]);return true;}return false;});return out;}
function page(r){return (r.body+' '+h(r,'location')).slice(0,180000);}
function norm(r){return page(r).toLowerCase();}
function live(r){return !r.err&&r.status>=200&&r.status<400;}
function evidence(r){if(r.err||!r.status)return {level:'error',note:'网络错误：'+(r.err||'无响应').slice(0,60)};
 if(r.status===429)return {level:'unknown',note:'HTTP 429 限流'};
 if(r.status===451)return {level:'blocked',note:'HTTP 451 法律/地区限制'};
 // Generic error words must appear in page text, not just buried in arbitrary inline code.
 var txt=norm(r);
 var vpn=/(?:vpn|proxy) (?:is |was )?(?:detected|blocked|not allowed|not supported)|disable (?:your )?(?:vpn|proxy)|using a vpn or proxy|vpn or proxy service/.test(txt);
 var geo=/not available in your (?:country|region|location)|unavailable in your (?:country|region|location)|not available in your area|service is not available in your country|country is not supported/.test(txt);
 if(vpn)return {level:'blocked',note:'页面检测到 VPN/代理限制提示'};
 if(geo)return {level:'blocked',note:'页面检测到地区不可用提示'};
 if(r.status===401)return {level:'unknown',note:'HTTP 401 需认证'};
 if(r.status===403)return {level:'unknown',note:'HTTP 403：可能是地区、反爬或认证限制'};
 if(r.status>=500)return {level:'unknown',note:'服务器响应 HTTP '+r.status};
 if(r.status>=400)return {level:'unknown',note:'HTTP '+r.status};
 return {level:'reachable',note:'页面或接口可达，尚不能证明解锁'};
}
function region(r){var s=page(r);var found;
 var regs=[/"currentTerritory"\s*:\s*"([A-Za-z]{2})"/i,/"countryCode"\s*:\s*"([A-Za-z]{2})"/i,/"country_code"\s*:\s*"([A-Za-z]{2})"/i,/"regionCode"\s*:\s*"([A-Za-z]{2})"/i,/"GL"\s*:\s*"([A-Za-z]{2})"/i];
 for(var i=0;i<regs.length;i++){found=s.match(regs[i]);if(found)return found[1].toUpperCase();}return '';
}
function result(item,level,detail,reg,method){return {name:item.name,kind:item.kind,level:level,detail:detail,region:reg||'',method:method||''};}
function run(item,cb){var id=item.id;
 function primary(url,fn){request(url,function(r){try{fn(r);}catch(e){cb(result(item,'unknown','解析异常：'+String(e).slice(0,60)));}});}
 if(id==='netflix'){
  // No anonymous probe reliably proves full licensed catalogue access.
  primary('https://www.netflix.com/title/81215567',function(r){var e=evidence(r);var p=norm(r);
   if(e.level==='blocked'||e.level==='error')return cb(result(item,e.level,e.note,'','受限标题页面'));
   var login=/\/login|\/signin/.test(h(r,'location').toLowerCase());
   if(login)return cb(result(item,'unknown','重定向到登录页，无法确认片库','','标题页'));
   var movie=/(?:og:type[^>]*video|videoobject|"videoid"|"titleid")/.test(p);
   cb(result(item,movie?'reachable':e.level,movie?'目标影片页面出现影片元数据；不等于可播放、完整解锁':e.note,'','标题页'));
  });return;
 }
 if(id==='prime'){
  primary('https://www.primevideo.com/',function(r){var e=evidence(r),s=page(r);
   if(e.level==='blocked'||e.level==='error')return cb(result(item,e.level,e.note));
   var restricted=s.match(/"isServiceRestricted"\s*:\s*(true|false)/i);var country=s.match(/"currentTerritory"\s*:\s*"([A-Za-z]{2})"/i);var reg=country?country[1].toUpperCase():'';
   if(restricted){return cb(result(item,restricted[1].toLowerCase()==='true'?'blocked':'signal',restricted[1].toLowerCase()==='true'?'平台标记 isServiceRestricted=true':'平台标记 isServiceRestricted=false；仍需实际播放验证',reg,'Prime 页面官方状态字段'));}
   cb(result(item,e.level,e.note,reg,'Prime 页面'));
  });return;
 }
 if(id==='youtube'){
  primary('https://www.youtube.com/premium',function(r){var e=evidence(r),s=page(r);if(e.level==='blocked'||e.level==='error')return cb(result(item,e.level,e.note));
   var reg=region(r);var ok=/premium is available|youtube premium is available|"isPremiumAvailable"\s*:\s*true/i.test(s);
   var no=/premium is not available in your (?:country|region)|youtube premium is not available in your (?:country|region)|"isPremiumAvailable"\s*:\s*false/i.test(s);
   if(no)return cb(result(item,'blocked','Premium 页面明确提示地区不支持',reg,'Premium 页面'));
   cb(result(item,ok?'signal':e.level,ok?'页面包含 Premium 可用性信号；订阅购买仍需验证':(reg?'页面地区线索 '+reg+'；Premium 资格未证实':e.note),reg,'Premium 页面'));
  });return;
 }
 if(id==='spotify'){
  primary('https://www.spotify.com/api/country-selector/',function(r){var e=evidence(r);var reg=region(r)||((h(r,'location').match(/\/(?:[a-z]{2}-)?([a-z]{2})\/?(?:\?|$)/i)||[])[1]||'').toUpperCase();
   cb(result(item,e.level,reg?'服务页面识别地区 '+reg+'；账号和播放待验证':e.note,reg,'国家选择接口'));
  });return;
 }
 if(id==='chatgpt'){
  primary('https://chatgpt.com/cdn-cgi/trace',function(t){
   var m=t.body.match(/(?:^|\n)loc=([A-Z]{2})(?:\n|$)/);var loc=m?m[1]:'';
   request('https://chatgpt.com/',function(r){var e=evidence(r);cb(result(item,e.level,loc?'出口地区线索 '+loc+'；'+e.note:e.note,loc,'ChatGPT 网页 + Cloudflare trace'));});
  });return;
 }
 if(id==='gemini'){
  primary('https://gemini.google.com/app',function(r){var e=evidence(r),s=norm(r);if(e.level==='blocked'||e.level==='error')return cb(result(item,e.level,e.note));
   if(/gemini (?:is )?not (?:currently )?available in your country|gemini isn't available in your country|gemini is not supported in your country/.test(s))return cb(result(item,'blocked','Gemini 页面明确提示地区不可用'));
   cb(result(item,e.level,e.note,'','Gemini 页面'));
  });return;
 }
 if(id==='claude'){
  primary('https://claude.ai/',function(r){var e=evidence(r),p=norm(r);if(e.level==='blocked'||e.level==='error')return cb(result(item,e.level,e.note));
   if(/claude is not available in your (?:country|region)|claude isn't available in your (?:country|region)/.test(p))return cb(result(item,'blocked','Claude 页面明确提示地区不可用'));
   cb(result(item,e.level,e.note,'','Claude 页面'));
  });return;
 }
 if(id==='disney'){
  primary('https://www.disneyplus.com/',function(r){var e=evidence(r),p=norm(r);
   if(e.level==='blocked'||e.level==='error')return cb(result(item,e.level,e.note));
   var unavailable=/disney\+ (?:is )?(?:not|isn't) available in your (?:country|region)/.test(p);
   cb(result(item,unavailable?'blocked':e.level,unavailable?'Disney+ 明确提示地区不可用':e.note,region(r),'Disney+ 首页'));
  });return;
 }
 var url={max:'https://www.max.com/',apple:'https://tv.apple.com/',copilot:'https://copilot.microsoft.com/'}[id];
 primary(url,function(r){var e=evidence(r);cb(result(item,e.level,e.note,region(r), '服务首页'));});
}
var pending=0,idx=0,results=[],maxConcurrent=3;
function worker(){while(pending<maxConcurrent&&idx<choice.length){(function(item){pending++;run(item,function(r){results.push(r);pending--;if(results.length===choice.length)output();else worker();});})(choice[idx++]);}}
var icons={signal:'✅',blocked:'⛔',reachable:'🟡',unknown:'⚠️',error:'❌'};
function output(){var ordered=choice.map(function(x){return results.filter(function(y){return y.name===x.name;})[0];});
 var rows=['节点：'+node,'日期：'+(new Date()).toLocaleString(),'项目：'+ordered.length+' 项','判读：✅平台明确可用信号；⛔明确限制；🟡可访问待实播；⚠️未判定；❌连接失败'];
 ['media','ai'].forEach(function(k){var part=ordered.filter(function(x){return x.kind===k;});if(!part.length)return;rows.push('\n'+(k==='media'?'🎬 流媒体':'🤖 AI'));
 part.forEach(function(x){rows.push((icons[x.level]||'⚠️')+' '+x.name+(x.region?' ['+x.region+']':'')+'：'+x.detail+'（'+x.method+'）');});});
 rows.push('\n重要：✅仅代表平台公开端点暴露明确可用性字段，不代表会员权益、DRM、特定影片播放或 AI 登录后使用。');
 rows.push('🟡和⚠️均不应称作“解锁”；任何平台规则变动都可能影响结果。');
 var text=rows.join('\n');var db=read();db[node]={ts:Date.now(),text:text,items:ordered};
 Object.keys(db).sort(function(x,y){return (db[y].ts||0)-(db[x].ts||0);}).slice(30).forEach(function(k){delete db[k];});save(db);
 finish('主流专项检测 V1.2 · '+ordered.length+'项',text);
}
worker();
})();
