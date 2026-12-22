import { useEffect, useState } from 'react';
import type { ReactionType } from '../../shared/types';

export interface SparkleTrigger {
  id: number;
  kind: 'cheerA' | 'cheerB' | 'six' | 'four' | 'wicket' | 'vote' | ReactionType;
  color?: string;
}

const PARTICLES_BY_KIND: Record<SparkleTrigger['kind'], string[]> = {
  cheerA: ['✨', '🔥', '💙', '⚡', '🏏'],
  cheerB: ['✨', '🔥', '💜', '⚡', '🏏'],
  six: ['💥', '✨', '6️⃣', '🔥', '🚀'],
  four: ['✨', '4️⃣', '⚡', '🏏'],
  wicket: ['🎯', '🔥', '⚡', '💥'],
  vote: ['✨', '⚡', '✅'],
  fire: ['🔥', '✨', '🔥', '⚡'],
  sixer: ['🚀', '6️⃣', '💥', '✨'],
  clap: ['👏', '✨', '🙌', '🏏'],
  clutch: ['😱', '⚡', '💎', '✨'],
};

interface SparkleBurstProps {
  trigger: SparkleTrigger | null;
}

export function SparkleBurst({ trigger }: SparkleBurstProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!trigger) return;
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 850);
    return () => window.clearTimeout(timer);
  }, [trigger]);

  if (!trigger || !visible) return null;

  const symbols = PARTICLES_BY_KIND[trigger.kind];

  return (
    <div
      key={trigger.id}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-12 z-50 flex justify-center overflow-visible"
    >
      <div className="relative h-20 w-72">
        {symbols.map((sym, i) => {
          const leftPct = 12 + i * 18;
          const delayMs = i * 45;
          return (
            <span
              key={`${trigger.id}-${i}`}
              className="cp-sparkle-particle absolute bottom-0 text-base sm:text-lg select-none"
              style={{
                left: `${leftPct}%`,
                animationDelay: `${delayMs}ms`,
                textShadow: trigger.color ? `0 0 12px ${trigger.color}` : undefined,
              }}
            >
              {sym}
            </span>
          );
        })}
      </div>
    </div>
  );
}
