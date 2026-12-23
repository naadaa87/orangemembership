-- ═══════════════════════════════════════════════════════════
--  HMK 오렌지 멤버십 — 백엔드 스키마 (전체)
--
--  Supabase SQL Editor 에 그대로 붙여넣고 한 번 실행하십시오.
--  여러 번 실행해도 안전하게 작성되어 있습니다.
--  프로젝트 리전은 Northeast Asia (Seoul) 을 권장합니다.
--
--  담는 것
--    1. membership_leads        사전 알림 신청
--    2. membership_applications 회원 가입 신청
--    3. site_events             익명 행동 기록 (KPI용)
--    4. kpi_targets             월별 목표치
--    5. 조회·집계 함수           관리자 화면이 호출합니다
-- ═══════════════════════════════════════════════════════════


-- ═══════════════════════════════════════════════════════════
--  1. 사전 알림 신청
-- ═══════════════════════════════════════════════════════════
create table if not exists public.membership_leads (
  id          bigint generated always as identity primary key,
  name        text        not null,
  phone       text        not null,
  region      text,
  interest    text,
  memo        text,
  marketing   boolean     not null default false,
  status      text        not null default 'new',
  source      text        not null default 'web',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint  chk_name     check (char_length(name)  between 2 and 40),
  constraint  chk_phone    check (phone ~ '^01[0-9]{8,9}$'),
  constraint  chk_region   check (region   is null or char_length(region)   <= 40),
  constraint  chk_interest check (interest is null or char_length(interest) <= 200),
  constraint  chk_memo     check (memo     is null or char_length(memo)     <= 1000),
  constraint  chk_status   check (status in ('new','contacted','hold','done','spam'))
);

comment on table  public.membership_leads is 'HMK 오렌지 멤버십 사전 알림 신청';
comment on column public.membership_leads.status   is 'new 신규 / contacted 연락완료 / hold 보류 / done 처리완료 / spam 스팸';
comment on column public.membership_leads.interest is '쉼표 구분: market,storage,live,biz,partner';

create index if not exists idx_leads_created on public.membership_leads (created_at desc);
create index if not exists idx_leads_status  on public.membership_leads (status);
create index if not exists idx_leads_region  on public.membership_leads (region);
create unique index if not exists uq_leads_phone on public.membership_leads (phone);

-- 유입 경로 기록 (나중에 추가된 칼럼이므로 개별 추가)
alter table public.membership_leads add column if not exists utm_source   text;
alter table public.membership_leads add column if not exists utm_medium   text;
alter table public.membership_leads add column if not exists utm_campaign text;


-- ═══════════════════════════════════════════════════════════
--  2. 회원 가입 신청
-- ═══════════════════════════════════════════════════════════
create table if not exists public.membership_applications (
  id            bigint generated always as identity primary key,
  app_no        text        not null unique,

  -- 신청자
  name          text        not null,
  phone         text        not null,
  birth_year    int,
  region        text,

  -- 가입 형태
  join_type     text        not null default 'personal',
  family_count  int         not null default 0,
  biz_name      text,
  biz_no        text,

  -- 결제 (실제 수납은 오프라인 또는 추후 결제창 연동)
  pay_method    text        not null default 'undecided',
  paid_amount   int,
  paid_at       timestamptz,

  -- 부가
  interest      text,
  referrer_name text,
  memo          text,
  admin_memo    text,

  -- 동의
  agree_terms     boolean   not null default false,
  agree_privacy   boolean   not null default false,
  agree_marketing boolean   not null default false,

  -- 처리
  status        text        not null default 'pending',
  owner_email   text,
  contacted_at  timestamptz,
  activated_at  timestamptz,

  -- 유입
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  landing_page  text,
  ref_host      text,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint chk_app_name   check (char_length(name) between 2 and 40),
  constraint chk_app_phone  check (phone ~ '^01[0-9]{8,9}$'),
  constraint chk_app_birth  check (birth_year is null or birth_year between 1900 and 2100),
  constraint chk_app_type   check (join_type in ('personal','business')),
  constraint chk_app_family check (family_count between 0 and 3),
  constraint chk_app_pay    check (pay_method in ('card','transfer','store','undecided')),
  constraint chk_app_bizno  check (biz_no is null or biz_no ~ '^[0-9]{10}$'),
  constraint chk_app_memo   check (memo is null or char_length(memo) <= 1000),
  constraint chk_app_status check (status in ('pending','contacted','paid','active','hold','cancelled','spam')),
  -- 사업자 신청이면 상호가 있어야 합니다
  constraint chk_app_biz    check (join_type <> 'business' or (biz_name is not null and char_length(biz_name) >= 2))
);

