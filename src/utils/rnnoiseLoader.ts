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

async function getRnnoiseWasmBinary(): Promise<ArrayBuffer> {
  if (cachedWasmBinary) return cachedWasmBinary;
  if (!wasmLoadPromise) {
    wasmLoadPromise = loadRnnoise({
      url: rnnoiseWasmUrl,
      simdUrl: rnnoiseSimdWasmUrl,
    })
      .then((bin) => {
        cachedWasmBinary = bin;
        return bin;
      })
      .catch((err) => {
        wasmLoadPromise = null;
        throw err;
      });
  }
  return wasmLoadPromise;
}

export async function createRnnoiseNode(
  audioCtx: AudioContext
): Promise<ManagedRnnoiseNode | null> {
  if (typeof AudioWorkletNode === 'undefined' || !audioCtx.audioWorklet) {
    return null;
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
      node,
      destroy: () => {
        try {
          node.disconnect();
          node.destroy();
        } catch {
          // ignore already destroyed node
        }
      },
    };
  } catch {
    return null;
  }
}
