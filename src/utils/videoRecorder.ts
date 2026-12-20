export type RecordingSourceMode = 'board' | 'screen';
export type RecordingQuality = '720p' | '1080p';
export type RecordingFormatPref = 'auto' | 'mp4' | 'webm';
export type RecordingStatus = 'idle' | 'countdown' | 'recording' | 'paused';

export interface RecorderFormatInfo {
  mimeType: string;
  extension: 'mp4' | 'webm';
  label: string;
}

const MP4_CANDIDATES: { mimeType: string; label: string }[] = [
  { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', label: 'MP4 (H.264)' },
  { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', label: 'MP4 (H.264)' },
  { mimeType: 'video/mp4', label: 'MP4' },
];

const WEBM_CANDIDATES: { mimeType: string; label: string }[] = [
  { mimeType: 'video/webm;codecs=vp9,opus', label: 'WebM (VP9)' },
  { mimeType: 'video/webm;codecs=vp8,opus', label: 'WebM (VP8)' },
  { mimeType: 'video/webm;codecs=vp9', label: 'WebM (VP9)' },
  { mimeType: 'video/webm', label: 'WebM' },
];

function defaultIsTypeSupported(mimeType: string): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof MediaRecorder.isTypeSupported === 'function' &&
    MediaRecorder.isTypeSupported(mimeType)
  );
}

export function pickBestRecorderFormat(
  preferred: RecordingFormatPref = 'auto',
  isSupported: (mime: string) => boolean = defaultIsTypeSupported
): RecorderFormatInfo {
  const ordered =
    preferred === 'webm'
      ? [
          ...WEBM_CANDIDATES.map((c) => ({ ...c, extension: 'webm' as const })),
          ...MP4_CANDIDATES.map((c) => ({ ...c, extension: 'mp4' as const })),
        ]
      : [
          ...MP4_CANDIDATES.map((c) => ({ ...c, extension: 'mp4' as const })),
          ...WEBM_CANDIDATES.map((c) => ({ ...c, extension: 'webm' as const })),
        ];

  for (const candidate of ordered) {
    try {
      if (isSupported(candidate.mimeType)) {
        return {
          mimeType: candidate.mimeType,
          extension: candidate.extension,
          label: candidate.label,
        };
      }
    } catch {
      // Ignore probe errors in restricted environments
    }
  }

  return { mimeType: '', extension: 'webm', label: 'WebM' };
}

export function computeCompositeDimensions(
  srcWidth: number,
  srcHeight: number,
  quality: RecordingQuality
): { width: number; height: number } {
  const maxWidth = quality === '720p' ? 1280 : 1920;
  const maxHeight = quality === '720p' ? 720 : 1080;

  const safeW = Math.max(2, Number.isFinite(srcWidth) ? srcWidth : maxWidth);
  const safeH = Math.max(2, Number.isFinite(srcHeight) ? srcHeight : maxHeight);

  const scale = Math.min(1, maxWidth / safeW, maxHeight / safeH);
  const rawW = safeW * scale;
  const rawH = safeH * scale;

  return {
    width: Math.max(2, Math.floor(rawW / 2) * 2),
    height: Math.max(2, Math.floor(rawH / 2) * 2),
  };
}

export function getVideoBitrate(quality: RecordingQuality): number {
  return quality === '720p' ? 2_500_000 : 5_000_000;
}

export function getTargetVideoDimensions(
  quality: RecordingQuality
): { width: number; height: number } {
  return quality === '720p'
    ? { width: 1280, height: 720 }
    : { width: 1920, height: 1080 };
}

export function isPage16By9(width: number, height: number): boolean {
  const safeW = Number.isFinite(width) ? width : 0;
  const safeH = Number.isFinite(height) && height > 0 ? height : 1;
  if (safeW <= 0) return false;
  return Math.abs(safeW / safeH - 16 / 9) < 0.02;
}

export interface PageFitRect {
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  scale: number;
}