comment on table  public.membership_applications is 'HMK 오렌지 멤버십 가입 신청';
comment on column public.membership_applications.app_no     is '신청번호 — 신청 조회에 사용 (예: OM-A3K7Q2)';
comment on column public.membership_applications.status     is 'pending 접수 / contacted 연락완료 / paid 결제확인 / active 가입완료 / hold 보류 / cancelled 취소 / spam 스팸';
comment on column public.membership_applications.admin_memo is '관리자 전용 메모 — 신청 조회 화면에 노출되지 않습니다';
comment on column public.membership_applications.pay_method is 'card 카드 / transfer 계좌이체 / store 매장방문 / undecided 상담 후 결정';

create index if not exists idx_app_created on public.membership_applications (created_at desc);
create index if not exists idx_app_status  on public.membership_applications (status);
create index if not exists idx_app_region  on public.membership_applications (region);
create index if not exists idx_app_type    on public.membership_applications (join_type);
create index if not exists idx_app_phone   on public.membership_applications (phone);

-- 같은 번호로 중복 신청을 막되, 취소·스팸 건은 제외합니다
create unique index if not exists uq_app_phone_live
  on public.membership_applications (phone)
  where status not in ('cancelled','spam');


-- ── 신청번호 자동 생성 ─────────────────────────────────────
-- 사람이 전화로 불러 줄 수 있도록 헷갈리는 글자(0,O,1,I)를 뺀
-- 32자 집합에서 6자리를 뽑습니다. 예) OM-A3K7Q2
create or replace function public.gen_app_no()
returns text
language plpgsql
-- security definer 가 필요합니다. 방문자(anon)는 신청 테이블을 읽을 수 없는데,
-- 신청번호가 겹치지 않는지 확인하려면 테이블을 읽어야 하기 때문입니다.
security definer
set search_path = public
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  candidate text;
  i int;
begin
  loop
    candidate := 'OM-';
    for i in 1..6 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * 32)::int, 1);
    end loop;
    exit when not exists (
      select 1 from public.membership_applications where app_no = candidate
    );
  end loop;
  return candidate;
end;
$$;

create or replace function public.set_app_no()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.app_no is null or new.app_no = '' then
    new.app_no := public.gen_app_no();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_app_no on public.membership_applications;
create trigger trg_app_no
  before insert on public.membership_applications
  for each row execute function public.set_app_no();


-- ── 상태 변경 시각 자동 기록 ───────────────────────────────
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.touch_app_stamps()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  if new.status is distinct from old.status then
    if new.status = 'contacted' and new.contacted_at is null then
      new.contacted_at = now();
    end if;
    if new.status = 'active' and new.activated_at is null then
      new.activated_at = now();
    end if;
    if new.status = 'paid' and new.paid_at is null then
      new.paid_at = now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_leads_touch on public.membership_leads;
create trigger trg_leads_touch
  before update on public.membership_leads
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_app_touch on public.membership_applications;
create trigger trg_app_touch
  before update on public.membership_applications
  for each row execute function public.touch_app_stamps();


