import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Cpu, RotateCcw, Sparkles, Trophy, Users, Zap } from 'lucide-react';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { MatchPointsBanner } from '../components/MatchPointsBanner';
import { WhatsAppChallengeButton } from '../components/WhatsAppChallengeButton';
import { MatchPointsBreakdown } from '../engine/rankings';
import { soundFX } from '../engine/soundFX';

interface AirHockeyGameProps {
  playerName: string;
  countryFlag: string;
  hockeyWins: number;
  onMatchComplete: (res: {
    outcome: 'win' | 'loss';
    lightningGoals: number;
  }) => MatchPointsBreakdown;
  onBackToHub: () => void;
}

type OpponentMode = 'ai' | '2p';
type AiDifficulty = 'easy' | 'medium' | 'hard';
type TargetScore = 5 | 7;
type MatchPhase = 'setup' | 'playing' | 'gameover';

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

interface BumperOrb {
  x: number;
  y: number;
  radius: number;
  remainingSec: number;
  pulse: number;
}

const LOGICAL_W = 420;
const LOGICAL_H = 640;
const WALL = 18;
const CORNER_R = 44;
const GOAL_W = 148;
const GOAL_LEFT = (LOGICAL_W - GOAL_W) / 2;
const GOAL_RIGHT = (LOGICAL_W + GOAL_W) / 2;
const MALLET_R = 26;
const PUCK_R = 16;

