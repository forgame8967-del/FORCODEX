import { SignInPanel } from "@/components/sign-in-panel";
import { hasSupabasePublicEnv } from "@/lib/supabase/server-auth";

export default async function SignInPage({
  searchParams
}: {
  searchParams: Promise<{ next?: string; auth?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params.next ?? "/app";

  return (
    <main className="page auth-page">
      {params.auth ? (
        <section className="card panel auth-status">
          <p className="eyebrow">Auth Status</p>
          <h2>로그인 상태 안내</h2>
          <p>
            {params.auth === "missing-code" && "Supabase 콜백에 인증 코드가 없습니다."}
            {params.auth === "exchange-failed" &&
              `세션 교환에 실패했습니다. 사유: ${params.reason ?? "unknown"}`}
          </p>
        </section>
      ) : null}
      <SignInPanel nextPath={nextPath} hasSupabaseEnv={hasSupabasePublicEnv()} />
    </main>
  );
}
