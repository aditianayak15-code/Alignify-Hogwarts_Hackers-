/**
 * Turn raw microphone samples into 16 kHz mono WAV files that Gemini can transcribe.
 * Long recordings are cut into pieces so each upload stays well under hosting limits.
 */

export const TARGET_RATE = 16_000;
/** About 90 seconds per piece: 16,000 samples × 2 bytes × 90 s ≈ 2.9 MB. */
export const PIECE_SECONDS = 90;

/** Join the captured chunks into one Float32Array. */
export function joinChunks(chunks: Float32Array[]): Float32Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Simple averaging resampler, good enough for speech. */
export function resample(input: Float32Array, fromRate: number, toRate = TARGET_RATE): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const length = Math.floor(input.length / ratio);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += input[j];
    out[i] = end > start ? sum / (end - start) : input[start] ?? 0;
  }
  return out;
}

/** Encode samples (-1..1) as a 16-bit PCM WAV file. */
export function encodeWav(samples: Float32Array, rate = TARGET_RATE): Uint8Array {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

/** Loudest level in the recording, to skip sending silence. */
export function peakLevel(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = Math.abs(samples[i]);
    if (v > peak) peak = v;
  }
  return peak;
}

/** Cut a 16 kHz recording into WAV pieces of at most PIECE_SECONDS each. */
export function wavPieces(samples16k: Float32Array): Uint8Array[] {
  const size = TARGET_RATE * PIECE_SECONDS;
  const pieces: Uint8Array[] = [];
  for (let start = 0; start < samples16k.length; start += size) {
    const part = samples16k.subarray(start, Math.min(samples16k.length, start + size));
    if (part.length > TARGET_RATE * 0.5) pieces.push(encodeWav(part));
  }
  return pieces;
}