-- ═══════════════════════════════════════════════════════════
--  3. 익명 행동 기록 (KPI용)
--
--  개인을 알아볼 수 있는 값은 담지 않습니다.
--  sid 는 브라우저 탭이 열려 있는 동안만 쓰는 임의의 문자열이고,
--  IP 주소나 이름·연락처는 기록하지 않습니다.
-- ═══════════════════════════════════════════════════════════
create table if not exists public.site_events (
  id           bigint generated always as identity primary key,
  ev           text        not null,
  page         text,
  label        text,
  sid          text,
  device       text,
  utm_source   text,
  utm_medium   text,
  utm_campaign text,
  ref_host     text,
  created_at   timestamptz not null default now(),

  constraint chk_ev     check (ev in (
    'page_view','form_start','form_submit',
    'calc_use','cta_click','status_lookup','signup_step'
  )),
  constraint chk_ev_page   check (page   is null or char_length(page)   <= 120),
  constraint chk_ev_label  check (label  is null or char_length(label)  <= 80),
  constraint chk_ev_sid    check (sid    is null or char_length(sid)    <= 40),
  constraint chk_ev_device check (device is null or device in ('mobile','tablet','desktop'))
);

comment on table public.site_events is '익명 행동 기록 — 개인 식별 정보를 담지 않습니다';

create index if not exists idx_ev_created on public.site_events (created_at desc);
create index if not exists idx_ev_name    on public.site_events (ev, created_at desc);
create index if not exists idx_ev_sid     on public.site_events (sid);


-- ═══════════════════════════════════════════════════════════
--  4. 월별 목표치
-- ═══════════════════════════════════════════════════════════
create table if not exists public.kpi_targets (
  ym          text    primary key,
  lead_goal   int     not null default 0,
  app_goal    int     not null default 0,
  active_goal int     not null default 0,
  memo        text,
  updated_at  timestamptz not null default now(),

  constraint chk_ym check (ym ~ '^[0-9]{4}-[0-9]{2}$')
);

comment on table public.kpi_targets is '월별 목표 — 관리자 설정 화면에서 입력합니다 (ym 형식: 2027-01)';


-- ═══════════════════════════════════════════════════════════
--  5. 행 수준 보안
-- ═══════════════════════════════════════════════════════════
alter table public.membership_leads        enable row level security;
alter table public.membership_applications enable row level security;
alter table public.site_events             enable row level security;
alter table public.kpi_targets             enable row level security;


-- ── 사전 알림: 방문자는 쓰기만 ─────────────────────────────
drop policy if exists "anon can insert" on public.membership_leads;
create policy "anon can insert"
  on public.membership_leads
  for insert to anon
  with check (
    status = 'new'
    and source = 'web'
    and char_length(name) between 2 and 40
    and phone ~ '^01[0-9]{8,9}$'
  );

drop policy if exists "auth can select" on public.membership_leads;
create policy "auth can select" on public.membership_leads
  for select to authenticated using (true);

drop policy if exists "auth can update" on public.membership_leads;
create policy "auth can update" on public.membership_leads
  for update to authenticated using (true) with check (true);

drop policy if exists "auth can delete" on public.membership_leads;
create policy "auth can delete" on public.membership_leads
  for delete to authenticated using (true);


-- ── 가입 신청: 방문자는 쓰기만 ─────────────────────────────
-- 조회는 아래 app_lookup() 함수로만 가능합니다.
-- 관리자 메모·담당자 같은 내부 칼럼은 방문자가 넣을 수 없습니다.
drop policy if exists "anon can apply" on public.membership_applications;
create policy "anon can apply"
  on public.membership_applications
  for insert to anon
  with check (
    status = 'pending'
    and agree_terms   = true
    and agree_privacy = true
    and admin_memo  is null
    and owner_email is null
    and paid_at     is null
    and paid_amount is null
    and char_length(name) between 2 and 40
    and phone ~ '^01[0-9]{8,9}$'
  );

drop policy if exists "auth can read apps" on public.membership_applications;
create policy "auth can read apps" on public.membership_applications
  for select to authenticated using (true);

