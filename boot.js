(function () {
  'use strict';
  var PARTS = 4, TOTAL = 144581, FNV = 3221227853;
  var loading = document.getElementById('loading');

  function fail(msg) {
    if (!loading) return;
    loading.innerHTML = '<div class="spark">✦</div><div>' + msg + '</div><small><a href="javascript:location.reload()" style="color:#FFE58C;">点这里再试一次</a></small>';
  }

  function tryNative(bytes) {
    if (!window.DecompressionStream) return Promise.reject(new Error('no api'));
    try {
      var ds = new DecompressionStream('deflate');
      var writer = ds.writable.getWriter();
      writer.write(bytes).then(function () { return writer.close(); }).catch(function () {});
      return new Response(ds.readable).arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
    } catch (e) {
      return Promise.reject(e);
    }
  }

  function inflateAll(bytes) {
    return tryNative(bytes).catch(function () {
      if (typeof window.inflateZlib === 'function') return window.inflateZlib(bytes);
      throw new Error('no inflater');
    });
  }

  function toText(raw) {
    if (window.TextDecoder) return new TextDecoder('utf-8').decode(raw);
    var s = '', step = 8192;
    for (var i = 0; i < raw.length; i += step) {
      s += String.fromCharCode.apply(null, raw.subarray(i, i + step));
    }
    return decodeURIComponent(escape(s));
  }

  var jobs = [];
  for (var i = 1; i <= PARTS; i++) {
    (function (name) {
      jobs.push(fetch(name, { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }));
    })('parts/d0' + i + '.txt');
  }

  Promise.all(jobs).then(function (list) {
    var b64 = list.join('').replace(/\s+/g, '');
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
    return inflateAll(bytes);
  }).then(function (raw) {
    if (raw.length !== TOTAL) throw new Error('size');
    var h = 2166136261;
    for (var j = 0; j < raw.length; j++) {
      h ^= raw[j];
      h = Math.imul(h, 16777619);
    }
    if ((h >>> 0) !== FNV) throw new Error('hash');
    var html = toText(raw);
    document.open();
    document.write(html);
    document.close();
  }).catch(function () {
    fail('贺卡没加载出来，可能是网络开了个小差');
  });
})();