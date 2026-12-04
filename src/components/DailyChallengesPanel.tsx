import React from 'react';
import { CheckCircle2, Flame, Gift, Sparkles } from 'lucide-react';
import { DailyChallengeState } from '../engine/dailyChallenges';

interface DailyChallengesPanelProps {
  challenges: DailyChallengeState[];
  onClaim: (challengeId: string) => void;
}

export const DailyChallengesPanel: React.FC<DailyChallengesPanelProps> = ({
  challenges,
  onClaim,
}) => {
  const claimedCount = challenges.filter((c) => c.claimed).length;
  const readyCount = challenges.filter((c) => c.progress >= c.target && !c.claimed).length;

  return (
    <section
      aria-label="Daily Arena Quests"
      className="glass-panel rounded-2xl p-5 shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F5C451]/40 bg-[#F5C451]/15 text-[#F5C451]">
            <Flame className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-white sm:text-2xl">
              Daily Arena Quests
            </h2>
            <p className="text-xs text-slate-300">
              Complete today&apos;s offline quests to boost your Arena Points &amp; Rank Tier.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {readyCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-200">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{readyCount} Ready to Claim</span>
            </span>
          )}
          <span className="font-mono-tabular rounded-md border border-white/10 bg-black/30 px-2.5 py-1 text-xs font-bold text-slate-200">
            {claimedCount} / {challenges.length} Done
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {challenges.map((ch) => {
          const isComplete = ch.progress >= ch.target;
          const pct = Math.min(100, Math.round((ch.progress / ch.target) * 100));

          return (
            <div
              key={ch.id}
              className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                ch.claimed
                  ? 'border-emerald-400/30 bg-emerald-500/10'
                  : isComplete
                    ? 'border-[#F5C451]/60 bg-[#F5C451]/10'
                    : 'border-white/10 bg-black/25'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold tracking-wide text-[#F5C451] uppercase">
                    {ch.sportLabel}
                  </span>
                  <span className="font-mono-tabular text-xs font-extrabold text-amber-200">
                    +{ch.rewardPoints} pts
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-bold text-white">{ch.title}</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{ch.description}</p>
              </div>

              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Progress</span>
                  <span className="font-mono-tabular font-bold text-white">
                    {ch.progress} / {ch.target}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/45">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      ch.claimed
                        ? 'bg-emerald-400'
                        : isComplete
                          ? 'bg-[#F5C451]'
                          : 'bg-cyan-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {ch.claimed ? (
                  <div className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reward Claimed</span>
                  </div>
                ) : isComplete ? (
                  <button
                    type="button"
                    onClick={() => onClaim(ch.id)}
                    className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#F5C451] px-3 text-xs font-extrabold text-[#051610] transition hover:bg-[#fbd472] active:scale-[0.98]"
                  >
                    <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Claim +{ch.rewardPoints} Pts</span>
                  </button>
                ) : (
                  <div className="inline-flex min-h-[36px] w-full items-center justify-center rounded-lg border border-white/10 bg-white/5 px-3 text-[11px] font-semibold text-slate-400">
                    In Progress
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
