/* 관리자 — 대시보드 */
(function () {
  'use strict';
  var A = window.HMK_ADMIN;
  var $ = A.$, esc = A.esc, num = A.num, pct = A.pct;
  var days = 30;

  var TYPE = { personal: '개인', business: '사업자' };
  var ST = {
    pending: '접수', contacted: '연락완료', paid: '결제확인',
    active: '가입완료', hold: '보류', cancelled: '취소', spam: '스팸'
  };

  function delta(now, prev) {
    if (!prev) return now ? '<span class="d up">새로 들어옴</span>' : '<span class="d flat">변화 없음</span>';
    var r = Math.round(((now - prev) / prev) * 1000) / 10;
    if (r > 0) return '<span class="d up">▲ ' + r + '% 지난 기간 대비</span>';
    if (r < 0) return '<span class="d down">▼ ' + Math.abs(r) + '% 지난 기간 대비</span>';
    return '<span class="d flat">지난 기간과 같음</span>';
  }

  function kpi(k, v, unit, d, hl) {
    return '<div class="kpi' + (hl ? ' hl' : '') + '">'
      + '<div class="k">' + esc(k) + '</div>'
      + '<div class="v">' + v + (unit ? '<small>' + unit + '</small>' : '') + '</div>'
      + (d || '') + '</div>';
  }

  function drawKpis(s) {
    var toActive = pct(s.app_active, s.app_total);
    $('#kpis').innerHTML = [
      kpi('가입 신청 ' + days + '일', num(s.app_period), '건', delta(s.app_period, s.app_prev), true),
      kpi('오늘 들어온 신청', num(s.app_today), '건',
        '<span class="d flat">사전 알림 ' + num(s.lead_today) + '건</span>'),
      kpi('처리 대기', num(s.app_pending), '건',
        s.app_pending ? '<span class="d down">연락이 필요합니다</span>' : '<span class="d up">밀린 건 없음</span>'),
      kpi('가입 완료', num(s.app_active), '명',
        '<span class="d flat">신청 대비 ' + toActive + '%</span>'),
      kpi('사전 알림 ' + days + '일', num(s.lead_period), '건', delta(s.lead_period, s.lead_prev)),
      kpi('방문자 ' + days + '일', num(s.visitors), '명',
        '<span class="d flat">열람 ' + num(s.views) + '회</span>')
    ].join('');
  }

  function drawGoals(s) {
    var g = s.goal;
    if (!g) {
      $('#goals').innerHTML = '<p class="aempty-sm">이번 달 목표가 아직 없습니다.<br>'
        + '<a href="admin-settings.html" style="color:var(--o-d)">설정 · 점검</a> 에서 정하실 수 있습니다.</p>';
      return;
    }
    var rows = [
      ['사전 알림 신청', s.month_lead, g.lead],
      ['가입 신청', s.month_app, g.app],
      ['가입 완료', s.month_active, g.active]
    ];
    $('#goals').innerHTML = rows.map(function (r) {
      var cur = +r[1] || 0, goal = +r[2] || 0;
      var p = goal > 0 ? Math.min(100, Math.round((cur / goal) * 100)) : 0;
      return '<div class="goal">'
        + '<div class="gr"><span class="gk">' + esc(r[0]) + '</span>'
        + '<span class="gv"><b>' + num(cur) + '</b>'
        + (goal ? ' / ' + num(goal) : ' / 목표 미정') + '</span></div>'
        + '<div class="gb"><i class="' + (p >= 100 ? 'full' : '') + '" style="width:' + p + '%"></i></div>'
        + '<div class="fp" style="margin-top:5px;font-size:12.5px;color:var(--mute)">'
        + (goal ? p + '% 달성' : '목표를 정하시면 달성률이 표시됩니다') + '</div>'
        + '</div>';
    }).join('');
  }

  function drawRecent(rows) {
    var tb = $('#recent');
    $('#recentEmpty').hidden = !!rows.length;
    tb.innerHTML = rows.map(function (r) {
      return '<tr>'
        + '<td class="mono nw">' + esc(r.app_no || '') + '</td>'
        + '<td class="nm nw">' + esc(r.name) + '</td>'
        + '<td class="mono nw">' + esc(A.fmtPhone(r.phone)) + '</td>'
        + '<td class="nw">' + esc(TYPE[r.join_type] || r.join_type) + '</td>'
        + '<td class="nw">' + esc(r.region || '—') + '</td>'
        + '<td class="nw"><span class="pill p-' + esc(r.status) + '">'
        + esc(ST[r.status] || r.status) + '</span></td>'
        + '<td class="nw" title="' + esc(A.fmtDate(r.created_at)) + '">' + esc(A.ago(r.created_at)) + '</td>'
        + '</tr>';
    }).join('');
  }

  function load() {
    $('#trendSub').textContent = ' 최근 ' + days + '일';
    $('#dashSub').textContent = '최근 ' + days + '일 기준입니다. 숫자를 누르면 해당 목록으로 갑니다.';

    A.rpc('kpi_summary', { p_days: days }).then(function (s) {
      drawKpis(s);
      drawGoals(s);
      if (s.app_pending > 0) {
        A.rpc('kpi_speed', { p_days: 90 }).then(function (sp) {
          if (sp && sp.stale_pending > 0) {
            $('#notice').innerHTML = '<div class="abanner warn">'
              + '<div><b>48시간 넘게 연락을 못 드린 신청이 ' + num(sp.stale_pending) + '건 있습니다.</b><br>'
              + '접수 직후에 연락드릴수록 가입으로 이어지는 비율이 높습니다. '
              + '<a href="admin-apps.html" style="color:var(--a-warn);font-weight:700">바로 확인하기</a></div></div>';
          }
        }).catch(function () {});
      }
    }).catch(function (e) { fail(e); });

    A.rpc('kpi_daily', { p_days: days }).then(function (rows) {
      var labels = rows.map(function (r) { return r.d.slice(5).replace('-', '/'); });
      A.lineChart($('#trend'), [
        { name: '가입 신청', data: rows.map(function (r) { return +r.apps; }) },
        { name: '사전 알림', data: rows.map(function (r) { return +r.leads; }) }
      ], labels, { height: 200 });
    }).catch(function () {
      $('#trend').innerHTML = '<p class="aempty-sm">추이를 불러오지 못했습니다.</p>';
    });

    A.rpc('kpi_breakdown', { p_days: days }).then(function (b) {
      A.barList($('#src'), b.source || [], { limit: 8 });
    }).catch(function () {});

    A.rest('membership_applications',
      'select=app_no,name,phone,join_type,region,status,created_at'
      + '&status=neq.spam&order=created_at.desc&limit=10')
      .then(drawRecent)
      .catch(function () {});
  }

  function fail(e) {
    console.error(e);
    $('#notice').innerHTML = '<div class="abanner warn"><div>'
      + '<b>집계를 불러오지 못했습니다.</b><br>'
      + 'Supabase SQL Editor 에서 <code>supabase/schema.sql</code> 을 한 번 실행하셨는지 확인해 주십시오. '
      + '<a href="admin-settings.html" style="color:var(--a-warn);font-weight:700">연결 점검으로 가기</a>'
      + '</div></div>';
  }

  A.boot({
    title: '대시보드',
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