export const AirHockeyGame: React.FC<AirHockeyGameProps> = ({
  playerName,
  countryFlag,
  hockeyWins,
  onMatchComplete,
  onBackToHub,
}) => {
  const [mode, setMode] = useState<OpponentMode>('ai');
  const [difficulty, setDifficulty] = useState<AiDifficulty>('medium');
  const [targetScore, setTargetScore] = useState<TargetScore>(5);
  const [turboMode, setTurboMode] = useState<boolean>(true);
  const [phase, setPhase] = useState<MatchPhase>('setup');

  const [p1Score, setP1Score] = useState(0);
  const [p2Score, setP2Score] = useState(0);
  const [lightningGoals, setLightningGoals] = useState(0);
  const [topSpeedKmh, setTopSpeedKmh] = useState(0);
  const [goalBanner, setGoalBanner] = useState<string | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const [pointsBreakdown, setPointsBreakdown] = useState<MatchPointsBreakdown | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const matchReportedRef = useRef(false);

  // Mutable high-frequency physics state
  const simRef = useRef({
    puck: { x: LOGICAL_W / 2, y: LOGICAL_H / 2, vx: 0, vy: 0 },
    trail: [] as Array<{ x: number; y: number }>,
    p1: { x: LOGICAL_W / 2, y: LOGICAL_H - 92, vx: 0, vy: 0, targetX: LOGICAL_W / 2, targetY: LOGICAL_H - 92 },
    p2: { x: LOGICAL_W / 2, y: 92, vx: 0, vy: 0, targetX: LOGICAL_W / 2, targetY: 92 },
    sparks: [] as SparkParticle[],
    bumper: null as BumperOrb | null,
    bumperCooldown: 6.5,
    faceoffTimer: 0,
    pauseAfterGoal: 0,
    p1Score: 0,
    p2Score: 0,
    lightningGoals: 0,
    maxSpeed: 0,
    running: false,
  });

  const activePointersRef = useRef<Map<number, 'bottom' | 'top'>>(new Map());

  const resetRound = useCallback((serveToward: 'top' | 'bottom' | 'center') => {
    const s = simRef.current;
    const offsetY = serveToward === 'top' ? -46 : serveToward === 'bottom' ? 46 : 0;
    s.puck = {
      x: LOGICAL_W / 2 + (Math.random() - 0.5) * 14,
      y: LOGICAL_H / 2 + offsetY,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 0,
    };
    s.trail = [];
    s.p1.x = LOGICAL_W / 2;
    s.p1.y = LOGICAL_H - 92;
    s.p1.targetX = LOGICAL_W / 2;
    s.p1.targetY = LOGICAL_H - 92;
    s.p1.vx = 0;
    s.p1.vy = 0;

    s.p2.x = LOGICAL_W / 2;
    s.p2.y = 92;
    s.p2.targetX = LOGICAL_W / 2;
    s.p2.targetY = 92;
    s.p2.vx = 0;
    s.p2.vy = 0;
    s.faceoffTimer = 0;
  }, []);

  const startMatch = useCallback(() => {
    soundFX.playTap();
    matchReportedRef.current = false;
    activePointersRef.current.clear();

    const s = simRef.current;
    s.p1Score = 0;
    s.p2Score = 0;
    s.lightningGoals = 0;
    s.maxSpeed = 0;
    s.sparks = [];
    s.bumper = null;
    s.bumperCooldown = 5.5;
    s.pauseAfterGoal = 0;
    s.running = true;

    resetRound('center');

    setP1Score(0);
    setP2Score(0);
    setLightningGoals(0);
    setTopSpeedKmh(0);
    setGoalBanner(null);
    setPointsBreakdown(null);
    setPhase('playing');
  }, [resetRound]);

  const spawnSparks = (x: number, y: number, color: string, count: number) => {
    const s = simRef.current;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 5.2;
      s.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        life: 0,
        maxLife: 18 + Math.random() * 14,
        size: 2 + Math.random() * 2.5,
      });
    }
    if (s.sparks.length > 140) {
      s.sparks.splice(0, s.sparks.length - 140);
    }
  };

  // Report match outcome cleanly when gameover reached
  useEffect(() => {
    if (phase !== 'gameover' || matchReportedRef.current) return;
    matchReportedRef.current = true;
    const playerWon = p1Score > p2Score;
    if (playerWon) {
      soundFX.playVictoryFanfare();
      setConfettiKey((k) => k + 1);
    } else {
      soundFX.playDefeatBuzzer();
    }
    const breakdown = onMatchComplete({
      outcome: playerWon ? 'win' : 'loss',
      lightningGoals: mode === 'ai' ? lightningGoals : 0,
    });
    setPointsBreakdown(breakdown);
  }, [phase, p1Score, p2Score, lightningGoals, mode, onMatchComplete]);

  // Main 60fps simulation & canvas render loop
  useEffect(() => {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;

    let rafId = 0;
    let lastTs = performance.now();
    let soundWallCooldown = 0;
    let soundHitCooldown = 0;

    const clampMallet = (x: number, y: number, half: 'bottom' | 'top') => {
      const minX = WALL + MALLET_R;
      const maxX = LOGICAL_W - WALL - MALLET_R;
      const minY = half === 'bottom' ? LOGICAL_H / 2 + MALLET_R + 3 : WALL + MALLET_R;
      const maxY = half === 'bottom' ? LOGICAL_H - WALL - MALLET_R : LOGICAL_H / 2 - MALLET_R - 3;
      return {
        x: Math.max(minX, Math.min(maxX, x)),
        y: Math.max(minY, Math.min(maxY, y)),
      };
    };

    const collideMalletWithPuck = (
      m: { x: number; y: number; vx: number; vy: number },
      color: string
    ) => {
      const s = simRef.current;
      const dx = s.puck.x - m.x;
      const dy = s.puck.y - m.y;
      const dist = Math.hypot(dx, dy);
      const minDist = MALLET_R + PUCK_R;
      if (dist < minDist && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        // Separate overlap
        s.puck.x = m.x + nx * (minDist + 0.6);
        s.puck.y = m.y + ny * (minDist + 0.6);

        const rvx = s.puck.vx - m.vx;
        const rvy = s.puck.vy - m.vy;
        const velAlongNormal = rvx * nx + rvy * ny;

        if (velAlongNormal < 0) {
          const restitution = 0.92;
          const j = -(1 + restitution) * velAlongNormal;
          s.puck.vx += j * nx + m.vx * 0.35;
          s.puck.vy += j * ny + m.vy * 0.35;
        } else {
          // Mallet pushed gently from behind
          s.puck.vx += nx * 3.8 + m.vx * 0.5;
          s.puck.vy += ny * 3.8 + m.vy * 0.5;
        }

        const speed = Math.hypot(s.puck.vx, s.puck.vy);
        if (speed > s.maxSpeed) {
          s.maxSpeed = speed;
          setTopSpeedKmh(Math.round(speed * 8.4));
        }

        if (soundHitCooldown <= 0) {
          soundFX.playAirHockeyHit(Math.min(1.3, 0.45 + speed / 14));
          soundHitCooldown = 0.045;
        }
        spawnSparks(m.x + nx * MALLET_R, m.y + ny * MALLET_R, color, 8);
      }
    };

    const stepPhysics = (dtSec: number) => {
      const s = simRef.current;
      if (!s.running) return;

      if (soundWallCooldown > 0) soundWallCooldown -= dtSec;
      if (soundHitCooldown > 0) soundHitCooldown -= dtSec;

      if (s.pauseAfterGoal > 0) {
        s.pauseAfterGoal -= dtSec;
        if (s.pauseAfterGoal <= 0) {
          setGoalBanner(null);
        }
      } else {
        s.faceoffTimer += dtSec;
      }

      // Turbo Power-Rink Bumper spawning
      if (turboMode && s.pauseAfterGoal <= 0) {
        if (s.bumper) {
          s.bumper.remainingSec -= dtSec;
          s.bumper.pulse += dtSec * 5;
          if (s.bumper.remainingSec <= 0) {
            s.bumper = null;
            s.bumperCooldown = 7.5;
          }
        } else {
          s.bumperCooldown -= dtSec;
          if (s.bumperCooldown <= 0) {
            const lane = [-95, 0, 95][Math.floor(Math.random() * 3)];
            s.bumper = {
              x: LOGICAL_W / 2 + lane,
              y: LOGICAL_H / 2,
              radius: 17,
              remainingSec: 7.5,
              pulse: 0,
            };
          }
        }
      }

      const scale = dtSec * 60;

      // Update P1 mallet smoothly toward pointer target
      const prevP1X = s.p1.x;
      const prevP1Y = s.p1.y;
      const cP1 = clampMallet(s.p1.targetX, s.p1.targetY, 'bottom');
      s.p1.x += (cP1.x - s.p1.x) * Math.min(1, 0.52 * scale);
      s.p1.y += (cP1.y - s.p1.y) * Math.min(1, 0.52 * scale);
      s.p1.vx = (s.p1.x - prevP1X) / Math.max(0.4, scale);
      s.p1.vy = (s.p1.y - prevP1Y) / Math.max(0.4, scale);

      // Update P2 or Smart AI mallet
      const prevP2X = s.p2.x;
      const prevP2Y = s.p2.y;
      if (mode === '2p') {
        const cP2 = clampMallet(s.p2.targetX, s.p2.targetY, 'top');
        s.p2.x += (cP2.x - s.p2.x) * Math.min(1, 0.52 * scale);
        s.p2.y += (cP2.y - s.p2.y) * Math.min(1, 0.52 * scale);
      } else {
        // Smart AI decision
        const maxAiSpeed = difficulty === 'easy' ? 3.5 : difficulty === 'medium' ? 5.8 : 8.5;
        let goalTargetX = LOGICAL_W / 2;
        let goalTargetY = 82;

        if (s.puck.y < LOGICAL_H / 2 - 12 && s.puck.y > WALL + PUCK_R) {
          // Attack puck if in front of AI or defend behind it
          if (s.puck.y > s.p2.y - 6) {
            goalTargetX = s.puck.x + (s.puck.x < LOGICAL_W / 2 ? -6 : 6);
            goalTargetY = Math.min(LOGICAL_H / 2 - MALLET_R - 6, s.puck.y + 10);
          } else {
            // Puck got behind AI toward AI goal! Circle around safely without own-goaling
            const dodgeX = s.puck.x > LOGICAL_W / 2 ? s.puck.x - 56 : s.puck.x + 56;
            goalTargetX = Math.max(WALL + MALLET_R, Math.min(LOGICAL_W - WALL - MALLET_R, dodgeX));
            goalTargetY = WALL + MALLET_R + 8;
          }
        } else {
          // Defend goal crease tracking puck X
          const trackRatio = difficulty === 'easy' ? 0.35 : difficulty === 'medium' ? 0.62 : 0.85;
          goalTargetX = LOGICAL_W / 2 + (s.puck.x - LOGICAL_W / 2) * trackRatio;
          goalTargetX = Math.max(GOAL_LEFT + 10, Math.min(GOAL_RIGHT - 10, goalTargetX));
          goalTargetY = difficulty === 'hard' ? 92 : 76;
        }

        const clampedAi = clampMallet(goalTargetX, goalTargetY, 'top');
        const adx = clampedAi.x - s.p2.x;
        const ady = clampedAi.y - s.p2.y;
        const adist = Math.hypot(adx, ady);
        const step = Math.min(adist, maxAiSpeed * scale);
        if (adist > 0.5) {
          s.p2.x += (adx / adist) * step;
          s.p2.y += (ady / adist) * step;
        }
      }
      s.p2.vx = (s.p2.x - prevP2X) / Math.max(0.4, scale);
      s.p2.vy = (s.p2.y - prevP2Y) / Math.max(0.4, scale);

      // Sub-stepped puck physics
      if (s.pauseAfterGoal <= 0) {
        const subSteps = 3;
        const subScale = scale / subSteps;

        for (let step = 0; step < subSteps; step++) {
          s.puck.x += s.puck.vx * subScale;
          s.puck.y += s.puck.vy * subScale;

          // Friction
          const friction = Math.pow(0.9965, subScale);
          s.puck.vx *= friction;
          s.puck.vy *= friction;

          // Clamp max speed
          const maxCap = turboMode ? 20.5 : 18.0;
          const spd = Math.hypot(s.puck.vx, s.puck.vy);
          if (spd > maxCap) {
            s.puck.vx = (s.puck.vx / spd) * maxCap;
            s.puck.vy = (s.puck.vy / spd) * maxCap;
          }

          // Collide with both mallets
          collideMalletWithPuck(s.p1, '#22d3ee');
          collideMalletWithPuck(s.p2, '#f472b6');

          // Collide with Turbo Energy Bumper
          if (s.bumper) {
            const bdx = s.puck.x - s.bumper.x;
            const bdy = s.puck.y - s.bumper.y;
            const bdist = Math.hypot(bdx, bdy);
            const bMin = s.bumper.radius + PUCK_R;
            if (bdist < bMin && bdist > 0.001) {
              const nx = bdx / bdist;
              const ny = bdy / bdist;
              s.puck.x = s.bumper.x + nx * (bMin + 1);
              s.puck.y = s.bumper.y + ny * (bMin + 1);
              const dot = s.puck.vx * nx + s.puck.vy * ny;
              s.puck.vx = (s.puck.vx - 2 * dot * nx) * 1.16;
              s.puck.vy = (s.puck.vy - 2 * dot * ny) * 1.16;
              if (soundWallCooldown <= 0) {
                soundFX.playAirHockeyWall(1.2);
                soundWallCooldown = 0.06;
              }
              spawnSparks(s.bumper.x + nx * s.bumper.radius, s.bumper.y + ny * s.bumper.radius, '#F5C451', 10);
            }
          }

          // Rounded corner arcs so puck never gets stuck in 90-degree corners
          const corners = [
            { cx: WALL + CORNER_R, cy: WALL + CORNER_R, qx: -1, qy: -1 },
            { cx: LOGICAL_W - WALL - CORNER_R, cy: WALL + CORNER_R, qx: 1, qy: -1 },
            { cx: WALL + CORNER_R, cy: LOGICAL_H - WALL - CORNER_R, qx: -1, qy: 1 },
            { cx: LOGICAL_W - WALL - CORNER_R, cy: LOGICAL_H - WALL - CORNER_R, qx: 1, qy: 1 },
          ];
          let hitCorner = false;
          for (const c of corners) {
            const inCornerQuadrant =
              (c.qx < 0 ? s.puck.x < c.cx : s.puck.x > c.cx) &&
              (c.qy < 0 ? s.puck.y < c.cy : s.puck.y > c.cy);
            if (inCornerQuadrant) {
              const cdx = s.puck.x - c.cx;
              const cdy = s.puck.y - c.cy;
              const cdist = Math.hypot(cdx, cdy);
              const maxDist = CORNER_R - PUCK_R;
              if (cdist > maxDist && cdist > 0.001) {
                hitCorner = true;
                const nx = -cdx / cdist;
                const ny = -cdy / cdist;
                s.puck.x = c.cx + (cdx / cdist) * maxDist;
                s.puck.y = c.cy + (cdy / cdist) * maxDist;
                const dot = s.puck.vx * nx + s.puck.vy * ny;
                if (dot < 0) {
                  s.puck.vx = (s.puck.vx - 2 * dot * nx) * 0.94;
                  s.puck.vy = (s.puck.vy - 2 * dot * ny) * 0.94;
                  if (soundWallCooldown <= 0) {
                    soundFX.playAirHockeyWall(Math.min(1, Math.hypot(s.puck.vx, s.puck.vy) / 12));
                    soundWallCooldown = 0.05;
                  }
                }
              }
            }
          }

          // Side walls
          if (!hitCorner) {
            if (s.puck.x - PUCK_R < WALL) {
              s.puck.x = WALL + PUCK_R;
              s.puck.vx = Math.abs(s.puck.vx) * 0.94;
              if (soundWallCooldown <= 0) {
                soundFX.playAirHockeyWall(Math.min(1, Math.abs(s.puck.vx) / 10));
                soundWallCooldown = 0.05;
              }
              spawnSparks(WALL, s.puck.y, '#38bdf8', 4);
            } else if (s.puck.x + PUCK_R > LOGICAL_W - WALL) {
              s.puck.x = LOGICAL_W - WALL - PUCK_R;
              s.puck.vx = -Math.abs(s.puck.vx) * 0.94;
              if (soundWallCooldown <= 0) {
                soundFX.playAirHockeyWall(Math.min(1, Math.abs(s.puck.vx) / 10));
                soundWallCooldown = 0.05;
              }
              spawnSparks(LOGICAL_W - WALL, s.puck.y, '#38bdf8', 4);
            }
          }

          // Goal posts (small solid circles at goal lips)
          const posts = [
            { x: GOAL_LEFT, y: WALL },
            { x: GOAL_RIGHT, y: WALL },
            { x: GOAL_LEFT, y: LOGICAL_H - WALL },
            { x: GOAL_RIGHT, y: LOGICAL_H - WALL },
          ];
          for (const post of posts) {
            const pdx = s.puck.x - post.x;
            const pdy = s.puck.y - post.y;
            const pdist = Math.hypot(pdx, pdy);
            const minP = PUCK_R + 5;
            if (pdist < minP && pdist > 0.001) {
              const nx = pdx / pdist;
              const ny = pdy / pdist;
              s.puck.x = post.x + nx * minP;
              s.puck.y = post.y + ny * minP;
              const dot = s.puck.vx * nx + s.puck.vy * ny;
              if (dot < 0) {
                s.puck.vx = (s.puck.vx - 2 * dot * nx) * 0.92;
                s.puck.vy = (s.puck.vy - 2 * dot * ny) * 0.92;
                soundFX.playAirHockeyWall(0.9);
                spawnSparks(post.x, post.y, '#F5C451', 6);
              }
            }
          }

          // Top & Bottom Walls / Goal Detection
          const inGoalX = s.puck.x > GOAL_LEFT + PUCK_R * 0.35 && s.puck.x < GOAL_RIGHT - PUCK_R * 0.35;

          if (!inGoalX) {
            if (!hitCorner && s.puck.y - PUCK_R < WALL) {
              s.puck.y = WALL + PUCK_R;
              s.puck.vy = Math.abs(s.puck.vy) * 0.94;
              if (soundWallCooldown <= 0) {
                soundFX.playAirHockeyWall(Math.min(1, Math.abs(s.puck.vy) / 10));
                soundWallCooldown = 0.05;
              }
            } else if (!hitCorner && s.puck.y + PUCK_R > LOGICAL_H - WALL) {
              s.puck.y = LOGICAL_H - WALL - PUCK_R;
              s.puck.vy = -Math.abs(s.puck.vy) * 0.94;
              if (soundWallCooldown <= 0) {
                soundFX.playAirHockeyWall(Math.min(1, Math.abs(s.puck.vy) / 10));
                soundWallCooldown = 0.05;
              }
            }
          } else {
            // Check goal scored!
            if (s.puck.y < WALL - PUCK_R * 0.3) {
              // Player 1 scored!
              const goalSpeed = Math.hypot(s.puck.vx, s.puck.vy);
              const isLightning = s.faceoffTimer <= 3.5 || goalSpeed >= 12.2;
              s.p1Score += 1;
              if (isLightning) {
                s.lightningGoals += 1;
                setLightningGoals(s.lightningGoals);
              }
              setP1Score(s.p1Score);
              soundFX.playGoalHorn();
              spawnSparks(s.puck.x, WALL, '#22d3ee', 26);

              if (s.p1Score >= targetScore) {
                s.running = false;
                setPhase('gameover');
              } else {
                setGoalBanner(isLightning ? 'LIGHTNING GOAL! +25 Bonus' : `${playerName} Scores!`);
                s.pauseAfterGoal = 1.15;
                resetRound('top');
              }
              break;
            } else if (s.puck.y > LOGICAL_H - WALL + PUCK_R * 0.3) {
              // AI / P2 scored!
              s.p2Score += 1;
              setP2Score(s.p2Score);
              soundFX.playGoalHorn();
              spawnSparks(s.puck.x, LOGICAL_H - WALL, '#f472b6', 26);

              if (s.p2Score >= targetScore) {
                s.running = false;
                setPhase('gameover');
              } else {
                setGoalBanner(mode === 'ai' ? 'Cyber AI Scores!' : 'Player 2 Scores!');
                s.pauseAfterGoal = 1.15;
                resetRound('bottom');
              }
              break;
            }
          }
        }

        // Record trail
        s.trail.push({ x: s.puck.x, y: s.puck.y });
        if (s.trail.length > 12) s.trail.shift();
      }

      // Update sparks
      for (let i = s.sparks.length - 1; i >= 0; i--) {
        const sp = s.sparks[i];
        sp.x += sp.vx * scale;
        sp.y += sp.vy * scale;
        sp.vx *= 0.94;
        sp.vy *= 0.94;
        sp.life += scale;
        if (sp.life >= sp.maxLife) {
          s.sparks.splice(i, 1);
        }
      }
    };

    const drawRink = () => {
      const s = simRef.current;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Ice slate surface
      const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      bgGrad.addColorStop(0, '#07101f');
      bgGrad.addColorStop(0.5, '#0b182c');
      bgGrad.addColorStop(1, '#061120');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Subtle ice grid texture
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = 42; gx < LOGICAL_W; gx += 42) {
        ctx.beginPath();
        ctx.moveTo(gx, WALL);
        ctx.lineTo(gx, LOGICAL_H - WALL);
        ctx.stroke();
      }
      for (let gy = 48; gy < LOGICAL_H; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(WALL, gy);
        ctx.lineTo(LOGICAL_W - WALL, gy);
        ctx.stroke();
      }

      // Center line & center circle
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(WALL, LOGICAL_H / 2);
      ctx.lineTo(LOGICAL_W - WALL, LOGICAL_H / 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(LOGICAL_W / 2, LOGICAL_H / 2, 58, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.beginPath();
      ctx.arc(LOGICAL_W / 2, LOGICAL_H / 2, 6, 0, Math.PI * 2);
      ctx.fill();

      // Goal Creases
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(LOGICAL_W / 2, WALL, GOAL_W / 2, 0, Math.PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.beginPath();
      ctx.arc(LOGICAL_W / 2, LOGICAL_H - WALL, GOAL_W / 2, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Outer neon rink border with goal cutouts
      ctx.lineWidth = 4;
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = '#38bdf8';

      // Left & Right wall + corner segments (top goal gap, bottom goal gap)
      ctx.beginPath();
      // Top-left from goal post to left corner
      ctx.moveTo(GOAL_LEFT, WALL);
      ctx.lineTo(WALL + CORNER_R, WALL);
      ctx.arcTo(WALL, WALL, WALL, WALL + CORNER_R, CORNER_R);
      ctx.lineTo(WALL, LOGICAL_H - WALL - CORNER_R);
      ctx.arcTo(WALL, LOGICAL_H - WALL, WALL + CORNER_R, LOGICAL_H - WALL, CORNER_R);
      ctx.lineTo(GOAL_LEFT, LOGICAL_H - WALL);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(GOAL_RIGHT, WALL);
      ctx.lineTo(LOGICAL_W - WALL - CORNER_R, WALL);
      ctx.arcTo(LOGICAL_W - WALL, WALL, LOGICAL_W - WALL, WALL + CORNER_R, CORNER_R);
      ctx.lineTo(LOGICAL_W - WALL, LOGICAL_H - WALL - CORNER_R);
      ctx.arcTo(
        LOGICAL_W - WALL,
        LOGICAL_H - WALL,
        LOGICAL_W - WALL - CORNER_R,
        LOGICAL_H - WALL,
        CORNER_R
      );
      ctx.lineTo(GOAL_RIGHT, LOGICAL_H - WALL);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Glowing goal slots
      ctx.fillStyle = 'rgba(244, 114, 182, 0.25)';
      ctx.fillRect(GOAL_LEFT, 0, GOAL_W, WALL);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.fillRect(GOAL_LEFT, LOGICAL_H - WALL, GOAL_W, WALL);

      // Goal posts
      [
        { x: GOAL_LEFT, y: WALL, c: '#f472b6' },
        { x: GOAL_RIGHT, y: WALL, c: '#f472b6' },
        { x: GOAL_LEFT, y: LOGICAL_H - WALL, c: '#22d3ee' },
        { x: GOAL_RIGHT, y: LOGICAL_H - WALL, c: '#22d3ee' },
      ].forEach((p) => {
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Turbo Energy Bumper
      if (s.bumper) {
        const pulseScale = 1 + Math.sin(s.bumper.pulse) * 0.12;
        ctx.save();
        ctx.shadowColor = '#F5C451';
        ctx.shadowBlur = 16;
        ctx.fillStyle = 'rgba(245, 196, 81, 0.24)';
        ctx.strokeStyle = '#F5C451';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(s.bumper.x, s.bumper.y, s.bumper.radius * pulseScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFE082';
        ctx.beginPath();
        ctx.arc(s.bumper.x, s.bumper.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Puck motion trail
      for (let i = 0; i < s.trail.length; i++) {
        const t = s.trail[i];
        const alpha = ((i + 1) / s.trail.length) * 0.28;
        const r = PUCK_R * ((i + 1) / s.trail.length) * 0.85;
        ctx.fillStyle = `rgba(245, 196, 81, ${alpha})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Puck
      ctx.save();
      ctx.shadowColor = '#F5C451';
      ctx.shadowBlur = 14;
      const puckGrad = ctx.createRadialGradient(
        s.puck.x - 4,
        s.puck.y - 4,
        2,
        s.puck.x,
        s.puck.y,
        PUCK_R
      );
      puckGrad.addColorStop(0, '#FFF5C0');
      puckGrad.addColorStop(0.55, '#F5C451');
      puckGrad.addColorStop(1, '#B45309');
      ctx.fillStyle = puckGrad;
      ctx.beginPath();
      ctx.arc(s.puck.x, s.puck.y, PUCK_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // Draw Mallets
      const drawMallet = (m: { x: number; y: number }, primary: string, rim: string) => {
        ctx.save();
        ctx.shadowColor = primary;
        ctx.shadowBlur = 16;
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.arc(m.x, m.y, MALLET_R, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = rim;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Inner handle knob
        ctx.fillStyle = '#07101f';
        ctx.beginPath();
        ctx.arc(m.x, m.y, MALLET_R * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rim;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      };

      drawMallet(s.p2, '#db2777', '#fbcfe8');
      drawMallet(s.p1, '#0891b2', '#a5f3fc');

      // Impact sparks
      for (const sp of s.sparks) {
        const a = Math.max(0, 1 - sp.life / sp.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - lastTs) / 1000);
      lastTs = now;
      stepPhysics(dt);
      drawRink();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, mode, difficulty, targetScore, turboMode, playerName, resetRound]);

  // Multi-touch pointer handlers
  const toLogicalCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: LOGICAL_W / 2, y: LOGICAL_H / 2 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phase !== 'playing') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toLogicalCoords(e.clientX, e.clientY);
    const assigned: 'bottom' | 'top' =
      mode === '2p' && pt.y < LOGICAL_H / 2 ? 'top' : 'bottom';
    activePointersRef.current.set(e.pointerId, assigned);

    if (assigned === 'top') {
      simRef.current.p2.targetX = pt.x;
      simRef.current.p2.targetY = pt.y;
    } else {
      simRef.current.p1.targetX = pt.x;
      simRef.current.p1.targetY = pt.y;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phase !== 'playing') return;
    const assigned = activePointersRef.current.get(e.pointerId);
    // In vs AI mode on desktop, allow smooth hover mouse tracking if primary mouse or active drag
    if (!assigned) {
      if (mode === 'ai' && e.pointerType === 'mouse') {
        const pt = toLogicalCoords(e.clientX, e.clientY);
        simRef.current.p1.targetX = pt.x;
        simRef.current.p1.targetY = Math.max(LOGICAL_H / 2 + MALLET_R + 3, pt.y);
      }
      return;
    }
    const pt = toLogicalCoords(e.clientX, e.clientY);
    if (assigned === 'top') {
      simRef.current.p2.targetX = pt.x;
      simRef.current.p2.targetY = pt.y;
    } else {
      simRef.current.p1.targetX = pt.x;
      simRef.current.p1.targetY = pt.y;
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
  };

  const playerWon = p1Score > p2Score;
  const p2Label = mode === 'ai' ? `Cyber AI (${difficulty})` : 'Player 2';

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <ConfettiBurst triggerKey={confettiKey} intensity="win" />

      {/* Top Arena Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            soundFX.playTap();
            onBackToHub();
          }}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Hub</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="font-mono-tabular flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200">
            <Trophy className="h-3.5 w-3.5 text-[#F5C451]" aria-hidden="true" />
            <span>{hockeyWins} Rink Wins</span>
          </div>
          {phase === 'playing' && (
            <button
              type="button"
              onClick={startMatch}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/15"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restart</span>
            </button>
          )}
        </div>
      </div>

      {/* Setup Screen */}
      {phase === 'setup' && (
        <div className="glass-panel rounded-2xl p-6 shadow-2xl sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <p className="text-xs font-bold tracking-wider text-cyan-300 uppercase">
                Arena #5 · 60fps Multi-Touch Physics
              </p>
              <h1 className="font-display mt-1 text-3xl font-extrabold tracking-wide text-white sm:text-4xl">
                Neon Air Hockey: Cyber-Rink
              </h1>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                Flick, bank off rounded neon walls, and unleash Lightning Goals (+25 bonus pts)!
                Supports Smart AI duels and simultaneous 2-Player Split-Screen on one device.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {/* Mode Selection */}
            <div className="space-y-2.5">
              <span className="block text-xs font-bold tracking-wide text-slate-300 uppercase">
                Game Mode
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playTap();
                    setMode('ai');
                  }}
                  className={`flex min-h-[68px] flex-col items-start justify-center rounded-xl border p-3 text-left transition ${
                    mode === 'ai'
                      ? 'border-cyan-400 bg-cyan-500/20 text-white'
                      : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-sm font-bold">
                    <Cpu className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                    <span>vs Smart AI</span>
                  </div>
                  <span className="mt-0.5 text-[11px] text-slate-300">
                    Earns Arena Points
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundFX.playTap();
                    setMode('2p');
                  }}
                  className={`flex min-h-[68px] flex-col items-start justify-center rounded-xl border p-3 text-left transition ${
                    mode === '2p'
                      ? 'border-fuchsia-400 bg-fuchsia-500/20 text-white'
                      : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-sm font-bold">
                    <Users className="h-4 w-4 text-fuchsia-300" aria-hidden="true" />
                    <span>2P Split-Screen</span>
                  </div>
                  <span className="mt-0.5 text-[11px] text-slate-300">
                    Simultaneous touch duel
                  </span>
                </button>
              </div>
            </div>

            {/* Difficulty or Split-Screen Tip */}
            {mode === 'ai' ? (
              <div className="space-y-2.5">
                <span className="block text-xs font-bold tracking-wide text-slate-300 uppercase">
                  AI Reflex Level
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['easy', 'medium', 'hard'] as AiDifficulty[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        soundFX.playTap();
                        setDifficulty(lvl);
                      }}
                      className={`min-h-[48px] rounded-xl border px-3 text-xs font-bold capitalize transition ${
                        difficulty === lvl
                          ? 'border-cyan-400 bg-cyan-500/25 text-white'
                          : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-fuchsia-400/30 bg-fuchsia-500/10 p-3.5">
                <div className="text-xs font-bold text-fuchsia-200">
                  2-Player Face-to-Face Controls
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Player 1 controls the <strong>Cyan</strong> mallet on the bottom half. Player 2
                  controls the <strong>Magenta</strong> mallet on the top half using simultaneous
                  multi-touch!
                </p>
              </div>
            )}

            {/* Target Score */}
            <div className="space-y-2.5">
              <span className="block text-xs font-bold tracking-wide text-slate-300 uppercase">
                Target Goals
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {([5, 7] as TargetScore[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      soundFX.playTap();
                      setTargetScore(t);
                    }}
                    className={`min-h-[48px] rounded-xl border px-3 text-xs font-bold transition ${
                      targetScore === t
                        ? 'border-[#F5C451] bg-[#F5C451]/20 text-[#F5C451]'
                        : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    First to {t} Goals
                  </button>
                ))}
              </div>
            </div>

            {/* ArenaX Signature Twist */}
            <div className="space-y-2.5">
              <span className="block text-xs font-bold tracking-wide text-slate-300 uppercase">
                Rink Rules
              </span>
              <button
                type="button"
                onClick={() => {
                  soundFX.playTap();
                  setTurboMode((v) => !v);
                }}
                className={`flex min-h-[48px] w-full items-center justify-between rounded-xl border px-3.5 text-left transition ${
                  turboMode
                    ? 'border-amber-400/60 bg-amber-500/15 text-white'
                    : 'border-white/10 bg-black/25 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Sparkles
                    className={`h-4 w-4 ${turboMode ? 'text-[#F5C451]' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-xs font-bold">Turbo Energy Bumpers</div>
                    <div className="text-[11px] text-slate-400">
                      Periodic midfield speed-boost bumpers
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                    turboMode ? 'bg-[#F5C451] text-[#051610]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {turboMode ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={startMatch}
            className="mt-7 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-300 px-6 text-base font-extrabold text-[#04101d] shadow-lg transition hover:brightness-110 active:scale-[0.99]"
          >
            <Zap className="h-5 w-5" aria-hidden="true" />
            <span>Drop Puck — Start Match</span>
          </button>
        </div>
      )}

      {/* Active Rink HUD & Canvas */}
      {(phase === 'playing' || phase === 'gameover') && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,440px)_1fr]">
          {/* Rink Canvas Frame */}
          <div className="glass-panel mx-auto w-full max-w-[440px] rounded-2xl p-3 shadow-2xl">
            {/* Compact Score Header */}
            <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3.5 py-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" aria-hidden="true" />
                <span className="max-w-[110px] truncate text-xs font-bold text-white">
                  {countryFlag} {playerName}
                </span>
              </div>

              <div className="font-mono-tabular flex items-center gap-2 text-lg font-extrabold">
                <span className="text-cyan-300">{p1Score}</span>
                <span className="text-xs text-slate-500">:</span>
                <span className="text-fuchsia-300">{p2Score}</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="max-w-[110px] truncate text-xs font-bold text-slate-200">
                  {p2Label}
                </span>
                <span className="h-2.5 w-2.5 rounded-full bg-fuchsia-400" aria-hidden="true" />
              </div>
            </div>

            <div className="relative overflow-hidden rounded-xl border border-cyan-400/30 bg-[#060f1d]">
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                style={{ touchAction: 'none' }}
                className="block aspect-[420/640] w-full cursor-crosshair select-none"
                aria-label="Neon Air Hockey cyber rink"
              />

              {goalBanner && phase === 'playing' && (
                <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center">
                  <span className="font-display inline-block rounded-xl border border-[#F5C451]/60 bg-[#040c17]/90 px-4 py-2 text-2xl font-extrabold tracking-wide text-[#F5C451] shadow-2xl">
                    {goalBanner}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Live Telemetry or Match Result */}
          <div className="space-y-4">
            <div className="glass-panel rounded-2xl p-5 shadow-xl">
              <h2 className="font-display text-2xl font-bold tracking-wide text-white">
                {phase === 'gameover'
                  ? playerWon
                    ? `${playerName} Wins the Cyber-Rink!`
                    : `${p2Label} Wins!`
                  : 'Live Rink Telemetry'}
              </h2>

              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-cyan-300">Target</div>
                  <div className="font-mono-tabular mt-0.5 text-xl font-extrabold text-white">
                    {targetScore}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-[#F5C451]">Lightning ⚡</div>
                  <div className="font-mono-tabular mt-0.5 text-xl font-extrabold text-white">
                    {lightningGoals}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-fuchsia-300">Top Speed</div>
                  <div className="font-mono-tabular mt-0.5 text-xl font-extrabold text-white">
                    {topSpeedKmh}
                    <span className="ml-0.5 text-[10px] text-slate-400">km/h</span>
                  </div>
                </div>
              </div>

              {phase === 'playing' ? (
                <p className="mt-4 text-xs leading-relaxed text-slate-300">
                  {mode === 'ai'
                    ? 'Move your mouse or slide your thumb in the bottom half to strike the puck. Score within 3.5s of faceoff or fire a high-velocity laser for a +25 pt Lightning Goal!'
                    : 'Both players drag simultaneously in their half! First player to reach the target score wins the duel.'}
                </p>
              ) : (
                <div className="mt-5 space-y-4">
                  {mode === 'ai' ? (
                    <MatchPointsBanner breakdown={pointsBreakdown} />
                  ) : (
                    <div className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-xs text-slate-300">
                      Local 2P Split-Screen Match Complete · Switch to vs Smart AI to earn Arena
                      Points!
                    </div>
                  )}

                  <WhatsAppChallengeButton
                    username={playerName}
                    countryFlag={countryFlag}
                    gameTitle="Neon Air Hockey"
                    scoreSummary={`Final Score: ${p1Score} - ${p2Score} (${lightningGoals} Lightning Goal${lightningGoals === 1 ? '' : 's'} · ${topSpeedKmh} km/h peak)`}
                    scoreToBeat={`${p1Score} goals (${targetScore}-goal Cyber-Rink)`}
                  />

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={startMatch}
                      className="min-h-[46px] rounded-xl bg-cyan-400 px-4 text-sm font-extrabold text-[#04101d] transition hover:bg-cyan-300"
                    >
                      Play Again
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.playTap();
                        setPhase('setup');
                      }}
                      className="min-h-[46px] rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-bold text-white transition hover:bg-white/15"
                    >
                      Change Mode
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
