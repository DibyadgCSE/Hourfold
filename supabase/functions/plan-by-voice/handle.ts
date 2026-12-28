import { understand } from "./gemini.ts";
import type { VoiceProblem } from "./reply.ts";

/** A minute of the largest kind that the app sends, with some room. */
const LARGEST = 2_500_000;
const AUDIO = ["audio/webm", "audio/wav"];

export type Setting = {
  apiKey: string | undefined;
  model: string | undefined;
  /** Counts this request. False when the person has none left today. */
  countUse: () => Promise<boolean>;
  fetch: typeof globalThis.fetch;
};

const refuse = (problem: VoiceProblem, status: number) =>
  Response.json({ problem }, { status });

function toBase64(bytes: Uint8Array) {
  let binary = "";
  // In pieces, because a call takes only so many arguments.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** GET says whether planning by voice is set up. POST does it. */
export async function handle(request: Request, setting: Setting) {
  const { apiKey } = setting;
  if (request.method === "GET") return Response.json({ allowed: Boolean(apiKey) });
  if (request.method !== "POST") return refuse("failed", 405);
  if (!apiKey) return refuse("not-allowed", 403);

  if (Number(request.headers.get("content-length")) > LARGEST + 10_000) {
    return refuse("too-long", 413);
  }
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  const day = String(form?.get("day"));
  const minute = Number(form?.get("minute") ?? NaN);
  const type = audio instanceof Blob ? audio.type.split(";")[0]! : "";
  if (
    !(audio instanceof Blob) ||
    !audio.size ||
    !AUDIO.includes(type) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    Number.isNaN(Date.parse(day)) ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute >= 1440
  ) {
    return refuse("failed", 400);
  }
  if (audio.size > LARGEST) return refuse("too-long", 413);

  let hasOneLeft: boolean;
  try {
    hasOneLeft = await setting.countUse();
  } catch {
    return refuse("failed", 500);
  }
  if (!hasOneLeft) return refuse("daily-limit", 429);

  const reply = await understand(
    { type, base64: toBase64(new Uint8Array(await audio.arrayBuffer())) },
    { day, minute },
    {
      apiKey,
      model: setting.model || "gemini-3.5-flash-lite",
      fetch: setting.fetch,
    },
  );
  if (reply === "busy") return refuse("busy", 503);
  if (reply === "failed") return refuse("failed", 502);
  return Response.json(reply);
}
