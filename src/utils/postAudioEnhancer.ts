export type PostEnhancePreset = 'studio' | 'aggressive' | 'natural';

export interface PostEnhancePresetInfo {
  id: PostEnhancePreset;
  label: string;
  shortLabel: string;
  description: string;
}

export const POST_ENHANCE_PRESETS: PostEnhancePresetInfo[] = [
  {
    id: 'studio',
    label: 'Studio Broadcast',
    shortLabel: 'Studio',
    description: 'Centered L+R stereo, FFT denoise, de-box & clarity EQ, de-esser, -16 LUFS normalize',
  },
  {
    id: 'aggressive',
    label: 'Strong De-Noise',
    shortLabel: 'Strong',
    description: 'Centered stereo, heavy noise & distant-chatter gate, crisp vocal boost & limiter',
  },
  {
    id: 'natural',
    label: 'Gentle Clean',
    shortLabel: 'Gentle',
    description: 'Centered stereo, light background denoise & natural EBU R128 volume balance',
  },
];

export function normalizePostEnhancePreset(value: unknown): PostEnhancePreset {
  if (value === 'aggressive' || value === 'natural' || value === 'studio') {
    return value;
  }
  return 'studio';
}

export function pickPostEnhanceExtension(value: unknown): 'mp4' | 'webm' {
  return value === 'mp4' ? 'mp4' : 'webm';
}

export function buildFfmpegAudioFilter(preset: PostEnhancePreset): string {
  // Always normalize to 48kHz stereo and center-mix L+R so left-only mics become balanced dual-mono
  const centerStereo =
    'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,' +
    'pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1';

  switch (preset) {
    case 'aggressive':
      return [
        centerStereo,
        'highpass=f=120',
        'lowpass=f=10000',
        'afftdn=nr=28:nf=-26:tn=1',
        'agate=threshold=0.032:ratio=4:range=0.04:attack=8:hold=220:release=260',
        'deesser=i=0.4:m=0.5:f=0.5:s=o',
        'equalizer=f=300:t=q:w=1.2:g=-4.0',
        'equalizer=f=3100:t=q:w=1.1:g=3.2',
        'acompressor=threshold=-18dB:ratio=3.0:attack=8:release=160:makeup=2',
        'loudnorm=I=-15:TP=-1.5:LRA=9',
      ].join(',');

    case 'natural':
      return [
        centerStereo,
        'highpass=f=85',
        'afftdn=nr=12:nf=-38:tn=1',
        'equalizer=f=300:t=q:w=1.4:g=-1.8',
        'equalizer=f=2800:t=q:w=1.0:g=1.5',
        'loudnorm=I=-16:TP=-1.5:LRA=12',
      ].join(',');

    case 'studio':
    default:
      return [
        centerStereo,
        'highpass=f=100',
        'lowpass=f=12000',
        'afftdn=nr=18:nf=-32:tn=1',
        'deesser=i=0.35:m=0.5:f=0.5:s=o',
        'equalizer=f=300:t=q:w=1.2:g=-3.0',
        'equalizer=f=3000:t=q:w=1.1:g=2.8',
        'acompressor=threshold=-20dB:ratio=2.8:attack=10:release=180:makeup=2',
        'loudnorm=I=-16:TP=-1.5:LRA=11',
      ].join(',');
  }
}

export function buildFfmpegAudioCodecArgs(extension: 'mp4' | 'webm'): string[] {
  if (extension === 'mp4') {
    return ['-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart'];
  }
  return ['-c:a', 'libopus', '-b:a', '128k', '-ar', '48000', '-ac', '2'];
}
