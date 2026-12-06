/*
 * Loon 3.5.0+ resource parser. Only modify display names.
 * Supports native Loon node entries and common URI subscriptions.
 * Unsupported resources are passed through unchanged (fail-safe).
 */
(function () {
  "use strict";
  function normalizePrefix(raw) {
    var p = String(raw == null ? "" : raw).trim().replace(/^\[|\]$/g, "").trim();
    if (!p || /[\r\n\[\]]/.test(p)) return "";
    return "[" + p + "] ";
  }
  function addPrefix(name, prefix) {
    // Do not change names that already carry this tag.
    return name.indexOf(prefix) === 0 ? name : prefix + name;
  }
  function transform(text, rawPrefix, resourceType) {
    if (resourceType !== undefined && resourceType !== null && Number(resourceType) !== 1) return text;
    var prefix = normalizePrefix(rawPrefix);
    if (!prefix || typeof text !== "string") return text;
    var hasProxySection = /^\s*\[Proxy\]\s*$/mi.test(text);
    var section = hasProxySection ? "" : "Proxy";
    var edited = 0;
    var transformed = text.split(/(\r?\n)/).map(function (part) {
      if (/^\r?\n$/.test(part)) return part;
      var line = part;
      if (/^\s*\[([^\]]+)\]\s*$/.test(line)) {
        section = line.trim().slice(1, -1);
        return line;
      }
      if (!line.trim() || /^\s*[#;]/.test(line)) return line;
      // Native Loon format: rename only the key before the first ' = '.
      // When sectioned, do not touch DNS/Host or other entries.
      if ((!hasProxySection || /^Proxy$/i.test(section)) && /^\s*[^=]+?\s*=\s*\S+/.test(line)) {
        var m = line.match(/^(\s*)([^=]*?)(\s*=\s*.*)$/);
        if (m && m[2].trim() && !/^\[/.test(m[2].trim())) {
          var originalName = m[2].replace(/\s+$/, "");
          var nextName = addPrefix(originalName, prefix);
          if (originalName !== nextName) edited++;
          return m[1] + nextName + m[3];
        }
      }
      // URI subscription: append prefix to fragment (percent-encoded).
      // Do not modify connection parameters in the URI.
      if (/^\s*(?:ss|ssr|vmess|vless|trojan|hysteria2|hy2|anytls):\/\//i.test(line)) {
        var hash = line.lastIndexOf("#");
        if (hash >= 0) {
          var fragment = line.slice(hash + 1);
          var name;
          try { name = decodeURIComponent(fragment); } catch (e) { return line; }
          var next = addPrefix(name, prefix);
          if (name !== next) edited++;
          return line.slice(0, hash + 1) + encodeURIComponent(next);
        }
        // No fragment: do not invent display names or disturb the URI.
      }
      return line;
    }).join("");
    if (typeof console !== "undefined") console.log("[机场标签解析器] 修改节点名数量: " + edited);
    return transformed;
  }
  var raw = (typeof $resource !== "undefined") ? $resource : "";
  var t = (typeof $resourceType !== "undefined") ? $resourceType : 1;
  var args = (typeof $argument !== "undefined") ? $argument : {};
  var p = (args && typeof args === "object") ? args.prefix : args;
  try { $done(transform(raw, p, t)); }
  catch (err) {
    if (typeof console !== "undefined") console.log("[机场标签解析器] 已回退原始订阅: " + err.message);
    $done(raw);
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { transform: transform };
})();
