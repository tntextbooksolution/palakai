import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BoardSyncEvent,
  ClassroomState,
  ViewportState,
  WhiteboardDocument,
} from '../types/whiteboard';

export interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
}

interface UseClassroomSocketOptions {
  roomId: string;
  userName: string;
  role: 'teacher' | 'student';
  onRemoteBoardEvent: (event: BoardSyncEvent) => void;
  onRemoteViewportSync: (viewport: ViewportState, activePageId: string) => void;
}

export function useClassroomSocket({
  roomId,
  userName,
  role,
  onRemoteBoardEvent,
  onRemoteViewportSync,
}: UseClassroomSocketOptions) {
  const [clientId] = useState(() => `u_${Math.random().toString(36).slice(2, 9)}`);
  const [classroom, setClassroom] = useState<ClassroomState>({
    roomId,
    connected: false,
    followMe: false,
    frozen: false,
    globalCanEdit: true,
    participants: [],
    activePoll: null,
    timer: { durationSec: 300, remainingSec: 300, running: false, updatedAt: Date.now() },
  });
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const queueRef = useRef<string[]>([]);
  const callbacksRef = useRef({ onRemoteBoardEvent, onRemoteViewportSync });
  callbacksRef.current = { onRemoteBoardEvent, onRemoteViewportSync };

  const sendRaw = useCallback((payload: unknown) => {
    const serialized = JSON.stringify(payload);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(serialized);
    } else {
      queueRef.current.push(serialized);
      if (queueRef.current.length > 50) queueRef.current.shift();
    }
  }, []);

  useEffect(() => {
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?room=${encodeURIComponent(
        roomId
      )}&clientId=${encodeURIComponent(clientId)}&name=${encodeURIComponent(
        userName
      )}&role=${role}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setClassroom((prev) => ({ ...prev, roomId, connected: true }));
        while (queueRef.current.length > 0) {
          const item = queueRef.current.shift();
          if (item) ws.send(item);
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'room:init' || msg.type === 'room:state') {
            if (msg.room) {
              setClassroom((prev) => ({ ...prev, ...msg.room, connected: true }));
            }
            if (msg.type === 'room:init' && msg.documentSnapshot) {
              callbacksRef.current.onRemoteBoardEvent({
                type: 'doc:replaced',
                document: msg.documentSnapshot as WhiteboardDocument,
              });
            }
          } else if (msg.type === 'board:event' && msg.event) {
            callbacksRef.current.onRemoteBoardEvent(msg.event as BoardSyncEvent);
          } else if (msg.type === 'cursor:moved') {
            setClassroom((prev) => ({
              ...prev,
              participants: prev.participants.map((p) =>
                p.id === msg.clientId ? { ...p, cursor: msg.cursor } : p
              ),
            }));
          } else if (msg.type === 'viewport:sync' && msg.viewport) {
            callbacksRef.current.onRemoteViewportSync(msg.viewport, msg.activePageId);
          } else if (msg.type === 'reaction:received') {
            const rx: FloatingReaction = {
              id: msg.id,
              emoji: msg.emoji,
              senderName: msg.senderName,
            };
            setReactions((prev) => [...prev.slice(-8), rx]);
            setTimeout(() => {
              setReactions((prev) => prev.filter((item) => item.id !== rx.id));
            }, 3000);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setClassroom((prev) => ({ ...prev, connected: false }));
        if (!closed) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [roomId, userName, role, clientId]);

  const emitBoardEvent = useCallback(
    (event: BoardSyncEvent) => {
      sendRaw({ type: 'board:event', event });
    },
    [sendRaw]
  );

  const emitCursor = useCallback(
    (x: number, y: number, pageId: string) => {
      sendRaw({ type: 'cursor:moved', cursor: { x, y, pageId } });
    },
    [sendRaw]
  );

  const emitViewportSync = useCallback(
    (viewport: ViewportState, activePageId: string) => {
      sendRaw({ type: 'viewport:sync', viewport, activePageId });
    },
    [sendRaw]
  );

  const updateClassroomControl = useCallback(
    (control: {
      followMe?: boolean;
      frozen?: boolean;
      globalCanEdit?: boolean;
      targetUserId?: string;
      userCanEdit?: boolean;
    }) => {
      sendRaw({ type: 'classroom:control', ...control });
    },
    [sendRaw]
  );

  const createPoll = useCallback(
    (question: string, options: string[]) => {
      sendRaw({ type: 'poll:create', question, options });
    },
    [sendRaw]
  );

  const votePoll = useCallback(
    (optionId: string) => {
      sendRaw({ type: 'poll:vote', optionId });
    },
    [sendRaw]
  );

  const closePoll = useCallback(() => {
    sendRaw({ type: 'poll:close' });
  }, [sendRaw]);

  const updateTimer = useCallback(
    (durationSec: number, remainingSec: number, running: boolean) => {
      sendRaw({ type: 'timer:update', durationSec, remainingSec, running });
    },
    [sendRaw]
  );

  const sendReaction = useCallback(
    (emoji: string) => {
      sendRaw({ type: 'reaction:send', emoji });
    },
    [sendRaw]
  );

  return {
    clientId,
    classroom,
    reactions,
    emitBoardEvent,
    emitCursor,
    emitViewportSync,
    updateClassroomControl,
    createPoll,
    votePoll,
    closePoll,
    updateTimer,
    sendReaction,
  };
}
