/* ═══════════════════════════════════════════════════════════
   HMK 오렌지 멤버십 — 가입 신청 · 신청 조회

   config.js 와 track.js 를 먼저 읽은 뒤 이 파일을 읽습니다.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var C = window.HMK_CONFIG || {};
  var LIVE = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY);
  var track = (window.HMK_TRACK && window.HMK_TRACK.send) || function () {};

  var $ = function (id) { return document.getElementById(id); };
  var onlyNum = function (v) { return String(v || '').replace(/[^0-9]/g, ''); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function msg(el, kind, text) {
    if (!el) return;
    el.className = 'formmsg ' + kind;
    el.textContent = text;
  }

  function hyphenate(input) {
    if (!input) return;
    input.addEventListener('input', function () {
      var v = onlyNum(input.value).slice(0, 11);
      if (v.length > 7) v = v.slice(0, 3) + '-' + v.slice(3, 7) + '-' + v.slice(7);
      else if (v.length > 3) v = v.slice(0, 3) + '-' + v.slice(3);
      input.value = v;
    });
  }

  function headers(extra) {
    var h = {
      'Content-Type': 'application/json',
      'apikey': C.SUPABASE_ANON_KEY,
      'Authorization': 'Bearer ' + C.SUPABASE_ANON_KEY
    };
    for (var k in (extra || {})) h[k] = extra[k];
    return h;
  }

  /* 유입 경로 — 주소에 붙은 utm 값을 세션 동안 기억합니다 */
  function entry() {
    try {
      var saved = sessionStorage.getItem('hmk_entry');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    var q = new URLSearchParams(location.search);
    var host = '';
    try { host = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    if (host === location.hostname) host = '';
    var o = {
      utm_source: q.get('utm_source') || null,
      utm_medium: q.get('utm_medium') || null,
      utm_campaign: q.get('utm_campaign') || null,
      landing_page: location.pathname.slice(0, 120) || '/',
      ref_host: host ? host.slice(0, 120) : null
    };
    try { sessionStorage.setItem('hmk_entry', JSON.stringify(o)); } catch (e) {}
    return o;
  }


  /* ═══════════════════════════════════════════════════════
     가입 신청
     ═══════════════════════════════════════════════════════ */
  var form = $('signupForm');
  if (form) {
    var steps = form.querySelectorAll('.fstep');
    var dots = $('stepper').querySelectorAll('li');
    var cur = 1;
    var started = false;

    var REGION_FREE = true;
    var INTEREST_LABEL = {
      market: '창고마켓에서 장보기',
      storage: '공유창고에 보관',
      live: '라이브 스튜디오',
      online: '온라인몰',
      partner: '제휴 혜택'
    };
    var PAY_LABEL = {
      undecided: '상담 후 결정', card: '카드 결제',
      transfer: '계좌 이체', store: '매장 방문 결제'
    };

    function isBiz() {
      var r = form.querySelector('input[name=join_type]:checked');
      return r && r.value === 'business';
    }

    function syncType() {
      var biz = isBiz();
      form.querySelectorAll('.biz-only').forEach(function (el) { el.hidden = !biz; });
      form.querySelectorAll('.personal-only').forEach(function (el) { el.hidden = biz; });
      var bn = form.biz_name;
      if (bn) bn.required = biz;
    }

    function show(n) {
      cur = n;
      steps.forEach(function (s) { s.classList.toggle('on', +s.dataset.step === n); });
      dots.forEach(function (d) {
        var k = +d.dataset.s;
        d.classList.toggle('on', k === n);
        d.classList.toggle('ok', k < n);
      });
      if (n === 3) review();
      var top = form.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: top, behavior: 'smooth' });
      track('signup_step', { label: n + '단계' });
    }

    /* 1단계 검사 */
    function check1() {
      var m = $('signupMsg');
      var name = form.name.value.trim();
      var phone = onlyNum(form.phone.value);
      if (name.length < 2) { msg(m, 'err', '이름을 두 글자 이상 적어 주세요.'); form.name.focus(); return false; }
      if (phone.length < 10 || phone.length > 11 || phone.slice(0, 2) !== '01') {
        msg(m, 'err', '휴대폰 번호를 다시 확인해 주세요.'); form.phone.focus(); return false;
      }
      if (isBiz()) {
        var bn = form.biz_name.value.trim();
        if (bn.length < 2) { msg(m, 'err', '상호를 적어 주세요.'); form.biz_name.focus(); return false; }
        var bno = onlyNum(form.biz_no.value);
        if (bno && bno.length !== 10) {
          msg(m, 'err', '사업자등록번호는 10자리입니다. 비워 두셔도 됩니다.'); form.biz_no.focus(); return false;
        }
      }
      msg(m, '', '');
      return true;
    }

    /* 3단계 확인 화면 */
    function review() {
      var biz = isBiz();
      var picked = Array.prototype.map.call(
        form.querySelectorAll('input[name=interest]:checked'),
        function (c) { return INTEREST_LABEL[c.value] || c.value; }
      );
      var rows = [
        ['가입 형태', biz ? '사업자 회원 (오렌지 비즈)' : '개인 회원'],
        ['이름', form.name.value.trim()],
        ['휴대폰 번호', form.phone.value.trim()]
      ];
      if (biz) {
        rows.push(['상호', form.biz_name.value.trim()]);
        var bno = onlyNum(form.biz_no.value);
        rows.push(['사업자등록번호', bno ? bno.replace(/^(\d{3})(\d{2})(\d{5})$/, '$1-$2-$3') : '']);
      } else {
        var fc = +form.family_count.value;
        rows.push(['가족 등록', fc ? fc + '명' : '없음']);
      }
      rows.push(['가까운 지역', form.region.value]);
      rows.push(['주로 쓰실 곳', picked.join(' · ')]);
      rows.push(['연회비 결제', PAY_LABEL[form.pay_method.value] || '']);
      var ref = form.referrer_name.value.trim();
      if (ref) rows.push(['추천인', ref]);
      var memo = form.memo.value.trim();
      if (memo) rows.push(['남기신 말씀', memo]);

      $('review').innerHTML = rows.map(function (r) {
        var v = r[1];
        return '<div><dt>' + esc(r[0]) + '</dt><dd' + (v ? '' : ' class="none"') + '>'
          + esc(v || '적지 않으셨습니다') + '</dd></div>';
      }).join('');
    }

    form.querySelectorAll('input[name=join_type]').forEach(function (r) {
      r.addEventListener('change', syncType);
    });
    syncType();
    hyphenate(form.phone);

    form.querySelectorAll('[data-go]').forEach(function (b) {
      b.addEventListener('click', function () {
        var to = +b.dataset.go;
        if (to > cur && cur === 1 && !check1()) return;
        show(to);
      });
    });

    /* 입력을 시작하면 한 번만 기록합니다 */
    form.addEventListener('input', function () {
      if (started) return;
      started = true;
      track('form_start', { label: '가입 신청' });
    }, { once: false });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = $('signupMsg');
      if (form.querySelector('input[name=_hp]').value) return;   /* 자동 프로그램 */

      if (!form.agree_terms.checked) { msg(m, 'err', '회원 약관 확인에 동의해 주셔야 접수됩니다.'); return; }
      if (!form.agree_privacy.checked) { msg(m, 'err', '개인정보 수집 · 이용에 동의해 주셔야 접수됩니다.'); return; }
      if (!check1()) { show(1); return; }

      var btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      btn.textContent = '접수 중…';
      msg(m, '', '');

      var biz = isBiz();
      var e0 = entry();
      var body = {
        name: form.name.value.trim(),
        phone: onlyNum(form.phone.value),
        region: form.region.value || null,
        join_type: biz ? 'business' : 'personal',
        family_count: biz ? 0 : (+form.family_count.value || 0),
        biz_name: biz ? form.biz_name.value.trim() : null,
        biz_no: biz ? (onlyNum(form.biz_no.value) || null) : null,
        pay_method: form.pay_method.value || 'undecided',
        interest: Array.prototype.map.call(
          form.querySelectorAll('input[name=interest]:checked'),
          function (c) { return c.value; }).join(',') || null,
        referrer_name: form.referrer_name.value.trim().slice(0, 40) || null,
        memo: form.memo.value.trim().slice(0, 1000) || null,
        agree_terms: true,
        agree_privacy: true,
        agree_marketing: form.agree_marketing.checked,
        status: 'pending',
        utm_source: e0.utm_source,
        utm_medium: e0.utm_medium,
        utm_campaign: e0.utm_campaign,
        landing_page: e0.landing_page,
        ref_host: e0.ref_host
      };

      function finish(appNo) {
        track('form_submit', { label: '가입 신청' });
        form.hidden = true;
        $('stepper').hidden = true;
        var done = $('signupDone');
        $('doneNo').textContent = appNo || '매장 안내 데스크에 문의';
        done.hidden = false;
        window.scrollTo({ top: done.getBoundingClientRect().top + window.scrollY - 90, behavior: 'smooth' });
      }

      function fail(text) {
        btn.disabled = false;
        btn.textContent = '가입 신청하기';
        msg(m, 'err', text || '일시적인 오류로 접수되지 않았습니다. 잠시 후 다시 시도해 주세요.');
      }

      if (!LIVE) {
        console.warn('[HMK] assets/js/config.js 에 Supabase 정보가 비어 있어 실제 전송을 건너뜁니다.');
        setTimeout(function () { finish('OM-DEMO01'); }, 400);
        return;
      }

      /* 방문자는 신청 테이블을 읽을 수 없으므로 접수 전용 함수를 부릅니다.
         함수가 대신 넣고 신청번호만 돌려줍니다. */
      fetch(C.SUPABASE_URL + '/rest/v1/rpc/submit_application', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ p: body })
      }).then(function (r) {
        if (r.ok) {
          return r.json().then(function (no) {
            finish(typeof no === 'string' ? no : null);
          });
        }
        return r.text().then(function (t) {
          console.error('[HMK] 접수 실패', r.status, t);
          if (/이미 같은 번호|duplicate|unique|P0002/i.test(t)) {
            fail('이미 같은 번호로 접수된 신청이 있습니다. 신청 상태 조회에서 확인하시거나 고객센터로 연락해 주세요.');
          } else {
            var m = /"message"\s*:\s*"([^"]+)"/.exec(t);
            fail(m && /주세요|확인/.test(m[1]) ? m[1] + '.' : null);
          }
        });
      }).catch(function (err) {
        console.error(err);
        fail();
      });
    });

    var copy = $('copyNo');
    if (copy) {
      copy.addEventListener('click', function () {
        var v = $('doneNo').textContent.trim();
        var ok = function () { copy.textContent = '복사됨'; setTimeout(function () { copy.textContent = '복사'; }, 1800); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(v).then(ok).catch(function () {});
        } else {
          var ta = document.createElement('textarea');
          ta.value = v; document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); ok(); } catch (e) {}
          document.body.removeChild(ta);
        }
      });
    }
  }


  /* ═══════════════════════════════════════════════════════
     신청 상태 조회
     ═══════════════════════════════════════════════════════ */
  var sForm = $('statusForm');
  if (sForm) {
    var ORDER = ['pending', 'contacted', 'paid', 'active'];
    var LABEL = {
      pending: '접수 완료', contacted: '담당자 연락', paid: '연회비 결제 확인',
      active: '가입 완료', hold: '확인 중', cancelled: '취소됨'
    };
    var NOTE = {
      pending: '접수된 순서대로 확인하고 있습니다. 오픈 일정이 확정되면 적어 주신 번호로 연락드립니다.',
      contacted: '담당자가 연락드린 상태입니다. 연락을 못 받으셨다면 고객센터로 알려 주세요.',
      paid: '연회비 결제가 확인되었습니다. 회원증 발급 준비를 하고 있습니다.',
      active: '가입이 완료되었습니다. 매장과 온라인몰에서 바로 회원가로 이용하실 수 있습니다.',
      hold: '확인이 필요해 잠시 멈춰 둔 상태입니다. 담당자가 곧 연락드립니다.',
      cancelled: '취소 처리된 신청입니다. 다시 신청하시려면 가입 신청 화면을 이용해 주세요.'
    };

    hyphenate(sForm.phone);
    var noIn = sForm.app_no;
    noIn.addEventListener('input', function () {
      noIn.value = noIn.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    });

    function fmtDate(s) {
      if (!s) return '—';
      var d = new Date(s);
      var p = function (n) { return ('0' + n).slice(-2); };
      return d.getFullYear() + '. ' + p(d.getMonth() + 1) + '. ' + p(d.getDate())
        + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    function render(row) {
      var box = $('statusResult');
      $('rNo').textContent = row.app_no;
      $('rName').textContent = row.name_masked + ' 님';
      $('rType').textContent = row.join_type === 'business' ? '사업자 회원 (오렌지 비즈)' : '개인 회원';
      $('rDate').textContent = fmtDate(row.created_at);
      $('rUpd').textContent = fmtDate(row.updated_at);

      var badge = $('rBadge');
      badge.textContent = LABEL[row.status] || row.status;
      badge.className = 'st st-' + row.status;

      var idx = ORDER.indexOf(row.status);
      $('rTrack').querySelectorAll('li').forEach(function (li) {
        var k = ORDER.indexOf(li.dataset.k);
        li.classList.remove('done', 'now');
        if (idx < 0) return;                       /* hold · cancelled 는 표시하지 않습니다 */
        if (k < idx) li.classList.add('done');
        else if (k === idx) li.classList.add('now');
      });
      $('rTrack').hidden = idx < 0;
      $('rNote').textContent = NOTE[row.status] || '';
      box.hidden = false;
      window.scrollTo({ top: box.getBoundingClientRect().top + window.scrollY - 90, behavior: 'smooth' });
    }

    sForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = $('statusMsg');
      var no = noIn.value.trim();
      var phone = onlyNum(sForm.phone.value);
      $('statusResult').hidden = true;

      if (no.length < 6) { msg(m, 'err', '신청번호를 다시 확인해 주세요.'); noIn.focus(); return; }
      if (phone.length < 10) { msg(m, 'err', '휴대폰 번호를 다시 확인해 주세요.'); sForm.phone.focus(); return; }

      var btn = sForm.querySelector('button[type=submit]');
      btn.disabled = true;
      btn.textContent = '조회 중…';
      msg(m, '', '');
      track('status_lookup', {});

      var reset = function () { btn.disabled = false; btn.textContent = '조회하기'; };

      if (!LIVE) {
        setTimeout(function () {
          reset();
          render({
            app_no: no.toUpperCase(), name_masked: '홍*동', join_type: 'personal',
            status: 'contacted', created_at: new Date().toISOString(), updated_at: new Date().toISOString()
          });
          msg(m, 'ok', '미리보기 화면입니다. Supabase 연결 후 실제 신청이 조회됩니다.');
        }, 400);
        return;
      }

      fetch(C.SUPABASE_URL + '/rest/v1/rpc/app_lookup', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ p_app_no: no, p_phone: phone })
      }).then(function (r) { return r.ok ? r.json() : r.text().then(function (t) { throw new Error(t); }); })
        .then(function (rows) {
          reset();
          if (!rows || !rows.length) {
            msg(m, 'err', '일치하는 신청이 없습니다. 신청번호와 휴대폰 번호를 다시 확인해 주세요.');
            return;
          }
          render(rows[0]);
        })
        .catch(function (err) {
          console.error(err);
          reset();
          msg(m, 'err', '조회 중 오류가 생겼습니다. 잠시 후 다시 시도해 주세요.');
        });
    });
  }
})();
