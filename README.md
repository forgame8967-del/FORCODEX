# Schedule Assistant Web

배포 가능한 `Schedule Assistant` 웹앱 베이스입니다. 현재는 Next.js 기반 프로토타입 단계이며, 로컬 버전에서 만들었던 핵심 흐름을 웹앱 형태로 옮기기 시작한 상태입니다.

## 현재 포함된 것

- Next.js App Router 구조
- 랜딩 페이지
- 실제 상호작용이 있는 앱 프로토타입 화면
- 월간 캘린더와 선택 날짜 아젠다
- 1회 일정 / 반복 일정 입력 폼
- 오늘 / 이번주 / 전체 필터
- 브라우저 로컬 저장 기반 데모 지속성
- Supabase 환경변수 자리
- Google OAuth 시작/콜백 라우트 골격
- 일정 조회/생성 API 골격
- Google 캘린더 목록 조회용 토큰 교환 골격
- Health 체크 API

## 설치

```bash
cd /home/hajun/code/schedule-assistant-web
npm install
```

## 실행

`.env.example`를 복사해 `.env.local`을 만든 뒤 개발 서버를 실행합니다.

```bash
cp .env.example .env.local
npm run dev
```

바탕화면 실행 파일은 아래처럼 분리되어 있습니다.

- `스케줄러로컬 실행.cmd`: 예전 로컬 앱, `http://localhost:8765`
- `스케줄러웹 실행.cmd`: 새 Next.js 웹앱, `http://localhost:3000`

## 배포 공유

다른 사람과 공유하려면 로컬 실행 파일이 아니라 웹 배포 URL을 사용합니다.

기본 흐름:

1. Vercel에 `schedule-assistant-web` 프로젝트 연결
2. 아래 환경변수 등록
3. `APP_BASE_URL`을 실제 배포 URL로 설정
4. Google Cloud와 Supabase에 같은 배포 URL 기준 redirect/auth 설정 등록
5. 배포 후 URL을 다른 사람에게 공유

핵심 환경변수:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
APP_BASE_URL=https://your-project.vercel.app
GOOGLE_REDIRECT_URI=
```

`GOOGLE_REDIRECT_URI`를 비워두면 `APP_BASE_URL/api/auth/google/callback`을 사용합니다.

## 프로토타입 상태

현재 `/app` 화면은 더미 상태 기반 프로토타입이지만, `/api/schedules`와 Google OAuth 라우트까지 포함된 웹앱 골격입니다. 환경변수가 비어 있으면 데모 모드로 동작하고, 값이 들어오면 Supabase/Google 쪽 실제 연결로 확장할 수 있게 구성했습니다.

브라우저 기준으로는 로컬 저장이 붙어 있어서 새로고침 후에도 데모 일정이 유지됩니다.

기존 로컬 앱 데이터는 브라우저 origin이 달라 자동 공유되지 않습니다. 예전 앱에서 JSON 백업을
내보낸 뒤, 웹앱의 `JSON 가져오기` 기능으로 이전해야 합니다.

## 현재 구현 상태

- Supabase Auth 세션 기반 보호 라우트
- `user_id` 기준 `schedules` CRUD
- Google OAuth callback 이후 `integrations_google` upsert
- Google Calendar 이벤트를 `schedules.source = 'google_calendar'`로 동기화
- 앱 화면에서 Google 수동 재동기화 실행

## Supabase 적용

RLS 정책과 Google sync용 인덱스/컬럼은 아래 SQL을 먼저 적용해야 합니다.

```bash
/home/hajun/code/schedule-assistant-web/supabase/2026-04-10_rls_and_google_sync.sql
```

핵심 전제는 다음과 같습니다.

- `schedules`와 `integrations_google` 모두 RLS 활성화
- 인증 사용자는 자기 `user_id` 행만 읽기/쓰기 가능
- Google 동기화 upsert를 위해 `schedules(user_id, source, external_uid)` 유니크 인덱스 필요
- `integrations_google.updated_at` 컬럼 필요
