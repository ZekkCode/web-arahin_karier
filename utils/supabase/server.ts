import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_KEY;

export const createClient = (
  cookieStore: Awaited<ReturnType<typeof cookies>>,
) => {
  const isSecure =
    process.env.NODE_ENV === "production" &&
    !(process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("http://localhost") &&
    !(process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("http://127.0.0.1");
  return createServerClient(supabaseUrl!, supabaseKey!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
              secure: isSecure,
            }),
          );
        } catch {
          // The `setAll` method was called from a Server Component.
          // Safe to ignore when session refresh runs in proxy.ts.
        }
      },
    },
  });
};
