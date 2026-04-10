"use client";

import { useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type SignInPanelProps = {
  nextPath: string;
  hasSupabaseEnv: boolean;
};

export function SignInPanel({ nextPath, hasSupabaseEnv }: SignInPanelProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleGoogleSignIn() {
    if (!hasSupabaseEnv) {
      setError("Supabase 환경변수가 아직 없어 Google 로그인을 시작할 수 없습니다.");
      return;
    }

    try {
      setIsLoading(true);
      setError("");
      const supabase = createBrowserSupabaseClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error: signInError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo
        }
      });

      if (signInError) {
        setError(signInError.message);
      }
    } catch (unknownError) {
      setError(unknownError instanceof Error ? unknownError.message : "로그인 시작 중 오류가 발생했습니다.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section className="card panel auth-panel">
      <p className="eyebrow">Authentication</p>
      <h1>로그인</h1>
      <p className="hero-copy">
        실제 배포에서는 Supabase Auth로 로그인하고, 아직 설정 전이라면 데모 모드로 바로
        들어가서 흐름을 확인할 수 있습니다.
      </p>

      <div className="auth-actions">
        <button className="button primary" type="button" onClick={handleGoogleSignIn} disabled={isLoading}>
          {isLoading ? "연결 중..." : "Google로 로그인"}
        </button>
        <a className="button secondary" href={`/api/auth/demo-login?next=${encodeURIComponent(nextPath)}`}>
          데모로 둘러보기
        </a>
        <a className="button secondary" href="/setup">
          환경설정 보기
        </a>
      </div>

      {error ? <p className="error-text">{error}</p> : null}
      {!hasSupabaseEnv ? (
        <p className="tiny-note">현재는 데모 로그인만 바로 사용할 수 있습니다.</p>
      ) : null}
    </section>
  );
}
