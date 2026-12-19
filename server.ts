import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import os from 'os';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Type } from '@google/genai';
import {
  buildFfmpegAudioCodecArgs,
  buildFfmpegAudioFilter,
  normalizePostEnhancePreset,
  pickPostEnhanceExtension,
} from './src/utils/postAudioEnhancer';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseCliArg(name: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === name && args[i + 1]) return args[i + 1];
    if (args[i].startsWith(`${name}=`)) return args[i].slice(name.length + 1);
  }
  return undefined;
}

const PORT = Number(parseCliArg('--port') || process.env.PORT) || 3000;
const HOST = parseCliArg('--host') || process.env.HOST || '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets to use AI Teaching Assistants.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// --- Real-Time Classroom WebSocket Room State ---
interface RoomParticipant {
  id: string;
  name: string;
  role: 'teacher' | 'student';
  color: string;
  canEdit: boolean;
  cursor?: { x: number; y: number; pageId: string };
}

interface RoomPoll {
  id: string;
  question: string;
  options: { id: string; text: string; votes: number }[];
  active: boolean;
  votedBy: string[];
}

interface RoomTimer {
  durationSec: number;
  remainingSec: number;
  running: boolean;
  updatedAt: number;
}

interface ClassroomRoom {
  id: string;
  followMe: boolean;
  frozen: boolean;
  globalCanEdit: boolean;
  activePoll: RoomPoll | null;
  timer: RoomTimer;
  participants: Map<string, RoomParticipant>;
  sockets: Map<string, WebSocket>;
  documentSnapshot: unknown | null;
}

const rooms = new Map<string, ClassroomRoom>();

function getOrCreateRoom(roomId: string): ClassroomRoom {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      id: roomId,
      followMe: false,
      frozen: false,
      globalCanEdit: true,
      activePoll: null,
      timer: { durationSec: 300, remainingSec: 300, running: false, updatedAt: Date.now() },
      participants: new Map(),
      sockets: new Map(),
      documentSnapshot: null,
    };
    rooms.set(roomId, room);
  }
  return room;
}

