import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFfmpegAudioCodecArgs,
  buildFfmpegAudioFilter,
  normalizePostEnhancePreset,
  pickPostEnhanceExtension,
  POST_ENHANCE_PRESETS,
} from './postAudioEnhancer';

test('POST_ENHANCE_PRESETS includes studio, aggressive, and natural', () => {
  assert.deepEqual(
    POST_ENHANCE_PRESETS.map((p) => p.id),
    ['studio', 'aggressive', 'natural']
  );
});

test('all post-enhance FFmpeg filters center stereo L+R and normalize loudness', () => {
  for (const preset of ['studio', 'aggressive', 'natural'] as const) {
    const filter = buildFfmpegAudioFilter(preset);
    assert.ok(filter.includes('channel_layouts=stereo'), `${preset} should force stereo layout`);
    assert.ok(filter.includes('pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1'), `${preset} should center L+R`);
    assert.ok(filter.includes('afftdn='), `${preset} should apply FFT denoising`);
    assert.ok(filter.includes('loudnorm='), `${preset} should normalize loudness`);
  }
  assert.ok(buildFfmpegAudioFilter('aggressive').includes('agate='));
  assert.ok(!buildFfmpegAudioFilter('natural').includes('agate='));
});

test('buildFfmpegAudioCodecArgs selects container-compatible stereo 48kHz audio codecs', () => {
  const mp4 = buildFfmpegAudioCodecArgs('mp4');
  assert.ok(mp4.includes('aac') && mp4.includes('2') && mp4.includes('+faststart'));
  const webm = buildFfmpegAudioCodecArgs('webm');
  assert.ok(webm.includes('libopus') && webm.includes('2'));
});

test('normalizePostEnhancePreset and pickPostEnhanceExtension fall back safely', () => {
  assert.equal(normalizePostEnhancePreset('aggressive'), 'aggressive');
  assert.equal(normalizePostEnhancePreset('unknown'), 'studio');
  assert.equal(pickPostEnhanceExtension('mp4'), 'mp4');
  assert.equal(pickPostEnhanceExtension('webm'), 'webm');
  assert.equal(pickPostEnhanceExtension('avi'), 'webm');
});
