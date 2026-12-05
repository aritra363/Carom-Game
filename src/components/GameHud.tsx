import React from 'react';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
  onRestart,
}) => {
  const pips = Array.from({ length: hud.winScore }, (_, i) => i);
  const isOnline = hud.mode === 'online';
  const p1Label = isOnline && hud.onlineRole === 1 ? 'P1 (You)' : 'P1';
  const p2Label =
    hud.mode === '1p_bot'
      ? 'BOT'
      : isOnline && hud.onlineRole === 2
      ? 'P2 (You)'
      : 'P2';

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between px-3 sm:px-6 py-2.5 sm:py-3"
      aria-label="Match HUD"
    >
      {/* Top Perimeter Scoreboard & Utility Row */}
      <div className="relative flex items-center justify-between w-full h-12 sm:h-16 gap-2">
        {/* Top-left Room Code in Online mode (desktop) */}
        <div className="hidden sm:flex items-center text-xs text-[#E8E3D9]/65 whitespace-nowrap">
          {isOnline && hud.roomCode && (
            <span className="font-mono-tabular" data-testid="hud-room-code">
              Room {hud.roomCode}
            </span>
          )}
        </div>

        {/* Center Compact Scoreboard */}
        <div
          className="sm:absolute sm:left-1/2 sm:-translate-x-1/2 flex items-center gap-2.5 sm:gap-6 px-3 sm:px-6 py-1.5 sm:py-2 rounded-xl bg-[#161B22]/94 border border-[#E8E3D9]/14 shadow-lg shrink-0"
          data-testid="scoreboard"
        >
          {/* P1 Side */}
          <div className="flex items-center gap-2 sm:gap-3">
            {(hud.p1SpeedTimer > 0 || hud.p1SizeTimer > 0) && (
              <div
                className="hidden sm:flex items-center gap-2 text-xs font-mono-tabular font-semibold whitespace-nowrap"
                data-testid="p1-boosts"
              >
                {hud.p1SpeedTimer > 0 && (
                  <span className="text-[#34D399]">Fast {hud.p1SpeedTimer}s</span>
                )}
                {hud.p1SizeTimer > 0 && (
                  <span className="text-[#FBBF24]">Wide {hud.p1SizeTimer}s</span>
                )}
              </div>
            )}
            <div className="flex flex-col items-end">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-[#60A5FA] whitespace-nowrap">
                {p1Label}
              </span>
              <div className="hidden sm:flex items-center gap-1 mt-0.5" aria-hidden="true">
                {pips.map((idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-xs transition-colors ${
                      idx < hud.p1Score ? 'bg-[#3B82F6]' : 'bg-[#E8E3D9]/18'
                    }`}
                  />
                ))}
              </div>
            </div>
            <span
              className="font-mono-tabular text-xl sm:text-3xl font-bold text-[#FAF7F0] leading-none"
              aria-label={`Player 1 score: ${hud.p1Score}`}
              data-testid="p1-score"
            >
              {hud.p1Score}
            </span>
          </div>

          {/* Match Clock / Target */}
          <div className="flex flex-col items-center px-2 sm:px-3 border-x border-[#E8E3D9]/12 whitespace-nowrap">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F59E0B] whitespace-nowrap">
              <span className="sm:hidden">To {hud.winScore}</span>
              <span className="hidden sm:inline">First to {hud.winScore}</span>
            </span>
            <span className="font-mono-tabular text-[11px] sm:text-sm font-medium text-[#E8E3D9]/85 mt-0.5">
              {formatClock(hud.elapsedSeconds)}
            </span>
          </div>

          {/* P2 Side */}
          <div className="flex items-center gap-2 sm:gap-3">
            <span
              className="font-mono-tabular text-xl sm:text-3xl font-bold text-[#FAF7F0] leading-none"
              aria-label={`${hud.mode === '1p_bot' ? 'Bot' : 'Player 2'} score: ${hud.p2Score}`}
              data-testid="p2-score"
            >
              {hud.p2Score}
            </span>
            <div className="flex flex-col items-start">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-[#F87171] whitespace-nowrap">
                {p2Label}
              </span>
              <div className="hidden sm:flex items-center gap-1 mt-0.5" aria-hidden="true">
                {pips.map((idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-xs transition-colors ${
                      idx < hud.p2Score ? 'bg-[#EF4444]' : 'bg-[#E8E3D9]/18'
                    }`}
                  />
                ))}
              </div>
            </div>
            {(hud.p2SpeedTimer > 0 || hud.p2SizeTimer > 0) && (
              <div
                className="hidden sm:flex items-center gap-2 text-xs font-mono-tabular font-semibold whitespace-nowrap"
                data-testid="p2-boosts"
              >
                {hud.p2SpeedTimer > 0 && (
                  <span className="text-[#34D399]">Fast {hud.p2SpeedTimer}s</span>
                )}
                {hud.p2SizeTimer > 0 && (
                  <span className="text-[#FBBF24]">Wide {hud.p2SizeTimer}s</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Top-right Utility Icon Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            title={muted ? 'Unmute [M]' : 'Mute [M]'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-[#161B22]/92 hover:bg-[#222933] border border-[#E8E3D9]/14 text-[#FAF7F0] transition-colors cursor-pointer"
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>

          {!isOnline && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart match (R)"
              title="Restart [R]"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-[#161B22]/92 hover:bg-[#222933] border border-[#E8E3D9]/14 text-[#FAF7F0] transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            aria-label={isOnline ? 'Match menu (Esc)' : 'Pause match (P)'}
            title={isOnline ? 'Menu [Esc]' : 'Pause [P]'}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-[#161B22]/92 hover:bg-[#222933] border border-[#E8E3D9]/14 text-[#FAF7F0] transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="9" y1="6" x2="9" y2="18" />
              <line x1="15" y1="6" x2="15" y2="18" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom quiet control reminder */}
      <div className="flex items-center justify-center">
        <p className="text-[11px] sm:text-xs text-[#E8E3D9]/70 whitespace-nowrap">
          <span className="sm:hidden">
            {isOnline ? 'Drag your side to play' : 'Drag left & right sides simultaneously'}
          </span>
          <span className="hidden sm:inline">
            {isOnline
              ? 'Move: WASD or Arrows · Dash: Space or Enter · Drag Your Side · Menu: Esc'
              : hud.mode === '1p_bot'
              ? 'Move: WASD or Drag Left · Dash: Space · Pause: Esc'
              : 'P1: WASD + Space Dash · P2: Arrows + Enter Dash · Drag Sides'}
          </span>
        </p>
      </div>
    </div>
  );
};
