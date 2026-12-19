import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampGateThresholdDb,
  computeAutoGateThresholdDb,
  getVoiceEnhancerPresetConfig,
  linearRmsToDb,
  VOICE_ENHANCE_PRESETS,
} from './voiceEnhancer';

test('VOICE_ENHANCE_PRESETS exposes all four modes', () => {
  const ids = VOICE_ENHANCE_PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ['studio', 'noisy', 'natural', 'off']);
});

test('studio preset uses AI denoiser, smooth gate floor, and gentle makeup gain', () => {
  const studio = getVoiceEnhancerPresetConfig('studio');
  assert.equal(studio.useAiDenoiser, true);
  assert.ok(studio.highpassHz >= 95 && studio.highpassHz <= 120);
  assert.ok(studio.gateFloorDb <= -40);
  assert.ok(studio.gateHoldMs >= 200);
  assert.ok(studio.deboxGainDb < 0);
  assert.ok(studio.clarityGainDb > 0);
  assert.ok(studio.deEssGainDb < 0);
  assert.ok(studio.makeupGain > 1.0 && studio.makeupGain <= 1.25);
  assert.ok(studio.compRatio >= 2.0 && studio.compRatio <= 2.6);
});

test('noisy (Block Chatter) preset is stricter than studio preset for distant voices', () => {
  const studio = getVoiceEnhancerPresetConfig('studio');
  const noisy = getVoiceEnhancerPresetConfig('noisy');
  assert.equal(noisy.useAiDenoiser, true);
  assert.ok(noisy.highpassHz > studio.highpassHz);
  assert.ok(noisy.gateThresholdDb > studio.gateThresholdDb);
  assert.ok(noisy.gateFloorDb < studio.gateFloorDb);
  assert.ok(noisy.lowpassHz !== null && noisy.lowpassHz <= 10000);
  assert.ok(noisy.makeupGain <= 1.25);
});

test('off preset disables AI denoiser and keeps unity gain', () => {
  const off = getVoiceEnhancerPresetConfig('off');
  assert.equal(off.useAiDenoiser, false);
  assert.equal(off.deboxGainDb, 0);
  assert.equal(off.warmthGainDb, 0);
  assert.equal(off.clarityGainDb, 0);
  assert.equal(off.deEssGainDb, 0);
  assert.equal(off.airGainDb, 0);
  assert.equal(off.makeupGain, 1.0);
  assert.equal(off.compRatio, 1);
});

test('linearRmsToDb maps linear RMS amplitudes cleanly to dBFS', () => {
  assert.equal(linearRmsToDb(0), -60);
  assert.equal(linearRmsToDb(1), 0);
  assert.ok(Math.abs(linearRmsToDb(0.1) - -20) < 0.01);
  assert.equal(linearRmsToDb(-0.5), -60);
});

test('computeAutoGateThresholdDb sets close-mic cutoff above room noise with safe bounds', () => {
  assert.equal(computeAutoGateThresholdDb(-36, 5), -31);
  assert.equal(computeAutoGateThresholdDb(-16, 5), -14);
  assert.equal(computeAutoGateThresholdDb(-58, 5), -45);
});

test('clampGateThresholdDb restricts cutoff slider to [-50, -12]', () => {
  assert.equal(clampGateThresholdDb(-70), -50);
  assert.equal(clampGateThresholdDb(-27.6), -28);
  assert.equal(clampGateThresholdDb(-3), -12);
});