drop policy if exists "auth can edit apps" on public.membership_applications;
create policy "auth can edit apps" on public.membership_applications
  for update to authenticated using (true) with check (true);

drop policy if exists "auth can drop apps" on public.membership_applications;
create policy "auth can drop apps" on public.membership_applications
  for delete to authenticated using (true);


-- ── 행동 기록: 방문자는 쓰기만 ─────────────────────────────
drop policy if exists "anon can log" on public.site_events;
create policy "anon can log"
  on public.site_events
  for insert to anon
  with check (true);

drop policy if exists "auth can read events" on public.site_events;
create policy "auth can read events" on public.site_events
  for select to authenticated using (true);

drop policy if exists "auth can trim events" on public.site_events;
create policy "auth can trim events" on public.site_events
  for delete to authenticated using (true);


-- ── 목표치: 관리자만 ───────────────────────────────────────
drop policy if exists "auth owns targets" on public.kpi_targets;
create policy "auth owns targets" on public.kpi_targets
  for all to authenticated using (true) with check (true);


-- anon 역할에서 조회 권한을 확실히 떼어 둡니다
revoke select, update, delete on public.membership_applications from anon;
revoke select, update, delete on public.membership_leads        from anon;
revoke select, update, delete on public.site_events             from anon;
revoke all                    on public.kpi_targets             from anon;


-- ═══════════════════════════════════════════════════════════
--  6. 신청 조회 (방문자용)
--
--  신청번호와 휴대폰 번호가 모두 맞을 때만 진행 상태를 돌려줍니다.
--  관리자 메모나 다른 사람의 정보는 나가지 않습니다.
-- ═══════════════════════════════════════════════════════════
create or replace function public.app_lookup(p_app_no text, p_phone text)
returns table (
  app_no      text,
  name_masked text,
  join_type   text,
  status      text,
  created_at  timestamptz,
  updated_at  timestamptz
)
language sql
security definer
set search_path = public
as $$
  select a.app_no,
         -- 이름 가운데를 가립니다. 홍길동 → 홍*동, 김민 → 김*
         case when char_length(a.name) <= 2
              then left(a.name, 1) || '*'
              else left(a.name, 1) || repeat('*', char_length(a.name) - 2) || right(a.name, 1)
         end,
         a.join_type,
         a.status,
         a.created_at,
         a.updated_at
    from public.membership_applications a
   where upper(trim(a.app_no)) = upper(trim(p_app_no))
     and a.phone = regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')
     and a.status <> 'spam'
   limit 1;
$$;

revoke all on function public.app_lookup(text, text) from public;
grant execute on function public.app_lookup(text, text) to anon, authenticated;


