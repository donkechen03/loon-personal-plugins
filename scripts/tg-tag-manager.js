/* Loon Telegram 单节点标签管理 V2.2
 * 长按已带机场标签的节点，执行添加/移除/查询。
 * 仅写共享的本地记录；不会修改远程机场或立即重命名。
 */
(function(){
  'use strict';
  var STORE_KEY='loon-tg-node-tags-v22';
  var p=(typeof $environment!=='undefined'&&$environment&&$environment.params)||{};
  var action=typeof $argument==='string'?$argument.trim():'status';
  var ALLOWED=['主力','优质','备用','TG','AI','视频','应急'];
  function fromInfo(info){
    if(!info)return '';
    if(typeof info==='string'){
      var s=info.trim(); if(s[0]==='{'){try{return fromInfo(JSON.parse(s));}catch(e){}}
      return s;
    }
    if(typeof info==='object')return String(info.name||info.node||info.tag||info.nodeName||'').trim();
    return '';
  }
  var name=String(p.node||fromInfo(p.nodeInfo)||'').trim();
  function finish(title,content){
    console.log(title+'\n'+content);
    try{if(typeof $notification!=='undefined'&&$notification.post)$notification.post(title,'',content);}catch(e){}
    $done({title:title,content:content});
  }
  var m=name.match(/^\[([^\]\r\n]+)\]\s*/);
  if(!m){finish('无法识别机场','请长按已由标签解析器处理的具体节点。节点名称应以 [Kitty] 等机场标签开头。\n当前节点：'+(name||'未获取到节点'));return;}
  var airport=m[1];
  if(ALLOWED.indexOf(airport)>=0){finish('机场标签不正确','第一个标签必须是机场名称，而不是用途标签。');return;}
  var base=name.slice(m[0].length).trim();
  while(true){var x=base.match(/^\[([^\]\r\n]+)\]\s*/);if(!x||ALLOWED.indexOf(x[1])<0)break;base=base.slice(x[0].length);}
  base=base.trim();
  if(!base){finish('节点名称异常','去除标签后没有剩余节点名；未修改。');return;}
  var key=airport+'\u001f'+base;
  var db;
  try{
    var raw=$persistentStore.read(STORE_KEY);db=raw?JSON.parse(raw):{version:1,nodes:{}};
    if(!db||db.version!==1||!db.nodes||typeof db.nodes!=='object'||Array.isArray(db.nodes))throw Error('存储格式不兼容');
  }catch(e){finish('读取标签记录失败','不会覆盖旧数据。错误：'+e);return;}
  var list=Array.isArray(db.nodes[key])?db.nodes[key].filter(function(t){return ALLOWED.indexOf(t)>=0;}):[];
  if(action==='status'){
    finish('TG 标签记录','机场：'+airport+'\n节点：'+base+'\n本地附加 TG：'+(list.indexOf('TG')>=0?'已添加':'未添加')+'\n注意：此处只显示快捷管理记录，不代表机场统一标签或 nodeRules。');
    return;
  }
  if(action!=='add'&&action!=='remove') {finish('未知操作','支持 add、remove、status。');return;}
  var had=list.indexOf('TG')>=0;
  if(action==='add'&&!had)list.push('TG');
  if(action==='remove'&&had)list=list.filter(function(t){return t!=='TG';});
  if(list.length)db.nodes[key]=list;
  else delete db.nodes[key];
  var ok=false;
  try{ok=$persistentStore.write(JSON.stringify(db),STORE_KEY)===true;}catch(e){}
  if(!ok){finish('保存失败','Loon 本地持久化写入失败，节点标签没有更改。');return;}
  finish(action==='add'?'TG 标签已加入待同步名单':'TG 标签已从待同步名单移除',
    '机场：'+airport+'\n节点：'+base+'\n本地 TG：'+(action==='add'?'已添加':'已移除')+
    '\n\n下一步：更新该机场订阅（必须使用 V2.2 标签解析器），再检查 TG节点池 / TG自动优选。\n注意：不会立即修改节点名称，也不会自动切换 Telegram。'+
    (action==='remove'?'\n如订阅的 roles/extra/nodeRules 仍指定 TG，需同时移除该设置。':''));
})();
