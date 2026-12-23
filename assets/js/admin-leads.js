/* 관리자 — 사전 알림 신청 */
(function () {
  'use strict';
  var A = window.HMK_ADMIN;
  var $ = A.$, $$ = A.$$, esc = A.esc, num = A.num;

  var PER = 25;
  var page = 0, total = 0, rows = [];

  var ST = { new: '신규', contacted: '연락완료', hold: '보류', done: '처리완료', spam: '스팸' };
  var INT = {
    market: '창고마켓', storage: '공유창고', live: '라이브쇼핑',
    biz: '사업자', partner: '제휴 문의', online: '온라인몰'
  };

  function filters() {
    var p = [];
    var q = $('#q').value.trim();
    if (q) {
      var digits = q.replace(/[^0-9]/g, '');
      var parts = ['name.ilike.*' + q + '*'];
      if (digits.length >= 3) parts.push('phone.ilike.*' + digits + '*');
      p.push('or=(' + parts.join(',') + ')');
    }
    if ($('#fStatus').value) p.push('status=eq.' + $('#fStatus').value);
    if ($('#fRegion').value) p.push('region=eq.' + encodeURIComponent($('#fRegion').value));
    if ($('#fInterest').value) p.push('interest=ilike.*' + $('#fInterest').value + '*');
    if ($('#fMkt').value) p.push('marketing=is.' + $('#fMkt').value);
    return p;
  }

  function load() {
    var p = filters();
    p.push('select=*');
    p.push('order=created_at.desc');

    A.api('/rest/v1/membership_leads?' + p.join('&'), {
      headers: { 'Prefer': 'count=exact', 'Range': (page * PER) + '-' + (page * PER + PER - 1) },
      raw: true
    }).then(function (r) {
      total = +((r.headers.get('content-range') || '').split('/')[1] || 0);
      return r.json();
    }).then(function (d) {
      rows = d || [];
      render();
      pager();
    }).catch(function (e) {
      console.error(e);
      A.say($('#listMsg'), 'err', '목록을 불러오지 못했습니다.');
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

  function render() {
    $('#empty').hidden = !!rows.length;
    $('#rows').innerHTML = rows.map(function (r) {
      var tags = (r.interest || '').split(',').filter(Boolean)
        .map(function (k) { return '<span>' + esc(INT[k] || k) + '</span>'; }).join('');
      var opts = Object.keys(ST).map(function (k) {
        return '<option value="' + k + '"' + (k === r.status ? ' selected' : '') + '>' + ST[k] + '</option>';
      }).join('');
      return '<tr>'
        + '<td class="nm nw">' + esc(r.name) + '</td>'
        + '<td class="mono nw"><a href="tel:' + esc(r.phone) + '" style="color:var(--navy)">'
        + esc(A.fmtPhone(r.phone)) + '</a></td>'
        + '<td class="nw">' + esc(r.region || '—') + '</td>'
        + '<td class="tags">' + (tags || '—') + '</td>'
        + '<td class="memo">' + esc(r.memo || '') + '</td>'
        + '<td class="nw">' + (r.marketing
          ? '<span class="pill p-active">동의</span>'
          : '<span style="color:var(--mute)">—</span>') + '</td>'
        + '<td class="nw"><select data-st="' + r.id + '">' + opts + '</select></td>'
        + '<td class="nw" title="' + esc(A.fmtDate(r.created_at)) + '">' + esc(A.ago(r.created_at)) + '</td>'
        + '</tr>';
    }).join('');

    $$('select[data-st]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        sel.disabled = true;
        A.api('/rest/v1/membership_leads?id=eq.' + sel.dataset.st, {
          method: 'PATCH',
          headers: { 'Prefer': 'return=minimal' },
          body: { status: sel.value }
        }).then(function () {
          sel.disabled = false;
          A.say($('#listMsg'), 'ok', '상태를 "' + ST[sel.value] + '"(으)로 바꿨습니다.');
          stats();
        }).catch(function () {
          sel.disabled = false;
          A.say($('#listMsg'), 'err', '상태를 바꾸지 못했습니다.');
        });
      });
    });
  }

  function stats() {
    A.rpc('kpi_summary', { p_days: 30 }).then(function (s) {
      $('#leadStats').innerHTML = [
        ['전체 신청', s.lead_total, '건', true],
        ['최근 30일', s.lead_period, '건'],
        ['오늘', s.lead_today, '건'],
        ['미처리', s.lead_new, '건'],
        ['마케팅 수신 동의', s.lead_mkt, '명']
      ].map(function (k) {
        return '<div class="kpi' + (k[3] ? ' hl' : '') + '">'
          + '<div class="k">' + k[0] + '</div>'
          + '<div class="v">' + num(k[1]) + '<small>' + k[2] + '</small></div></div>';
      }).join('');
    }).catch(function () {});
  }

  function fillRegions() {
    A.rest('membership_leads', 'select=region&limit=2000').then(function (d) {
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

  function download() {
    var p = filters();
    p.push('select=*');
    p.push('order=created_at.desc');
    p.push('limit=5000');
    A.api('/rest/v1/membership_leads?' + p.join('&')).then(function (d) {
      A.csv(d || [], [
        ['name', '이름'],
        [function (r) { return A.fmtPhone(r.phone); }, '연락처'],
        ['region', '지역'],
        [function (r) { return (r.interest || '').split(',').filter(Boolean)
          .map(function (k) { return INT[k] || k; }).join(' / '); }, '관심'],
        ['memo', '문의내용'],
        [function (r) { return r.marketing ? 'Y' : 'N'; }, '마케팅수신'],
        [function (r) { return ST[r.status] || r.status; }, '상태'],
        ['utm_source', '유입경로'],
        [function (r) { return A.fmtDate(r.created_at); }, '접수일시']
      ], '오렌지멤버십_사전알림_' + new Date().toISOString().slice(0, 10) + '.csv');
      A.say($('#listMsg'), 'ok', num((d || []).length) + '건을 내려받았습니다.');
    }).catch(function () {
      A.say($('#listMsg'), 'err', '내려받기에 실패했습니다.');
    });
  }

  A.boot({
    title: '사전 알림',
    start: function () {
      var t;
      $('#q').addEventListener('input', function () {
        clearTimeout(t);
        t = setTimeout(function () { page = 0; load(); }, 300);
      });
      ['#fStatus', '#fRegion', '#fInterest', '#fMkt'].forEach(function (s) {
        $(s).addEventListener('change', function () { page = 0; load(); });
      });
      $('#prev').addEventListener('click', function () { if (page > 0) { page--; load(); } });
      $('#next').addEventListener('click', function () { page++; load(); });
      $('#btnReload').addEventListener('click', function () { load(); stats(); });
      $('#btnCsv').addEventListener('click', download);

      fillRegions();
      stats();
      load();
    }
  });
})();
