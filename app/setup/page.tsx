import { readFileSync } from "fs";
import { join } from "path";
import { cookies } from "next/headers";
import { env, getAppBaseUrl, getGoogleRedirectUri } from "@/lib/env";

export default async function SetupPage({
  searchParams
}: {
  searchParams: Promise<{ google?: string; reason?: string; code?: string }>;
}) {
  const envExample = readFileSync(join(process.cwd(), ".env.example"), "utf8");
  const params = await searchParams;
  const googleState = params.google;
  const cookieStore = await cookies();
  const googleCalendarCount = cookieStore.get("google_calendar_count")?.value;
  const appBaseUrl = env.APP_BASE_URL ? getAppBaseUrl() : "https://your-project.vercel.app";
  const googleRedirectUri =
    env.APP_BASE_URL || env.GOOGLE_REDIRECT_URI
      ? getGoogleRedirectUri()
      : "https://your-project.vercel.app/api/auth/google/callback";

  return (
    <main className="page">
      <div className="topbar">
        <div className="logo">Setup Guide</div>
      </div>
      {googleState ? (
        <section className="card panel">
          <p className="eyebrow">Google OAuth Status</p>
          <h2>연결 상태 안내</h2>
          <p>
            {googleState === "missing-env" && "Google OAuth 환경변수가 비어 있어 연결을 시작할 수 없습니다."}
            {googleState === "error" && `Google 인증이 거부되었거나 실패했습니다. 사유: ${params.reason ?? "unknown"}`}
            {googleState === "missing-code" && "콜백은 도달했지만 authorization code가 없습니다."}
            {googleState === "connected" &&
              `Google OAuth 연결과 캘린더 목록 조회까지 성공했습니다. 현재 감지된 캘린더 수는 ${googleCalendarCount ?? "0"}개입니다.`}
            {googleState === "callback-received" &&
              "Google 콜백은 정상적으로 도달했습니다. 다음 단계는 이 code를 access token으로 교환하는 서버 로직입니다."}
            {googleState === "token-exchange-failed" &&
              `Google 토큰 교환 또는 캘린더 조회에 실패했습니다. 사유: ${params.reason ?? "unknown"}`}
          </p>
          {params.code ? <pre className="code-block">{params.code}</pre> : null}
        </section>
      ) : null}
      <div className="grid">
        <section className="card panel stack">
          <div>
            <p className="eyebrow">Step 1</p>
            <h2>Supabase 프로젝트 생성</h2>
            <ul className="check-list">
              <li>Authentication에서 Google provider 활성화</li>
              <li>SQL Editor에서 스키마 적용</li>
              <li>프로젝트 URL과 anon key 확보</li>
            </ul>
          </div>
          <div>
            <p className="eyebrow">Step 2</p>
            <h2>환경변수 설정</h2>
            <pre className="code-block">{envExample}</pre>
            <ul className="check-list">
              <li>`APP_BASE_URL`은 실제 배포 도메인으로 설정</li>
              <li>`GOOGLE_REDIRECT_URI`는 비워두면 `APP_BASE_URL/api/auth/google/callback` 사용</li>
              <li>`SUPABASE_SERVICE_ROLE_KEY`는 서버 환경변수로만 등록</li>
            </ul>
          </div>
        </section>

        <section className="card panel stack">
          <div>
            <p className="eyebrow">Step 3</p>
            <h2>Google OAuth 연결</h2>
            <ul className="check-list">
              <li>Google Cloud에서 OAuth 클라이언트 생성</li>
              <li>리디렉션 URI를 앱 도메인 기준으로 등록</li>
              <li>Calendar readonly scope부터 시작</li>
              <li>`/api/auth/google/login`으로 연결 시작 가능</li>
            </ul>
            <pre className="code-block">{`배포 도메인: ${appBaseUrl}\nGoogle Redirect URI: ${googleRedirectUri}`}</pre>
          </div>
          <div>
            <p className="eyebrow">Step 4</p>
            <h2>배포</h2>
            <ul className="check-list">
              <li>Vercel에 프로젝트 연결</li>
              <li>환경변수 등록</li>
              <li>Supabase RLS 설정 확인</li>
              <li>배포 후 `데모로 웹앱 열기`와 Google 로그인 둘 다 확인</li>
            </ul>
          </div>
        </section>
      </div>
    </main>
  );
}
