# HMK 오렌지 멤버십 홈페이지

HMK 홀딩스그룹 오렌지 멤버십 소개 사이트. 정적 HTML/CSS/JS로만 구성되어 있어 빌드 도구 없이 그대로 배포됩니다.

- 저장소 · `naadaa87/orangemembership`
- 배포 · Cloudflare Pages
- 기획 · 총괄기획본부

---

## 폴더 구조

```
/
├── index.html          메인
├── benefits.html       혜택 안내
├── tiers.html          등급 · 회비
├── points.html         오렌지 포인트
├── partners.html       제휴 혜택
├── community.html      커뮤니티
├── guide.html          이용 안내 · FAQ
├── faq.html            자주 묻는 질문
├── insights.html       멤버십 가이드 모음
├── guide-*.html        해설 글
├── signup.html         ★ 회원 가입 신청
├── status.html         ★ 신청 상태 조회
├── join.html           오픈 사전 알림 신청
├── terms.html          약관 · 개인정보 처리방침
├── 404.html
│
├── admin.html          ★ 관리자 — 대시보드
├── admin-apps.html     ★ 관리자 — 가입 신청
├── admin-leads.html    ★ 관리자 — 사전 알림
├── admin-kpi.html      ★ 관리자 — KPI 분석
├── admin-settings.html ★ 관리자 — 설정 · 점검
│
├── robots.txt / sitemap.xml / llms.txt / rss.xml
├── _headers            Cloudflare 캐시 · 보안 헤더
├── _redirects          옛 주소 → 현재 주소 전환
├── build.py            옛 생성기 (지금은 실행이 막혀 있습니다)
├── supabase/
│   └── schema.sql      ★ 표 · 보안정책 · 집계 함수 SQL
└── assets/
    ├── css/style.css       공통
    ├── css/guide.css       해설 글
    ├── css/app.css       ★ 가입 신청 · 신청 조회
    ├── css/admin.css     ★ 관리자
    ├── js/config.js        ★ Supabase 주소 · 키를 넣는 곳
    ├── js/main.js          공통
    ├── js/track.js       ★ 익명 방문 기록
    ├── js/app.js         ★ 가입 신청 · 신청 조회
    ├── js/admin-core.js  ★ 관리자 공통 (로그인 · 그래프)
    ├── js/admin-*.js     ★ 관리자 화면별 동작
    └── img/
```

★ 표시는 2026년 12월에 새로 들어간 것입니다.


---

## GitHub 업로드

> **반드시 폴더 안의 내용물을 드래그해서 올리십시오.**
> `om` 폴더 자체를 올리거나 `choose your files` 버튼으로 개별 선택하면 `assets/` 하위 경로가 평평해지면서 파일이 서로 덮어써집니다.

1. https://github.com/naadaa87/orangemembership 접속
2. `Add file` → `Upload files`
3. 탐색기에서 이 폴더를 열고 **안의 항목 전체를 선택해 드래그**
   (`index.html`, `assets` 폴더, `_headers`, `robots.txt` 등)
4. `assets/css/style.css` 처럼 경로가 살아 있는지 목록에서 확인
5. Commit

---

## Cloudflare Pages 설정

