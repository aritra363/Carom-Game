import React from 'react';
import type { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  opponentLeftReason: string | null;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

function formatDuration(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  opponentLeftReason,
  onResume,
  onRestart,
  onTitle,
}) => {
  const isPaused = hud.phase === 'paused';
  const isGameOver = hud.phase === 'gameover';
  const isOnline = hud.mode === 'online';

  if (!opponentLeftReason && !isPaused && !isGameOver) {
    return null;
  }

  if (opponentLeftReason) {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center px-6 bg-[#0B0D10]/72"
        role="dialog"
        aria-modal="true"
        aria-label="Opponent Left"
        data-testid="status-modal"
      >
        <div className="w-full max-w-sm rounded-2xl bg-[#1B222B] border border-[#E8E3D9]/18 p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)] text-center">
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#FAF7F0]">
            Match Ended
          </h2>
          <p className="mt-2 text-sm text-[#E8E3D9]/75">{opponentLeftReason}</p>
          <div className="mt-6">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onTitle();
              }}
              className="w-full px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#111418] font-display text-base font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              Back to Lobby
            </button>
          </div>
        </div>
      </div>
    );
  }

  const p2Label = hud.mode === '1p_bot' ? 'Bot' : 'Player 2';
  const winnerTitle =
    isOnline && hud.winner
      ? hud.winner === hud.onlineRole
        ? 'You Win'
        : 'Opponent Wins'
      : hud.winner === 1
      ? 'Player 1 Wins'
      : `${p2Label} Wins`;
  const winnerAccent =
    hud.winner === 1 ? 'text-[#60A5FA]' : 'text-[#F87171]';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center px-6 bg-[#0B0D10]/72"
      role="dialog"
      aria-modal="true"
      aria-label={isPaused ? (isOnline ? 'Match Menu' : 'Match Paused') : winnerTitle}
      data-testid="status-modal"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#1B222B] border border-[#E8E3D9]/18 p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)] text-center">
        {isPaused ? (
          <>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#FAF7F0]">
              {isOnline ? 'Online Match' : 'Match Paused'}
            </h2>
            <p className="mt-1.5 text-sm text-[#E8E3D9]/70 font-mono-tabular">
              Player 1 {hud.p1Score} — {hud.p2Score} {p2Label}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onResume();
                }}
                className="w-full px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#111418] font-display text-base font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF7F0]"
              >
                Resume Match
              </button>
              {!isOnline && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRestart();
                  }}
                  className="w-full px-5 py-2.5 rounded-xl bg-[#242D38] hover:bg-[#2D3744] border border-[#E8E3D9]/12 text-[#FAF7F0] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  Restart Match
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTitle();
                }}
                className="w-full px-5 py-2.5 rounded-xl bg-transparent hover:bg-[#242D38]/70 text-[#E8E3D9]/75 hover:text-[#FAF7F0] text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                {isOnline ? 'Leave Match' : 'Back to Title'}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F59E0B]">
              Final Result
            </p>
            <h2 className={`mt-1 font-display text-3xl font-extrabold tracking-tight ${winnerAccent}`}>
              {winnerTitle}
            </h2>

            {/* 3 Tabular Stat Tiles */}
            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-[#13181F] border border-[#E8E3D9]/10 px-2.5 py-3">
                <div className="text-[11px] uppercase tracking-wider text-[#E8E3D9]/55">
                  Score
                </div>
                <div className="mt-1 font-mono-tabular text-lg font-bold text-[#FAF7F0]">
                  {hud.p1Score}-{hud.p2Score}
                </div>
              </div>
              <div className="rounded-xl bg-[#13181F] border border-[#E8E3D9]/10 px-2.5 py-3">
                <div className="text-[11px] uppercase tracking-wider text-[#E8E3D9]/55">
                  Time
                </div>
                <div className="mt-1 font-mono-tabular text-lg font-bold text-[#FAF7F0]">
                  {formatDuration(hud.elapsedSeconds)}
                </div>
              </div>
              <div className="rounded-xl bg-[#13181F] border border-[#E8E3D9]/10 px-2.5 py-3">
                <div className="text-[11px] uppercase tracking-wider text-[#E8E3D9]/55">
                  Top Speed
                </div>
                <div className="mt-1 font-mono-tabular text-lg font-bold text-[#FAF7F0]">
                  {hud.topPuckSpeed}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="w-full px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#111418] font-display text-base font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF7F0]"
              >
                {isOnline ? 'Rematch' : 'Play Again'}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTitle();
                }}
                className="w-full px-5 py-2.5 rounded-xl bg-[#242D38] hover:bg-[#2D3744] border border-[#E8E3D9]/12 text-[#FAF7F0] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                {isOnline ? 'Back to Lobby' : 'Back to Title'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
