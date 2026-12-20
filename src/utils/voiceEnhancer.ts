export type VoiceEnhanceMode = 'studio' | 'noisy' | 'natural' | 'off';

export interface VoiceEnhancerPresetConfig {
  id: VoiceEnhanceMode;
  label: string;
  shortLabel: string;
  description: string;
  useAiDenoiser: boolean;
  highpassHz: number;
  deboxHz: number;
  deboxGainDb: number;
  deboxQ: number;
  warmthHz: number;
  warmthGainDb: number;
  clarityHz: number;
  clarityGainDb: number;
  clarityQ: number;
  deEssHz: number;
  deEssGainDb: number;
  deEssQ: number;
  airHz: number;
  airGainDb: number;
  lowpassHz: number | null;
  gateThresholdDb: number;
  gateFloorDb: number;
  gateAttackMs: number;
  gateHoldMs: number;
  gateReleaseMs: number;
  compThresholdDb: number;
  compKneeDb: number;
  compRatio: number;
  compAttackSec: number;
  compReleaseSec: number;
  makeupGain: number;
}

const PRESET_CONFIGS: Record<VoiceEnhanceMode, VoiceEnhancerPresetConfig> = {
  studio: {
    id: 'studio',
    label: 'Studio AI + Gate',
    shortLabel: 'Studio AI',
    description: 'RNNoise AI neural denoiser + smooth close-mic gate + crisp clarity EQ',
    useAiDenoiser: true,
    highpassHz: 105,
    deboxHz: 320,
    deboxGainDb: -4.0,
    deboxQ: 1.3,
    warmthHz: 160,
    warmthGainDb: 0.9,
    clarityHz: 3200,
    clarityGainDb: 3.4,
    clarityQ: 1.0,
    deEssHz: 6500,
    deEssGainDb: -2.6,
    deEssQ: 3.0,
    airHz: 10000,
    airGainDb: 1.8,
    lowpassHz: null,
    gateThresholdDb: -44,
    gateFloorDb: -42,
    gateAttackMs: 4,
    gateHoldMs: 300,
    gateReleaseMs: 320,
    compThresholdDb: -20,
    compKneeDb: 14,
    compRatio: 2.3,
    compAttackSec: 0.008,
    compReleaseSec: 0.16,
    makeupGain: 1.24,
  },
  noisy: {
    id: 'noisy',
    label: 'Block Chatter',
    shortLabel: 'Block Chatter',
    description: 'RNNoise AI + stricter close-mic gate (-54 dB floor) to block distant voices & fans',
    useAiDenoiser: true,
    highpassHz: 130,
    deboxHz: 310,
    deboxGainDb: -4.5,
    deboxQ: 1.3,
    warmthHz: 165,
    warmthGainDb: 0.0,
    clarityHz: 2900,
    clarityGainDb: 3.2,
    clarityQ: 1.1,
    deEssHz: 6400,
    deEssGainDb: -3.0,
    deEssQ: 2.8,
    airHz: 9500,
    airGainDb: 0,
    lowpassHz: 9800,
    gateThresholdDb: -36,
    gateFloorDb: -54,
    gateAttackMs: 4,
    gateHoldMs: 240,
    gateReleaseMs: 260,
    compThresholdDb: -19,
    compKneeDb: 12,
    compRatio: 2.4,
    compAttackSec: 0.006,
    compReleaseSec: 0.14,
    makeupGain: 1.25,
  },
  natural: {
    id: 'natural',
    label: 'Natural AI Clean',
    shortLabel: 'Natural',
    description: 'RNNoise AI cleanup with gentle voice gate and subtle room polish',
    useAiDenoiser: true,
    highpassHz: 85,
    deboxHz: 320,
    deboxGainDb: -2.0,
    deboxQ: 1.4,
    warmthHz: 160,
    warmthGainDb: 0.5,
    clarityHz: 2800,
    clarityGainDb: 1.8,
    clarityQ: 1.0,
    deEssHz: 6500,
    deEssGainDb: -1.5,
    deEssQ: 3.0,
    airHz: 10000,
    airGainDb: 0.8,
    lowpassHz: null,
    gateThresholdDb: -48,
    gateFloorDb: -30,
    gateAttackMs: 5,
    gateHoldMs: 320,
    gateReleaseMs: 340,
    compThresholdDb: -18,
    compKneeDb: 16,
    compRatio: 1.8,
    compAttackSec: 0.012,
    compReleaseSec: 0.2,
    makeupGain: 1.15,
  },
  off: {
    id: 'off',
    label: 'Off (Raw Mic)',
    shortLabel: 'Off',
    description: 'Unprocessed microphone audio with no AI denoiser or voice gate',
    useAiDenoiser: false,
    highpassHz: 20,
    deboxHz: 300,
    deboxGainDb: 0,
    deboxQ: 1.0,
    warmthHz: 150,
    warmthGainDb: 0,
    clarityHz: 3000,
    clarityGainDb: 0,
    clarityQ: 1.0,
    deEssHz: 6600,
    deEssGainDb: 0,
    deEssQ: 2.0,
    airHz: 10500,
    airGainDb: 0,
    lowpassHz: null,
    gateThresholdDb: -90,
    gateFloorDb: 0,
    gateAttackMs: 5,
    gateHoldMs: 100,
    gateReleaseMs: 100,
    compThresholdDb: 0,
    compKneeDb: 0,
    compRatio: 1,
    compAttackSec: 0.01,
    compReleaseSec: 0.1,
    makeupGain: 1.0,
  },
};

