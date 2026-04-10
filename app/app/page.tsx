import { DashboardShell } from "@/components/dashboard-shell";
import { getAppSession } from "@/lib/auth/session";

export default async function AppPage() {
  const session = await getAppSession();

  return (
    <main className="page">
      <DashboardShell
        sessionMode={session?.mode ?? "demo"}
        userLabel={session?.user.name ?? "Guest"}
      />
    </main>
  );
}
