// Turns a recording into plans. Runs on Supabase, so that the Gemini key never
// reaches a browser. Its settings are in the README under "Planning by voice".
import { withSupabase } from "npm:@supabase/server@1.10.0";
import { handle } from "./handle.ts";

const server = {
  // Only lets signed-in people through, and answers the browser's own questions.
  fetch: withSupabase({ auth: "user" }, (request, { supabase, userClaims }) =>
    handle(request, {
      email: userClaims?.email,
      apiKey: Deno.env.get("GEMINI_API_KEY"),
      model: Deno.env.get("GEMINI_MODEL"),
      allowed: Deno.env.get("VOICE_EMAILS"),
      countUse: async () => {
        const { data, error } = await supabase.rpc("count_voice_use");
        if (error) throw error;
        return data === true;
      },
      fetch,
    }),
  ),
};
export default server;