export const VOICE_ENHANCE_PRESETS: VoiceEnhancerPresetConfig[] = [
  PRESET_CONFIGS.studio,
  PRESET_CONFIGS.noisy,
  PRESET_CONFIGS.natural,
  PRESET_CONFIGS.off,
];

export function getVoiceEnhancerPresetConfig(mode: VoiceEnhanceMode): VoiceEnhancerPresetConfig {
  return PRESET_CONFIGS[mode] ?? PRESET_CONFIGS.studio;
}

export function linearRmsToDb(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0.001) return -60;
  const db = 20 * Math.log10(Math.min(1, rms));
  return Math.max(-60, Math.min(0, db));
}

export function clampGateThresholdDb(db: number): number {
  if (!Number.isFinite(db)) return -28;
  return Math.max(-50, Math.min(-12, Math.round(db)));
}

export function computeAutoGateThresholdDb(ambientPeakDb: number, marginDb = 5): number {
  const safeAmbient = Number.isFinite(ambientPeakDb) ? ambientPeakDb : -42;
  return Math.max(-45, Math.min(-14, Math.round(safeAmbient + marginDb)));
}

const SOFT_GATE_PROCESSOR_NAME = 'palakai-proximity-voice-gate';

const SOFT_GATE_WORKLET_CODE = `
class ProximityVoiceGateProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'thresholdDb', defaultValue: -28, minValue: -96, maxValue: 0, automationRate: 'k-rate' },
      { name: 'floorDb', defaultValue: -60, minValue: -84, maxValue: 0, automationRate: 'k-rate' },
      { name: 'attackMs', defaultValue: 3, minValue: 1, maxValue: 80, automationRate: 'k-rate' },
      { name: 'holdMs', defaultValue: 140, minValue: 0, maxValue: 500, automationRate: 'k-rate' },
      { name: 'releaseMs', defaultValue: 140, minValue: 20, maxValue: 800, automationRate: 'k-rate' }
    ];
  }

  constructor() {
    super();
    this.env = 0;
    this.gain = 1;
    this.holdSamples = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length || !output || !output.length) return true;

    const thresholdDb = parameters.thresholdDb[0];
    const floorDb = parameters.floorDb[0];
    const attackMs = parameters.attackMs[0];
    const holdMs = parameters.holdMs[0];
    const releaseMs = parameters.releaseMs[0];

    const floorLin = floorDb <= -80 ? 0 : Math.pow(10, floorDb / 20);
    const openThreshLin = Math.pow(10, thresholdDb / 20);
    // 12 dB smooth downward-expansion knee prevents abrupt syllable chopping
    const closeThreshLin = Math.pow(10, (thresholdDb - 12) / 20);

    const sr = sampleRate;
    const attackCoeff = Math.exp(-1 / (sr * (attackMs / 1000)));
    const releaseCoeff = Math.exp(-1 / (sr * (releaseMs / 1000)));
    const envRiseCoeff = Math.exp(-1 / (sr * 0.004));
    const envFallCoeff = Math.exp(-1 / (sr * 0.085));
    const holdMax = Math.floor(sr * (holdMs / 1000));

    const inCh = input.length;
    const outCh = output.length;
    const frames = input[0].length;

    for (let i = 0; i < frames; i++) {
      let mono = 0;
      for (let c = 0; c < inCh; c++) {
        mono += input[c][i];
      }
      mono /= inCh;

      const absSample = Math.abs(mono);
      const eCoeff = absSample > this.env ? envRiseCoeff : envFallCoeff;
      this.env = eCoeff * this.env + (1 - eCoeff) * absSample;

      let targetGain = floorLin;
      if (this.env >= openThreshLin) {
        targetGain = 1;
        this.holdSamples = holdMax;
      } else if (this.holdSamples > 0) {
        targetGain = 1;
        this.holdSamples -= 1;
      } else if (this.env > closeThreshLin) {
        const ratio = (this.env - closeThreshLin) / Math.max(1e-6, openThreshLin - closeThreshLin);
        targetGain = floorLin + (1 - floorLin) * ratio * ratio;
      }

      const coeff = targetGain > this.gain ? attackCoeff : releaseCoeff;
      this.gain = coeff * this.gain + (1 - coeff) * targetGain;

      const processed = mono * this.gain;
      // Write centered identical audio to every output channel (prevents left-only bug!)
      for (let c = 0; c < outCh; c++) {
        output[c][i] = processed;
      }
    }
    return true;
  }
}

registerProcessor('${SOFT_GATE_PROCESSOR_NAME}', ProximityVoiceGateProcessor);
`;

