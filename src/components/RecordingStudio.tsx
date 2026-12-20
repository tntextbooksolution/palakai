import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Monitor,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  Wand2,
  AlertTriangle,
} from 'lucide-react';
import { BoardPage } from '../types/whiteboard';
import { triggerFileDownload } from '../utils/storage';
import {
  buildRecordingFilename,
  formatFileSize,
  formatRecordingDuration,
  getTargetVideoDimensions,
  isPage16By9,
  pickBestRecorderFormat,
  RecordingFormatPref,
  RecordingQuality,
} from '../utils/videoRecorder';
import { VOICE_ENHANCE_PRESETS } from '../utils/voiceEnhancer';
import { POST_ENHANCE_PRESETS } from '../utils/postAudioEnhancer';
import {
  VideoRecorderController,
  VOICE_TEST_DURATION_SEC,
  WEBCAM_BUBBLE_SIZE,
  WebcamCorner,
} from '../hooks/useVideoRecorder';

interface RecordingHeaderBarProps {
  recorder: VideoRecorderController;
  panelOpen: boolean;
  onTogglePanel: () => void;
}

export const RecordingHeaderBar: React.FC<RecordingHeaderBarProps> = ({
  recorder,
  panelOpen,
  onTogglePanel,
}) => {
  const { status, countdownVal, elapsedSec, micEnabled, micLevel } = recorder;

  if (status === 'countdown') {
    return (
      <div className="flex items-center gap-1.5 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white whitespace-nowrap shrink-0">
        <span className="font-mono tabular-nums">Starting {countdownVal}…</span>
        <button
          type="button"
          onClick={recorder.cancelCountdown}
          className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] hover:bg-white/30"
        >
          Cancel
        </button>
      </div>
    );
  }

  if (status === 'recording' || status === 'paused') {
    return (
      <div
        role="status"
        aria-label="Active recording controls"
        className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-white whitespace-nowrap shrink-0 ${
          status === 'recording' ? 'bg-red-600' : 'bg-amber-600'
        }`}
      >
        <span
          className={`w-2 h-2 rounded-full bg-white shrink-0 ${
            status === 'recording' ? 'animate-pulse' : 'opacity-70'
          }`}
        />
        <span className="font-mono tabular-nums min-w-[38px]">
          {formatRecordingDuration(elapsedSec)}
        </span>

        {micEnabled && (
          <div
            title="Live microphone level"
            className="hidden sm:block w-8 h-1.5 rounded-full bg-white/25 overflow-hidden shrink-0"
          >
            <div
              style={{ width: `${Math.round(micLevel * 100)}%` }}
              className={`h-full transition-all duration-75 ${
                micLevel > 0.78 ? 'bg-amber-200' : 'bg-emerald-300'
              }`}
            />
          </div>
        )}

        <button
          type="button"
          onClick={recorder.pauseOrResumeRecording}
          aria-label={status === 'recording' ? 'Pause recording' : 'Resume recording'}
          title={status === 'recording' ? 'Pause' : 'Resume'}
          className="rounded p-0.5 hover:bg-white/20"
        >
          {status === 'recording' ? (
            <Pause className="w-3.5 h-3.5" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={recorder.stopRecording}
          aria-label="Stop recording"
          title="Stop & Preview"
          className="flex items-center gap-1 rounded bg-white/20 px-1.5 py-0.5 text-[11px] hover:bg-white/30"
        >
          <Square className="w-2.5 h-2.5 fill-current" />
          Stop
        </button>

        <button
          type="button"
          onClick={onTogglePanel}
          aria-label="Toggle recording studio panel"
          aria-pressed={panelOpen}
          title="Recording Studio (Alt+R)"
          className="rounded p-0.5 hover:bg-white/20"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-label="Lesson video recorder"
      aria-pressed={panelOpen}
      title="Video Recording Studio (Alt+R)"
      onClick={onTogglePanel}
      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
        panelOpen
          ? 'bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900'
          : 'text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
      }`}
    >
      <Video className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
      <span>Record</span>
    </button>
  );
};

