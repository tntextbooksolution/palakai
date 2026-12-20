import { useCallback, useEffect, useRef, useState } from 'react';
import { BoardPage, LiveCursorState, ThemeMode, ViewMode, ViewportState } from '../types/whiteboard';
import {
  drawBoardObject,
  drawPageBackground,
  getCachedImage,
  getSvgDataUrl,
} from '../utils/canvasRenderer';
import {
  computeActiveCanvasCropRect,
  computeAnimatedCameraDestRect,
  computePageFitRect,
  computeRecordingCameraTarget,
  getTargetVideoDimensions,
  getVideoBitrate,
  PageFitRect,
  pickBestRecorderFormat,
  RecordingCameraState,
  RecordingFormatPref,
  RecordingQuality,
  RecordingSourceMode,
  RecordingStatus,
} from '../utils/videoRecorder';
import {
  clampGateThresholdDb,
  computeAutoGateThresholdDb,
  createVoiceEnhancerChain,
  getVoiceEnhancerPresetConfig,
  linearRmsToDb,
  VoiceEnhanceMode,
  VoiceEnhancerChain,
} from '../utils/voiceEnhancer';
import { PostEnhancePreset } from '../utils/postAudioEnhancer';

export const VOICE_TEST_DURATION_SEC = 10;

function createAudioContext48k(): AudioContext {
  // latencyHint: 'playback' gives a generous audio buffer so 1080p Canvas encoding never causes stutter
  try {
    return new AudioContext({ sampleRate: 48000, latencyHint: 'playback' });
  } catch {
    try {
      return new AudioContext({ sampleRate: 48000 });
    } catch {
      return new AudioContext();
    }
  }
}

function measureAnalyserRmsDb(analyser: AnalyserNode, buffer: Float32Array<ArrayBuffer>): number {
  analyser.getFloatTimeDomainData(buffer);
  let sq = 0;
  for (let i = 0; i < buffer.length; i++) {
    sq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sq / buffer.length);
  return linearRmsToDb(rms);
}

export type WebcamCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export interface EnhancedVideoState {
  url: string;
  blob: Blob;
  preset: PostEnhancePreset;
  sizeBytes: number;
}

export interface RecordedVideoState {
  url: string;
  blob: Blob;
  extension: 'mp4' | 'webm';
  label: string;
  durationSec: number;
  sizeBytes: number;
  width: number;
  height: number;
}

export interface VoiceCheckState {
  status: 'idle' | 'recording' | 'ready';
  remainingSec: number;
  rawUrl: string | null;
  enhancedUrl: string | null;
  error: string | null;
  mode: VoiceEnhanceMode;
}

export const WEBCAM_BUBBLE_SIZE = 136;

interface UseVideoRecorderOptions {
  pages: BoardPage[];
  activePage: BoardPage;
  viewMode: ViewMode;
  themeMode: ThemeMode;
  viewport: ViewportState;
  replayLimit: number | null;
  getCanvasElement: () => HTMLCanvasElement | null;
  getActiveCanvasElement: () => HTMLCanvasElement | null;
  liveCursorRef?: React.MutableRefObject<LiveCursorState | null>;
  onRecordingStarted?: () => void;
  onRecordingStopped?: () => void;
}

function getDefaultCornerPos(corner: WebcamCorner): { x: number; y: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const padX = 24;
  const padTop = 104;
  const padBottom = 24;
  switch (corner) {
    case 'top-left':
      return { x: 72, y: padTop };
    case 'top-right':
      return { x: Math.max(80, vw - WEBCAM_BUBBLE_SIZE - padX), y: padTop };
    case 'bottom-left':
      return { x: 72, y: Math.max(padTop, vh - WEBCAM_BUBBLE_SIZE - 64) };
    case 'bottom-right':
    default:
      return {
        x: Math.max(80, vw - WEBCAM_BUBBLE_SIZE - padX),
        y: Math.max(padTop, vh - WEBCAM_BUBBLE_SIZE - padBottom),
      };
  }
}