const loadedContexts = new WeakSet<AudioContext>();

async function ensureSoftGateWorklet(audioCtx: AudioContext): Promise<boolean> {
  if (typeof AudioWorkletNode === 'undefined' || !audioCtx.audioWorklet) {
    return false;
  }
  if (loadedContexts.has(audioCtx)) {
    return true;
  }
  let blobUrl: string | null = null;
  try {
    const blob = new Blob([SOFT_GATE_WORKLET_CODE], { type: 'application/javascript' });
    blobUrl = URL.createObjectURL(blob);
    await audioCtx.audioWorklet.addModule(blobUrl);
    loadedContexts.add(audioCtx);
    return true;
  } catch {
    return false;
  } finally {
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl);
    }
  }
}

export interface VoiceEnhancerChain {
  outputNode: AudioNode;
  preGateAnalyser: AnalyserNode;
  setMode: (next: VoiceEnhanceMode) => void;
  setGateThresholdDb: (db: number) => void;
  usingAiDenoiser: boolean;
  usingWorkletGate: boolean;
  aiError: string | null;
  dispose: () => void;
}

export async function createVoiceEnhancerChain(
  audioCtx: AudioContext,
  sourceNode: AudioNode,
  initialMode: VoiceEnhanceMode,
  initialGateThresholdDb?: number,
  onAiStatusChange?: (active: boolean, error: string | null) => void
): Promise<VoiceEnhancerChain> {
  const preGateAnalyser = audioCtx.createAnalyser();
  preGateAnalyser.fftSize = 512;
  sourceNode.connect(preGateAnalyser);

  const dryGain = audioCtx.createGain();
  const wetGain = audioCtx.createGain();
  const monoBus = audioCtx.createGain();
  monoBus.channelCount = 1;
  monoBus.channelCountMode = 'explicit';
  monoBus.channelInterpretation = 'speakers';

  // Force dual-mono centered stereo output so voice NEVER plays only on the Left ear!
  const stereoMerger = audioCtx.createChannelMerger(2);
  const outputNode = audioCtx.createGain();
  outputNode.channelCount = 2;
  outputNode.channelCountMode = 'explicit';

  const highpass = audioCtx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.Q.value = 0.707;
  highpass.channelCount = 1;
  highpass.channelCountMode = 'explicit';

  const debox = audioCtx.createBiquadFilter();
  debox.type = 'peaking';

  const warmth = audioCtx.createBiquadFilter();
  warmth.type = 'lowshelf';

  const clarity = audioCtx.createBiquadFilter();
  clarity.type = 'peaking';

  const deEsser = audioCtx.createBiquadFilter();
  deEsser.type = 'peaking';

  const airShelf = audioCtx.createBiquadFilter();
  airShelf.type = 'highshelf';

  const hissCut = audioCtx.createBiquadFilter();
  hissCut.type = 'lowpass';
  hissCut.Q.value = 0.707;

  const compressor = audioCtx.createDynamicsCompressor();
  const makeupGain = audioCtx.createGain();

  const limiter = audioCtx.createDynamicsCompressor();
  limiter.threshold.value = -1.5;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.05;

  // Load RNNoise AI Neural Denoiser (dynamic import keeps Node unit tests clean)
  let managedRnnoise: { node: AudioWorkletNode; destroy: () => void } | null = null;
  let aiError: string | null = null;
  let loadingRnnoise = false;
  let disposed = false;

  if (initialMode !== 'off') {
    try {
      const loader = await import('./rnnoiseLoader');
      const result = await loader.createRnnoiseNode(audioCtx);
      managedRnnoise = result.managed;
      aiError = result.error;
    } catch (err) {
      managedRnnoise = null;
      aiError = err instanceof Error ? err.message : 'RNNoise load failed';
      console.warn('[Palakai Voice] Failed to load RNNoise:', err);
    }
  }

  let gateNode: AudioWorkletNode | null = null;
  const workletReady = await ensureSoftGateWorklet(audioCtx);
  if (workletReady) {
    try {
      gateNode = new AudioWorkletNode(audioCtx, SOFT_GATE_PROCESSOR_NAME, {
        numberOfInputs: 1,
        numberOfOutputs: 1,
      });
    } catch {
      gateNode = null;
    }
  }

  // Downmix input cleanly to mono first so RNNoise (maxChannels: 1) & gate never drop Right channel
  const monoInput = audioCtx.createGain();
  monoInput.channelCount = 1;
  monoInput.channelCountMode = 'explicit';
  monoInput.channelInterpretation = 'speakers';
  sourceNode.connect(monoInput);

  // Dry bypass path (used when mode === 'off')
  monoInput.connect(dryGain);
  dryGain.connect(monoBus);

  // Clean Acoustic Ordering (mono 1ch throughout -> centered dual-mono stereo out):
  // High-Pass rumble cut -> RNNoise AI Neural Denoiser -> Smooth Proximity Gate
  // -> De-Box / Clarity EQ / De-Esser / Air -> Gentle Compressor -> Makeup Gain -> Limiter -> L+R Merger
  const postDenoiserTarget: AudioNode = gateNode ?? debox;
  monoInput.connect(highpass);
  if (managedRnnoise) {
    highpass.connect(managedRnnoise.node);
    managedRnnoise.node.connect(postDenoiserTarget);
  } else {
    highpass.connect(postDenoiserTarget);
  }
  if (gateNode) {
    gateNode.connect(debox);
  }
  debox.connect(warmth);
  warmth.connect(clarity);
  clarity.connect(deEsser);
  deEsser.connect(airShelf);
  airShelf.connect(hissCut);
  hissCut.connect(compressor);
  compressor.connect(makeupGain);
  makeupGain.connect(limiter);
  limiter.connect(wetGain);
  wetGain.connect(monoBus);

  // Duplicate processed mono signal identically to BOTH Left (0) and Right (1) channels
  monoBus.connect(stereoMerger, 0, 0);
  monoBus.connect(stereoMerger, 0, 1);
  stereoMerger.connect(outputNode);

  let currentThresholdDb = clampGateThresholdDb(
    initialGateThresholdDb ?? getVoiceEnhancerPresetConfig(initialMode).gateThresholdDb
  );

  const applyGateThreshold = (db: number) => {
    currentThresholdDb = clampGateThresholdDb(db);
    if (gateNode) {
      const p = gateNode.parameters as unknown as { get(name: string): AudioParam | undefined };
      p.get('thresholdDb')?.setValueAtTime(currentThresholdDb, audioCtx.currentTime);
    }
  };

  const ensureRnnoiseForActiveMode = () => {
    if (disposed || managedRnnoise || loadingRnnoise) return;
    loadingRnnoise = true;
    void import('./rnnoiseLoader')
      .then((loader) => loader.createRnnoiseNode(audioCtx))
      .then((result) => {
        loadingRnnoise = false;
        if (disposed) {
          result.managed?.destroy();
          return;
        }
        aiError = result.error;
        if (result.managed) {
          managedRnnoise = result.managed;
          try {
            highpass.disconnect(postDenoiserTarget);
          } catch {
            // ignore if already disconnected
          }
          highpass.connect(managedRnnoise.node);
          managedRnnoise.node.connect(postDenoiserTarget);
          onAiStatusChange?.(true, null);
        } else {
          onAiStatusChange?.(false, aiError);
        }
      })
      .catch((err) => {
        loadingRnnoise = false;
        aiError = err instanceof Error ? err.message : 'RNNoise load failed';
        console.warn('[Palakai Voice] Lazy RNNoise load failed:', err);
        if (!disposed) {
          onAiStatusChange?.(false, aiError);
        }
      });
  };

  const applyMode = (mode: VoiceEnhanceMode, overrideThresholdDb?: number) => {
    const cfg = getVoiceEnhancerPresetConfig(mode);
    const now = audioCtx.currentTime;
    const isOff = mode === 'off';
    if (!isOff && !managedRnnoise) {
      ensureRnnoiseForActiveMode();
    }

    dryGain.gain.setTargetAtTime(isOff ? 1 : 0, now, 0.015);
    wetGain.gain.setTargetAtTime(isOff ? 0 : 1, now, 0.015);

    highpass.frequency.setTargetAtTime(cfg.highpassHz, now, 0.015);
    debox.frequency.setTargetAtTime(cfg.deboxHz, now, 0.015);
    debox.gain.setTargetAtTime(cfg.deboxGainDb, now, 0.015);
    debox.Q.setTargetAtTime(cfg.deboxQ, now, 0.015);

    warmth.frequency.setTargetAtTime(cfg.warmthHz, now, 0.015);
    warmth.gain.setTargetAtTime(cfg.warmthGainDb, now, 0.015);

    clarity.frequency.setTargetAtTime(cfg.clarityHz, now, 0.015);
    clarity.gain.setTargetAtTime(cfg.clarityGainDb, now, 0.015);
    clarity.Q.setTargetAtTime(cfg.clarityQ, now, 0.015);

    deEsser.frequency.setTargetAtTime(cfg.deEssHz, now, 0.015);
    deEsser.gain.setTargetAtTime(cfg.deEssGainDb, now, 0.015);
    deEsser.Q.setTargetAtTime(cfg.deEssQ, now, 0.015);

    airShelf.frequency.setTargetAtTime(cfg.airHz, now, 0.015);
    airShelf.gain.setTargetAtTime(cfg.airGainDb, now, 0.015);

    hissCut.frequency.setTargetAtTime(cfg.lowpassHz ?? 20000, now, 0.015);

    compressor.threshold.setTargetAtTime(cfg.compThresholdDb, now, 0.015);
    compressor.knee.setTargetAtTime(cfg.compKneeDb, now, 0.015);
    compressor.ratio.setTargetAtTime(cfg.compRatio, now, 0.015);
    compressor.attack.setTargetAtTime(cfg.compAttackSec, now, 0.015);
    compressor.release.setTargetAtTime(cfg.compReleaseSec, now, 0.015);

    makeupGain.gain.setTargetAtTime(cfg.makeupGain, now, 0.015);

    const nextThreshold =
      overrideThresholdDb !== undefined ? overrideThresholdDb : cfg.gateThresholdDb;
    if (!isOff) {
      currentThresholdDb = clampGateThresholdDb(nextThreshold);
    }

    if (gateNode) {
      const p = gateNode.parameters as unknown as { get(name: string): AudioParam | undefined };
      p.get('thresholdDb')?.setValueAtTime(isOff ? -96 : currentThresholdDb, now);
      p.get('floorDb')?.setValueAtTime(cfg.gateFloorDb, now);
      p.get('attackMs')?.setValueAtTime(cfg.gateAttackMs, now);
      p.get('holdMs')?.setValueAtTime(cfg.gateHoldMs, now);
      p.get('releaseMs')?.setValueAtTime(cfg.gateReleaseMs, now);
    }
  };

  applyMode(initialMode, initialGateThresholdDb);

  const dispose = () => {
    disposed = true;
    managedRnnoise?.destroy();
    managedRnnoise = null;
    const nodes: AudioNode[] = [
      preGateAnalyser,
      monoInput,
      monoBus,
      stereoMerger,
      dryGain,
      wetGain,
      highpass,
      debox,
      warmth,
      clarity,
      deEsser,
      airShelf,
      hissCut,
      compressor,
      makeupGain,
      limiter,
      outputNode,
    ];
    if (gateNode) nodes.push(gateNode);
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // ignore already disconnected nodes
      }
    }
  };

  return {
    outputNode,
    preGateAnalyser,
    setMode: (next) => applyMode(next),
    setGateThresholdDb: applyGateThreshold,
    usingAiDenoiser: Boolean(managedRnnoise),
    usingWorkletGate: Boolean(gateNode),
    aiError,
    dispose,
  };
}
