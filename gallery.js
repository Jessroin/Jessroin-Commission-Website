
(function () {
  var EXTS = ['jpg', 'png', 'webp'];
  var BATCH = 8, TTL = 10 * 60 * 1000;
  var memo = {}, manifestP = null;

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function loadImg(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.decoding = 'async';
      im.onload = function () {
        resolve(im.naturalWidth && im.naturalHeight ? { src: src, thumb: src, mid: src, w: im.naturalWidth, h: im.naturalHeight } : null);
      };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }

  function tryIndex(folder, i, hint) {
    var base = folder + '/' + pad(i) + '.';
    function all(list) {
      return Promise.all(list.map(function (e) { return loadImg(base + e); }))
        .then(function (rs) { return rs.filter(Boolean)[0] || null; });
    }
    if (!hint) return all(EXTS);
    return loadImg(base + hint).then(function (r) {
      return r || all(EXTS.filter(function (e) { return e !== hint; }));
    });
  }

  function scan(folder, max, out, start, hint, size) {
    size = size || BATCH;
    function batch(s) {
      if (s > max) return Promise.resolve();
      var end = Math.min(s + size - 1, max), ps = [], i;
      for (i = s; i <= end; i++) ps.push(tryIndex(folder, i, hint));
      return Promise.all(ps).then(function (rs) {
        for (var k = 0; k < rs.length; k++) {
          if (!rs[k]) return;
          out.push(rs[k]);
        }
        return batch(end + 1);
      });
    }
    if (start > 1) return batch(start);
    return tryIndex(folder, 1, null).then(function (first) {
      if (!first) return;
      out.push(first);
      hint = first.src.split('.').pop();
      return batch(2);
    });
  }

  function getManifest() {
    if (!manifestP) {
      manifestP = window.fetch
        ? fetch('images/manifest.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
        : Promise.resolve(null);
    }
    return manifestP;
  }

  function readCache(key) {
    try {
      var c = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (c && c.list && c.list.length && Date.now() - c.t < TTL) return c.list;
    } catch (e) {}
    return null;
  }
  function writeCache(key, list) {
    if (!list.length) return;
    try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), list: list })); } catch (e) {}
  }

  function findImages(folder, max) {
    max = max || 99;
    var key = 'jg2:' + folder + ':' + max;
    if (memo[key]) return memo[key];
    var cached = readCache(key);
    if (cached) return (memo[key] = Promise.resolve(cached));

    return (memo[key] = getManifest().then(function (m) {
      var e = m && m.folders && m.folders[folder], out = [];
      if (e && e.length) {
        out = e.slice(0, max).map(function (x) {
          return {
            src: folder + '/' + x.n,
            thumb: x.s ? folder + '/' + x.s : folder + '/' + x.n,
            mid: x.m ? folder + '/' + x.m : folder + '/' + x.n,
            w: x.w, h: x.h
          };
        });

        return scan(folder, max, out, out.length + 1, out[out.length - 1].src.split('.').pop(), 1).then(function () { return out; });
      }
      return scan(folder, max, out, 1, null).then(function () { return out; });
    }).then(function (out) {
      writeCache(key, out);
      return out;
    }));
  }

  window.JessGallery = { findImages: findImages };
})();