export function useVideoRecorder({
  pages,
  activePage,
  viewMode,
  themeMode,
  viewport,
  replayLimit,
  getCanvasElement,
  getActiveCanvasElement,
  liveCursorRef,
  onRecordingStarted,
  onRecordingStopped,
}: UseVideoRecorderOptions) {
  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [countdownVal, setCountdownVal] = useState(3);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Settings
  const [sourceMode, setSourceMode] = useState<RecordingSourceMode>('board');
  const [quality, setQuality] = useState<RecordingQuality>('1080p');
  const [fps, setFps] = useState<30 | 60>(30);
  const [formatPref, setFormatPref] = useState<RecordingFormatPref>('auto');
  const [countdownEnabled, setCountdownEnabled] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [systemAudioEnabled, setSystemAudioEnabled] = useState(true);
  const [voiceEnhance, setVoiceEnhance] = useState<VoiceEnhanceMode>('off');
  const [gateThresholdDb, setGateThresholdDb] = useState<number>(
    () => getVoiceEnhancerPresetConfig('studio').gateThresholdDb
  );
  const [usingAiDenoiser, setUsingAiDenoiser] = useState(false);
  const [usingWorkletGate, setUsingWorkletGate] = useState(false);
  const [aiFallbackReason, setAiFallbackReason] = useState<string | null>(null);
  const [micInputDb, setMicInputDb] = useState(-60);
  const [calibratingRoom, setCalibratingRoom] = useState(false);
  const [calibrationMsg, setCalibrationMsg] = useState<string | null>(null);

  // Offline FFmpeg Studio Post-Enhancement (zero live stutter, centered L+R stereo, EBU R128 loudnorm)
  const [postEnhanceEnabled, setPostEnhanceEnabled] = useState(true);
  const [postEnhancePreset, setPostEnhancePreset] = useState<PostEnhancePreset>('studio');
  const [postEnhanceAvailable, setPostEnhanceAvailable] = useState(false);
  const [postEnhancing, setPostEnhancing] = useState(false);
  const [postEnhanceError, setPostEnhanceError] = useState<string | null>(null);
  const [enhancedVideo, setEnhancedVideo] = useState<EnhancedVideoState | null>(null);
  const [previewVersion, setPreviewVersion] = useState<'enhanced' | 'original'>('enhanced');

  const [webcamEnabled, setWebcamEnabled] = useState(false);
  const [showCursorInRecording, setShowCursorInRecording] = useState(true);
  const [followZoomInRecording, setFollowZoomInRecording] = useState(true);
  const [webcamCorner, setWebcamCorner] = useState<WebcamCorner>('bottom-right');
  const [bubblePos, setBubblePos] = useState<{ x: number; y: number }>(() =>
    getDefaultCornerPos('bottom-right')
  );

  const [micLevel, setMicLevel] = useState(0);
  const [recordedVideo, setRecordedVideo] = useState<RecordedVideoState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);

  // 10-second Voice Check (Original vs Enhanced A/B comparison)
  const [voiceCheck, setVoiceCheck] = useState<VoiceCheckState>({
    status: 'idle',
    remainingSec: VOICE_TEST_DURATION_SEC,
    rawUrl: null,
    enhancedUrl: null,
    error: null,
    mode: 'studio',
  });

  // Live refs for zero-lag RAF loop & stable callbacks
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const activePageRef = useRef(activePage);
  activePageRef.current = activePage;
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const themeModeRef = useRef(themeMode);
  themeModeRef.current = themeMode;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const replayLimitRef = useRef(replayLimit);
  replayLimitRef.current = replayLimit;

  const statusRef = useRef<RecordingStatus>(status);
  statusRef.current = status;
  const elapsedRef = useRef(elapsedSec);
  elapsedRef.current = elapsedSec;
  const webcamEnabledRef = useRef(webcamEnabled);
  webcamEnabledRef.current = webcamEnabled;
  const showCursorRef = useRef(showCursorInRecording);
  showCursorRef.current = showCursorInRecording;
  const followZoomRef = useRef(followZoomInRecording);
  followZoomRef.current = followZoomInRecording;
  const bubblePosRef = useRef(bubblePos);
  bubblePosRef.current = bubblePos;
  const voiceEnhanceRef = useRef<VoiceEnhanceMode>(voiceEnhance);
  voiceEnhanceRef.current = voiceEnhance;
  const gateThresholdDbRef = useRef<number>(gateThresholdDb);
  gateThresholdDbRef.current = gateThresholdDb;
  const postEnhanceEnabledRef = useRef(postEnhanceEnabled);
  postEnhanceEnabledRef.current = postEnhanceEnabled;
  const postEnhancePresetRef = useRef<PostEnhancePreset>(postEnhancePreset);
  postEnhancePresetRef.current = postEnhancePreset;
  const postEnhanceAvailableRef = useRef(postEnhanceAvailable);
  postEnhanceAvailableRef.current = postEnhanceAvailable;
  const enhancedUrlRef = useRef<string | null>(null);

  const onRecordingStartedRef = useRef(onRecordingStarted);
  onRecordingStartedRef.current = onRecordingStarted;
  const onRecordingStoppedRef = useRef(onRecordingStopped);
  onRecordingStoppedRef.current = onRecordingStopped;

  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Active pipeline resources for deterministic cleanup
  const rafRef = useRef<number | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const voiceChainRef = useRef<VoiceEnhancerChain | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const compositeStreamRef = useRef<MediaStream | null>(null);
  const recordedUrlRef = useRef<string | null>(null);

  // Offscreen page buffer + SVG math cache
  const pageBufferRef = useRef<HTMLCanvasElement | null>(null);
  const pageBufferDirtyRef = useRef<boolean>(true);
  const mathSvgCacheRef = useRef<Map<string, string>>(new Map());
  const mathModuleRef = useRef<typeof import('../utils/latexToSvg') | null>(null);

  // Voice check refs
  const vcTimerRef = useRef<number | null>(null);
  const vcMeterRafRef = useRef<number | null>(null);
  const vcRawRecRef = useRef<MediaRecorder | null>(null);
  const vcEnhRecRef = useRef<MediaRecorder | null>(null);
  const vcStreamRef = useRef<MediaStream | null>(null);
  const vcAudioCtxRef = useRef<AudioContext | null>(null);
  const vcChainRef = useRef<VoiceEnhancerChain | null>(null);
  const vcRawUrlRef = useRef<string | null>(null);
  const vcEnhUrlRef = useRef<string | null>(null);

  // Room calibration refs
  const calTimerRef = useRef<number | null>(null);
  const calRafRef = useRef<number | null>(null);
  const calStreamRef = useRef<MediaStream | null>(null);
  const calAudioCtxRef = useRef<AudioContext | null>(null);

  // Smooth animated recording camera refs (for cinematic zoom-in / zoom-out)
  const animCamRef = useRef<RecordingCameraState & { initialized: boolean; lastTime: number; pageId: string }>({
    zoom: 1,
    focusX: 640,
    focusY: 360,
    initialized: false,
    lastTime: 0,
    pageId: '',
  });
  const lastCamKeyRef = useRef('');

  // Check local server FFmpeg availability for studio post-processing
  useEffect(() => {
    let active = true;
    fetch('/api/audio/status')
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) {
          return { available: false };
        }
        return res.json();
      })
      .then((data: { available?: boolean }) => {
        if (active) setPostEnhanceAvailable(Boolean(data.available));
      })
      .catch(() => {
        if (active) setPostEnhanceAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Mark cached 16:9 page buffer dirty when slide contents/theme/replay change
  useEffect(() => {
    pageBufferDirtyRef.current = true;
  }, [activePage, themeMode, replayLimit, quality]);

  // Apply voice enhance preset changes live if a chain is currently active
  const selectVoiceEnhance = useCallback((mode: VoiceEnhanceMode) => {
    voiceEnhanceRef.current = mode;
    setVoiceEnhance(mode);
    setAiFallbackReason(null);
    const presetDb = getVoiceEnhancerPresetConfig(mode).gateThresholdDb;
    if (mode !== 'off') {
      const clamped = clampGateThresholdDb(presetDb);
      setGateThresholdDb(clamped);
      gateThresholdDbRef.current = clamped;
      voiceChainRef.current?.setMode(mode);
      voiceChainRef.current?.setGateThresholdDb(clamped);
      vcChainRef.current?.setMode(mode);
      vcChainRef.current?.setGateThresholdDb(clamped);
    } else {
      voiceChainRef.current?.setMode(mode);
      vcChainRef.current?.setMode(mode);
    }
  }, []);

  const updateGateThresholdDb = useCallback((db: number) => {
    const clamped = clampGateThresholdDb(db);
    setGateThresholdDb(clamped);
    gateThresholdDbRef.current = clamped;
    voiceChainRef.current?.setGateThresholdDb(clamped);
    vcChainRef.current?.setGateThresholdDb(clamped);
  }, []);

  // Elapsed recording timer
  useEffect(() => {
    if (status !== 'recording') return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [status]);

  // Move webcam bubble when corner preset changes
  const selectWebcamCorner = useCallback((corner: WebcamCorner) => {
    setWebcamCorner(corner);
    setBubblePos(getDefaultCornerPos(corner));
  }, []);

  // Manage webcam bubble stream
  useEffect(() => {
    if (!webcamEnabled) {
      webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
      webcamStreamRef.current = null;
      return;
    }
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { width: 320, height: 320 }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        webcamStreamRef.current = stream;
        if (webcamVideoRef.current) {
          webcamVideoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        setErrorMsg('Webcam unavailable or permission denied.');
        setWebcamEnabled(false);
      });
    return () => {
      cancelled = true;
    };
  }, [webcamEnabled]);

  // Preload MathJax vector SVG converter lazily when a board has math objects
  useEffect(() => {
    const hasMath = activePage.objects.some((o) => o.type === 'math' && o.latex);
    if (!hasMath || mathModuleRef.current) return;
    let active = true;
    import('../utils/latexToSvg')
      .then((mod) => {
        if (!active) return;
        mathModuleRef.current = mod;
        pageBufferDirtyRef.current = true;
      })
      .catch(() => {
        // Fallback text rendering will still work if lazy load fails
      });
    return () => {
      active = false;
    };
  }, [activePage.objects]);

  const cleanupPipeline = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    voiceChainRef.current?.dispose();
    voiceChainRef.current = null;
    compositeStreamRef.current?.getTracks().forEach((t) => t.stop());
    compositeStreamRef.current = null;
    displayStreamRef.current?.getTracks().forEach((t) => t.stop());
    displayStreamRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(0);
    setMicInputDb(-60);
    setUsingAiDenoiser(false);
    setUsingWorkletGate(false);
  }, []);

  const cleanupCalibration = useCallback(() => {
    if (calTimerRef.current !== null) {
      window.clearTimeout(calTimerRef.current);
      calTimerRef.current = null;
    }
    if (calRafRef.current !== null) {
      cancelAnimationFrame(calRafRef.current);
      calRafRef.current = null;
    }
    calStreamRef.current?.getTracks().forEach((t) => t.stop());
    calStreamRef.current = null;
    if (calAudioCtxRef.current) {
      calAudioCtxRef.current.close().catch(() => {});
      calAudioCtxRef.current = null;
    }
    setCalibratingRoom(false);
  }, []);

  const calibrateRoomNoise = useCallback(async () => {
    if (calibratingRoom) return;
    cleanupCalibration();
    setCalibrationMsg(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
      setCalibrationMsg('Microphone unavailable for calibration.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      calStreamRef.current = stream;

      const audioCtx = createAudioContext48k();
      calAudioCtxRef.current = audioCtx;
      await audioCtx.resume().catch(() => {});

      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);

      const pcm = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      let peakDb = -60;
      let lastUi = 0;

      setCalibratingRoom(true);
      setCalibrationMsg('Listening to room noise for 2s… stay silent.');

      const sample = (ts: number) => {
        const db = measureAnalyserRmsDb(analyser, pcm);
        if (db > peakDb) peakDb = db;
        if (ts - lastUi >= 65) {
          lastUi = ts;
          setMicInputDb(db);
        }
        calRafRef.current = requestAnimationFrame(sample);
      };
      calRafRef.current = requestAnimationFrame(sample);

      calTimerRef.current = window.setTimeout(() => {
        const nextDb = computeAutoGateThresholdDb(peakDb, 5);
        cleanupCalibration();
        setMicInputDb(-60);
        setGateThresholdDb(nextDb);
        gateThresholdDbRef.current = nextDb;
        voiceChainRef.current?.setGateThresholdDb(nextDb);
        setCalibrationMsg(
          `Room peak ${Math.round(peakDb)} dB → Voice Cutoff set to ${nextDb} dB`
        );
      }, 2000);
    } catch {
      cleanupCalibration();
      setCalibrationMsg('Mic permission denied or unavailable.');
    }
  }, [calibratingRoom, cleanupCalibration]);

  const cleanupVoiceCheck = useCallback(() => {
    if (vcTimerRef.current !== null) {
      window.clearInterval(vcTimerRef.current);
      vcTimerRef.current = null;
    }
    if (vcMeterRafRef.current !== null) {
      cancelAnimationFrame(vcMeterRafRef.current);
      vcMeterRafRef.current = null;
    }
    vcChainRef.current?.dispose();
    vcChainRef.current = null;
    vcStreamRef.current?.getTracks().forEach((t) => t.stop());
    vcStreamRef.current = null;
    if (vcAudioCtxRef.current) {
      vcAudioCtxRef.current.close().catch(() => {});
      vcAudioCtxRef.current = null;
    }
    setMicInputDb(-60);
  }, []);

  const clearVoiceCheck = useCallback(() => {
    cleanupVoiceCheck();
    if (vcRawUrlRef.current) {
      URL.revokeObjectURL(vcRawUrlRef.current);
      vcRawUrlRef.current = null;
    }
    if (vcEnhUrlRef.current) {
      URL.revokeObjectURL(vcEnhUrlRef.current);
      vcEnhUrlRef.current = null;
    }
    setVoiceCheck((prev) => ({
      status: 'idle',
      remainingSec: VOICE_TEST_DURATION_SEC,
      rawUrl: null,
      enhancedUrl: null,
      error: null,
      mode: prev.mode,
    }));
  }, [cleanupVoiceCheck]);

  const stopVoiceCheck = useCallback(() => {
    if (vcTimerRef.current !== null) {
      window.clearInterval(vcTimerRef.current);
      vcTimerRef.current = null;
    }
    try {
      if (vcRawRecRef.current && vcRawRecRef.current.state !== 'inactive') {
        vcRawRecRef.current.stop();
      }
      if (vcEnhRecRef.current && vcEnhRecRef.current.state !== 'inactive') {
        vcEnhRecRef.current.stop();
      }
    } catch {
      cleanupVoiceCheck();
      setVoiceCheck((prev) => ({
        ...prev,
        status: 'idle',
        remainingSec: VOICE_TEST_DURATION_SEC,
      }));
    }
  }, [cleanupVoiceCheck]);

  const startVoiceCheck = useCallback(async () => {
    clearVoiceCheck();
    const targetMode: VoiceEnhanceMode =
      voiceEnhanceRef.current === 'off' ? 'studio' : voiceEnhanceRef.current;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceCheck({
        status: 'idle',
        remainingSec: VOICE_TEST_DURATION_SEC,
        rawUrl: null,
        enhancedUrl: null,
        error: 'Microphone recording is unavailable in this browser.',
        mode: targetMode,
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      vcStreamRef.current = stream;

      const audioCtx = createAudioContext48k();
      vcAudioCtxRef.current = audioCtx;
      await audioCtx.resume().catch(() => {});

      const sourceNode = audioCtx.createMediaStreamSource(stream);
      const chain = await createVoiceEnhancerChain(
        audioCtx,
        sourceNode,
        targetMode,
        gateThresholdDbRef.current,
        (active, err) => {
          setUsingAiDenoiser(active);
          setAiFallbackReason(err);
        }
      );
      vcChainRef.current = chain;
      setUsingAiDenoiser(chain.usingAiDenoiser);
      setUsingWorkletGate(chain.usingWorkletGate);
      setAiFallbackReason(chain.aiError);
      // If RNNoise couldn't initialize on this browser/tablet, enable native mic noise suppression fallback
      if (!chain.usingAiDenoiser) {
        const micTrack = stream.getAudioTracks()[0];
        void micTrack?.applyConstraints?.({ noiseSuppression: true, autoGainControl: true }).catch(() => {});
      }

      const vcPcm = new Float32Array(new ArrayBuffer(chain.preGateAnalyser.fftSize * 4));
      let lastVcUi = 0;
      const updateVcMeter = (ts: number) => {
        if (ts - lastVcUi >= 65) {
          lastVcUi = ts;
          setMicInputDb(measureAnalyserRmsDb(chain.preGateAnalyser, vcPcm));
        }
        vcMeterRafRef.current = requestAnimationFrame(updateVcMeter);
      };
      vcMeterRafRef.current = requestAnimationFrame(updateVcMeter);

      const enhDest = audioCtx.createMediaStreamDestination();
      chain.outputNode.connect(enhDest);

      const audioMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const rawRec = new MediaRecorder(stream, audioMime ? { mimeType: audioMime } : undefined);
      const enhRec = new MediaRecorder(
        enhDest.stream,
        audioMime ? { mimeType: audioMime } : undefined
      );
      vcRawRecRef.current = rawRec;
      vcEnhRecRef.current = enhRec;

      const rawChunks: Blob[] = [];
      const enhChunks: Blob[] = [];
      let doneCount = 0;

      const finishIfBothDone = () => {
        doneCount += 1;
        if (doneCount < 2) return;
        const mimeType = audioMime || rawRec.mimeType || 'audio/webm';
        const rawUrl = URL.createObjectURL(new Blob(rawChunks, { type: mimeType }));
        const enhUrl = URL.createObjectURL(new Blob(enhChunks, { type: mimeType }));
        vcRawUrlRef.current = rawUrl;
        vcEnhUrlRef.current = enhUrl;
        cleanupVoiceCheck();
        setVoiceCheck({
          status: 'ready',
          remainingSec: 0,
          rawUrl,
          enhancedUrl: enhUrl,
          error: null,
          mode: targetMode,
        });
      };

      rawRec.ondataavailable = (ev) => {
        if (ev.data.size > 0) rawChunks.push(ev.data);
      };
      enhRec.ondataavailable = (ev) => {
        if (ev.data.size > 0) enhChunks.push(ev.data);
      };
      rawRec.onstop = finishIfBothDone;
      enhRec.onstop = finishIfBothDone;

      rawRec.start(200);
      enhRec.start(200);

      let remaining = VOICE_TEST_DURATION_SEC;
      setVoiceCheck({
        status: 'recording',
        remainingSec: remaining,
        rawUrl: null,
        enhancedUrl: null,
        error: null,
        mode: targetMode,
      });

      vcTimerRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          stopVoiceCheck();
        } else {
          setVoiceCheck((prev) => ({ ...prev, remainingSec: remaining }));
        }
      }, 1000);
    } catch {
      cleanupVoiceCheck();
      setVoiceCheck({
        status: 'idle',
        remainingSec: VOICE_TEST_DURATION_SEC,
        rawUrl: null,
        enhancedUrl: null,
        error: 'Microphone permission denied or unavailable.',
        mode: targetMode,
      });
    }
  }, [clearVoiceCheck, cleanupVoiceCheck, stopVoiceCheck]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupPipeline();
      cleanupCalibration();
      cleanupVoiceCheck();
      webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
      webcamStreamRef.current = null;
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
        recordedUrlRef.current = null;
      }
      if (enhancedUrlRef.current) {
        URL.revokeObjectURL(enhancedUrlRef.current);
        enhancedUrlRef.current = null;
      }
      if (vcRawUrlRef.current) {
        URL.revokeObjectURL(vcRawUrlRef.current);
        vcRawUrlRef.current = null;
      }
      if (vcEnhUrlRef.current) {
        URL.revokeObjectURL(vcEnhUrlRef.current);
        vcEnhUrlRef.current = null;
      }
    };
  }, [cleanupPipeline, cleanupCalibration, cleanupVoiceCheck]);

  // Renders the clean full-bleed 16:9 page frame (ZERO black bars, crisp vector LaTeX, animated zoom camera)
  const renderPageBuffer = useCallback(
    (targetWidth: number, targetHeight: number, destFitOverride?: PageFitRect) => {
      let buf = pageBufferRef.current;
      if (!buf) {
        buf = document.createElement('canvas');
        pageBufferRef.current = buf;
      }
      if (buf.width !== targetWidth || buf.height !== targetHeight) {
        buf.width = targetWidth;
        buf.height = targetHeight;
      }
      const ctx = buf.getContext('2d');
      if (!ctx) return null;

      const page = activePageRef.current;
      const tMode = themeModeRef.current;
      const rLimit = replayLimitRef.current;
      const isChalk = page.background === 'chalkboard';
      const isDarkSurface = isChalk || tMode === 'dark';

      const onAssetLoad = () => {
        pageBufferDirtyRef.current = true;
      };

      // Always fill entire 16:9 frame with the page's own background color — never black bars!
      ctx.fillStyle = isChalk ? '#162722' : tMode === 'dark' ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, 0, targetWidth, targetHeight);

      const fit =
        destFitOverride ?? computePageFitRect(page.width, page.height, targetWidth, targetHeight);

      ctx.save();
      ctx.translate(fit.drawX, fit.drawY);
      ctx.scale(fit.scale, fit.scale);

      if (page.rotation) {
        ctx.translate(page.width / 2, page.height / 2);
        ctx.rotate((page.rotation * Math.PI) / 180);
        ctx.translate(-page.width / 2, -page.height / 2);
      }

      drawPageBackground(ctx, page, tMode, onAssetLoad);

      const visibleObjects = rLimit !== null ? page.objects.slice(0, rLimit) : page.objects;
      const behindHighlights = visibleObjects
        .filter((o) => o.type === 'highlighter' && o.style.behindText !== false)
        .sort((a, b) => a.layer - b.layer);

      for (const obj of behindHighlights) {
        drawBoardObject(ctx, obj, {
          themeMode: tMode,
          isChalkboard: isChalk,
          onAssetLoad,
        });
      }

      const regularObjects = visibleObjects
        .filter((o) => !(o.type === 'highlighter' && o.style.behindText !== false))
        .sort((a, b) => a.layer - b.layer);

      for (const obj of regularObjects) {
        if (obj.type === 'math' && obj.latex) {
          // Draw math card backdrop first
          drawBoardObject(ctx, obj, {
            themeMode: tMode,
            isChalkboard: isChalk,
            onAssetLoad,
            renderMathFallback: false,
          });
          const color = isDarkSurface ? '#f1f5f9' : '#0f172a';
          const fontSize = obj.style.fontSize || 20;
          const cacheKey = `${obj.latex}|${fontSize}|${color}`;
          let svgDataUrl = mathSvgCacheRef.current.get(cacheKey);
          if (!svgDataUrl && mathModuleRef.current) {
            try {
              const rendered = mathModuleRef.current.latexToVectorSvg(obj.latex, {
                fontSize,
                color,
                display: true,
              });
              svgDataUrl = getSvgDataUrl(rendered.svg);
              mathSvgCacheRef.current.set(cacheKey, svgDataUrl);
            } catch {
              svgDataUrl = undefined;
            }
          }
          if (svgDataUrl) {
            const img = getCachedImage(svgDataUrl, onAssetLoad);
            if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
              const padX = 14;
              const padY = 10;
              const availW = Math.max(20, obj.width - padX * 2);
              const availH = Math.max(16, obj.height - padY * 2);
              const s = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
              const dw = img.naturalWidth * s;
              const dh = img.naturalHeight * s;
              ctx.drawImage(img, obj.x + (obj.width - dw) / 2, obj.y + (obj.height - dh) / 2, dw, dh);
            }
          } else {
            // Fallback text while MathJax vector SVG module loads
            ctx.fillStyle = color;
            ctx.font = '500 16px "IBM Plex Mono", monospace';
            ctx.fillText(obj.latex, obj.x + 14, obj.y + obj.height / 2 + 5, obj.width - 28);
          }
        } else {
          drawBoardObject(ctx, obj, {
            themeMode: tMode,
            isChalkboard: isChalk,
            onAssetLoad,
            renderMathFallback: true,
          });
        }
      }

      ctx.restore();
      pageBufferDirtyRef.current = false;
      return { buf, fit };
    },
    []
  );

  const startCompositorLoop = useCallback(
    (compositeCanvas: HTMLCanvasElement, targetWidth: number, targetHeight: number) => {
      const ctx = compositeCanvas.getContext('2d');
      if (!ctx) return;

      // Reset animated camera cleanly at start of each recording
      animCamRef.current = {
        zoom: 1,
        focusX: activePageRef.current.width / 2,
        focusY: activePageRef.current.height / 2,
        initialized: false,
        lastTime: performance.now(),
        pageId: activePageRef.current.id,
      };
      lastCamKeyRef.current = '';

      const drawFrame = () => {
        if (statusRef.current === 'paused') {
          animCamRef.current.lastTime = performance.now();
          rafRef.current = requestAnimationFrame(drawFrame);
          return;
        }

        const nowMs = performance.now();
        const dt = Math.min(0.1, Math.max(0.001, (nowMs - animCamRef.current.lastTime) / 1000));
        animCamRef.current.lastTime = nowMs;

        const page = activePageRef.current;
        const activeCanvas = getActiveCanvasElement();
        const staticCanvas = getCanvasElement();
        const refEl = activeCanvas || staticCanvas;
        const rect = refEl ? refEl.getBoundingClientRect() : null;
        const viewCssW = rect?.width || window.innerWidth;
        const viewCssH = rect?.height || window.innerHeight;

        let pageOffsetY = 0;
        if (viewModeRef.current === 'scroll') {
          for (const p of pagesRef.current) {
            if (p.id === page.id) break;
            pageOffsetY += p.height + 48;
          }
        }

        // Compute target camera and smoothly ease zoom-in / zoom-out & pan
        const targetCam = computeRecordingCameraTarget({
          viewport: viewportRef.current,
          viewCssW,
          viewCssH,
          pageWidth: page.width,
          pageHeight: page.height,
          pageOffsetY,
          followZoom: followZoomRef.current,
        });

        const cam = animCamRef.current;
        if (!cam.initialized || cam.pageId !== page.id) {
          cam.zoom = targetCam.zoom;
          cam.focusX = targetCam.focusX;
          cam.focusY = targetCam.focusY;
          cam.pageId = page.id;
          cam.initialized = true;
          pageBufferDirtyRef.current = true;
        } else {
          // Smooth cinematic exponential damping (~8.5 feels snappy yet silky)
          const alpha = 1 - Math.exp(-dt * 8.5);
          cam.zoom += (targetCam.zoom - cam.zoom) * alpha;
          cam.focusX += (targetCam.focusX - cam.focusX) * alpha;
          cam.focusY += (targetCam.focusY - cam.focusY) * alpha;
          if (Math.abs(targetCam.zoom - cam.zoom) < 0.002) cam.zoom = targetCam.zoom;
          if (Math.abs(targetCam.focusX - cam.focusX) < 0.4) cam.focusX = targetCam.focusX;
          if (Math.abs(targetCam.focusY - cam.focusY) < 0.4) cam.focusY = targetCam.focusY;
        }

        const fit = computeAnimatedCameraDestRect(page.width, page.height, targetWidth, targetHeight, cam);
        const camKey = `${page.id}|${fit.scale.toFixed(4)}|${fit.drawX.toFixed(1)}|${fit.drawY.toFixed(1)}`;
        if (pageBufferDirtyRef.current || !pageBufferRef.current || lastCamKeyRef.current !== camKey) {
          renderPageBuffer(targetWidth, targetHeight, fit);
          lastCamKeyRef.current = camKey;
        }

        if (pageBufferRef.current) {
          ctx.drawImage(pageBufferRef.current, 0, 0, targetWidth, targetHeight);
        }

        // Composite live active ink, highlighter preview, selection & laser trail
        if (activeCanvas && activeCanvas.width > 0 && activeCanvas.height > 0 && rect) {
          const dpr = rect.width > 0 ? activeCanvas.width / rect.width : 1;

          const mapping = computeActiveCanvasCropRect({
            canvasWidth: activeCanvas.width,
            canvasHeight: activeCanvas.height,
            dpr,
            viewport: viewportRef.current,
            pageWidth: page.width,
            pageHeight: page.height,
            pageOffsetY,
            destRect: fit,
          });

          if (mapping) {
            ctx.drawImage(
              activeCanvas,
              mapping.sx,
              mapping.sy,
              mapping.sw,
              mapping.sh,
              mapping.dx,
              mapping.dy,
              mapping.dw,
              mapping.dh
            );
          }
        }

        // Draw razor-sharp 1080p live presenter cursor / pen-nib overlay locked to page coordinates
        const cursor = liveCursorRef?.current;
        if (showCursorRef.current && cursor && cursor.visible && cursor.pageId === page.id) {
          const cx = fit.drawX + cursor.x * fit.scale;
          const cy = fit.drawY + cursor.y * fit.scale;
          const uiScale = Math.max(0.75, targetHeight / 720);

          if (cx >= -40 && cx <= targetWidth + 40 && cy >= -40 && cy <= targetHeight + 40) {
            ctx.save();
            const isInkTool =
              cursor.tool === 'pen' ||
              cursor.tool === 'calligraphy' ||
              cursor.tool === 'signature' ||
              cursor.tool === 'highlighter';

            if (cursor.tool === 'eraser') {
              const r = 14 * uiScale;
              ctx.beginPath();
              ctx.arc(cx, cy, r, 0, Math.PI * 2);
              ctx.fillStyle = cursor.pressed ? 'rgba(239, 68, 68, 0.22)' : 'rgba(255, 255, 255, 0.35)';
              ctx.fill();
              ctx.lineWidth = 2.2 * uiScale;
              ctx.strokeStyle = cursor.pressed ? '#dc2626' : '#475569';
              ctx.setLineDash([4 * uiScale, 3 * uiScale]);
              ctx.stroke();
            } else if (cursor.tool === 'laser') {
              const grd = ctx.createRadialGradient(cx, cy, 1, cx, cy, 14 * uiScale);
              grd.addColorStop(0, 'rgba(255, 255, 255, 1)');
              grd.addColorStop(0.35, 'rgba(239, 68, 68, 0.95)');
              grd.addColorStop(1, 'rgba(239, 68, 68, 0)');
              ctx.fillStyle = grd;
              ctx.beginPath();
              ctx.arc(cx, cy, 14 * uiScale, 0, Math.PI * 2);
              ctx.fill();
            } else if (isInkTool) {
              const nibColor = cursor.color === '#ffffff' ? '#2563eb' : cursor.color || '#2563eb';
              // Subtle press halo
              if (cursor.pressed) {
                ctx.beginPath();
                ctx.arc(cx, cy, 13 * uiScale, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(37, 99, 235, 0.16)';
                ctx.fill();
              }
              // Crisp nib ring + center ink dot
              ctx.beginPath();
              ctx.arc(cx, cy, Math.max(4.5, Math.min(10, cursor.size * 0.9)) * uiScale, 0, Math.PI * 2);
              ctx.fillStyle = nibColor;
              ctx.fill();
              ctx.lineWidth = 2 * uiScale;
              ctx.strokeStyle = '#ffffff';
              ctx.stroke();

              // Small angled stylus pen pointer badge for clear viewer tracking
              ctx.save();
              ctx.translate(cx + 2 * uiScale, cy - 2 * uiScale);
              ctx.rotate(-Math.PI / 4);
              ctx.fillStyle = '#0f172a';
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.6 * uiScale;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(8 * uiScale, -3.5 * uiScale);
              ctx.lineTo(20 * uiScale, -3.5 * uiScale);
              ctx.lineTo(20 * uiScale, 3.5 * uiScale);
              ctx.lineTo(8 * uiScale, 3.5 * uiScale);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = nibColor;
              ctx.fillRect(14 * uiScale, -2.5 * uiScale, 3.5 * uiScale, 5 * uiScale);
              ctx.restore();
            } else {
              // Crisp presenter arrow cursor for select / shapes / text
              if (cursor.pressed) {
                ctx.beginPath();
                ctx.arc(cx, cy, 12 * uiScale, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(37, 99, 235, 0.2)';
                ctx.fill();
              }
              ctx.beginPath();
              ctx.moveTo(cx, cy);
              ctx.lineTo(cx, cy + 18 * uiScale);
              ctx.lineTo(cx + 5 * uiScale, cy + 13.5 * uiScale);
              ctx.lineTo(cx + 12 * uiScale, cy + 14.5 * uiScale);
              ctx.closePath();
              ctx.fillStyle = '#0f172a';
              ctx.fill();
              ctx.lineWidth = 1.8 * uiScale;
              ctx.strokeStyle = '#ffffff';
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // Composite optional Webcam PiP Bubble cleanly onto 16:9 frame
        const webcamVideo = webcamVideoRef.current;
        if (webcamEnabledRef.current && webcamVideo && webcamVideo.readyState >= 2) {
          const refRect = staticCanvas?.getBoundingClientRect() ?? {
            left: 0,
            top: 0,
            width: window.innerWidth,
            height: window.innerHeight,
          };
          const relX =
            refRect.width > 0 ? (bubblePosRef.current.x - refRect.left) / refRect.width : 0.85;
          const relY =
            refRect.height > 0 ? (bubblePosRef.current.y - refRect.top) / refRect.height : 0.78;
          const radius = Math.round(targetHeight * 0.088);
          const cx = Math.max(
            radius + 16,
            Math.min(targetWidth - radius - 16, relX * targetWidth + radius)
          );
          const cy = Math.max(
            radius + 16,
            Math.min(targetHeight - radius - 16, relY * targetHeight + radius)
          );

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();

          const vw = webcamVideo.videoWidth || 240;
          const vh = webcamVideo.videoHeight || 240;
          const cropSize = Math.min(vw, vh);
          const sx = (vw - cropSize) / 2;
          const sy = (vh - cropSize) / 2;
          ctx.translate(cx, cy);
          ctx.scale(-1, 1);
          ctx.drawImage(
            webcamVideo,
            sx,
            sy,
            cropSize,
            cropSize,
            -radius,
            -radius,
            radius * 2,
            radius * 2
          );
          ctx.restore();

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.lineWidth = Math.max(3, Math.round(targetHeight * 0.004));
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
          ctx.restore();
        }

        rafRef.current = requestAnimationFrame(drawFrame);
      };

      rafRef.current = requestAnimationFrame(drawFrame);
    },
    [getActiveCanvasElement, getCanvasElement, liveCursorRef, renderPageBuffer]
  );

  const enhanceRecordedVideo = useCallback(
    async (videoTarget?: RecordedVideoState, presetOverride?: PostEnhancePreset) => {
      const target = videoTarget ?? recordedVideo;
      if (!target) return;
      const preset = presetOverride ?? postEnhancePresetRef.current;

      setPostEnhancing(true);
      setPostEnhanceError(null);
      try {
        const res = await fetch(
          `/api/audio/enhance-video?preset=${encodeURIComponent(preset)}&ext=${encodeURIComponent(target.extension)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': target.extension === 'mp4' ? 'video/mp4' : 'video/webm',
            },
            body: target.blob,
          }
        );

        if (!res.ok) {
          const errPayload = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
          throw new Error(errPayload.error || `Audio enhancement failed (${res.status})`);
        }

        const outBlob = await res.blob();
        if (enhancedUrlRef.current) {
          URL.revokeObjectURL(enhancedUrlRef.current);
        }
        const outUrl = URL.createObjectURL(outBlob);
        enhancedUrlRef.current = outUrl;
        setEnhancedVideo({
          url: outUrl,
          blob: outBlob,
          preset,
          sizeBytes: outBlob.size,
        });
        setPreviewVersion('enhanced');
      } catch (err) {
        setPostEnhanceError(
          err instanceof Error ? err.message : 'Unable to post-enhance video audio.'
        );
        setPreviewVersion('original');
      } finally {
        setPostEnhancing(false);
      }
    },
    [recordedVideo]
  );

  const beginMediaRecorder = useCallback(
    async (
      videoTracks: MediaStreamTrack[],
      audioSources: { stream: MediaStream; label: 'mic' | 'system' }[],
      compositeCanvas: HTMLCanvasElement | null,
      targetWidth: number,
      targetHeight: number
    ) => {
      try {
        const finalTracks: MediaStreamTrack[] = [...videoTracks];

        if (audioSources.length > 0 && typeof AudioContext !== 'undefined') {
          const audioCtx = createAudioContext48k();
          audioCtxRef.current = audioCtx;
          await audioCtx.resume().catch(() => {});

          const destination = audioCtx.createMediaStreamDestination();
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;

          let connectedAny = false;
          let hasMic = false;
          let activePreGateAnalyser: AnalyserNode | null = null;

          for (const srcInfo of audioSources) {
            const tracks = srcInfo.stream.getAudioTracks();
            if (tracks.length === 0) continue;
            const node = audioCtx.createMediaStreamSource(new MediaStream(tracks));

            if (srcInfo.label === 'mic') {
              const chain = await createVoiceEnhancerChain(
                audioCtx,
                node,
                voiceEnhanceRef.current,
                gateThresholdDbRef.current,
                (active, err) => {
                  setUsingAiDenoiser(active);
                  setAiFallbackReason(err);
                  if (active) {
                    void tracks[0]?.applyConstraints?.({ noiseSuppression: false, autoGainControl: true }).catch(() => {});
                  } else if (voiceEnhanceRef.current !== 'off') {
                    void tracks[0]?.applyConstraints?.({ noiseSuppression: true, autoGainControl: true }).catch(() => {});
                  }
                }
              );
              voiceChainRef.current = chain;
              activePreGateAnalyser = chain.preGateAnalyser;
              setUsingAiDenoiser(chain.usingAiDenoiser);
              setUsingWorkletGate(chain.usingWorkletGate);
              setAiFallbackReason(chain.aiError);
              // Always guarantee noise suppression even if RNNoise WASM cannot run on this device
              if (voiceEnhanceRef.current !== 'off' && !chain.usingAiDenoiser) {
                void tracks[0]?.applyConstraints?.({ noiseSuppression: true, autoGainControl: true }).catch(() => {});
              }
              chain.outputNode.connect(destination);
              chain.outputNode.connect(analyser);
              hasMic = true;
            } else {
              node.connect(destination);
            }
            connectedAny = true;
          }

          if (connectedAny) {
            finalTracks.push(...destination.stream.getAudioTracks());
            if (hasMic) {
              const data = new Uint8Array(analyser.frequencyBinCount);
              const pcm = activePreGateAnalyser
                ? new Float32Array(new ArrayBuffer(activePreGateAnalyser.fftSize * 4))
                : null;
              let lastMeterAt = 0;
              const updateMeter = (ts: number) => {
                if (ts - lastMeterAt >= 65) {
                  lastMeterAt = ts;
                  if (statusRef.current === 'recording') {
                    analyser.getByteFrequencyData(data);
                    let sum = 0;
                    for (let i = 0; i < data.length; i++) sum += data[i];
                    const avg = sum / data.length / 128;
                    setMicLevel(Math.min(1, avg));
                    if (activePreGateAnalyser && pcm) {
                      setMicInputDb(measureAnalyserRmsDb(activePreGateAnalyser, pcm));
                    }
                  } else {
                    setMicLevel(0);
                    setMicInputDb(-60);
                  }
                }
                meterRafRef.current = requestAnimationFrame(updateMeter);
              };
              meterRafRef.current = requestAnimationFrame(updateMeter);
            }
          }
        } else if (audioSources.length > 0) {
          finalTracks.push(...audioSources[0].stream.getAudioTracks());
        }

        const format = pickBestRecorderFormat(formatPref);
        const combined = new MediaStream(finalTracks);
        const recorderOptions: MediaRecorderOptions = {
          videoBitsPerSecond: getVideoBitrate(quality),
        };
        if (format.mimeType) {
          recorderOptions.mimeType = format.mimeType;
        }

        const recorder = new MediaRecorder(combined, recorderOptions);
        chunksRef.current = [];

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };

        recorder.onstop = () => {
          const finalMime = format.mimeType || recorder.mimeType || 'video/webm';
          const blob = new Blob(chunksRef.current, { type: finalMime });
          const url = URL.createObjectURL(blob);
          if (recordedUrlRef.current) {
            URL.revokeObjectURL(recordedUrlRef.current);
          }
          if (enhancedUrlRef.current) {
            URL.revokeObjectURL(enhancedUrlRef.current);
            enhancedUrlRef.current = null;
          }
          recordedUrlRef.current = url;
          const nextRecorded: RecordedVideoState = {
            url,
            blob,
            extension: format.extension,
            label: format.label,
            durationSec: elapsedRef.current,
            sizeBytes: blob.size,
            width: targetWidth,
            height: targetHeight,
          };
          setRecordedVideo(nextRecorded);
          setEnhancedVideo(null);
          setPostEnhanceError(null);
          setPreviewVersion('original');
          cleanupPipeline();
          setStatus('idle');
          onRecordingStoppedRef.current?.();

          // Automatically run offline FFmpeg Studio voice enhancement when enabled & available
          const hadAudio = audioSources.length > 0;
          if (hadAudio && postEnhanceEnabledRef.current && postEnhanceAvailableRef.current) {
            void enhanceRecordedVideo(nextRecorded, postEnhancePresetRef.current);
          }
        };

        const primaryVideoTrack = videoTracks[0];
        if (primaryVideoTrack) {
          primaryVideoTrack.onended = () => {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
              mediaRecorderRef.current.stop();
            }
          };
        }

        if (compositeCanvas) {
          pageBufferDirtyRef.current = true;
          startCompositorLoop(compositeCanvas, targetWidth, targetHeight);
        }

        recorder.start(250);
        mediaRecorderRef.current = recorder;
        setElapsedSec(0);
        setStatus('recording');
        onRecordingStartedRef.current?.();
      } catch (err) {
        cleanupPipeline();
        setStatus('idle');
        setErrorMsg(err instanceof Error ? err.message : 'Unable to start video recording.');
      }
    },
    [formatPref, quality, cleanupPipeline, startCompositorLoop, enhanceRecordedVideo]
  );

  const cancelCountdown = useCallback(() => {
    cleanupPipeline();
    setStatus('idle');
    setCountdownVal(3);
  }, [cleanupPipeline]);

  const startRecording = useCallback(async () => {
    setErrorMsg(null);
    setWarningMsg(null);

    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('This browser does not support video recording (MediaRecorder API unavailable).');
      return;
    }

    const audioSources: { stream: MediaStream; label: 'mic' | 'system' }[] = [];
    let videoTracks: MediaStreamTrack[] = [];
    let compositeCanvas: HTMLCanvasElement | null = null;
    const dims = getTargetVideoDimensions(quality);
    let targetWidth = dims.width;
    let targetHeight = dims.height;

    try {
      if (sourceMode === 'screen') {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          setErrorMsg('Screen recording is not supported in this browser.');
          return;
        }
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: fps, max: fps } },
          audio: systemAudioEnabled,
        });
        displayStreamRef.current = displayStream;
        videoTracks = displayStream.getVideoTracks();
        const settings = videoTracks[0]?.getSettings();
        if (settings?.width && settings?.height) {
          targetWidth = settings.width;
          targetHeight = settings.height;
        }
        if (displayStream.getAudioTracks().length > 0) {
          audioSources.push({ stream: displayStream, label: 'system' });
        }
      } else {
        const offscreen = document.createElement('canvas');
        offscreen.width = targetWidth;
        offscreen.height = targetHeight;
        if (typeof offscreen.captureStream !== 'function') {
          setErrorMsg('Browser does not support canvas video capture.');
          return;
        }

        // Paint exact full-bleed 16:9 initial frame immediately so stream is never blank
        pageBufferDirtyRef.current = true;
        renderPageBuffer(targetWidth, targetHeight);
        const initCtx = offscreen.getContext('2d');
        if (initCtx && pageBufferRef.current) {
          initCtx.drawImage(pageBufferRef.current, 0, 0, targetWidth, targetHeight);
        }

        const canvasStream = offscreen.captureStream(fps);
        compositeStreamRef.current = canvasStream;
        compositeCanvas = offscreen;
        videoTracks = canvasStream.getVideoTracks();
      }

      if (micEnabled && navigator.mediaDevices?.getUserMedia) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: voiceEnhanceRef.current === 'off',
              autoGainControl: true,
              channelCount: 1,
            },
          });
          micStreamRef.current = micStream;
          audioSources.push({ stream: micStream, label: 'mic' });
        } catch {
          setWarningMsg('Microphone permission unavailable — recording without mic audio.');
        }
      }

      if (countdownEnabled) {
        setCountdownVal(3);
        setStatus('countdown');
        onRecordingStartedRef.current?.();
        let remaining = 3;
        countdownTimerRef.current = window.setInterval(() => {
          remaining -= 1;
          if (remaining <= 0) {
            if (countdownTimerRef.current !== null) {
              window.clearInterval(countdownTimerRef.current);
              countdownTimerRef.current = null;
            }
            void beginMediaRecorder(videoTracks, audioSources, compositeCanvas, targetWidth, targetHeight);
          } else {
            setCountdownVal(remaining);
          }
        }, 1000);
      } else {
        await beginMediaRecorder(videoTracks, audioSources, compositeCanvas, targetWidth, targetHeight);
      }
    } catch (err) {
      cleanupPipeline();
      setStatus('idle');
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setErrorMsg('Screen capture permission was cancelled.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to start recording');
      }
    }
  }, [
    quality,
    sourceMode,
    fps,
    systemAudioEnabled,
    micEnabled,
    countdownEnabled,
    renderPageBuffer,
    beginMediaRecorder,
    cleanupPipeline,
  ]);

  const pauseOrResumeRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      setStatus('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      setStatus('recording');
    }
  }, []);

  const stopRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      cleanupPipeline();
      setStatus('idle');
      onRecordingStoppedRef.current?.();
    }
  }, [cleanupPipeline]);

  const discardRecording = useCallback(() => {
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
    if (enhancedUrlRef.current) {
      URL.revokeObjectURL(enhancedUrlRef.current);
      enhancedUrlRef.current = null;
    }
    setRecordedVideo(null);
    setEnhancedVideo(null);
    setPostEnhanceError(null);
  }, []);

  return {
    status,
    countdownVal,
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
    setVoiceEnhance: selectVoiceEnhance,
    gateThresholdDb,
    setGateThresholdDb: updateGateThresholdDb,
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
    bubblePos,
    setBubblePos,
    webcamVideoRef,
    micLevel,
    recordedVideo,
    errorMsg,
    warningMsg,
    voiceCheck,
    startVoiceCheck,
    stopVoiceCheck,
    clearVoiceCheck,
    startRecording,
    cancelCountdown,
    pauseOrResumeRecording,
    stopRecording,
    discardRecording,
  };
}

export type VideoRecorderController = ReturnType<typeof useVideoRecorder>;