-- ═══════════════════════════════════════════════════════════
--  6-2. 가입 신청 접수 (방문자용)
--
--  방문자는 신청 테이블을 읽을 수 없습니다. 그런데 접수 직후에는
--  신청번호를 화면에 보여 드려야 합니다. 그래서 테이블에 직접
--  넣지 않고 이 함수를 부릅니다. 함수가 대신 넣고 번호만 돌려줍니다.
--
--  관리자 메모·담당자·결제 기록처럼 내부에서만 쓰는 값은
--  방문자가 무엇을 보내든 무시합니다.
-- ═══════════════════════════════════════════════════════════
create or replace function public.submit_application(p jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text := regexp_replace(coalesce(p->>'phone', ''), '[^0-9]', '', 'g');
  v_name  text := btrim(coalesce(p->>'name', ''));
  v_type  text := coalesce(p->>'join_type', 'personal');
  v_biz   text := nullif(btrim(coalesce(p->>'biz_name', '')), '');
  v_bizno text := nullif(regexp_replace(coalesce(p->>'biz_no', ''), '[^0-9]', '', 'g'), '');
  v_no    text;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 40 then
    raise exception '이름을 두 글자 이상 적어 주세요' using errcode = 'P0001';
  end if;
  if v_phone !~ '^01[0-9]{8,9}$' then
    raise exception '휴대폰 번호를 다시 확인해 주세요' using errcode = 'P0001';
  end if;
  if coalesce((p->>'agree_terms')::boolean, false) is not true
     or coalesce((p->>'agree_privacy')::boolean, false) is not true then
    raise exception '필수 동의 항목을 확인해 주세요' using errcode = 'P0001';
  end if;
  if v_type not in ('personal','business') then
    v_type := 'personal';
  end if;
  if v_type = 'business' and (v_biz is null or char_length(v_biz) < 2) then
    raise exception '사업자로 신청하시려면 상호를 적어 주세요' using errcode = 'P0001';
  end if;
  if v_bizno is not null and char_length(v_bizno) <> 10 then
    raise exception '사업자등록번호는 10자리입니다' using errcode = 'P0001';
  end if;

  if exists (select 1 from membership_applications
              where phone = v_phone and status not in ('cancelled','spam')) then
    raise exception '이미 같은 번호로 접수된 신청이 있습니다' using errcode = 'P0002';
  end if;

  insert into membership_applications (
    name, phone, birth_year, region, join_type, family_count,
    biz_name, biz_no, pay_method, interest, referrer_name, memo,
    agree_terms, agree_privacy, agree_marketing, status,
    utm_source, utm_medium, utm_campaign, landing_page, ref_host
  ) values (
    v_name, v_phone,
    nullif(p->>'birth_year','')::int,
    nullif(btrim(coalesce(p->>'region','')), ''),
    v_type,
    case when v_type = 'business' then 0
         else least(greatest(coalesce(nullif(p->>'family_count','')::int, 0), 0), 3) end,
    case when v_type = 'business' then v_biz else null end,
    case when v_type = 'business' then v_bizno else null end,
    case when coalesce(p->>'pay_method','undecided') in ('card','transfer','store','undecided')
         then p->>'pay_method' else 'undecided' end,
    nullif(left(btrim(coalesce(p->>'interest','')), 200), ''),
    nullif(left(btrim(coalesce(p->>'referrer_name','')), 40), ''),
    nullif(left(btrim(coalesce(p->>'memo','')), 1000), ''),
    true, true,
    coalesce((p->>'agree_marketing')::boolean, false),
    'pending',
    nullif(left(coalesce(p->>'utm_source',''), 60), ''),
    nullif(left(coalesce(p->>'utm_medium',''), 60), ''),
    nullif(left(coalesce(p->>'utm_campaign',''), 60), ''),
    nullif(left(coalesce(p->>'landing_page',''), 120), ''),
    nullif(left(coalesce(p->>'ref_host',''), 120), '')
  )
  returning app_no into v_no;

  return v_no;
end;
$$;

revoke all on function public.submit_application(jsonb) from public;
grant execute on function public.submit_application(jsonb) to anon, authenticated;


-- ═══════════════════════════════════════════════════════════
--  7. KPI 집계 (관리자용)
--
--  모두 로그인한 관리자만 실행할 수 있습니다.
--  기간은 일 단위이고, 한국 시간(Asia/Seoul) 기준으로 끊습니다.
-- ═══════════════════════════════════════════════════════════

-- ── 7-1. 요약 ──────────────────────────────────────────────
create or replace function public.kpi_summary(p_days int default 30)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  d0 timestamptz := (current_date - (greatest(p_days, 1) - 1))::timestamptz;
  pv_prev timestamptz := (current_date - (greatest(p_days, 1) * 2 - 1))::timestamptz;
  v_ym text := to_char(current_date, 'YYYY-MM');
  result json;
begin
  if auth.role() <> 'authenticated' then
    raise exception '관리자 로그인이 필요합니다';
  end if;

  select json_build_object(
    'days', greatest(p_days, 1),
    'from', d0,

    -- 가입 신청
    'app_total',     (select count(*) from membership_applications where status <> 'spam'),
    'app_period',    (select count(*) from membership_applications where status <> 'spam' and created_at >= d0),
    'app_prev',      (select count(*) from membership_applications where status <> 'spam' and created_at >= pv_prev and created_at < d0),
    'app_today',     (select count(*) from membership_applications where status <> 'spam' and created_at >= current_date),
    'app_pending',   (select count(*) from membership_applications where status = 'pending'),
    'app_contacted', (select count(*) from membership_applications where status = 'contacted'),
    'app_paid',      (select count(*) from membership_applications where status = 'paid'),
    'app_active',    (select count(*) from membership_applications where status = 'active'),
    'app_cancelled', (select count(*) from membership_applications where status = 'cancelled'),
    'app_business',  (select count(*) from membership_applications where status <> 'spam' and join_type = 'business'),
    'family_total',  (select coalesce(sum(family_count), 0) from membership_applications where status in ('paid','active')),

    -- 사전 알림
    'lead_total',  (select count(*) from membership_leads where status <> 'spam'),
    'lead_period', (select count(*) from membership_leads where status <> 'spam' and created_at >= d0),
    'lead_prev',   (select count(*) from membership_leads where status <> 'spam' and created_at >= pv_prev and created_at < d0),
    'lead_today',  (select count(*) from membership_leads where status <> 'spam' and created_at >= current_date),
    'lead_new',    (select count(*) from membership_leads where status = 'new'),
    'lead_mkt',    (select count(*) from membership_leads where status <> 'spam' and marketing),

    -- 행동
    'views',    (select count(*) from site_events where ev = 'page_view' and created_at >= d0),
    'visitors', (select count(distinct sid) from site_events where ev = 'page_view' and created_at >= d0 and sid is not null),
    'form_start',  (select count(distinct sid) from site_events where ev = 'form_start'  and created_at >= d0 and sid is not null),
    'form_submit', (select count(distinct sid) from site_events where ev = 'form_submit' and created_at >= d0 and sid is not null),
    'calc_use',    (select count(distinct sid) from site_events where ev = 'calc_use'    and created_at >= d0 and sid is not null),

    -- 이번 달 목표
    'goal', (select json_build_object(
               'ym', t.ym, 'lead', t.lead_goal, 'app', t.app_goal, 'active', t.active_goal)
             from kpi_targets t where t.ym = v_ym),
    'month_lead',   (select count(*) from membership_leads
                      where status <> 'spam' and to_char(created_at at time zone 'Asia/Seoul', 'YYYY-MM') = v_ym),
    'month_app',    (select count(*) from membership_applications
                      where status <> 'spam' and to_char(created_at at time zone 'Asia/Seoul', 'YYYY-MM') = v_ym),
    'month_active', (select count(*) from membership_applications
                      where status = 'active' and to_char(coalesce(activated_at, created_at) at time zone 'Asia/Seoul', 'YYYY-MM') = v_ym)
  ) into result;

  return result;
end;
$$;

revoke all on function public.kpi_summary(int) from public, anon;
grant execute on function public.kpi_summary(int) to authenticated;


-- ── 7-2. 일별 추이 ─────────────────────────────────────────
create or replace function public.kpi_daily(p_days int default 30)
returns table (
  d          date,
  leads      bigint,
  apps       bigint,
  actives    bigint,
  views      bigint,
  visitors   bigint
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() <> 'authenticated' then
    raise exception '관리자 로그인이 필요합니다';
  end if;

  return query
  with span as (
    select generate_series(
             current_date - (greatest(p_days, 1) - 1),
             current_date,
             interval '1 day'
           )::date as d
  )
  select s.d,
    (select count(*) from membership_leads l
      where l.status <> 'spam'
        and (l.created_at at time zone 'Asia/Seoul')::date = s.d),
    (select count(*) from membership_applications a
      where a.status <> 'spam'
        and (a.created_at at time zone 'Asia/Seoul')::date = s.d),
    (select count(*) from membership_applications a
      where a.status = 'active'
        and (coalesce(a.activated_at, a.created_at) at time zone 'Asia/Seoul')::date = s.d),
    (select count(*) from site_events e
      where e.ev = 'page_view'
        and (e.created_at at time zone 'Asia/Seoul')::date = s.d),
    (select count(distinct e.sid) from site_events e
      where e.ev = 'page_view' and e.sid is not null
        and (e.created_at at time zone 'Asia/Seoul')::date = s.d)
  from span s
  order by s.d;
end;
$$;

revoke all on function public.kpi_daily(int) from public, anon;
grant execute on function public.kpi_daily(int) to authenticated;


-- ── 7-3. 분포 (지역 · 관심 · 유입 · 기기 · 페이지) ─────────
create or replace function public.kpi_breakdown(p_days int default 30)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  d0 timestamptz := (current_date - (greatest(p_days, 1) - 1))::timestamptz;
  result json;
begin
  if auth.role() <> 'authenticated' then
    raise exception '관리자 로그인이 필요합니다';
  end if;

  select json_build_object(

    -- 지역: 가입 신청과 사전 알림을 합산합니다
    'region', (
      select coalesce(json_agg(x order by x.n desc), '[]'::json) from (
        select coalesce(region, '미입력') as k, count(*) as n
          from (
            select region from membership_applications where status <> 'spam' and created_at >= d0
            union all
            select region from membership_leads        where status <> 'spam' and created_at >= d0
          ) u
         group by 1
      ) x
    ),

    -- 관심 서비스: 쉼표로 묶인 값을 펼쳐서 셉니다
    'interest', (
      select coalesce(json_agg(x order by x.n desc), '[]'::json) from (
        select trim(tag) as k, count(*) as n
          from (
            select unnest(string_to_array(interest, ',')) as tag
              from membership_applications where status <> 'spam' and created_at >= d0 and interest is not null
            union all
            select unnest(string_to_array(interest, ',')) as tag
              from membership_leads where status <> 'spam' and created_at >= d0 and interest is not null
          ) u
         where trim(tag) <> ''
         group by 1
      ) x
    ),

    -- 가입 형태
    'join_type', (
      select coalesce(json_agg(x order by x.n desc), '[]'::json) from (
        select join_type as k, count(*) as n
          from membership_applications
         where status <> 'spam' and created_at >= d0
         group by 1
      ) x
    ),

    -- 결제 희망 수단
    'pay_method', (
      select coalesce(json_agg(x order by x.n desc), '[]'::json) from (
        select pay_method as k, count(*) as n
          from membership_applications
         where status <> 'spam' and created_at >= d0
         group by 1
      ) x
    ),

    -- 유입 경로: 신청 기준
    'source', (
      select coalesce(json_agg(x order by x.n desc), '[]'::json) from (
        select coalesce(nullif(utm_source, ''), '직접 유입') as k, count(*) as n
          from (
            select utm_source from membership_applications where status <> 'spam' and created_at >= d0
            union all
            select utm_source from membership_leads        where status <> 'spam' and created_at >= d0
          ) u
         group by 1
      ) x
    ),

    -- 유입 경로: 방문 기준
    'visit_source', (
      select coalesce(json_agg(x order by x.n desc), '[]'::json) from (
        select coalesce(nullif(utm_source, ''), nullif(ref_host, ''), '직접 유입') as k,
               count(distinct sid) as n
          from site_events
         where ev = 'page_view' and created_at >= d0 and sid is not null
         group by 1
         limit 12
      ) x
    ),

    -- 기기
    'device', (
      select coalesce(json_agg(x order by x.n desc), '[]'::json) from (
        select coalesce(device, '미상') as k, count(distinct sid) as n
          from site_events
         where ev = 'page_view' and created_at >= d0 and sid is not null
         group by 1
      ) x
    ),

    -- 많이 본 페이지
    'page', (
      select coalesce(json_agg(x order by x.n desc), '[]'::json) from (
        select coalesce(page, '/') as k, count(*) as n
          from site_events
         where ev = 'page_view' and created_at >= d0
         group by 1
         limit 15
      ) x
    ),

    -- 눌린 버튼
    'cta', (
      select coalesce(json_agg(x order by x.n desc), '[]'::json) from (
        select coalesce(label, '미상') as k, count(*) as n
          from site_events
         where ev = 'cta_click' and created_at >= d0
         group by 1
         limit 12
      ) x
    ),

    -- 가입 신청 단계별 이탈
    'signup_step', (
      select coalesce(json_agg(x order by x.k), '[]'::json) from (
        select label as k, count(distinct sid) as n
          from site_events
         where ev = 'signup_step' and created_at >= d0 and sid is not null
         group by 1
      ) x
    )

  ) into result;

  return result;
end;
$$;

revoke all on function public.kpi_breakdown(int) from public, anon;
grant execute on function public.kpi_breakdown(int) to authenticated;


-- ── 7-4. 처리 속도 ─────────────────────────────────────────
-- 접수에서 연락까지, 연락에서 가입까지 걸린 시간의 중앙값입니다.
create or replace function public.kpi_speed(p_days int default 90)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  d0 timestamptz := (current_date - (greatest(p_days, 1) - 1))::timestamptz;
  result json;
begin
  if auth.role() <> 'authenticated' then
    raise exception '관리자 로그인이 필요합니다';
  end if;

  select json_build_object(
    'to_contact_hours', (
      select round(extract(epoch from percentile_cont(0.5) within group (
               order by contacted_at - created_at)) / 3600.0, 1)
        from membership_applications
       where contacted_at is not null and created_at >= d0
    ),
    'to_active_hours', (
      select round(extract(epoch from percentile_cont(0.5) within group (
               order by activated_at - created_at)) / 3600.0, 1)
        from membership_applications
       where activated_at is not null and created_at >= d0
    ),
    'stale_pending', (
      select count(*) from membership_applications
       where status = 'pending' and created_at < now() - interval '48 hours'
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.kpi_speed(int) from public, anon;
grant execute on function public.kpi_speed(int) to authenticated;


-- ═══════════════════════════════════════════════════════════
--  8. 행동 기록 정리
--
--  행동 기록은 집계용이라 오래 둘 이유가 없습니다.
--  관리자 설정 화면의 버튼이 이 함수를 부릅니다.
-- ═══════════════════════════════════════════════════════════
create or replace function public.purge_events(p_keep_days int default 180)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  removed int;
begin
  if auth.role() <> 'authenticated' then
    raise exception '관리자 로그인이 필요합니다';
  end if;

  delete from site_events
   where created_at < now() - (greatest(p_keep_days, 7) || ' days')::interval;

  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.purge_events(int) from public, anon;
grant execute on function public.purge_events(int) to authenticated;


-- ═══════════════════════════════════════════════════════════
--  9. 관리자 계정 만들기
-- ═══════════════════════════════════════════════════════════
-- SQL 로 만들지 않습니다. 아래 경로에서 직접 추가하십시오.
--   Supabase 대시보드 → Authentication → Users → Add user
--   Email / Password 입력 후 "Auto Confirm User" 체크
--
-- 아무나 관리자 계정을 만들지 못하도록 아래도 함께 꺼 주십시오.
--   Authentication → Providers → Email → "Enable Sign Ups" 끄기


-- ═══════════════════════════════════════════════════════════
--  10. 확인용 조회
-- ═══════════════════════════════════════════════════════════
-- select public.kpi_summary(30);
-- select * from public.kpi_daily(14);
-- select public.kpi_breakdown(30);
-- select public.kpi_speed(90);
--
-- 신청 조회 동작 확인 (실제 신청번호·번호로 바꿔 보십시오)
-- select * from public.app_lookup('OM-A3K7Q2', '010-1234-5678');
