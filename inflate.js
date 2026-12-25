(function () {
  'use strict';
  var LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  var DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

  function inflateZlib(src) {
    if (src.length < 6 || (src[0] & 15) !== 8 || ((src[0] << 8) + src[1]) % 31 !== 0) {
      throw new Error('bad zlib header');
    }
    if (src[1] & 32) throw new Error('unsupported dict');
    var pos = 2, bitbuf = 0, bitcnt = 0;

    function bits(n) {
      while (bitcnt < n) {
        bitbuf |= src[pos++] << bitcnt;
        bitcnt += 8;
      }
      var v = bitbuf & ((1 << n) - 1);
      bitbuf >>>= n;
      bitcnt -= n;
      return v;
    }

    function build(lens) {
      var counts = new Uint16Array(16), offs = new Uint16Array(16), syms = new Uint16Array(lens.length), i, sum = 0;
      for (i = 0; i < lens.length; i++) counts[lens[i]]++;
      counts[0] = 0;
      for (i = 1; i < 16; i++) {
        offs[i] = sum;
        sum += counts[i];
      }
      for (i = 0; i < lens.length; i++) {
        if (lens[i]) syms[offs[lens[i]]++] = i;
      }
      return { counts: counts, syms: syms };
    }

    function decode(h) {
      var code = 0, first = 0, index = 0;
      for (var len = 1; len < 16; len++) {
        code |= bits(1);
        var count = h.counts[len];
        if (code - first < count) return h.syms[index + code - first];
        index += count;
        first = (first + count) << 1;
        code <<= 1;
      }
      throw new Error('bad huffman code');
    }

    var out = new Uint8Array(262144), olen = 0;
    function push(b) {
      if (olen >= out.length) {
        var n = new Uint8Array(out.length * 2);
        n.set(out);
        out = n;
      }
      out[olen++] = b;
    }

    var FL = null, FD = null;
    while (true) {
      var bfinal = bits(1), btype = bits(2), i;
      if (btype === 0) {
        pos -= bitcnt >> 3;
        bitbuf = 0;
        bitcnt = 0;
        var blen = src[pos] | (src[pos + 1] << 8);
        pos += 4;
        for (i = 0; i < blen; i++) push(src[pos++]);
      } else {
        var lit, dist;
        if (btype === 1) {
          if (!FL) {
            var fl = new Array(288), fd = new Array(32), j;
            for (j = 0; j < 288; j++) fl[j] = j < 144 ? 8 : j < 256 ? 9 : j < 280 ? 7 : 8;
            for (j = 0; j < 32; j++) fd[j] = 5;
            FL = build(fl);
            FD = build(fd);
          }
          lit = FL;
          dist = FD;
        } else if (btype === 2) {
          var hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4, k;
          var cl = new Array(19);
          for (k = 0; k < 19; k++) cl[k] = 0;
          for (k = 0; k < hclen; k++) cl[ORDER[k]] = bits(3);
          var ch = build(cl);
          var lens = new Array(hlit + hdist), idx = 0;
          while (idx < lens.length) {
            var sym = decode(ch);
            if (sym < 16) {
              lens[idx++] = sym;
            } else if (sym === 16) {
              var rep = 3 + bits(2), pv = lens[idx - 1];
              while (rep-- && idx < lens.length) lens[idx++] = pv;
            } else if (sym === 17) {
              var r2 = 3 + bits(3);
              while (r2-- && idx < lens.length) lens[idx++] = 0;
            } else {
              var r3 = 11 + bits(7);
              while (r3-- && idx < lens.length) lens[idx++] = 0;
            }
          }
          lit = build(lens.slice(0, hlit));
          dist = build(lens.slice(hlit));
        } else {
          throw new Error('bad block type');
        }
        while (true) {
          var s = decode(lit);
          if (s < 256) {
            push(s);
          } else if (s === 256) {
            break;
          } else {
            s -= 257;
            var l = LBASE[s] + bits(LEXT[s]);
            var ds = decode(dist);
            var d = DBASE[ds] + bits(DEXT[ds]);
            var start = olen - d;
            for (var q = 0; q < l; q++) push(out[start + q]);
          }
        }
      }
      if (bfinal) break;
    }
    return out.slice(0, olen);
  }

  window.inflateZlib = inflateZlib;
})();