// ==UserScript==
// @name         手机元素拾取器
// @namespace    https://github.com/xiese/mobile-picker
// @version      1.0.0
// @description  点一下页面元素，直接拿到选择器 / class / id / 文本，一键复制发给 AI
// @author       小灵儿
// @match        *://*/*
// @grant        none
// @run-at       document-idle
// @noframes
// ==/UserScript==

// 用法：打开任意网页，右下角半透明小圆点 🔍，点它进入拾取模式，
// 手指按住要查的元素，松手会弹出它的名字和选择器。
// 再点一下红色按钮退出，不影响正常浏览。

try {
/* ============================================================
 * 手机端元素拾取器（mobile element picker）
 * 用途：在手机上点一下页面里的元素，直接拿到「标签 / class / id /
 *       文本 / CSS 选择器」，可以一键复制发给 AI，让它按名字去改。
 *
 * 接入：
 *   <script src="mobile-inspector.js"></script>
 *   ——建议只在调试时加载，例如：
 *   if (location.search.indexOf('debug=1') > -1) {
 *     var s = document.createElement('script');
 *     s.src = '/static/mobile-inspector.js';
 *     document.body.appendChild(s);
 *   }
 *
 * 书写：小灵儿 2026-12-09
 * ============================================================ */
(function () {
  if (window.__MI_READY__) return;
  window.__MI_READY__ = true;

  var Z = 2147483647;
  var FONT =
    'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;';
  var on = false;
  var current = null;   // 当前高亮的元素
  var blockNextClick = false;

  /* ---------------- 样式 ---------------- */
  var css = document.createElement('style');
  css.textContent =
    '#__mi_btn{position:fixed;z-index:' + Z + ';right:14px;bottom:14px;width:46px;height:46px;' +
    'border-radius:50%;background:rgba(20,20,22,.55);color:#fff;font-size:20px;display:flex;align-items:center;opacity:.55;' +
    'justify-content:center;box-shadow:0 3px 14px rgba(0,0,0,.45);user-select:none;-webkit-user-select:none;' +
    '-webkit-tap-highlight-color:transparent;transition:transform .15s,background .15s,opacity .15s;' + FONT + '}' +
    '#__mi_btn:active,#__mi_btn.__mi_on{opacity:1;}' +
    '#__mi_btn.__mi_on{background:#ff3b30;transform:scale(1.08);}' +
    '#__mi_hl{position:fixed;z-index:' + (Z - 1) + ';pointer-events:none;border:2px solid #ff3b30;' +
    'background:rgba(255,59,48,.13);box-sizing:border-box;display:none;border-radius:3px;}' +
    '#__mi_panel{position:fixed;z-index:' + Z + ';left:8px;right:8px;bottom:72px;max-height:62vh;overflow:auto;' +
    'background:rgba(22,22,24,.97);color:#f2f2f7;border-radius:14px;padding:14px;font-size:13px;line-height:1.62;' +
    'display:none;word-break:break-all;box-shadow:0 8px 34px rgba(0,0,0,.55);' + FONT + '}' +
    '#__mi_panel .mi-x{position:absolute;right:4px;top:2px;padding:8px 12px;color:#8e8e93;font-size:17px;}' +
    '#__mi_panel .mi-tag{color:#7fd7ff;font-size:15px;font-weight:600;padding-right:30px;}' +
    '#__mi_panel .mi-row{margin-top:7px;}' +
    '#__mi_panel .mi-k{display:inline-block;min-width:54px;color:#8e8e93;font-size:12px;}' +
    '#__mi_panel .mi-sel{color:#30d158;}' +
    '#__mi_panel .mi-act{margin-top:13px;display:flex;gap:8px;}' +
    '#__mi_panel .mi-bt{flex:1;padding:9px 0;text-align:center;border-radius:9px;background:#2c2c2e;color:#fff;font-size:13px;}' +
    '#__mi_panel .mi-bt.blue{background:#0a84ff;}' +
    '#__mi_panel .mi-bt:active{opacity:.65;}';
  document.documentElement.appendChild(css);

  /* ---------------- UI ---------------- */
  var btn = document.createElement('div');
  btn.id = '__mi_btn';
  btn.textContent = '🔍';

  var hl = document.createElement('div');
  hl.id = '__mi_hl';

  var panel = document.createElement('div');
  panel.id = '__mi_panel';
  panel.innerHTML = '<div class="mi-x">✕</div><div class="mi-body"></div>';

  function mount() {
    if (!document.body) return;
    document.body.appendChild(hl);
    document.body.appendChild(panel);
    document.body.appendChild(btn);
  }
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);

  var body = panel.querySelector('.mi-body');
  var xBtn = panel.querySelector('.mi-x');

  /* ---------------- 选择器生成 ---------------- */
  function sameClass(a, aa) {
    var b = classList(a);
    if (b.length !== aa.length) return false;
    for (var i = 0; i < aa.length; i++) if (b.indexOf(aa[i]) < 0) return false;
    return true;
  }

  // 短选择器：最多 3 段、优先 class/id，给人看的那一版
  function shortSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + escapeSel(el.id);
    var segs = [];
    var cur = el;
    var guard = 0;
    while (cur && cur.nodeType === 1 && guard++ < 8 && segs.length < 3) {
      var tag = cur.nodeName.toLowerCase();
      if (tag === 'body' || tag === 'html') break;
      if (cur.id) { segs.unshift('#' + escapeSel(cur.id)); break; }
      var cls = classList(cur);
      var seg = tag;
      if (cls.length) {
        seg += '.' + cls.map(escapeSel).join('.');
      } else {
        // 没有 class 才需要靠位置区分
        var par0 = cur.parentElement;
        if (par0) {
          var same0 = 0, idx0 = 0;
          for (var i0 = 0; i0 < par0.children.length; i0++) {
            var s0 = par0.children[i0];
            if (s0.nodeName === cur.nodeName) { same0++; if (s0 === cur) idx0 = same0; }
          }
          if (same0 > 1) seg += ':nth-of-type(' + idx0 + ')';
        }
      }
      segs.unshift(seg);
      cur = cur.parentElement;
    }
    return segs.join(' > ');
  }

  // 完整路径：从 body 一路带位置，定位用
  function selectorOf(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + escapeSel(el.id);
    var parts = [];
    var cur = el;
    var guard = 0;
    while (cur && cur.nodeType === 1 && guard++ < 10) {
      if (cur.id) { parts.unshift('#' + escapeSel(cur.id)); break; }
      var tag = cur.nodeName.toLowerCase();
      if (tag === 'body' || tag === 'html') { parts.unshift(tag); break; }
      var seg = tag;
      var cls = classList(cur);
      if (cls.length) seg += '.' + cls.map(escapeSel).join('.');
      var par = cur.parentElement;
      if (par) {
        var same = 0, idx = 0;
        for (var i = 0; i < par.children.length; i++) {
          var sib = par.children[i];
          if (sib.nodeName === cur.nodeName) { same++; if (sib === cur) idx = same; }
        }
        var needIdx = same > 1;
        if (needIdx && cls.length) {
          needIdx = false;
          for (var k = 0; k < par.children.length; k++) {
            var s2 = par.children[k];
            if (s2 !== cur && s2.nodeName === cur.nodeName && sameClass(s2, cls)) { needIdx = true; break; }
          }
        }
        if (needIdx) seg += ':nth-of-type(' + idx + ')';
      }
      parts.unshift(seg);
      cur = par;
    }
    return parts.join(' > ');
  }

  function classList(el) {
    var raw = el.getAttribute && el.getAttribute('class');
    if (!raw) return [];
    return raw.trim().split(/\s+/).filter(function (c) {
      return c && !/^(active|hover|selected|open|show|on|current|focus)$/i.test(c);
    }).slice(0, 4);
  }

  function escapeSel(s) {
    return String(s).replace(/([^\w\-\u4e00-\u9fa5])/g, '\\$1');
  }

  /* ---------------- 高亮 ---------------- */
  function highlight(el) {
    current = el;
    var r = el.getBoundingClientRect();
    hl.style.display = 'block';
    hl.style.left = r.left + 'px';
    hl.style.top = r.top + 'px';
    hl.style.width = r.width + 'px';
    hl.style.height = r.height + 'px';
  }
  function unhighlight() { hl.style.display = 'none'; }

  /* ---------------- 过滤自身 UI ---------------- */
  function pickable(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el === btn || el === panel || el === hl) return null;
    if (panel.contains && panel.contains(el)) return null;
    if (el === document.documentElement || el === document.body) return null;
    return el;
  }

  /* ---------------- 面板 ---------------- */
  function textOf(el) {
    var t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    return t.length > 46 ? t.slice(0, 46) + '…' : (t || '（空）');
  }

  function showInfo(el) {
    var tag = el.nodeName.toLowerCase();
    var id = el.id || '';
    var cls = classList(el);
    var sel = shortSelector(el);
    var full = selectorOf(el);
    var par = el.parentElement;
    var parDesc = par ? par.nodeName.toLowerCase() + (par.id ? '#' + par.id : '') +
      (classList(par).length ? '.' + classList(par).join('.') : '') +
      '（共 ' + par.children.length + ' 个子元素）' : '—';

    body.innerHTML =
      '<div class="mi-tag">&lt;' + esc(tag) + (id ? '#' + esc(id) : '') +
        (cls.length ? '.' + esc(cls.join('.')) : '') + '&gt;</div>' +
      '<div class="mi-row"><span class="mi-k">选择器</span><span class="mi-sel">' + esc(sel) + '</span></div>' +
      '<div class="mi-row"><span class="mi-k">class</span>' + (cls.length ? esc(cls.join(' ')) : '—') + '</div>' +
      '<div class="mi-row"><span class="mi-k">id</span>' + (id ? esc(id) : '—') + '</div>' +
      '<div class="mi-row"><span class="mi-k">文本</span>' + esc(textOf(el)) + '</div>' +
      '<div class="mi-row"><span class="mi-k">父级</span>' + esc(parDesc) + '</div>' +
      '<div class="mi-act">' +
        '<div class="mi-bt blue" data-mi="copy">复制选择器</div>' +
        '<div class="mi-bt" data-mi="copyall">复制给 AI</div>' +
      '</div>';

    panel.style.display = 'block';
    panel.__miTarget = { el: el, sel: sel, full: full, tag: tag, id: id, cls: cls };

    body.querySelector('[data-mi="copy"]').onclick = function (e) {
      e.stopPropagation();
      toast(copyText(sel) ? '已复制选择器' : '复制失败，请长按选择');
    };
    body.querySelector('[data-mi="copyall"]').onclick = function (e) {
      e.stopPropagation();
      var t =
        '页面元素：<' + tag + (id ? '#' + id : '') + (cls.length ? '.' + cls.join('.') : '') + '>\n' +
        '选择器：' + sel + '\n' +
        '完整路径：' + full + '\n' +
        '父级：' + parDesc + '\n' +
        '文本：' + textOf(el) + '\n' +
        '问题：（这里写你看到的问题，比如「这个太靠左了」「背景色不对」）';
      toast(copyText(t) ? '已复制，粘给 AI 就行' : '复制失败，请长按选择');
    };
  }

  function esc(s) {
    return String(s).replace(/[&<>]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c];
    });
  }

  /* ---------------- 复制 ---------------- */
  function copyText(text) {
    var ok = false;
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-2000px;left:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { ok = false; }
    if (!ok && navigator.clipboard && navigator.clipboard.writeText) {
      try { navigator.clipboard.writeText(text); ok = true; } catch (e2) {}
    }
    if (!ok) fallbackCopy(text);   // 复制失败就弹一个可长按选中的框，别让人干瞪眼
    return ok;
  }

  // 兜底：弹一个已全选的文本框，用户长按「全选→复制」即可
  function fallbackCopy(text) {
    var box = document.createElement('textarea');
    box.value = text;
    box.readOnly = false;
    box.style.cssText =
      'position:fixed;z-index:' + (Z + 1) + ';left:8%;top:22%;width:84%;height:26vh;' +
      'background:#fff;color:#111;font-size:14px;line-height:1.5;padding:12px;border-radius:12px;' +
      'border:0;box-shadow:0 12px 40px rgba(0,0,0,.6);' + FONT;
    document.body.appendChild(box);
    try { box.focus(); box.setSelectionRange(0, text.length); } catch (e) {}
    setTimeout(function () {
      document.addEventListener('touchstart', function close(ev) {
        if (ev.target !== box) {
          box.remove();
          document.removeEventListener('touchstart', close, true);
        }
      }, true);
    }, 400);
    toast('已弹出文字框：长按全选复制');
  }

  /* ---------------- 轻提示 ---------------- */
  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.style.cssText =
        'position:fixed;z-index:' + Z + ';left:50%;top:16%;transform:translateX(-50%);' +
        'background:rgba(0,0,0,.85);color:#fff;padding:9px 16px;border-radius:20px;font-size:13px;' +
        'pointer-events:none;opacity:0;transition:opacity .2s;' + FONT;
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.opacity = '0'; }, 1500);
  }

  /* ---------------- 模式切换 ---------------- */
  function setMode(v) {
    on = !!v;
    btn.className = on ? '__mi_on' : '';
    btn.textContent = on ? '✕' : '🔍';
    if (!on) { unhighlight(); panel.style.display = 'none'; current = null; }
  }

  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    setMode(!on);
    if (on) toast('拾取模式：点元素看名字');
  });

  xBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    panel.style.display = 'none';
  });

  /* ---------------- 事件：触摸 ---------------- */
  var startPt = null;

  document.addEventListener('touchstart', function (e) {
    if (!on) return;
    var t = e.touches[0];
    startPt = { x: t.clientX, y: t.clientY, moved: false };
    var el = pickable(document.elementFromPoint(t.clientX, t.clientY));
    if (el) highlight(el);
  }, { capture: true, passive: true });

  document.addEventListener('touchmove', function (e) {
    if (!on || !startPt) return;
    var t = e.touches[0];
    if (Math.abs(t.clientX - startPt.x) > 10 || Math.abs(t.clientY - startPt.y) > 10) {
      startPt.moved = true;
      unhighlight();
    } else {
      var el = pickable(document.elementFromPoint(t.clientX, t.clientY));
      if (el) highlight(el);
    }
  }, { capture: true, passive: true });

  document.addEventListener('touchend', function (e) {
    if (!on) return;
    var st = startPt;
    startPt = null;
    if (!st || st.moved) return;
    var t = e.changedTouches[0];
    var el = pickable(document.elementFromPoint(t.clientX, t.clientY));
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    blockNextClick = true;
    showInfo(el);
    highlight(el);
  }, { capture: true, passive: false });

  /* ---------------- 事件：鼠标 / 点击（桌面调试也用） ---------------- */
  document.addEventListener('mousemove', function (e) {
    if (!on) return;
    var el = pickable(e.target);
    if (el) highlight(el);
  }, true);

  document.addEventListener('click', function (e) {
    if (!on) return;
    if (blockNextClick) { blockNextClick = false; e.preventDefault(); e.stopPropagation(); return; }
    var el = pickable(e.target);
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    showInfo(el);
    highlight(el);
  }, true);

  /* ---------------- 滚动时跟随 ---------------- */
  window.addEventListener('scroll', function () {
    if (on && current && panel.style.display === 'none') highlight(current);
  }, { passive: true });
})();

} catch (e) {
  if (window.console) console.warn('[元素拾取器] 注入失败：', e && e.message);
}
