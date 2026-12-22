import { useEffect, useState, type CSSProperties } from 'react';
import type { ReactionType } from '../../shared/types';

export interface SparkleTrigger {
  id: number;
  kind: 'cheerA' | 'cheerB' | 'six' | 'four' | 'wicket' | 'vote' | ReactionType;
  color?: string;
}

const PARTICLES_BY_KIND: Record<SparkleTrigger['kind'], string[]> = {
  cheerA: ['🔥', '⚡', '🏏', '✨', '💙'],
  cheerB: ['🔥', '⚡', '🏏', '✨', '💜'],
  six: ['6️⃣', '🚀', '💥', '🔥', '✨'],
  four: ['4️⃣', '⚡', '💥', '✨'],
  wicket: ['🎯', '💥', '🔥', '⚡'],
  vote: ['✅', '✨', '⚡'],
  fire: ['🔥', '🔥', '⚡', '✨'],
  sixer: ['🚀', '6️⃣', '💥', '🔥'],
  clap: ['👏', '🙌', '✨', '🏏'],
  clutch: ['😱', '⚡', '💎', '🔥'],
};

const OFFSETS = [
  { tx: '-28px', rot: '-14deg' },
  { tx: '-10px', rot: '10deg' },
  { tx: '12px', rot: '-8deg' },
  { tx: '28px', rot: '16deg' },
  { tx: '0px', rot: '-12deg' },
];

interface SparkleBurstProps {
  trigger: SparkleTrigger | null;
}

export function SparkleBurst({ trigger }: SparkleBurstProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!trigger) return;
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 900);
    return () => window.clearTimeout(timer);
  }, [trigger]);

  if (!trigger || !visible) return null;

  const symbols = PARTICLES_BY_KIND[trigger.kind];

  return (
    <div
      key={trigger.id}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-16 z-50 flex justify-center overflow-visible"
    >
      <div className="relative h-24 w-72">
        {symbols.map((sym, i) => {
          const leftPct = 15 + i * 17;
          const delayMs = i * 40;
          const offset = OFFSETS[i % OFFSETS.length]!;
          return (
            <span
              key={`${trigger.id}-${i}`}
              className="cp-sparkle-particle absolute bottom-0 text-lg sm:text-xl select-none"
              style={
                {
                  left: `${leftPct}%`,
                  animationDelay: `${delayMs}ms`,
                  '--cp-tx': offset.tx,
                  '--cp-rot': offset.rot,
                  textShadow: trigger.color ? `0 0 12px ${trigger.color}` : undefined,
                } as CSSProperties
              }
            >
              {sym}
            </span>
          );
        })}
      </div>
    </div>
  );
}
