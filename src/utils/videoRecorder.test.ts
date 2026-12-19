import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRecordingFilename,
  computeActiveCanvasCropRect,
  computeCompositeDimensions,
  computePageFitRect,
  formatFileSize,
  formatRecordingDuration,
  getTargetVideoDimensions,
  getVideoBitrate,
  isPage16By9,
  pickBestRecorderFormat,
} from './videoRecorder';

test('pickBestRecorderFormat prefers MP4 for auto and mp4 when supported', () => {
  const supportsBoth = (mime: string) =>
    mime === 'video/mp4;codecs=avc1.42E01E,mp4a.40.2' || mime === 'video/webm;codecs=vp9,opus';

  assert.deepEqual(pickBestRecorderFormat('auto', supportsBoth), {
    mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    extension: 'mp4',
    label: 'MP4 (H.264)',
  });

  assert.deepEqual(pickBestRecorderFormat('mp4', supportsBoth), {
    mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    extension: 'mp4',
    label: 'MP4 (H.264)',
  });
});

test('pickBestRecorderFormat prefers WebM when requested and falls back cleanly', () => {
  const supportsBoth = (mime: string) =>
    mime === 'video/mp4' || mime === 'video/webm;codecs=vp9,opus';

  assert.deepEqual(pickBestRecorderFormat('webm', supportsBoth), {
    mimeType: 'video/webm;codecs=vp9,opus',
    extension: 'webm',
    label: 'WebM (VP9)',
  });

  assert.deepEqual(pickBestRecorderFormat('mp4', (m) => m === 'video/webm'), {
    mimeType: 'video/webm',
    extension: 'webm',
    label: 'WebM',
  });

  assert.deepEqual(pickBestRecorderFormat('auto', () => false), {
    mimeType: '',
    extension: 'webm',
    label: 'WebM',
  });
});

test('computeCompositeDimensions caps size, preserves aspect ratio, and returns even dimensions', () => {
  const hd = computeCompositeDimensions(2561, 1441, '720p');
  assert.equal(hd.width % 2, 0);
  assert.equal(hd.height % 2, 0);
  assert.ok(hd.width <= 1280);
  assert.ok(hd.height <= 720);

  const fhd = computeCompositeDimensions(3840, 2160, '1080p');
  assert.deepEqual(fhd, { width: 1920, height: 1080 });

  const smaller = computeCompositeDimensions(1001, 603, '1080p');
  assert.deepEqual(smaller, { width: 1000, height: 602 });
});

test('getVideoBitrate returns expected bitrates', () => {
  assert.equal(getVideoBitrate('720p'), 2_500_000);
  assert.equal(getVideoBitrate('1080p'), 5_000_000);
});

test('formatRecordingDuration formats seconds, minutes, and hours', () => {
  assert.equal(formatRecordingDuration(0), '00:00');
  assert.equal(formatRecordingDuration(42), '00:42');
  assert.equal(formatRecordingDuration(125), '02:05');
  assert.equal(formatRecordingDuration(3661), '01:01:01');
  assert.equal(formatRecordingDuration(-5), '00:00');
});

test('formatFileSize formats KB and MB cleanly', () => {
  assert.equal(formatFileSize(512), '0.5 KB');
  assert.equal(formatFileSize(4.2 * 1024 * 1024), '4.2 MB');
});

test('buildRecordingFilename sanitizes title and appends timestamp', () => {
  const d = new Date(2026, 11, 19, 20, 5, 9);
  assert.equal(
    buildRecordingFilename('Algebra: Unit 3 / Lesson 1!', 'mp4', d),
    'algebra-unit-3-lesson-1-20261219-200509.mp4'
  );
  assert.equal(
    buildRecordingFilename('', 'webm', d),
    'lesson-recording-20261219-200509.webm'
  );
});

test('getTargetVideoDimensions and isPage16By9 return exact 16:9 frame metrics', () => {
  assert.deepEqual(getTargetVideoDimensions('1080p'), { width: 1920, height: 1080 });
  assert.deepEqual(getTargetVideoDimensions('720p'), { width: 1280, height: 720 });
  assert.equal(isPage16By9(1920, 1080), true);
  assert.equal(isPage16By9(1280, 720), true);
  assert.equal(isPage16By9(1200, 820), false);
  assert.equal(isPage16By9(794, 1123), false);
});

test('computePageFitRect fills 16:9 frame edge-to-edge without bars and centers other ratios', () => {
  const full = computePageFitRect(1920, 1080, 1920, 1080);
  assert.deepEqual(full, { drawX: 0, drawY: 0, drawW: 1920, drawH: 1080, scale: 1 });

  const scaled = computePageFitRect(1280, 720, 1920, 1080);
  assert.deepEqual(scaled, { drawX: 0, drawY: 0, drawW: 1920, drawH: 1080, scale: 1.5 });

  const classic = computePageFitRect(1200, 820, 1920, 1080);
  assert.equal(classic.drawH, 1080);
  assert.equal(classic.drawY, 0);
  assert.ok(classic.drawX > 0);
});

test('computeActiveCanvasCropRect maps visible page area accurately', () => {
  const destRect = { drawX: 0, drawY: 0, drawW: 1920, drawH: 1080 };

  // Fully visible centered page at 0.5x zoom on 1200x700 canvas (dpr 2)
  const centered = computeActiveCanvasCropRect({
    canvasWidth: 2400,
    canvasHeight: 1400,
    dpr: 2,
    viewport: { x: 120, y: 80, zoom: 0.5 },
    pageWidth: 1920,
    pageHeight: 1080,
    pageOffsetY: 0,
    destRect,
  });
  assert.ok(centered);
  assert.equal(centered.sx, 240);
  assert.equal(centered.sy, 160);
  assert.equal(centered.sw, 1920);
  assert.equal(centered.sh, 1080);
  assert.equal(centered.dx, 0);
  assert.equal(centered.dy, 0);
  assert.equal(centered.dw, 1920);
  assert.equal(centered.dh, 1080);

  // Zoomed & partially panned left (cropped at x=0)
  const cropped = computeActiveCanvasCropRect({
    canvasWidth: 1000,
    canvasHeight: 600,
    dpr: 1,
    viewport: { x: -480, y: 0, zoom: 0.5 },
    pageWidth: 1920,
    pageHeight: 1080,
    pageOffsetY: 0,
    destRect,
  });
  assert.ok(cropped);
  assert.equal(cropped.sx, 0);
  assert.equal(cropped.sw, 480);
  assert.equal(cropped.dx, 960);
  assert.equal(cropped.dw, 960);

  // Completely off-screen page returns null
  const offscreen = computeActiveCanvasCropRect({
    canvasWidth: 1000,
    canvasHeight: 600,
    dpr: 1,
    viewport: { x: 2000, y: 0, zoom: 1 },
    pageWidth: 1920,
    pageHeight: 1080,
    pageOffsetY: 0,
    destRect,
  });
  assert.equal(offscreen, null);
});
