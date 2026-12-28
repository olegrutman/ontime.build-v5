import { createMiddleware } from "@tanstack/react-start";

// Sends the signed-in user's token with every server-function call, as
// supabase.functions.invoke did for the services these functions replaced.
export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return next(token ? { headers: { Authorization: `Bearer ${token}` } } : {});
});
