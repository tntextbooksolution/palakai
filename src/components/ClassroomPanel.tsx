import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Timer,
  Users,
  BarChart3,
} from 'lucide-react';
import { ClassroomState } from '../types/whiteboard';

interface ClassroomPanelProps {
  classroom: ClassroomState;
  selfClientId: string;
  userRole: 'teacher' | 'student';
  onChangeRole: (role: 'teacher' | 'student') => void;
  onChangeRoomId: (roomId: string) => void;
  onUpdateControl: (ctrl: {
    followMe?: boolean;
    frozen?: boolean;
    globalCanEdit?: boolean;
    targetUserId?: string;
    userCanEdit?: boolean;
  }) => void;
  onCreatePoll: (question: string, options: string[]) => void;
  onVotePoll: (optionId: string) => void;
  onClosePoll: () => void;
  onUpdateTimer: (durationSec: number, remainingSec: number, running: boolean) => void;
  onSendReaction: (emoji: string) => void;
}

const REACTIONS = ['👍', '👏', '💡', '❓', '✅', '🎯'];

export const ClassroomPanel: React.FC<ClassroomPanelProps> = ({
  classroom,
  selfClientId,
  userRole,
  onChangeRole,
  onChangeRoomId,
  onUpdateControl,
  onCreatePoll,
  onVotePoll,
  onClosePoll,
  onUpdateTimer,
  onSendReaction,
}) => {
  const [roomInput, setRoomInput] = useState(classroom.roomId);
  const [copied, setCopied] = useState(false);

  // Poll composer state
  const [pollQuestion, setPollQuestion] = useState('Which method solves the integral fastest?');
  const [pollOptionsText, setPollOptionsText] = useState('Power Rule\nSubstitution\nIntegration by Parts');

  // Local display tick for active timer
  const [displaySec, setDisplaySec] = useState(classroom.timer.remainingSec);

  useEffect(() => {
    setDisplaySec(classroom.timer.remainingSec);
    if (!classroom.timer.running) return;
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - classroom.timer.updatedAt) / 1000);
      setDisplaySec(Math.max(0, classroom.timer.remainingSec - elapsed));
    }, 500);
    return () => clearInterval(id);
  }, [classroom.timer]);

  const copyInviteLink = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', classroom.roomId);
    url.searchParams.set('role', 'student');
    void navigator.clipboard?.writeText(url.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const totalVotes = classroom.activePoll
    ? classroom.activePoll.options.reduce((sum, o) => sum + o.votes, 0)
    : 0;
  const hasVoted = classroom.activePoll?.votedBy.includes(selfClientId) || false;

  return (
    <div className="flex flex-col h-full overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
      {/* Room Connection & Share */}
      <section className="p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Live Classroom Sync
            </h2>
          </div>
          <span
            className={`text-[11px] font-medium ${
              classroom.connected
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {classroom.connected ? 'Connected' : 'Reconnecting'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            aria-label="Classroom room code"
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => roomInput.trim() && onChangeRoomId(roomInput.trim())}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Join
          </button>
          <button
            type="button"
            onClick={copyInviteLink}
            title="Copy student invite link"
            className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Invite'}
          </button>
        </div>

        <div className="flex items-center justify-between text-xs pt-1">
          <span className="text-slate-500 dark:text-slate-400">Your Session Role</span>
          <div className="flex rounded-md bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => onChangeRole('teacher')}
              className={`px-2 py-0.5 rounded font-medium ${
                userRole === 'teacher'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Teacher
            </button>
            <button
              type="button"
              onClick={() => onChangeRole('student')}
              className={`px-2 py-0.5 rounded font-medium ${
                userRole === 'student'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Student
            </button>
          </div>
        </div>
      </section>

      {/* Teacher Moderation Controls */}
      <section className="p-3 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
          <Shield className="w-3.5 h-3.5 text-slate-500" />
          Moderation Controls
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            disabled={userRole !== 'teacher'}
            aria-pressed={classroom.followMe}
            onClick={() => onUpdateControl({ followMe: !classroom.followMe })}
            className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${
              classroom.followMe
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5" />
              Follow Me Viewport Lock
            </span>
            <span>{classroom.followMe ? 'Active' : 'Off'}</span>
          </button>

          <button
            type="button"
            disabled={userRole !== 'teacher'}
            aria-pressed={classroom.frozen}
            onClick={() => onUpdateControl({ frozen: !classroom.frozen })}
            className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${
              classroom.frozen
                ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              Freeze Student Input
            </span>
            <span>{classroom.frozen ? 'Frozen' : 'Open'}</span>
          </button>

          <button
            type="button"
            disabled={userRole !== 'teacher'}
            aria-pressed={classroom.globalCanEdit}
            onClick={() => onUpdateControl({ globalCanEdit: !classroom.globalCanEdit })}
            className="w-full flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 disabled:opacity-50"
          >
            <span>Class Default Permission</span>
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              {classroom.globalCanEdit ? 'Can Edit' : 'View-Only'}
            </span>
          </button>
        </div>

        {/* Connected Participants */}
        <div className="pt-1">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
            Participants ({classroom.participants.length})
          </div>
          <div className="space-y-1 max-h-28 overflow-y-auto">
            {classroom.participants.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded border border-slate-100 dark:border-slate-800 px-2 py-1 text-xs"
              >
                <span className="truncate text-slate-800 dark:text-slate-200">
                  {p.name} ({p.role})
                </span>
                {userRole === 'teacher' && p.role === 'student' ? (
                  <button
                    type="button"
                    onClick={() => onUpdateControl({ targetUserId: p.id, userCanEdit: !p.canEdit })}
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {p.canEdit ? 'Can Edit' : 'View Only'}
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    {p.canEdit ? 'Edit' : 'View'}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Countdown Timer */}
      <section className="p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Timer className="w-3.5 h-3.5 text-slate-500" />
            Activity Timer
          </span>
          <span className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatTimer(displaySec)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {[120, 300, 600].map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => onUpdateTimer(sec, sec, false)}
              className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {sec / 60}m
            </button>
          ))}
          <button
            type="button"
            onClick={() =>
              onUpdateTimer(classroom.timer.durationSec, displaySec, !classroom.timer.running)
            }
            className="ml-auto flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
          >
            {classroom.timer.running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {classroom.timer.running ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            aria-label="Reset timer"
            onClick={() =>
              onUpdateTimer(classroom.timer.durationSec, classroom.timer.durationSec, false)
            }
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-1 text-slate-600 dark:text-slate-300"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Live Quick Poll / MCQ */}
      <section className="p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <BarChart3 className="w-3.5 h-3.5 text-slate-500" />
            Live Quick Poll
          </span>
          {classroom.activePoll && userRole === 'teacher' && (
            <button
              type="button"
              onClick={onClosePoll}
              className="text-[11px] text-red-600 hover:underline"
            >
              End Poll
            </button>
          )}
        </div>

        {classroom.activePoll ? (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {classroom.activePoll.question}
            </p>
            {classroom.activePoll.options.map((opt) => {
              const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={hasVoted}
                  onClick={() => onVotePoll(opt.id)}
                  className="w-full relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-left text-xs disabled:cursor-default hover:border-blue-500"
                >
                  <div
                    style={{ width: `${pct}%` }}
                    className="absolute inset-y-0 left-0 bg-blue-500/15 transition-all"
                  />
                  <div className="relative flex items-center justify-between">
                    <span className="text-slate-900 dark:text-slate-100">{opt.text}</span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      {opt.votes} ({pct}%)
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2">
            <input
              type="text"
              aria-label="Poll question"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <textarea
              aria-label="Poll options one per line"
              rows={3}
              value={pollOptionsText}
              onChange={(e) => setPollOptionsText(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => {
                const opts = pollOptionsText
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean);
                if (pollQuestion.trim() && opts.length >= 2) {
                  onCreatePoll(pollQuestion.trim(), opts);
                }
              }}
              className="w-full rounded-lg bg-slate-900 dark:bg-slate-100 py-1.5 text-xs font-semibold text-white dark:text-slate-900"
            >
              Launch Live Poll
            </button>
          </div>
        )}
      </section>

      {/* Emoji Reactions */}
      <section className="p-3 space-y-2">
        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Quick Reactions
        </div>
        <div className="flex items-center justify-between gap-1">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onSendReaction(emoji)}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 py-1.5 text-base hover:bg-slate-50 dark:hover:bg-slate-800 transition-transform active:scale-95"
            >
              {emoji}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
