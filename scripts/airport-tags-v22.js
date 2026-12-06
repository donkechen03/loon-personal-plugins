/* Loon 机场多用途与节点级标签解析器 V2.2
 * 在现有 V2.0 的 Loon 资源解析器框架上扩展。
 * 输出仅改变节点名；不修改任何节点连接字段。
 */
(function () {
  "use strict";
  var ALLOWED = ["主力", "优质", "备用", "TG", "AI", "视频", "应急"];
  function str(x) { return String(x == null ? "" : x).trim(); }
  function clean(x) { var s=str(x).replace(/^\[/, "").replace(/\]$/, "").trim(); return s && !/[\[\]\r\n]/.test(s) && s.length <= 40 ? s : ""; }
  function tags(x) { return str(x).split(/[,，|\s]+/).map(clean).filter(function(t){return ALLOWED.indexOf(t)>=0;}); }
  function unique(xs) { return xs.filter(function(x,i){return xs.indexOf(x)===i;}); }
  function args(raw) {
    var a={airport:"",roles:"",extra:"",nodeRules:""};
    if (Array.isArray(raw)) { a.airport=raw[0];a.roles=raw[1];a.extra=raw[2];a.nodeRules=raw[3]; }
    else if (raw && typeof raw==="object") { a.airport=raw.airport||raw.prefix||""; a.roles=raw.roles||raw.role||""; a.extra=raw.extra||""; a.nodeRules=raw.nodeRules||raw.rules||""; }
    else if (typeof raw === "string") {
      var s=raw.trim();
      if(s.charAt(0)==="{"){try{return args(JSON.parse(s));}catch(e){}}
      if(/(?:^|[&;])(?:airport|roles|role|extra|nodeRules)=/.test(s)){
        s.split(/[&;]/).forEach(function(pair){var m=pair.match(/^\s*(airport|roles|role|extra|nodeRules)=(.*)$/);if(m){var key=m[1]==="role"?"roles":m[1];try{a[key]=decodeURIComponent(m[2]);}catch(e){a[key]=m[2];}}});
      } else {var p=s.split("|");a.airport=p[0];a.roles=p[1];a.extra=p[2];a.nodeRules=p.slice(3).join("|");}
    }
    a.airport=clean(a.airport); a.roles=unique(tags(a.roles)); a.extra=unique(tags(a.extra));
    // 规则格式：标签@节点名包含的文字；多条规则用英文分号分隔。
    // 示例：TG@香港01;优质@美国02;TG@日本03
    a.nodeRules=str(a.nodeRules).split(";").map(function(part){var idx=part.indexOf("@");if(idx<1)return null;var label=clean(part.slice(0,idx));var keyword=str(part.slice(idx+1));return ALLOWED.indexOf(label)>=0 && keyword && keyword.length<=120 ? {tag:label,keyword:keyword}:null;}).filter(Boolean);
    return a;
  }
  // 与节点长按管理器共享本地记录；如果解析器运行环境无法访问存储，则自动降级为手工 nodeRules。
  var STORE_KEY = "loon-tg-node-tags-v22";
  function savedTags(){
    try {
      if(typeof $persistentStore === "undefined" || !$persistentStore.read) return {};
      var raw=$persistentStore.read(STORE_KEY);
      var obj=raw?JSON.parse(raw):{};
      return obj && typeof obj==="object" && !Array.isArray(obj) && obj.version===1 && obj.nodes && typeof obj.nodes==="object" ? obj.nodes : {};
    } catch(e){return {};}
  }
  function getBase(name,airport){
    var s=str(name), ap="["+airport+"]";
    if(s.indexOf(ap)===0)s=s.slice(ap.length).trim();
    while(true){var m=s.match(/^\[([^\]\r\n]+)\]\s*/);if(!m || ALLOWED.indexOf(m[1])<0)break;s=s.slice(m[0].length);}
    return s.trim();
  }
  function savedKey(airport,base){return airport+"\u001f"+base;}
  function rename(name,cfg,saved) {
    if(!cfg.airport || !cfg.roles.length) return name;
    var rest=name, pre="["+cfg.airport+"]";
    if(rest.indexOf(pre)===0) rest=rest.slice(pre.length).replace(/^\s+/,"");
    var prior=[];
    while(true){var m=rest.match(/^\[([^\]\r\n]+)\]\s*/);if(!m||ALLOWED.indexOf(m[1])<0)break;prior.push(m[1]);rest=rest.slice(m[0].length);}
    // 只清理旧的基本用途标签，保留先前节点级的 TG/AI/视频标签。
    var main=["主力","优质","备用","应急"];
    // 重新计算所有用途标签，避免删除 TG 后旧节点名称中的 [TG] 残留。
    // 此处标签真值源为 roles + extra + nodeRules + 本地持久记录。
    var keep=[];
    var per=cfg.nodeRules.filter(function(r){return rest.indexOf(r.keyword)>=0;}).map(function(r){return r.tag;});
    var savedList=(saved||{})[savedKey(cfg.airport,rest)] || [];
    if(!Array.isArray(savedList))savedList=[];
    var result=unique(cfg.roles.concat(cfg.extra,keep,per,savedList.filter(function(t){return ALLOWED.indexOf(t)>=0;})));
    return pre+result.map(function(t){return "["+t+"]";}).join("")+" "+rest;
  }
  function transform(resource,raw,resourceType){
    if(resourceType!=null && Number(resourceType)!==1) return resource;
    if(typeof resource!=="string")return resource;
    var cfg=args(raw);if(!cfg.airport || !cfg.roles.length)return resource;
    var saved=savedTags();
    var inProxy=!/^\s*\[Proxy\]\s*$/mi.test(resource), count=0;
    var ls=resource.split(/(\r?\n)/);
    for(var i=0;i<ls.length;i+=2){
      var line=ls[i],section=line.match(/^\s*\[([^\]]+)\]\s*$/);
      if(section){inProxy=section[1].toLowerCase()==="proxy";continue;}
      if(!inProxy || !line.trim() || /^\s*[#;]/.test(line))continue;
      if(/^\s*(?:ss|ssr|vmess|vless|trojan|hysteria2|hy2|anytls|mieru):\/\//i.test(line)){
        var hash=line.lastIndexOf("#");if(hash<0)continue;
        var old;try{old=decodeURIComponent(line.slice(hash+1));}catch(e){continue;}
        var nn=rename(old,cfg,saved);if(nn!==old){ls[i]=line.slice(0,hash+1)+encodeURIComponent(nn);count++;}continue;
      }
      var m=line.match(/^(\s*)([^=\r\n]+?)(\s*=\s*.+)$/);if(!m)continue;
      var oldName=m[2].replace(/\s+$/,"");var newer=rename(oldName,cfg,saved);
      if(newer!==oldName){ls[i]=m[1]+newer+m[3];count++;}
    }
    if(typeof console!=="undefined") console.log("[机场标签V2.2] "+cfg.airport+" 已处理 "+count+" 个节点");
    return ls.join("");
  }
  if(typeof module!=="undefined" && module.exports)module.exports={args:args,rename:rename,transform:transform,savedKey:savedKey,getBase:getBase};
  if(typeof $done==="function"){
    var original=typeof $resource!=="undefined"?$resource:"";
    try{$done(transform(original,typeof $argument!=="undefined"?$argument:{},typeof $resourceType!=="undefined"?$resourceType:1));}
    catch(e){if(typeof console!=="undefined")console.log("[机场标签V2.2] 发生错误: "+e.message);$done(original);}
  }
})();