| 항목 | 값 |
|---|---|
| Framework preset | **None** |
| Build command | *(비워 둠)* |
| Build output directory | **/** |
| Root directory | *(비워 둠)* |

`_headers` 파일이 있으면 캐시와 보안 헤더가 자동 적용됩니다.

---

## 배포 후 해야 할 일

### 1. 도메인

`https://orangemembership.com` 으로 이미 맞춰져 있습니다.
도메인을 바꾸실 일이 생기면 아래 네 곳을 함께 고치십시오.

- 각 HTML의 `<link rel="canonical">`, `og:url`, `og:image`
- `robots.txt` 의 Sitemap 주소
- `sitemap.xml` 의 모든 `<loc>`
- `llms.txt`, `rss.xml`

> **`build.py` 는 돌리지 마십시오.**
> 2026년 12월 작업분(검색 노출, 가입 기능)이 반영돼 있지 않아 실행하면 되돌아갑니다.
> 지금은 안전장치가 걸려 있어 실행해도 멈추고 안내만 띄웁니다.
> 내용을 고치실 때는 HTML 파일을 직접 여십시오.

### 2. Supabase 연동

가입 신청, 사전 알림, 관리자 화면, KPI 집계가 모두 Supabase 하나로 돌아갑니다.

**① 프로젝트 생성** — Supabase에서 새 프로젝트를 만듭니다. 리전은 `Northeast Asia (Seoul)` 를 고르십시오.

**② 표 만들기** — SQL Editor 를 열고 `supabase/schema.sql` 전체를 붙여넣어 실행합니다.
표, 인덱스, 행 수준 보안(RLS), 집계 함수가 한 번에 만들어집니다.
여러 번 실행해도 안전하니 내용이 바뀌면 다시 돌리시면 됩니다.

**③ 키 입력** — Project Settings → API 에서 두 값을 복사해 `assets/js/config.js` 에 넣습니다.

```js
window.HMK_CONFIG = {
  SUPABASE_URL: 'https://abcdefghijk.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  TABLE: 'membership_leads'
};
```

anon 키는 브라우저에 노출되는 것이 정상입니다. 실제 보안은 RLS가 담당합니다.
**`service_role` 키는 절대 넣지 마십시오.**

**④ 관리자 계정 추가** — Authentication → Users → Add user 에서 이메일과 비밀번호를 만들고
`Auto Confirm User` 를 체크합니다. 이어서 Authentication → Providers → Email 에서
**Enable Sign Ups 를 꺼 두십시오.** 켜져 있으면 누구나 계정을 만들어 신청자 명단을 볼 수 있습니다.

**⑤ 확인** — `admin-settings.html` 의 **연결 점검**이 전부 초록불이면 끝입니다.
표와 집계 함수를 하나씩 눌러 보고 결과를 알려 줍니다.

`config.js` 가 비어 있으면 폼은 실제 전송 없이 성공 화면만 보여 주는 미리보기로 동작합니다.

#### 표 구성

| 표 | 담는 것 |
|---|---|
| `membership_applications` | 회원 가입 신청. 신청번호(`OM-A3K7Q2`)가 자동으로 붙습니다 |
| `membership_leads` | 오픈 사전 알림 신청 |
| `site_events` | 익명 방문 기록 (KPI용) |
| `kpi_targets` | 월별 목표치 |

#### 가입 신청 상태

`pending` 접수 → `contacted` 연락완료 → `paid` 결제확인 → `active` 가입완료
그 밖에 `hold` 보류, `cancelled` 취소, `spam` 스팸.

상태를 바꾸면 연락 시각·가입 시각이 자동으로 기록됩니다. KPI의 처리 속도가 이 값을 씁니다.

#### 방문자가 할 수 있는 일

| 하는 일 | 되는지 |
|---|---|
| 가입 신청 넣기 | 됨 (`submit_application` 함수를 통해서만) |
| 사전 알림 넣기 | 됨 |
| 방문 기록 남기기 | 됨 |
| 자기 신청 조회 | 됨 (신청번호 + 본인 휴대폰 번호가 둘 다 맞을 때) |
| 남의 신청 조회 | **안 됨** |
| 상태를 가입완료로 위조 | **안 됨** |
| 관리자 메모 주입 | **안 됨** |
| 동의 없이 접수 | **안 됨** |
| KPI 집계 조회 | **안 됨** |

신청 조회는 이름 가운데를 가려서(`홍*동`) 돌려주고, 관리자 메모는 내보내지 않습니다.

### 2-1. 관리자 화면

주소는 `https://orangemembership.com/admin.html` 입니다. 로그인하면 다섯 화면을 함께 쓰실 수 있습니다.

| 화면 | 하는 일 |
|---|---|
| **대시보드** | 기간별 요약, 일별 추이, 이번 달 목표 달성률, 최근 신청 10건. 48시간 넘게 연락 못 드린 건이 있으면 위에 알려 줍니다 |
| **가입 신청** | 목록 · 검색 · 필터 · 상태 변경 · 상세 보기 · 관리자 메모 · CSV |
| **사전 알림** | 목록 · 검색 · 필터 · 상태 변경 · CSV |
| **KPI 분석** | 방문에서 가입까지 퍼널, 지역 · 관심 · 유입 경로 · 기기 · 페이지 · 버튼 분포, 처리 속도 |
| **설정 · 점검** | 연결 점검, 월별 목표 입력, 데이터 내려받기, 오래된 방문 기록 정리 |

CSV는 엑셀에서 한글이 깨지지 않도록 BOM을 붙여 내려받습니다.
신청자 연락처가 그대로 들어가므로 파일 취급에 주의해 주십시오.

`robots.txt` 와 `_headers` 에서 검색 노출을 막아 두었습니다.
로그인 없이는 아무 데이터도 보이지 않지만, 주소를 아는 사람은 로그인 화면까지는 올 수 있으니
계정 관리는 신중히 하십시오.

### 2-2. 방문 기록에 대해

`site_events` 에는 **이름, 연락처, IP 주소를 담지 않습니다.** 쿠키도 쓰지 않습니다.
구분자(`sid`)는 브라우저 탭이 열려 있는 동안만 쓰는 임의의 문자열이라
탭을 닫으면 사라지고, 다음에 다시 오셔도 같은 사람인지 알 수 없습니다.

브라우저의 추적 방지 설정(Do Not Track / Global Privacy Control)이 켜져 있으면
아무것도 보내지 않습니다.

쌓인 기록은 **설정 · 점검 → 방문 기록 정리**에서 지우실 수 있습니다.
가입 신청과 사전 알림 내역은 지워지지 않습니다.

### 3. 개인정보 처리방침 보완

`terms.html` 의 아래 두 항목은 확정 정보를 채워야 합니다.

- 5번 처리 위탁 — 문자 발송·데이터 보관 위탁사 상호와 위탁 업무
- 9번 개인정보 보호책임자 — 성명, 직위, 연락처

---

## 콘텐츠 수정 방법

HTML 파일을 직접 여십시오. 고치실 내용이 있는 페이지만 열면 됩니다.

메뉴와 푸터는 모든 HTML에 똑같이 들어 있어서, 메뉴 항목을 더하거나 빼실 때는
전체 페이지를 함께 고치셔야 합니다. 찾으실 자리는 이렇습니다.

- 상단 메뉴 · `<nav class="menu">`
- 휴대폰 메뉴 · `<div class="mnav">`
- 푸터 · `<footer>`
- 화면 아래 고정 버튼 · `<div class="mcta">`

CSS와 JS는 `assets/` 안에서 직접 고치시면 전 페이지에 반영됩니다.

> `build.py` 는 옛 생성기입니다. 실행하면 2026년 12월 작업분이 사라지므로
> 지금은 멈추도록 막아 두었습니다.

## 디자인 토큰

| 항목 | 값 |
|---|---|
| 오렌지 | `#E76D27` |
| 네이비 | `#1C2A4F` |
| 본문 폰트 | Pretendard Variable |
| 숫자 폰트 | IBM Plex Mono |
| 모서리 | 16px (큰 카드 24px) |
| 배경 | 흰색 / 웜화이트 `#FAF7F3` |

---

## 표기 관련 주의

사이트에 적힌 회비·혜택·등급 조건은 2027년 1월 시행 목표의 계획안입니다.
아래 원칙을 지켜 작성했으므로 수정하실 때도 유지해 주십시오.

- 대부업 관련 상품은 멤버십 혜택에 포함하지 않음
- 토큰증권·지분투자 관련 표현 사용하지 않음
- "최대" 금액 표기 시 산정 근거 병기
- 자동갱신·해지·환불 조건을 명시하고 해지 경로를 숨기지 않음
- 제휴 혜택은 제휴사 사정으로 변경될 수 있음을 고지
