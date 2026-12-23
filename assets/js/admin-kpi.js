/* 관리자 — KPI 분석 */
(function () {
  'use strict';
  var A = window.HMK_ADMIN;
  var $ = A.$, esc = A.esc, num = A.num, pct = A.pct;
  var days = 30;

  var LBL = {
    interest: {
      market: '창고마켓에서 장보기', storage: '공유창고에 보관', live: '라이브 스튜디오',
      online: '온라인몰', partner: '제휴 혜택', biz: '사업자'
    },
    join_type: { personal: '개인 회원', business: '사업자 회원' },
    pay_method: {
      undecided: '상담 후 결정', card: '카드 결제',
      transfer: '계좌 이체', store: '매장 방문 결제'
    },
    device: { mobile: '휴대폰', tablet: '태블릿', desktop: '컴퓨터', 미상: '미상' }
  };

  function kpi(k, v, unit, note, hl) {
    return '<div class="kpi' + (hl ? ' hl' : '') + '">'
      + '<div class="k">' + esc(k) + '</div>'
      + '<div class="v">' + v + (unit ? '<small>' + unit + '</small>' : '') + '</div>'
      + (note ? '<span class="d flat">' + note + '</span>' : '') + '</div>';
  }

  function drawFunnel(s) {
    var base = s.visitors || 0;
    var steps = [
      ['사이트 방문', s.visitors, '페이지를 연 사람'],
      ['신청서 입력 시작', s.form_start, '폼에 글자를 넣기 시작'],
      ['신청 제출', s.form_submit, '끝까지 보낸 사람'],
      ['가입 완료', s.app_active, '연회비까지 낸 사람']
    ];
    var prev = null;
    $('#funnel').innerHTML = steps.map(function (st) {
      var v = +st[1] || 0;
      var w = base > 0 ? Math.min(100, (v / base) * 100) : 0;
      var drop = (prev !== null && prev > 0)
        ? '<span style="color:var(--mute)"> · 앞 단계의 ' + pct(v, prev) + '%</span>' : '';
      prev = v;
      return '<li>'
        + '<div class="fr"><span class="fk">' + esc(st[0]) + '</span>'
        + '<span class="fv">' + num(v) + '</span></div>'
        + '<div class="fb"><i style="width:' + w.toFixed(1) + '%"></i></div>'
        + '<div class="fp">' + esc(st[2]) + drop + '</div>'
        + '</li>';
    }).join('');

    if (!base) {
      $('#funnel').innerHTML = '<li><p class="aempty-sm">방문 기록이 아직 쌓이지 않았습니다.<br>'
        + '홈페이지에 Supabase 연결이 끝나면 다음 날부터 채워집니다.</p></li>';
    }
  }

  function drawSpeed(sp) {
    function row(k, v, unit, note) {
      return '<div class="goal" style="margin-bottom:16px">'
        + '<div class="gr"><span class="gk">' + esc(k) + '</span>'
        + '<span class="gv"><b>' + (v === null || v === undefined ? '—' : v) + '</b>'
        + (v === null || v === undefined ? '' : ' ' + unit) + '</span></div>'
        + '<div class="fp" style="margin-top:5px;font-size:12.5px;color:var(--mute)">' + esc(note) + '</div>'
        + '</div>';
    }
    var stale = +sp.stale_pending || 0;
    $('#speed').innerHTML =
      row('접수에서 연락까지', sp.to_contact_hours, '시간', '가운데 값 기준입니다. 24시간 안을 권합니다.')
      + row('접수에서 가입까지', sp.to_active_hours, '시간', '연회비 결제까지 걸린 시간입니다.')
      + '<div class="goal"><div class="gr">'
      + '<span class="gk">48시간 넘은 미처리</span>'
      + '<span class="gv"><b style="color:' + (stale ? 'var(--a-bad)' : 'var(--a-ok)') + '">'
      + num(stale) + '</b> 건</span></div>'
      + '<div class="fp" style="margin-top:5px;font-size:12.5px;color:var(--mute)">'
      + (stale ? '<a href="admin-apps.html?f=pending" style="color:var(--a-bad)">지금 확인하기</a>'
               : '밀린 건이 없습니다.') + '</div></div>';
  }

  function load() {
    $('#kpiSub').textContent = '최근 ' + days + '일 기준입니다.';

    A.rpc('kpi_summary', { p_days: days }).then(function (s) {
      var vis = s.visitors || 0;
      $('#kpis').innerHTML = [
        kpi('방문자', num(vis), '명', '열람 ' + num(s.views) + '회', true),
        kpi('신청 전환율', pct(s.form_submit, vis), '%', '방문자 대비 제출'),
        kpi('가입 전환율', pct(s.app_active, s.app_total), '%', '신청 대비 가입 완료'),
        kpi('계산기 사용', num(s.calc_use), '명', vis ? '방문자의 ' + pct(s.calc_use, vis) + '%' : ''),
        kpi('가입 신청', num(s.app_period), '건', '사전 알림 ' + num(s.lead_period) + '건'),
        kpi('사업자 비중', pct(s.app_business, s.app_total), '%', '전체 신청 중')
      ].join('');
      drawFunnel(s);
    }).catch(fail);

    A.rpc('kpi_daily', { p_days: days }).then(function (rows) {
      var labels = rows.map(function (r) { return r.d.slice(5).replace('-', '/'); });
      A.lineChart($('#trend'), [
        { name: '방문자', data: rows.map(function (r) { return +r.visitors; }) },
        { name: '가입 신청', data: rows.map(function (r) { return +r.apps; }) },
        { name: '사전 알림', data: rows.map(function (r) { return +r.leads; }) }
      ], labels, { height: 210 });
    }).catch(function () {
      $('#trend').innerHTML = '<p class="aempty-sm">추이를 불러오지 못했습니다.</p>';
    });

    A.rpc('kpi_speed', { p_days: Math.max(days, 90) }).then(drawSpeed).catch(function () {});

    A.rpc('kpi_breakdown', { p_days: days }).then(function (b) {
      A.barList($('#bRegion'), b.region || [], { limit: 12 });
      A.barList($('#bInterest'), b.interest || [], { limit: 10, label: LBL.interest });
      A.barList($('#bSource'), b.source || [], { limit: 10 });
      A.barList($('#bVisit'), b.visit_source || [], { limit: 10 });
      A.barList($('#bPage'), b.page || [], { limit: 10 });
      A.barList($('#bCta'), b.cta || [], { limit: 10 });
      A.barList($('#bDevice'), b.device || [], { limit: 5, label: LBL.device });
      A.barList($('#bType'), b.join_type || [], { limit: 5, label: LBL.join_type });
      A.barList($('#bPay'), b.pay_method || [], { limit: 5, label: LBL.pay_method });
      A.barList($('#bStep'), b.signup_step || [], { limit: 5 });
    }).catch(fail);
  }

  function fail(e) {
    console.error(e);
    $('#notice').innerHTML = '<div class="abanner warn"><div>'
      + '<b>집계를 불러오지 못했습니다.</b><br>'
      + 'Supabase SQL Editor 에서 <code>supabase/schema.sql</code> 을 실행하셨는지 확인해 주십시오. '
      + '<a href="admin-settings.html" style="color:var(--a-warn);font-weight:700">연결 점검으로 가기</a>'
      + '</div></div>';
  }

  A.boot({
    title: 'KPI 분석',
    start: function () {
      $('#range').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-d]');
        if (!b) return;
        A.$$('#range button').forEach(function (x) { x.classList.toggle('on', x === b); });
        days = +b.dataset.d;
        load();
      });
      load();
    }
  });
})();