interface RecordingOverlaysProps {
  recorder: VideoRecorderController;
}

export const RecordingOverlays: React.FC<RecordingOverlaysProps> = ({ recorder }) => {
  const { webcamEnabled, bubblePos, setBubblePos, webcamVideoRef, status, countdownVal } = recorder;
  const bubbleDragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  return (
    <>
      {/* Optional Draggable Webcam PiP Bubble */}
      {webcamEnabled && (
        <div
          style={{
            left: bubblePos.x,
            top: bubblePos.y,
            width: WEBCAM_BUBBLE_SIZE,
            height: WEBCAM_BUBBLE_SIZE,
          }}
          onPointerDown={(e) => {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            bubbleDragRef.current = {
              sx: e.clientX,
              sy: e.clientY,
              ox: bubblePos.x,
              oy: bubblePos.y,
            };
          }}
          onPointerMove={(e) => {
            if (!bubbleDragRef.current) return;
            setBubblePos({
              x: bubbleDragRef.current.ox + (e.clientX - bubbleDragRef.current.sx),
              y: bubbleDragRef.current.oy + (e.clientY - bubbleDragRef.current.sy),
            });
          }}
          onPointerUp={() => {
            bubbleDragRef.current = null;
          }}
          title="Drag to reposition webcam bubble"
          className="fixed z-40 rounded-full overflow-hidden border-[3px] border-white dark:border-slate-700 shadow-2xl cursor-grab active:cursor-grabbing bg-slate-900"
        >
          <video
            ref={webcamVideoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover scale-x-[-1]"
          />
        </div>
      )}

      {/* Brief 3-2-1 Countdown Overlay before recording starts */}
      {status === 'countdown' && (
        <div
          role="dialog"
          aria-label="Recording countdown"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/45 backdrop-blur-xs"
        >
          <div className="flex flex-col items-center gap-4 rounded-2xl bg-white dark:bg-slate-900 px-12 py-8 shadow-2xl border border-slate-200 dark:border-slate-700">
            <span className="text-xs font-semibold uppercase tracking-widest text-red-600 dark:text-red-400">
              Recording starts in
            </span>
            <span className="text-7xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {countdownVal}
            </span>
            <button
              type="button"
              onClick={recorder.cancelCountdown}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
};

interface RecordingStudioPanelProps {
  recorder: VideoRecorderController;
  docTitle?: string;
  activePage: BoardPage;
  onResizePage: (pageId: string, width: number, height: number) => void;
  onResizeAllPages: (width: number, height: number) => void;
  totalObjects: number;
  replayLimit: number | null;
  onSetReplayLimit: (limit: number | null) => void;
}

const CORNER_OPTIONS: { id: WebcamCorner; label: string }[] = [
  { id: 'bottom-right', label: 'BR' },
  { id: 'bottom-left', label: 'BL' },
  { id: 'top-right', label: 'TR' },
  { id: 'top-left', label: 'TL' },
];

export const RecordingStudioPanel: React.FC<RecordingStudioPanelProps> = ({
  recorder,
  docTitle,
  activePage,
  onResizePage,
  onResizeAllPages,
  totalObjects,
  replayLimit,
  onSetReplayLimit,
}) => {
  const [activeTab, setActiveTab] = useState<'record' | 'replay'>('record');
  const [replayPlaying, setReplayPlaying] = useState(false);

  // Stroke-by-stroke replay playback timer
  useEffect(() => {
    if (!replayPlaying) return;
    const id = window.setInterval(() => {
      onSetReplayLimit(
        replayLimit === null
          ? 1
          : replayLimit >= totalObjects
            ? totalObjects
            : replayLimit + 1
      );
      if (replayLimit !== null && replayLimit >= totalObjects) {
        setReplayPlaying(false);
      }
    }, 550);
    return () => window.clearInterval(id);
  }, [replayPlaying, replayLimit, totalObjects, onSetReplayLimit]);

  const {
    status,
    elapsedSec,
    sourceMode,
    setSourceMode,
    quality,
    setQuality,
    fps,
    setFps,
    formatPref,
    setFormatPref,
    countdownEnabled,
    setCountdownEnabled,
    micEnabled,
    setMicEnabled,
    systemAudioEnabled,
    setSystemAudioEnabled,
    voiceEnhance,
    setVoiceEnhance,
    gateThresholdDb,
    setGateThresholdDb,
    usingAiDenoiser,
    usingWorkletGate,
    aiFallbackReason,
    micInputDb,
    calibratingRoom,
    calibrationMsg,
    calibrateRoomNoise,
    postEnhanceEnabled,
    setPostEnhanceEnabled,
    postEnhancePreset,
    setPostEnhancePreset,
    postEnhanceAvailable,
    postEnhancing,
    postEnhanceError,
    enhancedVideo,
    previewVersion,
    setPreviewVersion,
    enhanceRecordedVideo,
    webcamEnabled,
    setWebcamEnabled,
    showCursorInRecording,
    setShowCursorInRecording,
    followZoomInRecording,
    setFollowZoomInRecording,
    webcamCorner,
    selectWebcamCorner,
    micLevel,
    recordedVideo,
    errorMsg,
    warningMsg,
    voiceCheck,
    startVoiceCheck,
    stopVoiceCheck,
    clearVoiceCheck,
    startRecording,
    pauseOrResumeRecording,
    stopRecording,
    discardRecording,
  } = recorder;

  const detectedFormat = pickBestRecorderFormat(formatPref);
  const targetDims = getTargetVideoDimensions(quality);
  const isRecordingActive = status === 'recording' || status === 'paused';
  const pageReady16x9 = isPage16By9(activePage.width, activePage.height);
  const activeVoicePreset =
    VOICE_ENHANCE_PRESETS.find((p) => p.id === voiceEnhance) || VOICE_ENHANCE_PRESETS[0];

  return (
    <div className="flex flex-col h-full overflow-y-auto px-3 pb-4 pt-1 space-y-3">
      {/* Studio Heading */}
      <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400 shrink-0">
          <Video className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate">
            Video Recording Studio
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Alt+R &middot; {detectedFormat.label} &middot; {targetDims.width}&times;{targetDims.height}
          </p>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
        <button
          type="button"
          onClick={() => setActiveTab('record')}
          className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
            activeTab === 'record'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          Video Recorder
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('replay')}
          className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
            activeTab === 'replay'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          Replay ({totalObjects})
        </button>
      </div>

      {activeTab === 'record' ? (
        <div className="space-y-3">
          {/* 16:9 Page Aspect Ratio Status Banner */}
          {pageReady16x9 ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-2 text-[11px] text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                <strong>16:9 Ready</strong> ({activePage.width}&times;{activePage.height}) &mdash; No black bars
              </span>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/30 p-2.5 space-y-2">
              <div className="flex items-start gap-2 text-[11px] text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>
                  Current page is <strong>{activePage.width}&times;{activePage.height}</strong>. Convert to 16:9 for full-frame 1080p video.
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isRecordingActive}
                  onClick={() => onResizePage(activePage.id, 1920, 1080)}
                  className="flex-1 rounded-lg bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  Set Page to 16:9 (1920&times;1080)
                </button>
                <button
                  type="button"
                  disabled={isRecordingActive}
                  onClick={() => onResizeAllPages(1920, 1080)}
                  className="rounded-lg border border-amber-400/70 px-2 py-1 text-[11px] font-medium text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 disabled:opacity-50"
                >
                  All
                </button>
              </div>
            </div>
          )}

          {/* Source Selection */}
          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              disabled={isRecordingActive}
              onClick={() => setSourceMode('board')}
              className={`flex items-start gap-2.5 rounded-xl border p-2 text-left transition-colors disabled:opacity-60 ${
                sourceMode === 'board'
                  ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <PenTool
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  sourceMode === 'board' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'
                }`}
              />
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Whiteboard + Live Ink (16:9)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Full-bleed board, vector math, live ink &amp; PiP
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isRecordingActive}
              onClick={() => setSourceMode('screen')}
              className={`flex items-start gap-2.5 rounded-xl border p-2 text-left transition-colors disabled:opacity-60 ${
                sourceMode === 'screen'
                  ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <Monitor
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  sourceMode === 'screen' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'
                }`}
              />
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Screen / Window / Tab
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Captures geometry tools &amp; full browser UI
                </div>
              </div>
            </button>
          </div>

          {/* Post-Recording Studio Audio Enhancer (FFmpeg Offline — Zero Stutter, Centered L+R) */}
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Post-Record Voice Enhancer
                </span>
              </div>
              <label className="flex items-center gap-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={!postEnhanceAvailable}
                  checked={postEnhanceEnabled && postEnhanceAvailable}
                  onChange={(e) => setPostEnhanceEnabled(e.target.checked)}
                  className="rounded accent-emerald-600"
                />
                Auto
              </label>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {POST_ENHANCE_PRESETS.map((preset) => {
                const selected = postEnhancePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPostEnhancePreset(preset.id)}
                    className={`rounded-lg py-1 px-1.5 text-[10px] font-semibold border transition-colors ${
                      selected
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>

            <p className="text-[10px] leading-snug text-slate-600 dark:text-slate-300">
              {postEnhanceAvailable
                ? (POST_ENHANCE_PRESETS.find((p) => p.id === postEnhancePreset)?.description ?? '')
                : 'Local FFmpeg server not detected — live audio enhancer will be used.'}
            </p>
          </div>

          {/* Optional Live Voice Enhancer (Dual-Mono Centered Stereo + RNNoise AI) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 p-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Live Mic Filter (L+R Stereo)
                </span>
              </div>
              <span className="rounded bg-violet-100 dark:bg-violet-950 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
                {usingAiDenoiser
                  ? 'RNNoise Active'
                  : voiceEnhance === 'off'
                    ? 'Clean Raw'
                    : aiFallbackReason
                      ? 'Smart NS + Gate'
                      : 'AI Ready'}
              </span>
            </div>

            {aiFallbackReason && voiceEnhance !== 'off' && (
              <p className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-2 py-1 text-[10px] leading-snug text-amber-800 dark:text-amber-300">
                {aiFallbackReason}
              </p>
            )}

            <div className="grid grid-cols-2 gap-1">
              {VOICE_ENHANCE_PRESETS.map((preset) => {
                const selected = voiceEnhance === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setVoiceEnhance(preset.id)}
                    className={`rounded-lg py-1 px-1.5 text-[10px] font-semibold transition-colors border truncate ${
                      selected
                        ? 'border-violet-500 bg-violet-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>

            <p className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
              {activeVoicePreset.description}
            </p>

            {/* Close-Mic Voice Cutoff Slider + Live Isolation Meter */}
            {voiceEnhance !== 'off' && (() => {
              const meterPct = Math.max(0, Math.min(100, ((micInputDb + 60) / 60) * 100));
              const cutoffPct = Math.max(0, Math.min(100, ((gateThresholdDb + 60) / 60) * 100));
              const gateOpen = micInputDb >= gateThresholdDb;
              return (
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                      Voice Cutoff: <span className="font-mono">{gateThresholdDb} dB</span>
                    </span>
                    <button
                      type="button"
                      disabled={calibratingRoom || isRecordingActive || voiceCheck.status === 'recording'}
                      onClick={() => void calibrateRoomNoise()}
                      className="rounded-md border border-violet-300 dark:border-violet-800 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/50 disabled:opacity-50"
                    >
                      {calibratingRoom ? 'Listening 2s…' : 'Auto-Calibrate (2s)'}
                    </button>
                  </div>

                  <input
                    type="range"
                    aria-label="Voice cutoff threshold in dB"
                    min={-50}
                    max={-12}
                    step={1}
                    value={gateThresholdDb}
                    onChange={(e) => setGateThresholdDb(Number(e.target.value))}
                    className="w-full h-1.5 accent-violet-600 cursor-pointer"
                  />

                  {/* Live dB Meter with Cutoff Marker */}
                  <div className="space-y-1">
                    <div className="relative h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        style={{ width: `${meterPct}%` }}
                        className={`h-full transition-all duration-75 ${
                          gateOpen ? 'bg-emerald-500' : 'bg-violet-400/70'
                        }`}
                      />
                      <div
                        style={{ left: `${cutoffPct}%` }}
                        title={`Cutoff at ${gateThresholdDb} dB`}
                        className="absolute top-0 bottom-0 w-0.5 bg-red-600 dark:bg-red-400 shadow"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px] font-mono">
                      <span className="text-slate-500 dark:text-slate-400">
                        Input: {Math.round(micInputDb)} dB
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-sans font-semibold ${
                          gateOpen
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {gateOpen ? 'VOICE OPEN' : 'CHATTER BLOCKED'}
                      </span>
                    </div>
                  </div>

                  {calibrationMsg ? (
                    <p className="text-[10px] font-medium text-violet-700 dark:text-violet-300">
                      {calibrationMsg}
                    </p>
                  ) : (
                    <p className="text-[9.5px] leading-snug text-slate-500 dark:text-slate-400">
                      Tip: Stay silent 2s during Auto-Calibrate, or slide right until distant voices stay left of the red marker.
                    </p>
                  )}
                </div>
              );
            })()}

            {/* 10-Second Voice Test (Original vs Enhanced) */}
            <div className="pt-1.5 border-t border-slate-200/80 dark:border-slate-700/70 space-y-2">
              <div className="flex items-center justify-between gap-2">
                {voiceCheck.status === 'recording' ? (
                  <button
                    type="button"
                    onClick={stopVoiceCheck}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    Stop Test ({voiceCheck.remainingSec}s left)
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isRecordingActive || calibratingRoom}
                    onClick={() => void startVoiceCheck()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-violet-300 dark:border-violet-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/50 disabled:opacity-50"
                  >
                    <Mic className="w-3 h-3" />
                    {voiceCheck.status === 'ready'
                      ? `Re-test ${VOICE_TEST_DURATION_SEC}s Voice`
                      : `${VOICE_TEST_DURATION_SEC}s Voice Test (Before/After)`}
                  </button>
                )}

                {voiceCheck.status === 'ready' && (
                  <button
                    type="button"
                    onClick={clearVoiceCheck}
                    aria-label="Clear voice test"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 p-1 text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>

              {voiceCheck.error && (
                <p className="text-[10px] text-red-600 dark:text-red-400">{voiceCheck.error}</p>
              )}

              {voiceCheck.status === 'ready' && voiceCheck.rawUrl && voiceCheck.enhancedUrl && (
                <div className="space-y-1.5">
                  <div>
                    <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                      Original (Raw Mic)
                    </div>
                    <audio src={voiceCheck.rawUrl} controls className="w-full h-7" />
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold text-violet-700 dark:text-violet-300 mb-0.5">
                      Enhanced ({voiceCheck.mode} &middot; {usingAiDenoiser ? 'RNNoise AI + Gate' : 'Smart NS + Gate'})
                    </div>
                    <audio src={voiceCheck.enhancedUrl} controls className="w-full h-7" />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Audio, Webcam & Countdown Controls */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isRecordingActive}
                onClick={() => setMicEnabled((v) => !v)}
                className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium disabled:opacity-60 ${
                  micEnabled
                    ? 'border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {micEnabled ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                {micEnabled ? 'Mic On' : 'Mic Off'}
              </button>

              {sourceMode === 'screen' && (
                <button
                  type="button"
                  disabled={isRecordingActive}
                  onClick={() => setSystemAudioEnabled((v) => !v)}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium disabled:opacity-60 ${
                    systemAudioEnabled
                      ? 'border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {systemAudioEnabled ? (
                    <Volume2 className="w-3 h-3" />
                  ) : (
                    <VolumeX className="w-3 h-3" />
                  )}
                  Tab Audio
                </button>
              )}

              <button
                type="button"
                onClick={() => setWebcamEnabled((v) => !v)}
                className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                  webcamEnabled
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {webcamEnabled ? (
                  <Camera className="w-3 h-3" />
                ) : (
                  <CameraOff className="w-3 h-3" />
                )}
                Webcam
              </button>

              <label className="ml-auto flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={isRecordingActive}
                  checked={countdownEnabled}
                  onChange={(e) => setCountdownEnabled(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                3s
              </label>
            </div>

            {/* Live Cursor & Smooth Zoom Animation Toggles (Board Recording) */}
            {sourceMode === 'board' && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowCursorInRecording((v) => !v)}
                  aria-pressed={showCursorInRecording}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                    showCursorInRecording
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                  title="Show live mouse / stylus cursor pointer in the recorded video"
                >
                  Cursor
                </button>
                <button
                  type="button"
                  onClick={() => setFollowZoomInRecording((v) => !v)}
                  aria-pressed={followZoomInRecording}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                    followZoomInRecording
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                  title="Smoothly animate zoom-in and zoom-out in the recorded video as you zoom on the board"
                >
                  Zoom Anim
                </button>
              </div>
            )}

            {webcamEnabled && (
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Webcam PiP Corner:</span>
                <div className="flex gap-1">
                  {CORNER_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => selectWebcamCorner(c.id)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold border ${
                        webcamCorner === c.id
                          ? 'border-blue-500 bg-blue-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Quality, FPS, Format */}
          <div className="grid grid-cols-3 gap-1.5">
            <label className="flex flex-col gap-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
              Quality
              <select
                disabled={isRecordingActive}
                value={quality}
                onChange={(e) => setQuality(e.target.value as RecordingQuality)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-1 text-[11px] text-slate-900 dark:text-slate-100 disabled:opacity-60"
              >
                <option value="1080p">1080p</option>
                <option value="720p">720p</option>
              </select>
            </label>

            <label className="flex flex-col gap-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
              FPS
              <select
                disabled={isRecordingActive}
                value={fps}
                onChange={(e) => setFps(Number(e.target.value) === 60 ? 60 : 30)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-1 text-[11px] text-slate-900 dark:text-slate-100 disabled:opacity-60"
              >
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </label>

            <label className="flex flex-col gap-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
              Format
              <select
                disabled={isRecordingActive}
                value={formatPref}
                onChange={(e) => setFormatPref(e.target.value as RecordingFormatPref)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-1 text-[11px] text-slate-900 dark:text-slate-100 disabled:opacity-60"
              >
                <option value="auto">Auto</option>
                <option value="mp4">MP4</option>
                <option value="webm">WebM</option>
              </select>
            </label>
          </div>

          {/* Primary Action */}
          <div className="space-y-1.5 pt-1">
            {!isRecordingActive ? (
              <button
                type="button"
                onClick={() => void startRecording()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-red-700 transition-colors shadow-sm"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-white" />
                Start Recording {sourceMode === 'screen' ? 'Screen' : '1080p Whiteboard'}
              </button>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        status === 'recording' ? 'bg-red-600 animate-pulse' : 'bg-amber-500'
                      }`}
                    />
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatRecordingDuration(elapsedSec)}
                    </span>
                  </div>
                  {micEnabled && (
                    <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        style={{ width: `${Math.round(micLevel * 100)}%` }}
                        className={`h-full transition-all duration-75 ${
                          micLevel > 0.78 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                      />
                    </div>
                  )}
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={pauseOrResumeRecording}
                    className="flex items-center justify-center gap-1 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {status === 'recording' ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        Resume
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 px-3 py-2 text-xs font-semibold text-white dark:text-slate-900"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop &amp; Preview
                  </button>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-2.5 py-1.5 text-[11px] text-red-700 dark:text-red-300">
              {errorMsg}
            </p>
          )}

          {warningMsg && (
            <p className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
              {warningMsg}
            </p>
          )}

          {/* Recorded Video Preview, Post-Enhancement Toggle & Download */}
          {recordedVideo && !isRecordingActive && (() => {
            const activeIsEnhanced = Boolean(enhancedVideo && previewVersion === 'enhanced');
            const activeUrl = activeIsEnhanced ? enhancedVideo!.url : recordedVideo.url;
            const activeBlob = activeIsEnhanced ? enhancedVideo!.blob : recordedVideo.blob;
            const activeSize = activeIsEnhanced ? enhancedVideo!.sizeBytes : recordedVideo.sizeBytes;
            return (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Recorded Preview
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {recordedVideo.width}&times;{recordedVideo.height} &middot;{' '}
                    {formatFileSize(activeSize)}
                  </span>
                </div>

                {postEnhancing && (
                  <div className="flex items-center gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Enhancing audio &amp; centering L+R stereo…</span>
                  </div>
                )}

                {enhancedVideo && (
                  <div className="flex gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setPreviewVersion('enhanced')}
                      className={`flex-1 rounded-md py-1 transition-colors ${
                        previewVersion === 'enhanced'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Enhanced ({enhancedVideo.preset})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewVersion('original')}
                      className={`flex-1 rounded-md py-1 transition-colors ${
                        previewVersion === 'original'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Original
                    </button>
                  </div>
                )}

                <video
                  key={activeUrl}
                  src={activeUrl}
                  controls
                  playsInline
                  className="w-full aspect-video rounded-xl bg-slate-900 border border-slate-200 dark:border-slate-700 object-contain"
                />

                {postEnhanceError && (
                  <p className="text-[10px] text-amber-700 dark:text-amber-300">
                    {postEnhanceError}
                  </p>
                )}

                {postEnhanceAvailable && !postEnhancing && (
                  <button
                    type="button"
                    onClick={() => void enhanceRecordedVideo(recordedVideo, postEnhancePreset)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    {enhancedVideo
                      ? `Re-Enhance Audio (${postEnhancePreset})`
                      : `Enhance Video Audio (${postEnhancePreset})`}
                  </button>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        activeBlob,
                        buildRecordingFilename(
                          activeIsEnhanced ? `${docTitle || 'lesson'}-enhanced` : docTitle,
                          recordedVideo.extension
                        )
                      )
                    }
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download {activeIsEnhanced ? 'Enhanced ' : ''}
                    {recordedVideo.extension.toUpperCase()}
                  </button>
                  <button
                    type="button"
                    onClick={discardRecording}
                    aria-label="Discard recording"
                    className="rounded-xl border border-slate-300 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      ) : (
        /* Interactive Stroke-by-Stroke Replay Tab */
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span className="font-medium">Stroke-by-Stroke Replay</span>
            <span className="font-mono tabular-nums">
              {replayLimit === null ? totalObjects : replayLimit} / {totalObjects}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={replayPlaying ? 'Pause replay' : 'Play stroke replay'}
              onClick={() => {
                if (replayPlaying) {
                  setReplayPlaying(false);
                } else {
                  if (replayLimit === null || replayLimit >= totalObjects) {
                    onSetReplayLimit(0);
                  }
                  setReplayPlaying(true);
                }
              }}
              className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              {replayPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {replayPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              aria-label="Reset replay"
              onClick={() => {
                setReplayPlaying(false);
                onSetReplayLimit(null);
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              aria-label="Replay step scrubber"
              min={0}
              max={Math.max(0, totalObjects)}
              value={replayLimit === null ? totalObjects : replayLimit}
              onChange={(e) => {
                setReplayPlaying(false);
                const val = Number(e.target.value);
                onSetReplayLimit(val >= totalObjects ? null : val);
              }}
              className="flex-1 accent-blue-600"
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Combine Stroke Replay with <strong>Start Recording 1080p Whiteboard</strong> to turn notes into a smooth step-by-step video.
          </p>
        </div>
      )}

      {/* Quick hint */}
      <div className="mt-auto pt-2 text-[10px] text-slate-400 dark:text-slate-500 flex items-center gap-1">
        <Maximize2 className="w-3 h-3 shrink-0" />
        <span>Docked panel keeps all drawing &amp; zoom tools uncovered.</span>
      </div>
    </div>
  );
};