export function computePageFitRect(
  pageWidth: number,
  pageHeight: number,
  targetWidth: number,
  targetHeight: number
): PageFitRect {
  const safePW = Math.max(1, Number.isFinite(pageWidth) ? pageWidth : targetWidth);
  const safePH = Math.max(1, Number.isFinite(pageHeight) ? pageHeight : targetHeight);
  const safeTW = Math.max(2, Number.isFinite(targetWidth) ? targetWidth : 1920);
  const safeTH = Math.max(2, Number.isFinite(targetHeight) ? targetHeight : 1080);

  const scale = Math.min(safeTW / safePW, safeTH / safePH);
  const drawW = safePW * scale;
  const drawH = safePH * scale;
  const drawX = (safeTW - drawW) / 2;
  const drawY = (safeTH - drawH) / 2;

  return { drawX, drawY, drawW, drawH, scale };
}

export interface RecordingCameraState {
  zoom: number;
  focusX: number;
  focusY: number;
}

/**
 * Computes the smooth target recording camera (zoom + page-local focus point)
 * from the teacher's live viewport so zooming in on a tablet produces cinematic
 * zoom-in / zoom-out animations in the recorded video without black bars.
 */
export function computeRecordingCameraTarget(params: {
  viewport: { x: number; y: number; zoom: number };
  viewCssW: number;
  viewCssH: number;
  pageWidth: number;
  pageHeight: number;
  pageOffsetY: number;
  followZoom: boolean;
}): RecordingCameraState {
  const { viewport, viewCssW, viewCssH, pageWidth, pageHeight, pageOffsetY, followZoom } = params;
  const baseCenter: RecordingCameraState = {
    zoom: 1,
    focusX: pageWidth / 2,
    focusY: pageHeight / 2,
  };
  if (
    !followZoom ||
    viewCssW <= 0 ||
    viewCssH <= 0 ||
    pageWidth <= 0 ||
    pageHeight <= 0 ||
    viewport.zoom <= 0
  ) {
    return baseCenter;
  }

  // Baseline zoom where the full page fits neatly in the teacher's screen
  const fitZoom = Math.min(viewCssW / pageWidth, viewCssH / pageHeight);
  const relZoom = viewport.zoom / Math.max(0.05, fitZoom);

  // When viewing the whole slide (within 8% of fit), stay locked to crisp full-page framing
  if (relZoom <= 1.08) {
    return baseCenter;
  }

  const clampedZoom = Math.min(4, Math.max(1, relZoom));
  // Page-local world coordinate currently at the center of the teacher's screen
  const centerWorldX = (viewCssW / 2 - viewport.x) / viewport.zoom;
  const centerWorldY = (viewCssH / 2 - viewport.y) / viewport.zoom - pageOffsetY;

  // Clamp focus inside page so recording never reveals empty outer margins
  const halfVisibleW = pageWidth / (2 * clampedZoom);
  const halfVisibleH = pageHeight / (2 * clampedZoom);
  const focusX = Math.max(halfVisibleW, Math.min(pageWidth - halfVisibleW, centerWorldX));
  const focusY = Math.max(halfVisibleH, Math.min(pageHeight - halfVisibleH, centerWorldY));

  return { zoom: clampedZoom, focusX, focusY };
}

/**
 * Converts an animated camera state into the exact virtual full-page destRect on the video canvas.
 */
