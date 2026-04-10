import { cookies } from "next/headers";
import { createSupabaseServerClient, hasSupabasePublicEnv } from "@/lib/supabase/server-auth";

export type AppSession = {
  mode: "demo" | "supabase";
  user: {
    id: string;
    email: string;
    name: string;
  };
};

export async function getAppSession(): Promise<AppSession | null> {
  const cookieStore = await cookies();
  const demoUser = cookieStore.get("demo_user")?.value;

  if (demoUser) {
    return {
      mode: "demo",
      user: {
        id: "demo-user",
        email: "demo@schedule-assistant.local",
        name: demoUser
      }
    };
  }

  if (!hasSupabasePublicEnv()) {
    return null;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
      return null;
    }

    return {
      mode: "supabase",
      user: {
        id: user.id,
        email: user.email ?? "",
        name:
          typeof user.user_metadata?.full_name === "string"
            ? user.user_metadata.full_name
            : user.email ?? "Supabase User"
      }
    };
  } catch {
    return null;
  }
}
