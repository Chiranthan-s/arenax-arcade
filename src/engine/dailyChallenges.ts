export type ChallengeSport = 'cricket' | 'carrom' | 'penalty' | 'chess' | 'hockey';

export interface DailyChallengeTemplate {
  id: string;
  title: string;
  description: string;
  kind: 'play_any' | 'win_any' | 'special_bonus' | 'win_sport';
  sport?: ChallengeSport;
  target: number;
  rewardPoints: number;
  sportLabel: string;
}

export interface DailyChallengeState extends DailyChallengeTemplate {
  progress: number;
  claimed: boolean;
}

const STORAGE_KEY_PREFIX = 'arenax_daily_challenges_v1';

const GENERAL_POOL: DailyChallengeTemplate[] = [
  {
    id: 'play_2_matches',
    title: 'Warm-Up Circuit',
    description: 'Complete 2 matches in any ArenaX sport.',
    kind: 'play_any',
    target: 2,
    rewardPoints: 50,
    sportLabel: 'Any Arena',
  },
  {
    id: 'play_3_matches',
    title: 'Marathon Competitor',
    description: 'Complete 3 matches across any arenas today.',
    kind: 'play_any',
    target: 3,
    rewardPoints: 70,
    sportLabel: 'Any Arena',
  },
  {
    id: 'win_2_matches',
    title: 'Double Victor',
    description: 'Win 2 matches in any sport today.',
    kind: 'win_any',
    target: 2,
    rewardPoints: 75,
    sportLabel: 'Any Arena',
  },
  {
    id: 'highlight_2',
    title: 'Highlight Reel',
    description: 'Score 2 bonus plays (Sixes, Queens, Top-Corners, Checkmates, or Lightning Goals).',
    kind: 'special_bonus',
    target: 2,
    rewardPoints: 65,
    sportLabel: 'Bonus Plays',
  },
];

const SPORT_POOL: DailyChallengeTemplate[] = [
  {
    id: 'win_cricket',
    title: 'Pitch Dominator',
    description: 'Win a match in Gully Clash Cricket.',
    kind: 'win_sport',
    sport: 'cricket',
    target: 1,
    rewardPoints: 60,
    sportLabel: 'Cricket',
  },
  {
    id: 'win_carrom',
    title: 'Striker Ace',
    description: 'Win a match in Neon Carrom Striker.',
    kind: 'win_sport',
    sport: 'carrom',
    target: 1,
    rewardPoints: 60,
    sportLabel: 'Carrom',
  },
  {
    id: 'win_penalty',
    title: 'Top-Bins Sniper',
    description: 'Win a shootout in Curve-Shot Penalty Duel.',
    kind: 'win_sport',
    sport: 'penalty',
    target: 1,
    rewardPoints: 60,
    sportLabel: 'Penalty',
  },
  {
    id: 'win_chess',
    title: 'Tactical Master',
    description: 'Win a game in Royal & Chaos Chess.',
    kind: 'win_sport',
    sport: 'chess',
    target: 1,
    rewardPoints: 65,
    sportLabel: 'Chess',
  },
  {
    id: 'win_hockey',
    title: 'Cyber-Rink Champion',
    description: 'Win a duel in Neon Air Hockey.',
    kind: 'win_sport',
    sport: 'hockey',
    target: 1,
    rewardPoints: 60,
    sportLabel: 'Air Hockey',
  },
];

function getTodayDateKey(): string {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateSeed(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getDailyTemplates(dateKey: string): DailyChallengeTemplate[] {
  const seed = hashDateSeed(dateKey);

  // Pick 1 general play/win quest, 1 highlight/win quest, and 1 sport quest
  const playOrWinOptions = GENERAL_POOL.filter((q) => q.kind === 'play_any');
  const secondOptions = GENERAL_POOL.filter((q) => q.kind === 'win_any' || q.kind === 'special_bonus');

  const q1 = playOrWinOptions[seed % playOrWinOptions.length];
  const q2 = secondOptions[(seed >>> 4) % secondOptions.length];
  const q3 = SPORT_POOL[(seed >>> 8) % SPORT_POOL.length];

  return [q1, q2, q3];
}

function buildStorageKey(profileId: string, dateKey: string): string {
  return `${STORAGE_KEY_PREFIX}_${profileId}_${dateKey}`;
}

function saveChallenges(profileId: string, dateKey: string, list: DailyChallengeState[]): void {
  try {
    localStorage.setItem(buildStorageKey(profileId, dateKey), JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function getDailyChallenges(profileId: string): DailyChallengeState[] {
  const dateKey = getTodayDateKey();
  const templates = getDailyTemplates(dateKey);

  try {
    const raw = localStorage.getItem(buildStorageKey(profileId, dateKey));
    if (raw) {
      const parsed = JSON.parse(raw) as Array<{ id: string; progress: number; claimed: boolean }>;
      if (Array.isArray(parsed)) {
        const merged = templates.map((tpl) => {
          const saved = parsed.find((p) => p.id === tpl.id);
          return {
            ...tpl,
            progress: saved ? Math.min(tpl.target, Math.max(0, Number(saved.progress) || 0)) : 0,
            claimed: Boolean(saved?.claimed),
          };
        });
        return merged;
      }
    }
  } catch {
    // Ignore malformed local data
  }

  const fresh: DailyChallengeState[] = templates.map((tpl) => ({
    ...tpl,
    progress: 0,
    claimed: false,
  }));
  saveChallenges(profileId, dateKey, fresh);
  return fresh;
}

export function recordDailyChallengeProgress(
  profileId: string,
  event: {
    sport: ChallengeSport;
    outcome: 'win' | 'draw' | 'loss';
    bonusCount?: number;
  }
): DailyChallengeState[] {
  const dateKey = getTodayDateKey();
  const current = getDailyChallenges(profileId);
  const bonus = Math.max(0, Math.floor(event.bonusCount || 0));

  const next = current.map((ch) => {
    if (ch.progress >= ch.target) return ch;
    let inc = 0;
    if (ch.kind === 'play_any') {
      inc = 1;
    } else if (ch.kind === 'win_any') {
      inc = event.outcome === 'win' ? 1 : 0;
    } else if (ch.kind === 'special_bonus') {
      inc = bonus;
    } else if (ch.kind === 'win_sport') {
      inc = event.outcome === 'win' && ch.sport === event.sport ? 1 : 0;
    }

    if (inc === 0) return ch;
    return {
      ...ch,
      progress: Math.min(ch.target, ch.progress + inc),
    };
  });

  saveChallenges(profileId, dateKey, next);
  return next;
}

export function claimDailyChallengeReward(
  profileId: string,
  challengeId: string
): { challenges: DailyChallengeState[]; awardedPoints: number } {
  const dateKey = getTodayDateKey();
  const current = getDailyChallenges(profileId);
  let awardedPoints = 0;

  const next = current.map((ch) => {
    if (ch.id === challengeId && ch.progress >= ch.target && !ch.claimed) {
      awardedPoints = ch.rewardPoints;
      return { ...ch, claimed: true };
    }
    return ch;
  });

  saveChallenges(profileId, dateKey, next);
  return { challenges: next, awardedPoints };
}
