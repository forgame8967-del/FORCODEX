import { redirect } from "next/navigation";
import { getAppSession } from "@/lib/auth/session";

export default async function ProtectedAppLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const session = await getAppSession();

  if (!session) {
    redirect("/sign-in?next=/app");
  }

  return children;
}
