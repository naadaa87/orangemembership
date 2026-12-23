/* 관리자 — 가입 신청 */
(function () {
  'use strict';
  var A = window.HMK_ADMIN;
  var $ = A.$, $$ = A.$$, esc = A.esc, num = A.num;

  var PER = 25;
  var page = 0, total = 0, rows = [], openId = null;

  var ST = {
    pending: '접수', contacted: '연락완료', paid: '결제확인',
    active: '가입완료', hold: '보류', cancelled: '취소', spam: '스팸'
  };
  var TYPE = { personal: '개인', business: '사업자' };
  var PAY = { undecided: '상담 후 결정', card: '카드', transfer: '계좌이체', store: '매장 방문' };
  var INT = {
    market: '창고마켓', storage: '공유창고', live: '라이브',
    online: '온라인몰', partner: '제휴', biz: '사업자'
  };

  /* ── 조건 ─────────────────────────────────────────────── */
  function filters() {
    var p = [];
    var q = $('#q').value.trim();
    if (q) {
      var digits = q.replace(/[^0-9]/g, '');
      var parts = ['name.ilike.*' + q + '*', 'app_no.ilike.*' + q + '*'];
      if (digits.length >= 3) parts.push('phone.ilike.*' + digits + '*');
      p.push('or=(' + parts.join(',') + ')');
    }
    if ($('#fStatus').value) p.push('status=eq.' + $('#fStatus').value);
    if ($('#fType').value) p.push('join_type=eq.' + $('#fType').value);
    if ($('#fRegion').value) p.push('region=eq.' + encodeURIComponent($('#fRegion').value));
    return p;
  }

  function load() {
    var p = filters();
    p.push('select=*');
    p.push('order=' + $('#fSort').value);

    A.api('/rest/v1/membership_applications?' + p.join('&'), {
      headers: { 'Prefer': 'count=exact', 'Range': (page * PER) + '-' + (page * PER + PER - 1) },
      raw: true
    }).then(function (r) {
      var cr = r.headers.get('content-range') || '';
      total = +(cr.split('/')[1] || 0);
      return r.json();
    }).then(function (data) {
      rows = data || [];
      render();
      pager();
    }).catch(function (e) {
      console.error(e);
      A.say($('#listMsg'), 'err', '목록을 불러오지 못했습니다. 설정 · 점검에서 연결 상태를 확인해 주십시오.');
    });
  }

  function pager() {
    var last = Math.max(0, Math.ceil(total / PER) - 1);
    $('#pageInfo').textContent = total
      ? ((page * PER + 1) + '–' + Math.min(total, (page + 1) * PER) + ' / 전체 ' + num(total) + '건')
      : '0건';
    $('#prev').disabled = page <= 0;
    $('#next').disabled = page >= last;
  }

  /* ── 목록 ─────────────────────────────────────────────── */
  function render() {
    var tb = $('#rows');
    $('#empty').hidden = !!rows.length;

    tb.innerHTML = rows.map(function (r) {
      var tags = (r.interest || '').split(',').filter(Boolean)
        .map(function (k) { return '<span>' + esc(INT[k] || k) + '</span>'; }).join('');
      var opts = Object.keys(ST).map(function (k) {
        return '<option value="' + k + '"' + (k === r.status ? ' selected' : '') + '>' + ST[k] + '</option>';
      }).join('');

      var main = '<tr data-row="' + r.id + '"' + (openId === r.id ? ' class="open"' : '') + '>'
        + '<td class="mono nw">' + esc(r.app_no || '') + '</td>'
        + '<td class="nm nw">' + esc(r.name)
        + (r.join_type === 'business' && r.biz_name
          ? '<br><span style="font-size:12px;font-weight:400;color:var(--mute)">' + esc(r.biz_name) + '</span>' : '')
        + '</td>'
        + '<td class="mono nw"><a href="tel:' + esc(r.phone) + '" style="color:var(--navy)">'
        + esc(A.fmtPhone(r.phone)) + '</a></td>'
        + '<td class="nw">' + esc(TYPE[r.join_type] || r.join_type)
        + (r.family_count ? '<br><span style="font-size:12px;color:var(--mute)">가족 ' + r.family_count + '</span>' : '')
        + '</td>'
        + '<td class="nw">' + esc(r.region || '—') + '</td>'
        + '<td class="tags">' + (tags || '—') + '</td>'
        + '<td class="nw"><select data-st="' + r.id + '">' + opts + '</select></td>'
        + '<td class="nw" title="' + esc(A.fmtDate(r.created_at)) + '">' + esc(A.ago(r.created_at)) + '</td>'
        + '<td class="nw"><button class="rowbtn" data-open="' + r.id + '">'
        + (openId === r.id ? '접기' : '자세히') + '</button></td>'
        + '</tr>';

      return main + (openId === r.id ? detail(r) : '');
    }).join('');

    $$('select[data-st]').forEach(function (sel) {
      sel.addEventListener('change', function () { changeStatus(sel); });
    });
    $$('button[data-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        openId = (openId === +b.dataset.open) ? null : +b.dataset.open;
        render();
      });
    });
    $$('button[data-save]').forEach(function (b) {
      b.addEventListener('click', function () { saveMemo(+b.dataset.save); });
    });
  }

  /* ── 상세 ─────────────────────────────────────────────── */
  function detail(r) {
    function cell(k, v) {
      return '<div><dt>' + esc(k) + '</dt><dd' + (v ? '' : ' class="none"')
        + '>' + esc(v || '없음') + '</dd></div>';
    }
    var g = [
      cell('신청번호', r.app_no),
      cell('가입 형태', TYPE[r.join_type] || r.join_type),
      cell('연회비 결제', PAY[r.pay_method] || r.pay_method),
      cell('생년', r.birth_year ? r.birth_year + '년' : '')
    ];
    if (r.join_type === 'business') {
      g.push(cell('상호', r.biz_name));
      g.push(cell('사업자등록번호', r.biz_no
        ? String(r.biz_no).replace(/^(\d{3})(\d{2})(\d{5})$/, '$1-$2-$3') : ''));
    } else {
      g.push(cell('가족 등록', r.family_count ? r.family_count + '명' : '없음'));
    }
    g.push(cell('추천인', r.referrer_name));
    g.push(cell('마케팅 수신', r.agree_marketing ? '동의함' : '동의 안 함'));
    g.push(cell('유입 경로', [r.utm_source, r.utm_medium, r.utm_campaign].filter(Boolean).join(' / ')
      || r.ref_host || '직접 유입'));
    g.push(cell('처음 들어온 페이지', r.landing_page));
    g.push(cell('접수', A.fmtDate(r.created_at)));
    g.push(cell('연락', r.contacted_at ? A.fmtDate(r.contacted_at) : ''));
    g.push(cell('가입 완료', r.activated_at ? A.fmtDate(r.activated_at) : ''));

    var memo = r.memo
      ? '<p style="margin:0 0 16px;padding:12px 14px;background:#fff;border:1px solid var(--line);'
        + 'border-radius:9px;font-size:14px;line-height:1.7;color:var(--body)">'
        + '<b style="color:var(--ink)">신청자가 남긴 말</b><br>' + esc(r.memo) + '</p>'
      : '';

    return '<tr class="detail"><td colspan="9"><div class="dpanel">'
      + '<dl class="dgrid">' + g.join('') + '</dl>'
      + memo
      + '<div class="dnote">'
      + '<textarea data-memo="' + r.id + '" placeholder="관리자 메모 — 신청자에게 보이지 않습니다">'
      + esc(r.admin_memo || '') + '</textarea>'
      + '<button class="abtn abtn-sm" data-save="' + r.id + '" type="button">메모 저장</button>'
      + '</div></td></tr>';
  }

  /* ── 변경 ─────────────────────────────────────────────── */
  function changeStatus(sel) {
    var id = +sel.dataset.st, v = sel.value;
    sel.disabled = true;
    A.api('/rest/v1/membership_applications?id=eq.' + id, {
      method: 'PATCH',
      headers: { 'Prefer': 'return=minimal' },
      body: { status: v }
    }).then(function () {
      sel.disabled = false;
      var r = rows.filter(function (x) { return x.id === id; })[0];
      if (r) r.status = v;
      A.say($('#listMsg'), 'ok', '상태를 "' + ST[v] + '"(으)로 바꿨습니다.');
      stats();
    }).catch(function (e) {
      console.error(e);
      sel.disabled = false;
      A.say($('#listMsg'), 'err', '상태를 바꾸지 못했습니다.');
    });
  }

  function saveMemo(id) {
    var ta = $('textarea[data-memo="' + id + '"]');
    var btn = $('button[data-save="' + id + '"]');
    btn.disabled = true; btn.textContent = '저장 중…';
    A.api('/rest/v1/membership_applications?id=eq.' + id, {
      method: 'PATCH',
      headers: { 'Prefer': 'return=minimal' },
      body: { admin_memo: ta.value.slice(0, 2000) || null }
    }).then(function () {
      btn.disabled = false; btn.textContent = '저장됨';
      setTimeout(function () { btn.textContent = '메모 저장'; }, 1600);
      var r = rows.filter(function (x) { return x.id === id; })[0];
      if (r) r.admin_memo = ta.value;
    }).catch(function () {
      btn.disabled = false; btn.textContent = '메모 저장';
      A.say($('#listMsg'), 'err', '메모를 저장하지 못했습니다.');
    });
  }

  /* ── 요약 ─────────────────────────────────────────────── */
  function stats() {
    A.rpc('kpi_summary', { p_days: 30 }).then(function (s) {
      $('#appStats').innerHTML = [
        ['전체 신청', s.app_total, '건', true],
        ['처리 대기', s.app_pending, '건'],
        ['연락 완료', s.app_contacted, '건'],
        ['결제 확인', s.app_paid, '건'],
        ['가입 완료', s.app_active, '명'],
        ['사업자 신청', s.app_business, '건']
      ].map(function (k) {
        return '<div class="kpi' + (k[3] ? ' hl' : '') + '">'
          + '<div class="k">' + k[0] + '</div>'
          + '<div class="v">' + num(k[1]) + '<small>' + k[2] + '</small></div></div>';
      }).join('');
    }).catch(function () {});
  }

  function fillRegions() {
    A.rest('membership_applications', 'select=region&status=neq.spam&limit=2000')
      .then(function (d) {
        var set = {};
        (d || []).forEach(function (r) { if (r.region) set[r.region] = 1; });
        var sel = $('#fRegion');
        Object.keys(set).sort().forEach(function (k) {
          var o = document.createElement('option');
          o.value = k; o.textContent = k;
          sel.appendChild(o);
        });
      }).catch(function () {});
  }

  /* ── CSV ──────────────────────────────────────────────── */
  function download() {
    var p = filters();
    p.push('select=*');
    p.push('order=created_at.desc');
    p.push('limit=5000');
    A.api('/rest/v1/membership_applications?' + p.join('&')).then(function (d) {
      A.csv(d || [], [
        ['app_no', '신청번호'],
        ['name', '이름'],
        [function (r) { return A.fmtPhone(r.phone); }, '연락처'],
        [function (r) { return TYPE[r.join_type] || r.join_type; }, '가입형태'],
        ['biz_name', '상호'],
        ['biz_no', '사업자등록번호'],
        ['family_count', '가족수'],
        ['region', '지역'],
        [function (r) { return (r.interest || '').split(',').filter(Boolean)
          .map(function (k) { return INT[k] || k; }).join(' / '); }, '관심'],
        [function (r) { return PAY[r.pay_method] || r.pay_method; }, '결제희망'],
        ['referrer_name', '추천인'],
        [function (r) { return ST[r.status] || r.status; }, '상태'],
        [function (r) { return r.agree_marketing ? 'Y' : 'N'; }, '마케팅수신'],
        ['utm_source', '유입경로'],
        ['utm_campaign', '캠페인'],
        ['memo', '신청자메모'],
        ['admin_memo', '관리자메모'],
        [function (r) { return A.fmtDate(r.created_at); }, '접수일시'],
        [function (r) { return r.contacted_at ? A.fmtDate(r.contacted_at) : ''; }, '연락일시'],
        [function (r) { return r.activated_at ? A.fmtDate(r.activated_at) : ''; }, '가입완료일시']
      ], '오렌지멤버십_가입신청_' + new Date().toISOString().slice(0, 10) + '.csv');
      A.say($('#listMsg'), 'ok', num((d || []).length) + '건을 내려받았습니다.');
    }).catch(function () {
      A.say($('#listMsg'), 'err', '내려받기에 실패했습니다.');
    });
  }

  /* ── 시작 ─────────────────────────────────────────────── */
  A.boot({
    title: '가입 신청',
    start: function () {
      var t;
      $('#q').addEventListener('input', function () {
        clearTimeout(t);
        t = setTimeout(function () { page = 0; openId = null; load(); }, 300);
      });
      ['#fStatus', '#fType', '#fRegion', '#fSort'].forEach(function (s) {
        $(s).addEventListener('change', function () { page = 0; openId = null; load(); });
      });
      $('#prev').addEventListener('click', function () { if (page > 0) { page--; openId = null; load(); } });
      $('#next').addEventListener('click', function () { page++; openId = null; load(); });
      $('#btnReload').addEventListener('click', function () { load(); stats(); });
      $('#btnCsv').addEventListener('click', download);

      fillRegions();
      stats();
      load();
    }
  });
})();
