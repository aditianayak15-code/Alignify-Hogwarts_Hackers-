import { describe, expect, it } from "vitest";
import { encodeWav, joinChunks, resample, wavPieces, TARGET_RATE } from "@/lib/wav";

describe("voice recording to WAV", () => {
  it("writes a valid 16 kHz mono 16-bit WAV header", () => {
    const wav = encodeWav(new Float32Array(16000));
    const view = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe("WAVE");
    expect(view.getUint32(24, true)).toBe(TARGET_RATE);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint16(34, true)).toBe(16);
    expect(wav.length).toBe(44 + 16000 * 2);
  });
  it("splits a long recording into pieces under the upload limit", () => {
    const rate = 48000;
    const chunks = Array.from({ length: Math.ceil((rate * 200) / 4096) }, () => new Float32Array(4096).fill(0.2));
    const pieces = wavPieces(resample(joinChunks(chunks), rate));
    expect(pieces.length).toBe(3);
    for (const p of pieces) expect(p.length).toBeLessThan(4_000_000);
  });
});
