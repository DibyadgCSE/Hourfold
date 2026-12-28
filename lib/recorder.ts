import { SPEECH_RATE, toWav } from "./wav";

/** In seconds. The server refuses much more than this. */
export const LONGEST_RECORDING = 60;

export type Recorded = {
  audio: Blob;
  /** Not a sound came in, such as from a microphone that is switched off. */
  isSilent: boolean;
};

export type Recorder = {
  /** Ends it. Resolves to the recording, in a format that Gemini can read. */
  stop: () => Promise<Recorded>;
  /** Ends it and throws it away. */
  cancel: () => void;
};

const WEBM = "audio/webm;codecs=opus";
/** Even a quiet room is louder than this. */
const SILENCE = 0.002;

/** The sound itself, in one channel. */
async function decode(recording: Blob) {
  const context = new OfflineAudioContext(1, 1, SPEECH_RATE);
  // This also brings it to the rate of the context.
  const sound = await context.decodeAudioData(await recording.arrayBuffer());
  const samples = new Float32Array(sound.length);
  for (let channel = 0; channel < sound.numberOfChannels; channel += 1) {
    sound.getChannelData(channel).forEach((sample, i) => {
      samples[i]! += sample / sound.numberOfChannels;
    });
  }
  return samples;
}

const isQuiet = (samples: Float32Array) =>
  samples.every((sample) => Math.abs(sample) < SILENCE);

/**
 * Asks for the microphone and starts. `onLevel` gets how loud it is, from 0 to
 * 1, many times a second. Rejects when there is no microphone to use.
 */
export async function startRecorder(onLevel: (level: number) => void): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  let context: AudioContext | undefined;
  let frame = 0;

  function release() {
    cancelAnimationFrame(frame);
    stream.getTracks().forEach((track) => track.stop());
    void context?.close().catch(() => {});
    context = undefined;
  }

  try {
    const isWebm = MediaRecorder.isTypeSupported(WEBM);
    const recorder = new MediaRecorder(stream, {
      ...(isWebm && { mimeType: WEBM }),
      audioBitsPerSecond: 32_000,
    });
    const pieces: Blob[] = [];
    recorder.ondataavailable = ({ data }) => pieces.push(data);
    const ended = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    context = new AudioContext();
    void context.resume().catch(() => {});
    const meter = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const measure = () => {
      if (context?.state === "running") {
        meter.getFloatTimeDomainData(samples);
        const peak = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
        // Speech is mostly in the lowest part of the range.
        onLevel(Math.min(1, Math.sqrt(peak)));
      }
      frame = requestAnimationFrame(measure);
    };
    measure();
    recorder.start();

    const end = () => {
      if (recorder.state !== "inactive") recorder.stop();
    };
    return {
      async stop() {
        end();
        // It also ends by itself, when the microphone is unplugged.
        await ended;
        release();
        const audio = new Blob(pieces, { type: recorder.mimeType });
        if (!audio.size) return { audio, isSilent: true };
        if (!isWebm) {
          // Safari records in a format that is not on Gemini's list.
          const samples = await decode(audio);
          return { audio: toWav(samples), isSilent: isQuiet(samples) };
        }
        // When the browser cannot read it, Gemini still can.
        const samples = await decode(audio).catch(() => null);
        return { audio, isSilent: samples !== null && isQuiet(samples) };
      },
      cancel() {
        end();
        release();
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
