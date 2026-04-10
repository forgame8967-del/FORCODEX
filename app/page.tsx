import Link from "next/link";

export default function LandingPage() {
  return (
    <main className="page">
      <section className="hero">
        <div className="card hero-main">
          <p className="eyebrow">Schedule Assistant</p>
          <h1>배포 가능한 일정 비서 웹앱</h1>
          <p>
            로컬 스케줄러에서 만들었던 반복 일정, 1회 일정, 달력, 기록 기능을
            여러 기기에서 쓸 수 있는 웹앱 구조로 옮기기 위한 베이스입니다.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/api/auth/demo-login?next=/app">
              데모로 웹앱 열기
            </Link>
            <Link className="button secondary" href="/sign-in?next=/app">
              로그인 후 열기
            </Link>
            <Link className="button secondary" href="/setup">
              세팅 가이드
            </Link>
          </div>
        </div>

        <div className="card hero-side">
          <p className="eyebrow">Product Direction</p>
          <h2>Next.js + Supabase + Google Calendar</h2>
          <ul className="feature-list">
            <li>로그인 기반 일정 관리</li>
            <li>DB 저장과 기기 간 동기화</li>
            <li>Google OAuth 연동 구조</li>
            <li>Vercel 배포를 전제로 한 앱 라우팅</li>
          </ul>
          <p className="tiny-note">
            로컬 앱은 `스케줄러로컬 실행.cmd`, 웹앱은 `스케줄러웹 실행.cmd`로 분리했습니다.
          </p>
        </div>
      </section>

      <section className="grid">
        <article className="card panel">
          <p className="eyebrow">App</p>
          <h3>실제 사용 흐름</h3>
          <p>월간 캘린더, 오늘 아젠다, 빠른 일정 입력 흐름을 먼저 앱 화면에 구성했습니다.</p>
        </article>
        <article className="card panel">
          <p className="eyebrow">Data</p>
          <h3>Supabase 이전 준비</h3>
          <p>현재 더미 상태 로직을 DB 기반 CRUD로 바꾸기 쉬운 구조로 맞춰 두었습니다.</p>
        </article>
        <article className="card panel">
          <p className="eyebrow">Sync</p>
          <h3>Google Calendar 확장</h3>
          <p>지금은 연결 준비 단계고, 다음으로 OAuth 콜백과 실제 동기화를 붙이면 됩니다.</p>
        </article>
      </section>

      <section className="grid">
        <article className="card panel">
          <p className="eyebrow">Local App</p>
          <h3>스케줄러로컬</h3>
          <p>
            예전 브라우저 로컬 저장 기반 앱입니다. 기존 데이터와 알림 흐름을 그대로 유지할 때
            사용합니다.
          </p>
          <p className="tiny-note">실행 파일: 바탕화면 `스케줄러로컬 실행.cmd`</p>
        </article>
        <article className="card panel">
          <p className="eyebrow">Web App</p>
          <h3>스케줄러웹</h3>
          <p>
            새 Next.js 웹앱입니다. 데모 모드, JSON 가져오기, 백업 복원, Google 연동 구조를
            확인할 수 있습니다.
          </p>
          <p className="tiny-note">실행 파일: 바탕화면 `스케줄러웹 실행.cmd`</p>
        </article>
        <article className="card panel">
          <p className="eyebrow">Migration</p>
          <h3>로컬에서 웹으로 옮기기</h3>
          <p>
            로컬 앱에서 JSON 백업을 내보낸 뒤, 웹앱 상단의 `JSON 가져오기`로 불러오면 기존
            일정들을 이어서 쓸 수 있습니다.
          </p>
        </article>
      </section>
    </main>
  );
}
