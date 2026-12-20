import { loadRnnoise, RnnoiseWorkletNode } from '@sapphi-red/web-noise-suppressor';
import rnnoiseWorkletUrl from '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url';
import rnnoiseWasmUrl from '@sapphi-red/web-noise-suppressor/rnnoise.wasm?url';
import rnnoiseSimdWasmUrl from '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url';

let cachedWasmBinary: ArrayBuffer | null = null;
let wasmLoadPromise: Promise<ArrayBuffer> | null = null;
const registeredContexts = new WeakSet<AudioContext>();

export interface ManagedRnnoiseNode {
  node: AudioWorkletNode;
  destroy: () => void;
}

export interface RnnoiseLoadResult {
  managed: ManagedRnnoiseNode | null;
  error: string | null;
}

async function fetchWasmArrayBuffer(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch RNNoise WASM (${res.status}): ${url}`);
  }
  const buf = await res.arrayBuffer();
  if (!buf || buf.byteLength < 1024) {
    throw new Error(`Invalid RNNoise WASM binary (${buf?.byteLength ?? 0} bytes)`);
  }
  return buf;
}

async function getRnnoiseWasmBinary(): Promise<ArrayBuffer> {
  if (cachedWasmBinary) return cachedWasmBinary;
  if (!wasmLoadPromise) {
    wasmLoadPromise = loadRnnoise({
      url: rnnoiseWasmUrl,
      simdUrl: rnnoiseSimdWasmUrl,
    })
      .then((bin) => {
        if (!bin || bin.byteLength < 1024) {
          throw new Error('RNNoise WASM returned empty binary');
        }
        cachedWasmBinary = bin;
        return bin;
      })
      .catch(async (simdErr) => {
        console.warn('[Palakai Voice] SIMD/auto RNNoise load failed, retrying non-SIMD WASM:', simdErr);
        try {
          const fallbackBin = await fetchWasmArrayBuffer(rnnoiseWasmUrl);
          cachedWasmBinary = fallbackBin;
          return fallbackBin;
        } catch (err) {
          wasmLoadPromise = null;
          throw err;
        }
      });
  }
  return wasmLoadPromise;
}

export async function createRnnoiseNode(
  audioCtx: AudioContext
): Promise<RnnoiseLoadResult> {
  if (typeof AudioWorkletNode === 'undefined' || !audioCtx.audioWorklet) {
    return { managed: null, error: 'AudioWorklet unavailable in this browser' };
  }
  if (audioCtx.sampleRate !== 48000) {
    const msg = `Mic sample rate is ${audioCtx.sampleRate} Hz (RNNoise requires 48000 Hz) — using Smart NS + Gate`;
    console.warn('[Palakai Voice]', msg);
    return { managed: null, error: msg };
  }
  try {
    const [wasmBinary] = await Promise.all([
      getRnnoiseWasmBinary(),
      registeredContexts.has(audioCtx)
        ? Promise.resolve()
        : audioCtx.audioWorklet.addModule(rnnoiseWorkletUrl).then(() => {
            registeredContexts.add(audioCtx);
          }),
    ]);

    const node = new RnnoiseWorkletNode(audioCtx, {
      wasmBinary: wasmBinary.slice(0),
      maxChannels: 1,
    });
    // Explicitly pin RNNoise to mono so downstream merger handles balanced L+R stereo
    node.channelCount = 1;
    node.channelCountMode = 'explicit';
    node.channelInterpretation = 'speakers';

    return {
      managed: {
        node,
        destroy: () => {
          try {
            node.disconnect();
            node.destroy();
          } catch {
            // ignore already destroyed node
          }
        },
      },
      error: null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'RNNoise initialization failed';
    console.warn('[Palakai Voice] RNNoise init failed:', err);
    return { managed: null, error: msg };
  }
}
