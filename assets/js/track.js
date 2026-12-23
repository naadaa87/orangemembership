/* ═══════════════════════════════════════════════════════════
   HMK 오렌지 멤버십 — 익명 방문 기록

   무엇을 남기나
     어떤 페이지를 봤는지, 어떤 버튼을 눌렀는지, 어떤 기기인지,
     어느 경로로 들어왔는지.

   무엇을 남기지 않나
     이름, 연락처, IP 주소, 쿠키를 쓰지 않습니다.
     구분자(sid)는 브라우저 탭이 열려 있는 동안만 쓰는 임의의 문자열이고,
     탭을 닫으면 사라집니다. 다음에 다시 오셔도 같은 사람인지 알 수 없습니다.

   브라우저의 추적 방지(Do Not Track / Global Privacy Control) 설정이
   켜져 있으면 아무것도 보내지 않습니다.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var C = window.HMK_CONFIG || {};
  var OFF = !C.SUPABASE_URL || !C.SUPABASE_ANON_KEY;

  /* 추적 방지 설정 존중 */
  var dnt = navigator.doNotTrack === '1' || window.doNotTrack === '1'
         || navigator.msDoNotTrack === '1' || navigator.globalPrivacyControl === true;

  function sid() {
    try {
      var v = sessionStorage.getItem('hmk_sid');
      if (!v) {
        v = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6);
        sessionStorage.setItem('hmk_sid', v);
      }
      return v;
    } catch (e) { return null; }
  }

  function device() {
    var w = window.innerWidth || 1024;
    return w < 768 ? 'mobile' : (w < 1100 ? 'tablet' : 'desktop');
  }

  function entry() {
    try {
      var s = sessionStorage.getItem('hmk_entry');
      if (s) return JSON.parse(s);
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

  function send(ev, opt) {
    if (OFF || dnt) return;
    opt = opt || {};
    var e0 = entry();
    var body = JSON.stringify({
      ev: ev,
      page: (opt.page || location.pathname || '/').slice(0, 120),
      label: opt.label ? String(opt.label).slice(0, 80) : null,
      sid: sid(),
      device: device(),
      utm_source: e0.utm_source,
      utm_medium: e0.utm_medium,
      utm_campaign: e0.utm_campaign,
      ref_host: e0.ref_host
    });

    var url = C.SUPABASE_URL + '/rest/v1/site_events';
    try {
      fetch(url, {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          'apikey': C.SUPABASE_ANON_KEY,
          'Authorization': 'Bearer ' + C.SUPABASE_ANON_KEY,
          'Prefer': 'return=minimal'
        },
        body: body
      }).catch(function () {});
    } catch (e) {}
  }

  window.HMK_TRACK = { send: send, off: OFF || dnt };

  if (OFF || dnt) return;

  /* ── 페이지 열람 ──────────────────────────────────────── */
  send('page_view', {});

  /* ── 버튼 누름 ────────────────────────────────────────── */
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a.btn, button.btn, .nav-cta, .mcta a') : null;
    if (!a) return;
    var label = (a.getAttribute('data-track') || a.textContent || '').trim().slice(0, 80);
    if (label) send('cta_click', { label: label });
  }, { passive: true });

  /* ── 혜택 계산기를 실제로 움직였을 때 (한 번만) ───────── */
  var calc = document.getElementById('calc');
  if (calc) {
    var used = false;
    calc.addEventListener('input', function () {
      if (used) return;
      used = true;
      send('calc_use', { label: '혜택 계산기' });
    }, { passive: true });
  }

  /* ── 사전 알림 폼 입력 시작 (한 번만) ─────────────────── */
  var alertForm = document.getElementById('alertForm');
  if (alertForm) {
    var begun = false;
    alertForm.addEventListener('input', function () {
      if (begun) return;
      begun = true;
      send('form_start', { label: '사전 알림' });
    }, { passive: true });
    alertForm.addEventListener('submit', function () {
      send('form_submit', { label: '사전 알림' });
    });
  }
})();
