/* ═══════════════════════════════════════════════════════════
   HMK 오렌지 멤버십 — 관리자 공통 모듈

   하는 일
     로그인 · 로그아웃, 화면 상단과 옆 메뉴 그리기,
     Supabase 호출, 숫자·날짜 다듬기, CSV 내려받기, 간단한 그래프.

   각 관리자 화면은 이 파일을 먼저 읽고 HMK_ADMIN 을 씁니다.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var C = window.HMK_CONFIG || {};
  var KEY = 'hmk_admin_session';

  /* ── 기본 도구 ────────────────────────────────────────── */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return (+n || 0).toLocaleString('ko-KR'); }
  function pct(a, b) { return b > 0 ? Math.round((a / b) * 1000) / 10 : 0; }

  function fmtPhone(p) {
    if (!p) return '';
    return String(p).replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
  }
  function fmtDate(s, withTime) {
    if (!s) return '—';
    var d = new Date(s), p = function (n) { return ('0' + n).slice(-2); };
    var base = d.getFullYear() + '. ' + p(d.getMonth() + 1) + '. ' + p(d.getDate());
    return withTime === false ? base : base + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function ago(s) {
    if (!s) return '';
    var diff = (Date.now() - new Date(s).getTime()) / 1000;
    if (diff < 60) return '방금';
    if (diff < 3600) return Math.floor(diff / 60) + '분 전';
    if (diff < 86400) return Math.floor(diff / 3600) + '시간 전';
    if (diff < 86400 * 30) return Math.floor(diff / 86400) + '일 전';
    return fmtDate(s, false);
  }

  /* ── 세션 ─────────────────────────────────────────────── */
  function session() {
    try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function setSession(v) {
    try {
      if (v) sessionStorage.setItem(KEY, JSON.stringify(v));
      else sessionStorage.removeItem(KEY);
    } catch (e) {}
  }

  function headers(extra) {
    var s = session();
    var h = {
      'Content-Type': 'application/json',
      'apikey': C.SUPABASE_ANON_KEY,
      'Authorization': 'Bearer ' + (s && s.access_token ? s.access_token : C.SUPABASE_ANON_KEY)
    };
    for (var k in (extra || {})) h[k] = extra[k];
    return h;
  }

  /* ── Supabase 호출 ────────────────────────────────────── */
  function api(path, opt) {
    opt = opt || {};
    return fetch(C.SUPABASE_URL + path, {
      method: opt.method || 'GET',
      headers: headers(opt.headers),
      body: opt.body ? JSON.stringify(opt.body) : undefined
    }).then(function (r) {
      if (r.status === 401 || r.status === 403) {
        setSession(null);
        location.reload();
        throw new Error('세션이 만료되었습니다');
      }
      if (!r.ok) {
        return r.text().then(function (t) { throw new Error(t || ('HTTP ' + r.status)); });
      }
      if (opt.raw) return r;
      /* 수정·삭제는 본문 없이 204 로 돌아옵니다. 그대로 json() 을 부르면 깨집니다. */
      if (r.status === 204) return null;
      return r.text().then(function (t) {
        if (!t) return null;
        try { return JSON.parse(t); } catch (e) { return t; }
      });
    });
  }

  var rest = function (table, qs) { return api('/rest/v1/' + table + (qs ? '?' + qs : '')); };
  var rpc = function (fn, args) { return api('/rest/v1/rpc/' + fn, { method: 'POST', body: args || {} }); };

  /* 표마다 기본키 이름이 달라서 특정 칼럼을 지정하지 않습니다 */
  function count(table, qs) {
    return api('/rest/v1/' + table + '?select=*' + (qs ? '&' + qs : ''),
      { headers: { 'Prefer': 'count=exact', 'Range': '0-0' }, raw: true })
      .then(function (r) {
        var cr = r.headers.get('content-range') || '';
        return +(cr.split('/')[1] || 0);
      });
  }

  /* ── 화면 뼈대 ────────────────────────────────────────── */
  var NAV = [
    ['admin.html', '대시보드', 'M3 10l7-6 7 6v8a1 1 0 01-1 1h-4v-5H8v5H4a1 1 0 01-1-1z'],
    ['admin-apps.html', '가입 신청', 'M4 3h9l4 4v10a1 1 0 01-1 1H4a1 1 0 01-1-1V4a1 1 0 011-1zm8 1v4h4'],
    ['admin-leads.html', '사전 알림', 'M10 3a5 5 0 015 5v3l2 3H3l2-3V8a5 5 0 015-5zm-2 13h4a2 2 0 11-4 0z'],
    ['admin-kpi.html', 'KPI 분석', 'M3 17V9m5 8V4m5 13v-6m5 6V7'],
    ['admin-settings.html', '설정 · 점검', 'M10 7a3 3 0 100 6 3 3 0 000-6zm7 3l2 1-1 3-2-.5a7 7 0 01-1.6 1l-.4 2h-4l-.4-2a7 7 0 01-1.6-1L5 14l-1-3 2-1-2-1 1-3 2 .5a7 7 0 011.6-1L9 3h4l.4 2a7 7 0 011.6 1L17 5l1 3z']
  ];

  function chrome(title) {
    var here = location.pathname.split('/').pop() || 'admin.html';
    var s = session();
    var menu = NAV.map(function (n) {
      var on = n[0] === here ? ' class="on"' : '';
      return '<a href="' + n[0] + '"' + on + '>'
        + '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="' + n[2] + '"/></svg>'
        + '<span>' + n[1] + '</span></a>';
    }).join('');

    return ''
      + '<div class="atop">'
      + '  <button class="aburger" id="aBurger" aria-label="메뉴" aria-expanded="false"><span></span><span></span><span></span></button>'
      + '  <a href="admin.html" class="alogo"><img src="assets/img/logo.png" alt="HMK 홀딩스그룹"></a>'
      + '  <span class="atitle">' + esc(title) + '</span>'
      + '  <div class="awho">'
      + '    <span>' + esc(s && s.email ? s.email : '') + '</span>'
      + '    <a href="index.html" target="_blank" rel="noopener" class="agoto">홈페이지 보기</a>'
      + '    <button id="aOut">로그아웃</button>'
      + '  </div>'
      + '</div>'
      + '<nav class="aside" id="aSide">' + menu + '</nav>';
  }

  /* ── 로그인 화면 ──────────────────────────────────────── */
  function loginScreen(mount, onDone) {
    mount.innerHTML = ''
      + '<div class="alogin">'
      + '  <div class="alogin-box">'
      + '    <img src="assets/img/logo.png" alt="HMK 홀딩스그룹" class="alogin-logo">'
      + '    <h1>오렌지 멤버십 관리자</h1>'
      + '    <p>등록된 관리자 계정으로 들어오십시오.</p>'
      + '    <form id="aLoginForm" novalidate>'
      + '      <div class="afield"><label for="ae">이메일</label>'
      + '        <input type="text" id="ae" autocomplete="username" inputmode="email" required></div>'
      + '      <div class="afield"><label for="ap">비밀번호</label>'
      + '        <input type="password" id="ap" autocomplete="current-password" required></div>'
      + '      <button type="submit" class="abtn abtn-p" style="width:100%">로그인</button>'
      + '      <div class="amsg" id="aLoginMsg" role="status" aria-live="polite"></div>'
      + '    </form>'
      + '  </div>'
      + '</div>';

    var f = $('#aLoginForm', mount);
    var m = $('#aLoginMsg', mount);

    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = $('#ae').value.trim();
      var pw = $('#ap').value;
      if (!email || !pw) { say(m, 'err', '이메일과 비밀번호를 모두 입력해 주십시오.'); return; }
      if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY) {
        say(m, 'err', 'assets/js/config.js 에 Supabase 정보가 아직 비어 있습니다.');
        return;
      }
      var btn = f.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = '확인 중…';

      fetch(C.SUPABASE_URL + '/auth/v1/token?grant_type=password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': C.SUPABASE_ANON_KEY },
        body: JSON.stringify({ email: email, password: pw })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          btn.disabled = false; btn.textContent = '로그인';
          if (!res.ok || !res.j.access_token) {
            say(m, 'err', '이메일 또는 비밀번호가 맞지 않습니다.');
            return;
          }
          setSession({
            access_token: res.j.access_token,
            email: (res.j.user && res.j.user.email) || email,
            at: Date.now()
          });
          onDone();
        })
        .catch(function () {
          btn.disabled = false; btn.textContent = '로그인';
          say(m, 'err', '연결에 실패했습니다. 잠시 후 다시 시도해 주십시오.');
        });
    });
  }

  function say(el, kind, text) {
    if (!el) return;
    el.className = 'amsg ' + (kind || '');
    el.innerHTML = text || '';
  }

  /* ── 시작 ─────────────────────────────────────────────── */
  function boot(opt) {
    var mount = $('#app');
    var shell = $('#shell');

    function enter() {
      mount.hidden = true;
      mount.innerHTML = '';
      shell.hidden = false;
      $('#chrome').innerHTML = chrome(opt.title);

      $('#aOut').addEventListener('click', function () {
        if (C.SUPABASE_URL) {
          fetch(C.SUPABASE_URL + '/auth/v1/logout', { method: 'POST', headers: headers() }).catch(function () {});
        }
        setSession(null);
        location.reload();
      });
      var bg = $('#aBurger');
      bg.addEventListener('click', function () {
        var on = $('#aSide').classList.toggle('on');
        bg.setAttribute('aria-expanded', on ? 'true' : 'false');
      });

      try { opt.start(); } catch (e) { console.error(e); }
    }

    if (session()) enter();
    else {
      shell.hidden = true;
      mount.hidden = false;
      loginScreen(mount, enter);
    }
  }

  /* ── CSV ──────────────────────────────────────────────── */
  function csv(rows, cols, filename) {
    var head = cols.map(function (c) { return c[1]; });
    var lines = [head.join(',')];
    rows.forEach(function (r) {
      lines.push(cols.map(function (c) {
        var v = typeof c[0] === 'function' ? c[0](r) : r[c[0]];
        v = v == null ? '' : String(v);
        return '"' + v.replace(/"/g, '""') + '"';
      }).join(','));
    });
    /* 엑셀에서 한글이 깨지지 않도록 BOM 을 붙입니다 */
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ── 그래프 (외부 라이브러리 없이 SVG 로 그립니다) ───── */
  function lineChart(el, series, labels, opt) {
    opt = opt || {};
    var W = 760, H = opt.height || 190, P = { t: 14, r: 10, b: 24, l: 40 };
    var all = series.reduce(function (a, s) { return a.concat(s.data); }, [0]);
    var max = Math.max.apply(null, all);
    max = max <= 4 ? 5 : Math.ceil(max * 1.15);
    var n = labels.length;
    var iw = W - P.l - P.r, ih = H - P.t - P.b;
    var X = function (i) { return P.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw); };
    var Y = function (v) { return P.t + ih - (v / max) * ih; };

    var grid = '', ticks = 4;
    for (var g = 0; g <= ticks; g++) {
      var v = Math.round(max * g / ticks), y = Y(v);
      grid += '<line class="g" x1="' + P.l + '" y1="' + y + '" x2="' + (W - P.r) + '" y2="' + y + '"/>'
        + '<text class="ty" x="' + (P.l - 8) + '" y="' + (y + 4) + '">' + num(v) + '</text>';
    }

    var paths = series.map(function (s, si) {
      var d = s.data.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' ');
      var area = '';
      if (si === 0 && opt.fill !== false) {
        area = '<path class="ar" d="' + d + ' L' + X(n - 1).toFixed(1) + ' ' + Y(0) + ' L' + X(0).toFixed(1) + ' ' + Y(0) + ' Z"/>';
      }
      var dots = s.data.map(function (v, i) {
        return '<circle class="dt" cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="2.6">'
          + '<title>' + esc(labels[i]) + ' · ' + esc(s.name) + ' ' + num(v) + '</title></circle>';
      }).join('');
      return area + '<path class="ln s' + si + '" d="' + d + '"/>'
        + '<g class="s' + si + '">' + dots + '</g>';
    }).join('');

    /* 눈금이 서로 겹치지 않도록 간격을 띄우고, 마지막 눈금 바로 앞은 건너뜁니다 */
    var every = Math.max(1, Math.ceil(n / 8));
    var xl = labels.map(function (t, i) {
      var last = i === n - 1;
      if (!last && (i % every || (n - 1 - i) < every * 0.6)) return '';
      return '<text class="tx" x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '">' + esc(t) + '</text>';
    }).join('');

    var legend = series.map(function (s, i) {
      return '<span class="lg s' + i + '"><i></i>' + esc(s.name) + '</span>';
    }).join('');

    el.innerHTML = '<div class="chart-legend">' + legend + '</div>'
      + '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img">'
      + grid + paths + xl + '</svg>';
  }

  function barList(el, rows, opt) {
    opt = opt || {};
    if (!rows || !rows.length) { el.innerHTML = '<p class="aempty-sm">기록이 아직 없습니다.</p>'; return; }
    var top = rows.slice(0, opt.limit || 10);
    var max = Math.max.apply(null, top.map(function (r) { return +r.n || 0; }).concat([1]));
    var sum = rows.reduce(function (a, r) { return a + (+r.n || 0); }, 0);
    el.innerHTML = '<ul class="blist">' + top.map(function (r) {
      var label = opt.label ? (opt.label[r.k] || r.k) : r.k;
      return '<li>'
        + '<span class="bk">' + esc(label) + '</span>'
        + '<span class="bb"><i style="width:' + ((+r.n || 0) / max * 100).toFixed(1) + '%"></i></span>'
        + '<span class="bn">' + num(r.n) + '<small>' + (sum ? pct(r.n, sum) : 0) + '%</small></span>'
        + '</li>';
    }).join('') + '</ul>';
  }

  /* ── 내보내기 ─────────────────────────────────────────── */
  window.HMK_ADMIN = {
    $: $, $$: $$, esc: esc, num: num, pct: pct,
    fmtPhone: fmtPhone, fmtDate: fmtDate, ago: ago,
    session: session, headers: headers,
    api: api, rest: rest, rpc: rpc, count: count,
    boot: boot, say: say, csv: csv,
    lineChart: lineChart, barList: barList,
    ready: !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY),
    cfg: C
  };
})();
