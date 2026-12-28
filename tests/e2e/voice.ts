import type { Page } from "@playwright/test";
import type {
  HeardBlock,
  VoiceProblem,
  VoiceReply,
} from "../../supabase/functions/plan-by-voice/reply";

/** What the server answers next. */
type Answer = VoiceReply | VoiceProblem | "offline";

export const said = (
  name: string,
  date: string | null,
  start: string | null,
  end: string | null,
  more: Partial<HeardBlock> = {},
): HeardBlock => ({ name, date, start, end, minutes: 60, lengthGiven: true, ...more });

/**
 * Stands in for the microphone and for Gemini, so that nothing leaves this
 * computer. Call it before signing in.
 */
export async function setUpVoice(page: Page, { allowed = true, agreed = true } = {}) {
  await page.addInitScript((agreed) => {
    const fake = { sound: "sound", refusal: "", released: 0 };
    Object.assign(window, { fake });
    const getItem = Storage.prototype.getItem;
    if (agreed) {
      Storage.prototype.getItem = function (key) {
        return key.startsWith("hourfold-voice-agreed") ? "yes" : getItem.call(this, key);
      };
    }
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        async getUserMedia() {
          if (fake.refusal) throw new DOMException("", fake.refusal);
          const context = new AudioContext();
          const tone = new OscillatorNode(context);
          const { stream } = tone.connect(context.createMediaStreamDestination()) as
            MediaStreamAudioDestinationNode;
          tone.start();
          return stream;
        },
      },
    });
    // On the prototype, because a browser may hand out a track as a new object.
    const stop = MediaStreamTrack.prototype.stop;
    MediaStreamTrack.prototype.stop = function () {
      fake.released += 1;
      stop.call(this);
    };
    class FakeRecorder {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "audio/webm;codecs=opus";
      ondataavailable?: (event: { data: Blob }) => void;
      onstop?: () => void;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob([fake.sound]) });
        this.onstop?.();
      }
    }
    Object.assign(window, { MediaRecorder: FakeRecorder });
  }, agreed);

  const asked: string[] = [];
  let answer: Answer = "failed";
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("**/functions/v1/plan-by-voice", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      const allow = "authorization, apikey, x-client-info, content-type";
      return route.fulfill({ headers: { ...headers, "access-control-allow-headers": allow } });
    }
    if (request.method() === "GET") return route.fulfill({ json: { allowed }, headers });
    asked.push(request.postData() ?? "");
    if (answer === "offline") return route.abort();
    if (typeof answer === "string") {
      return route.fulfill({ status: 502, json: { problem: answer }, headers });
    }
    return route.fulfill({ json: answer, headers });
  });

  const setFake = (change: { sound?: string; refusal?: string }) =>
    page.evaluate((change) => {
      Object.assign((window as unknown as { fake: object }).fake, change);
    }, change);
  return {
    /** The recordings that were sent. */
    asked,
    answer: (next: Answer) => {
      answer = next;
    },
    setFake,
    released: () =>
      page.evaluate(() => (window as unknown as { fake: { released: number } }).fake.released),
  };
}

export const voiceButton = (page: Page) => page.getByRole("button", { name: "Plan by voice" });

/** Speaks, and waits for what comes after "Done". */
export async function speak(page: Page) {
  await voiceButton(page).click();
  await page.getByRole("button", { name: "Done" }).click();
}
