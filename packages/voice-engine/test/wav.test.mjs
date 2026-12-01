import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav, peakLevel } from '../dist/core.js';

const ascii = (bytes, start, length) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

test('WAV header is a canonical 44-byte PCM header', () => {
  const samples = new Float32Array(100);
  const bytes = encodeWav([samples], { sampleRate: 48000 });
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  assert.equal(ascii(bytes, 0, 4), 'RIFF');
  assert.equal(view.getUint32(4, true), bytes.length - 8);
  assert.equal(ascii(bytes, 8, 4), 'WAVE');
  assert.equal(ascii(bytes, 12, 4), 'fmt ');
  assert.equal(view.getUint32(16, true), 16);
  assert.equal(view.getUint16(20, true), 1, 'format tag must be 1 (PCM)');
  assert.equal(view.getUint16(22, true), 1, 'mono');
  assert.equal(view.getUint32(24, true), 48000);
  assert.equal(view.getUint32(28, true), 48000 * 2, 'byte rate');
  assert.equal(view.getUint16(32, true), 2, 'block align');
  assert.equal(view.getUint16(34, true), 16, 'bits per sample');
  assert.equal(ascii(bytes, 36, 4), 'data');
  assert.equal(view.getUint32(40, true), 200);
  assert.equal(bytes.length, 44 + 200);
});

test('full-scale samples map to the correct int16 endpoints', () => {
  const bytes = encodeWav([new Float32Array([0, 1, -1])], { sampleRate: 44100 });
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getInt16(44, true), 0);
  assert.equal(view.getInt16(46, true), 32767);
  assert.equal(view.getInt16(48, true), -32768);
});

test('out-of-range samples clip instead of wrapping', () => {
  const bytes = encodeWav([new Float32Array([4, -4])], { sampleRate: 48000 });
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getInt16(44, true), 32767);
  assert.equal(view.getInt16(46, true), -32768);
});

test('stereo samples are interleaved', () => {
  const left = new Float32Array([1, 0]);
  const right = new Float32Array([-1, 0]);
  const bytes = encodeWav([left, right], { sampleRate: 48000, channels: 2 });
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint16(32, true), 4);
  assert.equal(view.getUint32(28, true), 48000 * 4);
  assert.equal(view.getInt16(44, true), 32767); // frame 0 left
  assert.equal(view.getInt16(46, true), -32768); // frame 0 right
  assert.equal(view.getInt16(48, true), 0); // frame 1 left
  assert.equal(view.getInt16(50, true), 0); // frame 1 right
});

test('an empty recording still produces a valid header', () => {
  const bytes = encodeWav([new Float32Array(0)], { sampleRate: 48000 });
  assert.equal(bytes.length, 44);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(40, true), 0);
});

test('invalid input is rejected', () => {
  assert.throws(() => encodeWav([], { sampleRate: 48000 }), /at least one channel/);
  assert.throws(
    () => encodeWav([new Float32Array(4)], { sampleRate: 48000, channels: 2 }),
    /channel array/,
  );
  assert.throws(
    () => encodeWav([new Float32Array(4), new Float32Array(3)], { sampleRate: 48000 }),
    /lengths differ/,
  );
  assert.throws(() => encodeWav([new Float32Array(4)], { sampleRate: 0 }), /sampleRate/);
});

test('peakLevel finds the loudest sample across channels', () => {
  // Float32 cannot represent 0.9 exactly, so compare with a tolerance.
  const close = (actual, expected) =>
    assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} !~= ${expected}`);
  close(peakLevel([new Float32Array([0.1, -0.9, 0.5])]), 0.9);
  close(peakLevel([new Float32Array([0.2]), new Float32Array([-0.75])]), 0.75);
  assert.equal(peakLevel([new Float32Array(0)]), 0);
});
