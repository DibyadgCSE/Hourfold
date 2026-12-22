import type { NextConfig } from "next";

// Hourfold is a folder of static files (`out`), so any static host can serve
// it. The signed-in app talks to Supabase from the browser.
const nextConfig: NextConfig = {
  output: "export",
};

export default nextConfig;
