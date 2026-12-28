import { describe, expect, it, vi } from "vitest";
import { geminiRequest } from "../supabase/functions/plan-by-voice/gemini";
import { handle, type Setting } from "../supabase/functions/plan-by-voice/handle";
import { readReply } from "../supabase/functions/plan-by-voice/reply";

const reading = {
  name: "বই পড়া",
  date: "2026-12-29",
  start: "20:45",
  end: "21:45",
  minutes: 60,
  lengthGiven: true,
};
const answered = (answer: unknown, status = 200) =>
  vi.fn(async () =>
    Response.json(
      { candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] },
      { status },
    ),
  );

const setting = (change: Partial<Setting> = {}): Setting => ({
  email: "ana@example.com",
  apiKey: "secret",
  model: undefined,
  allowed: "ben@example.com, Ana@example.com",
  countUse: async () => true,
  fetch: answered({ heard: "কাল বই পড়ব", blocks: [reading] }),
  ...change,
});

function recording(change: Record<string, string | Blob> = {}) {
  const form = new FormData();
  const parts = {
    audio: new Blob(["sound"], { type: "audio/webm;codecs=opus" }),
    day: "2026-12-28",
    minute: "860",
    ...change,
  };
  for (const [name, value] of Object.entries(parts)) form.set(name, value);
  return new Request("https://example.com", { method: "POST", body: form });
}

const result = async (request: Request, change?: Partial<Setting>) => {
  const response = await handle(request, setting(change));
  return [response.status, await response.json()];
};

describe("planning by voice", () => {
  it("says who may use it", async () => {
    const ask = () => new Request("https://example.com");
    expect(await result(ask())).toEqual([200, { allowed: true }]);
    expect(await result(ask(), { email: "eve@example.com" })).toEqual([200, { allowed: false }]);
    expect(await result(ask(), { email: undefined, allowed: "" })).toEqual([200, { allowed: false }]);
    expect(await result(ask(), { apiKey: undefined })).toEqual([200, { allowed: false }]);
  });

  it("sends the recording to Gemini and passes on the plans", async () => {
    const fetch = answered({ heard: "কাল বই পড়ব", blocks: [reading] });
    expect(await result(recording(), { fetch })).toEqual([
      200,
      { heard: "কাল বই পড়ব", blocks: [reading] },
    ]);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/models/gemini-3.5-flash-lite:generateContent");
    expect(url).not.toContain("secret");
    const body = JSON.parse(init.body as string);
    expect(body.contents[0].parts[0].inlineData).toEqual({
      mimeType: "audio/webm",
      data: btoa("sound"),
    });
    expect(body.systemInstruction.parts[0].text).toMatch(
      /Now it is Monday,? 28 December 2026 \(2026-12-28\), 14:20\./,
    );
  });

  it("asks nothing of Gemini when it should not", async () => {
    const fetch = answered({});
    const countUse = vi.fn(async () => false);
    const big = new Blob([new Uint8Array(2_600_000)], { type: "audio/wav" });
    for (const [change, more, wanted] of [
      [{}, { email: "eve@example.com" }, [403, { problem: "not-allowed" }]],
      [{ audio: big }, {}, [413, { problem: "too-long" }]],
      [{ audio: new Blob(["x"], { type: "text/html" }) }, {}, [400, { problem: "failed" }]],
      [{ audio: "words" }, {}, [400, { problem: "failed" }]],
      [{ day: "2026-13-45" }, {}, [400, { problem: "failed" }]],
      [{ minute: "1440" }, {}, [400, { problem: "failed" }]],
    ] as const) {
      expect(await result(recording(change), { fetch, countUse, ...more })).toEqual(wanted);
    }
    expect(countUse).not.toHaveBeenCalled();
    expect(await result(recording(), { fetch, countUse })).toEqual([
      429,
      { problem: "daily-limit" },
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("tells a used-up limit from other failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await result(recording(), { fetch: answered({}, 429) })).toEqual([503, { problem: "busy" }]);
    for (const fetch of [
      answered({}, 400),
      answered("no blocks"),
      vi.fn(async () => Response.json({})),
      vi.fn(async () => Promise.reject(new TypeError("offline"))),
    ]) {
      expect(await result(recording(), { fetch })).toEqual([502, { problem: "failed" }]);
    }
  });
});

describe("readReply", () => {
  it("drops what has the wrong shape", () => {
    expect(readReply({ blocks: "none" })).toBeNull();
    expect(
      readReply({
        heard: 7,
        blocks: [
          null,
          { name: "  " },
          { name: " Gym ", date: "tomorrow", start: "6pm", end: "25:00", minutes: -5 },
        ],
      }),
    ).toEqual({
      heard: "",
      blocks: [
        { name: "Gym", date: null, start: null, end: null, minutes: null, lengthGiven: false },
      ],
    });
  });
});

it("the request to Gemini holds no key", () => {
  const body = JSON.stringify(
    geminiRequest({ type: "audio/wav", base64: "" }, { day: "2026-12-28", minute: 0 }),
  );
  expect(body).toContain("00:00");
  expect(body).not.toMatch(/key/i);
});
