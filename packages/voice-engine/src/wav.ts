/**
 * Minimal 16-bit PCM WAV encoder. Pure module — returns bytes, never touches
 * Blob or the DOM — so it is unit-testable in Node.
 *
 * 16-bit PCM was chosen over 32-bit float for compatibility: every player and
 * editor opens it, and voice does not need float headroom after the limiter.
 */

export interface WavOptions {
  sampleRate: number;
  /** Defaults to 1. Samples are interleaved when channels > 1. */
  channels?: number;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
}

/**
 * Encode Float32 channels (each in [-1, 1]) as a canonical 44-byte-header
 * RIFF/WAVE file with one `fmt ` and one `data` chunk.
 */
export function encodeWav(channelData: Float32Array[], options: WavOptions) {
  const channels = options.channels ?? channelData.length;
  if (channels < 1) throw new Error('encodeWav: need at least one channel');
  if (channelData.length !== channels) {
    throw new Error(
      `encodeWav: got ${channelData.length} channel array(s) but channels=${channels}`,
    );
  }

  const sampleRate = Math.round(options.sampleRate);
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error(`encodeWav: invalid sampleRate ${options.sampleRate}`);
  }

  const frames = channelData[0]!.length;
  for (const channel of channelData) {
    if (channel.length !== frames) throw new Error('encodeWav: channel lengths differ');
  }

  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = channels * bytesPerSample;
  const dataBytes = frames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  // RIFF header
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true); // file size minus the first 8 bytes
  writeAscii(view, 8, 'WAVE');

  // fmt chunk
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // format tag 1 = PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true); // byte rate
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data chunk
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let frame = 0; frame < frames; frame++) {
    for (let channel = 0; channel < channels; channel++) {
      const raw = channelData[channel]![frame]!;
      // Clamp before quantising: out-of-range floats would wrap, not clip.
      const sample = Math.max(-1, Math.min(1, raw));
      // Asymmetric scale so that -1.0 maps to -32768 and +1.0 to +32767.
      const int = sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
      view.setInt16(offset, int, true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

/** Peak absolute sample value, useful for a "your recording is silent" hint. */
export function peakLevel(channelData: Float32Array[]): number {
  let peak = 0;
  for (const channel of channelData) {
    for (let i = 0; i < channel.length; i++) {
      const magnitude = Math.abs(channel[i]!);
      if (magnitude > peak) peak = magnitude;
    }
  }
  return peak;
}
