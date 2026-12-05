import React, { useEffect, useState } from 'react';
import { normalizeRoomCode } from '../game/protocol';
import type { GameMode } from '../game/types';

interface TitleOverlayProps {
  mode: GameMode;
  waitingRoomCode: string | null;
  lobbyError: string | null;
  initialJoinCode: string;
  onSelectMode: (mode: GameMode) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onCancelWait: () => void;
  onStartOffline: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  mode,
  waitingRoomCode,
  lobbyError,
  initialJoinCode,
  onSelectMode,
  onCreateRoom,
  onJoinRoom,
  onCancelWait,
  onStartOffline,
}) => {
  const [joinCode, setJoinCode] = useState<string>(initialJoinCode);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (initialJoinCode) {
      setJoinCode(initialJoinCode);
    }
  }, [initialJoinCode]);

  const displayedError = localError ?? lobbyError;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeRoomCode(joinCode);
    if (!clean) {
      setLocalError('Enter a 6-character invite code.');
      return;
    }
    setLocalError(null);
    onJoinRoom(clean);
  };

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!waitingRoomCode) return;
    const text =
      kind === 'code'
        ? waitingRoomCode
        : `${window.location.origin}/?room=${waitingRoomCode}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => {
        setCopiedType((prev) => (prev === kind ? null : prev));
      }, 1800);
    } catch {
      // Clipboard blocked in headless/restricted context; code remains visible on screen
    }
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between px-4 sm:px-6 py-6 sm:py-8 pointer-events-none"
      data-testid="title-overlay"
    >
      <div aria-hidden="true" className="h-2 sm:h-4" />

      {/* Focal negative-space title lockup */}
      <div className="pointer-events-auto flex flex-col items-center text-center max-w-md w-full bg-[#161B22]/94 border border-[#E8E3D9]/15 rounded-2xl px-6 sm:px-8 py-7 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        {/* Custom SVG Tabletop Emblem */}
        <svg
          viewBox="0 0 220 64"
          className="w-48 h-14 mb-2"
          role="img"
          aria-label="Carom"
        >
          <circle cx="46" cy="32" r="13" fill="#2563EB" stroke="#60A5FA" strokeWidth="2.5" />
          <circle cx="46" cy="32" r="4.5" fill="#1E3A8A" />
          <circle cx="110" cy="32" r="9.5" fill="#FAF7F0" stroke="#F59E0B" strokeWidth="2.5" />
          <circle cx="110" cy="32" r="2.5" fill="#1E242D" />
          <circle cx="174" cy="32" r="13" fill="#DC2626" stroke="#F87171" strokeWidth="2.5" />
          <circle cx="174" cy="32" r="4.5" fill="#7F1D1D" />
          <line
            x1="64"
            y1="32"
            x2="95"
            y2="32"
            stroke="#E8E3D9"
            strokeOpacity="0.38"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <line
            x1="125"
            y1="32"
            x2="156"
            y2="32"
            stroke="#E8E3D9"
            strokeOpacity="0.38"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
        </svg>

        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#FAF7F0] leading-none">
          Carom
        </h1>
        <p className="mt-2 text-sm text-[#E8E3D9]/75 max-w-[32ch]">
          Two-player tabletop striker. Play online via invite code or locally.
        </p>

        {/* Mode Segmented Control */}
        {!waitingRoomCode && (
          <div
            className="mt-5 grid grid-cols-3 gap-1.5 p-1.5 w-full bg-[#111418] border border-[#E8E3D9]/12 rounded-xl"
            role="group"
            aria-label="Game Mode"
          >
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setLocalError(null);
                onSelectMode('online');
              }}
              className={`px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'online'
                  ? 'bg-[#F59E0B] text-[#111418]'
                  : 'text-[#E8E3D9]/70 hover:text-[#FAF7F0] hover:bg-[#1E242D]'
              }`}
            >
              Online
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setLocalError(null);
                onSelectMode('2p');
              }}
              className={`px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === '2p'
                  ? 'bg-[#2563EB] text-[#FAF7F0]'
                  : 'text-[#E8E3D9]/70 hover:text-[#FAF7F0] hover:bg-[#1E242D]'
              }`}
            >
              Local 2P
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setLocalError(null);
                onSelectMode('1p_bot');
              }}
              className={`px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === '1p_bot'
                  ? 'bg-[#DC2626] text-[#FAF7F0]'
                  : 'text-[#E8E3D9]/70 hover:text-[#FAF7F0] hover:bg-[#1E242D]'
              }`}
            >
              vs Bot
            </button>
          </div>
        )}

        {/* Online Invite Flow */}
        {mode === 'online' ? (
          waitingRoomCode ? (
            <div className="mt-5 w-full flex flex-col items-center" data-testid="waiting-room">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#E8E3D9]/65">
                Invite Code
              </span>
              <div
                className="mt-2 w-full py-3.5 px-4 rounded-xl bg-[#111418] border border-[#E8E3D9]/18 font-mono-tabular text-3xl font-bold tracking-[0.28em] text-[#FAF7F0] text-center select-all"
                data-testid="invite-code-display"
              >
                {waitingRoomCode}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 w-full">
                <button
                  type="button"
                  onClick={() => void handleCopy('code')}
                  className="px-4 py-2.5 rounded-xl bg-[#242D38] hover:bg-[#2D3744] border border-[#E8E3D9]/12 text-[#FAF7F0] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedType === 'code' ? 'Code Copied' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy('link')}
                  className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-[#FAF7F0] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedType === 'link' ? 'Link Copied' : 'Copy Invite Link'}
                </button>
              </div>

              <p className="mt-4 text-sm text-[#E8E3D9]/75">
                Waiting for Player 2 to join...
              </p>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCancelWait();
                }}
                className="mt-3 px-4 py-2 rounded-lg text-xs font-semibold text-[#E8E3D9]/65 hover:text-[#FAF7F0] hover:bg-[#242D38]/70 transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancel Room
              </button>
            </div>
          ) : (
            <div className="mt-5 w-full flex flex-col">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setLocalError(null);
                  onCreateRoom();
                }}
                className="w-full px-6 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] active:translate-y-px text-[#111418] font-display text-base sm:text-lg font-bold tracking-tight transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                Create Invite Room
              </button>

              <div className="my-4 flex items-center gap-3 text-xs text-[#E8E3D9]/50">
                <span className="h-px flex-1 bg-[#E8E3D9]/12" />
                <span>or join with code</span>
                <span className="h-px flex-1 bg-[#E8E3D9]/12" />
              </div>

              <form onSubmit={handleJoinSubmit} className="flex items-stretch gap-2 w-full">
                <label htmlFor="invite-code-input" className="sr-only">
                  Invite Code
                </label>
                <input
                  id="invite-code-input"
                  type="text"
                  value={joinCode}
                  maxLength={6}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Enter code"
                  onChange={(e) => {
                    setLocalError(null);
                    setJoinCode(e.target.value.toUpperCase());
                  }}
                  className="min-w-0 flex-1 px-4 py-2.5 rounded-xl bg-[#111418] border border-[#E8E3D9]/18 focus:border-[#F59E0B] focus:outline-none font-mono-tabular text-base font-semibold tracking-widest text-[#FAF7F0] placeholder:text-[#E8E3D9]/35 placeholder:tracking-normal placeholder:font-sans"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-[#FAF7F0] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Join
                </button>
              </form>

              {displayedError && (
                <p
                  role="alert"
                  className="mt-3 text-xs font-medium text-[#F87171]"
                  data-testid="lobby-error"
                >
                  {displayedError}
                </p>
              )}
            </div>
          )
        ) : (
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartOffline();
            }}
            className="mt-5 w-full px-6 py-3.5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] active:translate-y-px text-[#111418] font-display text-lg font-bold tracking-tight transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Start Match
          </button>
        )}
      </div>

      {/* Single flat borderless inline control hint */}
      <p className="text-xs sm:text-sm text-[#E8E3D9]/70 text-center">
        {mode === 'online'
          ? 'WASD or Arrows Move · Space or Enter Dash · Drag Your Side'
          : mode === '1p_bot'
          ? 'WASD Move · Space Dash · Esc Pause'
          : 'P1: WASD + Space Dash · P2: Arrows + Enter Dash · Esc Pause'}
      </p>
    </div>
  );
};