function broadcastRoom(room: ClassroomRoom, payload: unknown, excludeClientId?: string) {
  const msg = JSON.stringify(payload);
  for (const [cid, ws] of room.sockets.entries()) {
    if (cid === excludeClientId) continue;
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function serializeRoomState(room: ClassroomRoom) {
  return {
    roomId: room.id,
    followMe: room.followMe,
    frozen: room.frozen,
    globalCanEdit: room.globalCanEdit,
    activePoll: room.activePoll,
    timer: room.timer,
    participants: Array.from(room.participants.values()),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // --- Health check ---
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', rooms: rooms.size });
  });

  // --- FFmpeg Offline Post-Recording Studio Voice Enhancer ---
  let cachedFfmpegOk: boolean | null = null;
  async function checkFfmpegAvailable(): Promise<boolean> {
    if (cachedFfmpegOk !== null) return cachedFfmpegOk;
    try {
      await execFileAsync('ffmpeg', ['-version'], { timeout: 5000 });
      cachedFfmpegOk = true;
    } catch {
      cachedFfmpegOk = false;
    }
    return cachedFfmpegOk;
  }

  async function probeHasAudioStream(filePath: string): Promise<boolean> {
    try {
      const { stdout } = await execFileAsync(
        'ffprobe',
        ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', filePath],
        { timeout: 10_000 }
      );
      return stdout.trim().includes('audio');
    } catch {
      // If ffprobe fails, let ffmpeg attempt processing directly
      return true;
    }
  }

  app.get('/api/audio/status', async (_req, res) => {
    const ffmpeg = await checkFfmpegAvailable();
    res.json({ available: ffmpeg, ffmpeg });
  });

  app.post(
    '/api/audio/enhance-video',
    express.raw({ type: ['video/*', 'application/octet-stream'], limit: '300mb' }),
    async (req, res) => {
      const rawBody = req.body as Buffer | undefined;
      if (!rawBody || !Buffer.isBuffer(rawBody) || rawBody.length === 0) {
        res.status(400).json({ error: 'Empty video payload received.' });
        return;
      }

      const available = await checkFfmpegAvailable();
      if (!available) {
        res.status(503).json({ error: 'FFmpeg is not installed on the local server.' });
        return;
      }

      const preset = normalizePostEnhancePreset(req.query.preset);
      const ext = pickPostEnhanceExtension(req.query.ext);
      const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'slateboard-enhance-'));
      const inputPath = path.join(tempDir, `input.${ext}`);
      const outputPath = path.join(tempDir, `output.${ext}`);

      try {
        await fs.promises.writeFile(inputPath, rawBody);

        const hasAudio = await probeHasAudioStream(inputPath);
        if (!hasAudio) {
          res.status(400).json({ error: 'Recorded video has no microphone audio track to enhance.' });
          return;
        }

        const audioFilter = buildFfmpegAudioFilter(preset);
        const codecArgs = buildFfmpegAudioCodecArgs(ext);
        const ffmpegArgs = [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          inputPath,
          '-map',
          '0:v:0',
          '-map',
          '0:a:0',
          '-c:v',
          'copy',
          '-af',
          audioFilter,
          ...codecArgs,
          outputPath,
        ];

        await execFileAsync('ffmpeg', ffmpegArgs, { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 });

        const enhancedBuf = await fs.promises.readFile(outputPath);
        res.setHeader('Content-Type', ext === 'mp4' ? 'video/mp4' : 'video/webm');
        res.setHeader('X-Enhance-Preset', preset);
        res.send(enhancedBuf);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'FFmpeg audio enhancement failed.';
        res.status(500).json({ error: message });
      } finally {
        await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  );

  // --- AI Teaching Assistant Endpoints (Server-Side Gemini SDK) ---

  // 1. Smart SVG Diagram Generator
  app.post('/api/ai/generate-diagram', async (req, res) => {
    try {
      const { prompt } = req.body as { prompt?: string };
      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'Please describe the diagram you want to generate.' });
        return;
      }
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a clean, well-labeled educational vector SVG diagram for a teaching whiteboard about: "${prompt.trim()}".`,
        config: {
          systemInstruction:
            'You are a technical textbook illustrator. Output valid JSON containing a title, tags array, width (360-520), height (240-360), and a self-contained <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H"> string with crisp shapes, high-contrast readable text labels, clean educational palette (whites, slates, cobalt #2563eb, emerald #059669, amber #d97706), and NO script tags or external links.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
              width: { type: Type.NUMBER },
              height: { type: Type.NUMBER },
              svgMarkup: { type: Type.STRING },
            },
            required: ['title', 'svgMarkup', 'width', 'height'],
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (!parsed.svgMarkup || !String(parsed.svgMarkup).includes('<svg')) {
        res.status(502).json({ error: 'Model returned an invalid SVG diagram. Try refining your prompt.' });
        return;
      }
      // Basic sanitization: remove <script> or on* event handlers
      const safeSvg = String(parsed.svgMarkup)
        .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
        .replace(/\son\w+="[^"]*"/gi, '');
      res.json({
        title: parsed.title || prompt.trim(),
        tags: Array.isArray(parsed.tags) ? parsed.tags : ['ai-diagram'],
        width: Math.max(240, Math.min(600, Number(parsed.width) || 400)),
        height: Math.max(180, Math.min(460, Number(parsed.height) || 280)),
        svgMarkup: safeSvg,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate diagram';
      res.status(500).json({ error: message });
    }
  });

  // 2. Practice Question & Formula Generator
  app.post('/api/ai/generate-questions', async (req, res) => {
    try {
      const { topic, count = 4, difficulty = 'Intermediate' } = req.body as {
        topic?: string;
        count?: number;
        difficulty?: string;
      };
      if (!topic || !topic.trim()) {
        res.status(400).json({ error: 'Please enter a topic for practice questions.' });
        return;
      }
      const ai = getGeminiClient();
      const safeCount = Math.max(1, Math.min(8, Number(count) || 4));
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate ${safeCount} ${difficulty}-level practice problems on "${topic.trim()}" for an online teaching whiteboard.`,
        config: {
          systemInstruction:
            'You are an experienced STEM educator. Return JSON with a heading and an array of concise practice problems, each with prompt text, optional LaTeX expression (without surrounding $), and a short worked answer.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              heading: { type: Type.STRING },
              problems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    latex: { type: Type.STRING },
                    answer: { type: Type.STRING },
                  },
                  required: ['question', 'answer'],
                },
              },
            },
            required: ['heading', 'problems'],
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate practice questions';
      res.status(500).json({ error: message });
    }
  });

  // 3. Instant Lesson Summary & Key Formula Sheet
  app.post('/api/ai/summarize-lesson', async (req, res) => {
    try {
      const { title, boardContent } = req.body as { title?: string; boardContent?: string };
      if (!boardContent || !boardContent.trim()) {
        res.status(400).json({ error: 'Board has no text, equations, or annotations to summarize.' });
        return;
      }
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Lesson Title: ${title || 'Whiteboard Lesson'}\n\nBoard Annotations, Equations & Measurements:\n${boardContent}`,
        config: {
          systemInstruction:
            'Convert the whiteboard lesson content into structured student revision notes and a key formula sheet. Return JSON with summaryTitle, overview (2 sentences), keyConcepts (array of strings), formulas (array of { label, latex }), and studyQuestions (array of strings).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summaryTitle: { type: Type.STRING },
              overview: { type: Type.STRING },
              keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
              formulas: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    latex: { type: Type.STRING },
                  },
                  required: ['label', 'latex'],
                },
              },
              studyQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['summaryTitle', 'overview', 'keyConcepts', 'formulas'],
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to summarize lesson';
      res.status(500).json({ error: message });
    }
  });

  // 4. Handwriting-to-LaTeX Converter (Multimodal)
  app.post('/api/ai/handwriting-to-math', async (req, res) => {
    try {
      const { imageBase64 } = req.body as { imageBase64?: string };
      if (!imageBase64) {
        res.status(400).json({ error: 'Canvas snapshot is required for handwriting conversion.' });
        return;
      }
      const cleanedBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: { mimeType: 'image/png', data: cleanedBase64 } },
            {
              text: 'Transcribe the main handwritten mathematical equation or formula visible in this whiteboard image into clean LaTeX (without enclosing $ signs) and provide a brief 1-line explanation.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              latex: { type: Type.STRING },
              explanation: { type: Type.STRING },
            },
            required: ['latex'],
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to transcribe handwriting';
      res.status(500).json({ error: message });
    }
  });

  // --- Frontend Serving (Vite Dev Middleware vs Production Dist) ---
  let viteServer: import('vite').ViteDevServer | null = null;
  if (!isProd) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          allowedHosts: true,
          hmr: !disableHmr,
          ...(disableHmr ? { ws: false as const } : {}),
          watch: disableHmr ? null : {},
        },
        appType: 'spa',
      })
    );

    vitePromise
      .then((v) => {
        viteServer = v;
      })
      .catch((err) => {
        console.error('Failed to initialize Vite dev middleware:', err);
        process.exit(1);
      });

    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
let lastInsertedStyle;

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}

export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('.') && !url.startsWith('/'))) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export class ErrorOverlay extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {}) {}
`);
      });
    }

    app.use((req, res, next) => {
      if (viteServer) {
        viteServer.middlewares(req, res, next);
        return;
      }
      vitePromise
        .then((v) => v.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // --- WebSocket Server on Same Port (/ws) ---
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
    const roomId = (url.searchParams.get('room') || 'STUDIO-101').toUpperCase().slice(0, 24);
    const clientId = url.searchParams.get('clientId') || `u_${Math.random().toString(36).slice(2, 9)}`;
    const name = (url.searchParams.get('name') || 'Instructor').slice(0, 32);
    const role = url.searchParams.get('role') === 'student' ? 'student' : 'teacher';
    const colors = ['#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0891b2'];
    const color = colors[Math.floor(Math.random() * colors.length)];

    const room = getOrCreateRoom(roomId);
    const participant: RoomParticipant = {
      id: clientId,
      name,
      role,
      color,
      canEdit: role === 'teacher' ? true : room.globalCanEdit,
    };

    room.participants.set(clientId, participant);
    room.sockets.set(clientId, ws);

    // Send initial authoritative room state to connecting client
    ws.send(
      JSON.stringify({
        type: 'room:init',
        clientId,
        room: serializeRoomState(room),
        documentSnapshot: room.documentSnapshot,
      })
    );

    // Notify everyone else of presence change
    broadcastRoom(
      room,
      { type: 'room:state', room: serializeRoomState(room) },
      clientId
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        const sender = room.participants.get(clientId);
        if (!sender) return;

        switch (msg.type) {
          case 'board:event': {
            if (room.frozen && sender.role !== 'teacher') return;
            if (!sender.canEdit && sender.role !== 'teacher') return;
            if (msg.event?.type === 'doc:replaced') {
              room.documentSnapshot = msg.event.document;
            }
            broadcastRoom(room, { type: 'board:event', event: { ...msg.event, senderId: clientId } }, clientId);
            break;
          }
          case 'doc:sync_snapshot': {
            room.documentSnapshot = msg.document;
            break;
          }
          case 'cursor:moved': {
            sender.cursor = msg.cursor;
            broadcastRoom(
              room,
              { type: 'cursor:moved', clientId, name: sender.name, color: sender.color, cursor: msg.cursor },
              clientId
            );
            break;
          }
          case 'viewport:sync': {
            if (room.followMe && sender.role === 'teacher') {
              broadcastRoom(room, { type: 'viewport:sync', viewport: msg.viewport, activePageId: msg.activePageId }, clientId);
            }
            break;
          }
          case 'classroom:control': {
            if (typeof msg.followMe === 'boolean') room.followMe = msg.followMe;
            if (typeof msg.frozen === 'boolean') room.frozen = msg.frozen;
            if (typeof msg.globalCanEdit === 'boolean') {
              room.globalCanEdit = msg.globalCanEdit;
              for (const p of room.participants.values()) {
                if (p.role === 'student') p.canEdit = msg.globalCanEdit;
              }
            }
            if (msg.targetUserId && typeof msg.userCanEdit === 'boolean') {
              const target = room.participants.get(msg.targetUserId);
              if (target) target.canEdit = msg.userCanEdit;
            }
            broadcastRoom(room, { type: 'room:state', room: serializeRoomState(room) });
            break;
          }
          case 'poll:create': {
            room.activePoll = {
              id: `poll_${Date.now()}`,
              question: String(msg.question || '').slice(0, 180),
              options: Array.isArray(msg.options)
                ? msg.options.slice(0, 6).map((t: string, idx: number) => ({
                    id: `opt_${idx}`,
                    text: String(t).slice(0, 80),
                    votes: 0,
                  }))
                : [],
              active: true,
              votedBy: [],
            };
            broadcastRoom(room, { type: 'room:state', room: serializeRoomState(room) });
            break;
          }
          case 'poll:vote': {
            if (!room.activePoll || !room.activePoll.active) return;
            if (room.activePoll.votedBy.includes(clientId)) return;
            const opt = room.activePoll.options.find((o) => o.id === msg.optionId);
            if (opt) {
              opt.votes += 1;
              room.activePoll.votedBy.push(clientId);
              broadcastRoom(room, { type: 'room:state', room: serializeRoomState(room) });
            }
            break;
          }
          case 'poll:close': {
            if (room.activePoll) {
              room.activePoll = null;
              broadcastRoom(room, { type: 'room:state', room: serializeRoomState(room) });
            }
            break;
          }
          case 'timer:update': {
            room.timer = {
              durationSec: Number(msg.durationSec) || room.timer.durationSec,
              remainingSec: Math.max(0, Number(msg.remainingSec) ?? room.timer.remainingSec),
              running: Boolean(msg.running),
              updatedAt: Date.now(),
            };
            broadcastRoom(room, { type: 'room:state', room: serializeRoomState(room) });
            break;
          }
          case 'reaction:send': {
            broadcastRoom(room, {
              type: 'reaction:received',
              id: `rx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              emoji: String(msg.emoji || '👍').slice(0, 8),
              senderName: sender.name,
            });
            break;
          }
        }
      } catch {
        // Ignore malformed WS payloads
      }
    });

    ws.on('close', () => {
      room.participants.delete(clientId);
      room.sockets.delete(clientId);
      if (room.sockets.size === 0) {
        // Clean up empty rooms after a grace period
        setTimeout(() => {
          const current = rooms.get(roomId);
          if (current && current.sockets.size === 0) {
            rooms.delete(roomId);
          }
        }, 60_000);
      } else {
        broadcastRoom(room, { type: 'room:state', room: serializeRoomState(room) });
      }
    });
  });

  server.listen(PORT, HOST, () => {
    console.log(`SlateBoard server listening on http://${HOST}:${PORT}`);
  });

  const shutdown = async () => {
    wss.close();
    if (viteServer) {
      try {
        await viteServer.close();
      } catch {
        // Ignore shutdown errors
      }
    }
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start SlateBoard server:', err);
  process.exit(1);
});
