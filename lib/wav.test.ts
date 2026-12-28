import { expect, it } from "vitest";
import { toWav } from "./wav";

it("writes a WAV file", async () => {
  const file = toWav(new Float32Array([0, 1, -1, 2]));
  expect(file.type).toBe("audio/wav");
  const view = new DataView(await file.arrayBuffer());
  const text = (at: number) =>
    String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(at + i)));
  expect([text(0), text(8), text(12), text(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
  expect([view.getUint32(4, true), view.getUint32(24, true), view.getUint32(40, true)]).toEqual([
    44, 16_000, 8,
  ]);
  expect([44, 46, 48, 50].map((at) => view.getInt16(at, true))).toEqual([
    0, 32767, -32767, 32767,
  ]);
});