export function computeAnimatedCameraDestRect(
  pageWidth: number,
  pageHeight: number,
  targetWidth: number,
  targetHeight: number,
  camera: RecordingCameraState
): PageFitRect {
  const baseFit = computePageFitRect(pageWidth, pageHeight, targetWidth, targetHeight);
  const camZoom = Math.max(1, Math.min(4, camera.zoom));
  const scale = baseFit.scale * camZoom;
  const drawW = pageWidth * scale;
  const drawH = pageHeight * scale;

  // Keep page covering full frame horizontally/vertically whenever zoomed >= 1
  let drawX = targetWidth / 2 - camera.focusX * scale;
  let drawY = targetHeight / 2 - camera.focusY * scale;

  if (drawW >= targetWidth) {
    drawX = Math.min(0, Math.max(targetWidth - drawW, drawX));
  } else {
    drawX = (targetWidth - drawW) / 2;
  }
  if (drawH >= targetHeight) {
    drawY = Math.min(0, Math.max(targetHeight - drawH, drawY));
  } else {
    drawY = (targetHeight - drawH) / 2;
  }

  return { drawX, drawY, drawW, drawH, scale };
}

export interface ActiveCanvasCropParams {
  canvasWidth: number;
  canvasHeight: number;
  dpr: number;
  viewport: { x: number; y: number; zoom: number };
  pageWidth: number;
  pageHeight: number;
  pageOffsetY: number;
  destRect: { drawX: number; drawY: number; drawW: number; drawH: number };
}

export interface CropMappingRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

export function computeActiveCanvasCropRect(
  params: ActiveCanvasCropParams
): CropMappingRect | null {
  const { canvasWidth, canvasHeight, dpr, viewport, pageWidth, pageHeight, pageOffsetY, destRect } =
    params;
  if (
    canvasWidth <= 0 ||
    canvasHeight <= 0 ||
    pageWidth <= 0 ||
    pageHeight <= 0 ||
    dpr <= 0 ||
    viewport.zoom <= 0 ||
    destRect.drawW <= 0 ||
    destRect.drawH <= 0
  ) {
    return null;
  }

  // Page rect in CSS pixels on activeCanvas
  const pageLeftCss = viewport.x;
  const pageTopCss = viewport.y + pageOffsetY * viewport.zoom;
  const pageRightCss = pageLeftCss + pageWidth * viewport.zoom;
  const pageBottomCss = pageTopCss + pageHeight * viewport.zoom;

  const canvasCssW = canvasWidth / dpr;
  const canvasCssH = canvasHeight / dpr;

  // Visible intersection in CSS pixels
  const visLeftCss = Math.max(0, pageLeftCss);
  const visTopCss = Math.max(0, pageTopCss);
  const visRightCss = Math.min(canvasCssW, pageRightCss);
  const visBottomCss = Math.min(canvasCssH, pageBottomCss);

  if (visRightCss <= visLeftCss || visBottomCss <= visTopCss) {
    return null;
  }

  // Source rect in activeCanvas backing-store pixels
  const sx = visLeftCss * dpr;
  const sy = visTopCss * dpr;
  const sw = (visRightCss - visLeftCss) * dpr;
  const sh = (visBottomCss - visTopCss) * dpr;

  // Corresponding normalized coordinates inside the page (0..1)
  const normLeft = (visLeftCss - pageLeftCss) / (pageWidth * viewport.zoom);
  const normTop = (visTopCss - pageTopCss) / (pageHeight * viewport.zoom);
  const normW = (visRightCss - visLeftCss) / (pageWidth * viewport.zoom);
  const normH = (visBottomCss - visTopCss) / (pageHeight * viewport.zoom);

  return {
    sx,
    sy,
    sw,
    sh,
    dx: destRect.drawX + normLeft * destRect.drawW,
    dy: destRect.drawY + normTop * destRect.drawH,
    dw: normW * destRect.drawW,
    dh: normH * destRect.drawH,
  };
}

export function formatRecordingDuration(sec: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  const safeBytes = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safeBytes < 1024 * 1024) {
    return `${(safeBytes / 1024).toFixed(1)} KB`;
  }
  return `${(safeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildRecordingFilename(
  docTitle: string | undefined,
  extension: 'mp4' | 'webm',
  date: Date = new Date()
): string {
  const slug = (docTitle || 'lesson-recording')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'lesson-recording';
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${slug}-${y}${mo}${d}-${h}${mi}${s}.${extension}`;
}
