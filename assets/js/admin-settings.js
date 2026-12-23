/* 관리자 — 설정 · 점검 */
(function () {
  'use strict';
  var A = window.HMK_ADMIN;
  var $ = A.$, esc = A.esc, num = A.num;

  function ym() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
  }

  /* ── 연결 점검 ────────────────────────────────────────── */
  function line(state, title, note) {
    return '<li><span class="dot ' + state + '"></span><div><b>' + esc(title) + '</b>'
      + (note ? '<span>' + note + '</span>' : '') + '</div></li>';
  }

  function check() {
    var box = $('#checks');
    box.innerHTML = '<li><span class="dot"></span><div><b>점검 중…</b></div></li>';
    var out = [];
    var cfg = A.cfg || {};

    out.push(cfg.SUPABASE_URL
      ? line('ok', 'Supabase 주소', esc(cfg.SUPABASE_URL))
      : line('bad', 'Supabase 주소가 비어 있습니다', 'assets/js/config.js 의 SUPABASE_URL 을 채워 주십시오.'));
    out.push(cfg.SUPABASE_ANON_KEY
      ? line('ok', 'anon 공개 키', '설정되어 있습니다 (' + esc(String(cfg.SUPABASE_ANON_KEY).slice(0, 12)) + '…)')
      : line('bad', 'anon 키가 비어 있습니다', 'Project Settings → API → anon public 값을 넣어 주십시오.'));

    var s = A.session();
    out.push(line('ok', '로그인 계정', esc(s && s.email ? s.email : '')));

    var jobs = [
      ['가입 신청 표', function () { return A.count('membership_applications'); }],
      ['사전 알림 표', function () { return A.count('membership_leads'); }],
      ['방문 기록 표', function () { return A.count('site_events'); }],
      ['월별 목표 표', function () { return A.count('kpi_targets'); }]
    ];

    Promise.all(jobs.map(function (j) {
      return j[1]().then(function (n) { return line('ok', j[0], num(n) + '건 들어 있습니다'); })
        .catch(function () {
          return line('bad', j[0] + ' 를 읽지 못했습니다',
            'supabase/schema.sql 을 아직 실행하지 않으셨을 수 있습니다.');
        });
    })).then(function (r) { out = out.concat(r); return fns(); })
      .then(function (r) {
        box.innerHTML = out.concat(r).join('');
      });

    function fns() {
      var list = [
        ['집계 함수 kpi_summary', 'kpi_summary', { p_days: 7 }],
        ['집계 함수 kpi_daily', 'kpi_daily', { p_days: 7 }],
        ['집계 함수 kpi_breakdown', 'kpi_breakdown', { p_days: 7 }],
        ['신청 조회 함수 app_lookup', 'app_lookup', { p_app_no: 'OM-CHECK', p_phone: '01000000000' }]
      ];
      return Promise.all(list.map(function (f) {
        return A.rpc(f[1], f[2])
          .then(function () { return line('ok', f[0], '정상입니다'); })
          .catch(function () {
            return line('bad', f[0] + ' 가 없습니다',
              'supabase/schema.sql 의 최신본을 한 번 더 실행해 주십시오.');
          });
      }));
    }
  }

  /* ── 월별 목표 ────────────────────────────────────────── */
  function loadGoal() {
    var m = $('#gYm').value || ym();
    A.rest('kpi_targets', 'ym=eq.' + m + '&select=*').then(function (d) {
      var g = (d || [])[0];
      $('#gLead').value = g ? g.lead_goal : '';
      $('#gApp').value = g ? g.app_goal : '';
      $('#gActive').value = g ? g.active_goal : '';
      $('#gMemo').value = g ? (g.memo || '') : '';
      A.say($('#goalMsg'), 'info', g ? '' : '이 달은 아직 목표가 없습니다. 값을 넣고 저장하십시오.');
    }).catch(function () {});
  }

  function saveGoal() {
    var m = $('#gYm').value;
    if (!/^\d{4}-\d{2}$/.test(m)) {
      A.say($('#goalMsg'), 'err', '대상 월을 먼저 골라 주십시오.');
      return;
    }
    var btn = $('#btnGoal');
    btn.disabled = true; btn.textContent = '저장 중…';
    A.api('/rest/v1/kpi_targets', {
      method: 'POST',
      headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
      body: {
        ym: m,
        lead_goal: +$('#gLead').value || 0,
        app_goal: +$('#gApp').value || 0,
        active_goal: +$('#gActive').value || 0,
        memo: $('#gMemo').value.trim().slice(0, 200) || null,
        updated_at: new Date().toISOString()
      }
    }).then(function () {
      btn.disabled = false; btn.textContent = '목표 저장';
      A.say($('#goalMsg'), 'ok', m + ' 목표를 저장했습니다. 대시보드에서 달성률을 보실 수 있습니다.');
    }).catch(function (e) {
      console.error(e);
      btn.disabled = false; btn.textContent = '목표 저장';
      A.say($('#goalMsg'), 'err', '저장하지 못했습니다. 연결 점검을 확인해 주십시오.');
    });
  }

  /* ── 내려받기 ─────────────────────────────────────────── */
  var TYPE = { personal: '개인', business: '사업자' };
  var ST_A = {
    pending: '접수', contacted: '연락완료', paid: '결제확인',
    active: '가입완료', hold: '보류', cancelled: '취소', spam: '스팸'
  };
  var ST_L = { new: '신규', contacted: '연락완료', hold: '보류', done: '처리완료', spam: '스팸' };
  var today = function () { return new Date().toISOString().slice(0, 10); };

  function dlApps() {
    A.rest('membership_applications', 'select=*&order=created_at.desc&limit=10000').then(function (d) {
      A.csv(d || [], [
        ['app_no', '신청번호'], ['name', '이름'],
        [function (r) { return A.fmtPhone(r.phone); }, '연락처'],
        [function (r) { return TYPE[r.join_type] || r.join_type; }, '가입형태'],
        ['biz_name', '상호'], ['biz_no', '사업자등록번호'], ['family_count', '가족수'],
        ['region', '지역'], ['interest', '관심'], ['pay_method', '결제희망'],
        ['referrer_name', '추천인'],
        [function (r) { return ST_A[r.status] || r.status; }, '상태'],
        [function (r) { return r.agree_marketing ? 'Y' : 'N'; }, '마케팅수신'],
        ['utm_source', '유입경로'], ['utm_campaign', '캠페인'],
        ['memo', '신청자메모'], ['admin_memo', '관리자메모'],
        [function (r) { return A.fmtDate(r.created_at); }, '접수일시'],
        [function (r) { return r.contacted_at ? A.fmtDate(r.contacted_at) : ''; }, '연락일시'],
        [function (r) { return r.activated_at ? A.fmtDate(r.activated_at) : ''; }, '가입완료일시']
      ], '오렌지멤버십_가입신청_전체_' + today() + '.csv');
      A.say($('#dlMsg'), 'ok', num((d || []).length) + '건을 내려받았습니다.');
    }).catch(function () { A.say($('#dlMsg'), 'err', '내려받기에 실패했습니다.'); });
  }

  function dlLeads() {
    A.rest('membership_leads', 'select=*&order=created_at.desc&limit=10000').then(function (d) {
      A.csv(d || [], [
        ['name', '이름'],
        [function (r) { return A.fmtPhone(r.phone); }, '연락처'],
        ['region', '지역'], ['interest', '관심'], ['memo', '문의내용'],
        [function (r) { return r.marketing ? 'Y' : 'N'; }, '마케팅수신'],
        [function (r) { return ST_L[r.status] || r.status; }, '상태'],
        ['utm_source', '유입경로'],
        [function (r) { return A.fmtDate(r.created_at); }, '접수일시']
      ], '오렌지멤버십_사전알림_전체_' + today() + '.csv');
      A.say($('#dlMsg'), 'ok', num((d || []).length) + '건을 내려받았습니다.');
    }).catch(function () { A.say($('#dlMsg'), 'err', '내려받기에 실패했습니다.'); });
  }

  function dlDaily() {
    A.rpc('kpi_daily', { p_days: 90 }).then(function (d) {
      A.csv(d || [], [
        ['d', '날짜'], ['visitors', '방문자'], ['views', '열람'],
        ['apps', '가입신청'], ['leads', '사전알림'], ['actives', '가입완료']
      ], '오렌지멤버십_일별집계_' + today() + '.csv');
      A.say($('#dlMsg'), 'ok', '90일치 일별 집계를 내려받았습니다.');
    }).catch(function () { A.say($('#dlMsg'), 'err', '내려받기에 실패했습니다.'); });
  }

  /* ── 기록 정리 ────────────────────────────────────────── */
  function purge() {
    var keep = +$('#keepDays').value || 180;
    if (!window.confirm(keep + '일보다 오래된 방문 기록을 지웁니다.\n'
      + '가입 신청과 사전 알림 내역은 그대로 남습니다.\n\n계속할까요?')) return;

    var btn = $('#btnPurge');
    btn.disabled = true; btn.textContent = '정리 중…';
    A.rpc('purge_events', { p_keep_days: keep }).then(function (n) {
      btn.disabled = false; btn.textContent = '그 이전 기록 지우기';
      A.say($('#purgeMsg'), 'ok', num(n) + '건을 지웠습니다.');
    }).catch(function (e) {
      console.error(e);
      btn.disabled = false; btn.textContent = '그 이전 기록 지우기';
      A.say($('#purgeMsg'), 'err', '정리하지 못했습니다.');
    });
  }

  A.boot({
    title: '설정 · 점검',
    start: function () {
      $('#gYm').value = ym();
      $('#gYm').addEventListener('change', loadGoal);
      $('#btnGoal').addEventListener('click', saveGoal);
      $('#btnCheck').addEventListener('click', check);
      $('#dlApps').addEventListener('click', dlApps);
      $('#dlLeads').addEventListener('click', dlLeads);
      $('#dlDaily').addEventListener('click', dlDaily);
      $('#btnPurge').addEventListener('click', purge);

      check();
      loadGoal();
    }
  });
})();
