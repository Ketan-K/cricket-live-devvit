import { redis } from '@devvit/web/server';
import type { GoldSku } from '../../shared/types';

const PAYMENTS_FLAG_KEY = 'config:payments_enabled';

const GOLD_SKU_CATALOG: GoldSku[] = [
  {
    sku: 'supporter_badge',
    name: 'Match Supporter Badge',
    description: 'Golden cricket badge shown in the Fan Dugout for this match.',
    goldCost: 50,
  },
  {
    sku: 'dugout_shoutout',
    name: 'Pinned Dugout Shoutout',
    description: 'Highlight your team cheer in the live Fan Dugout.',
    goldCost: 100,
  },
  {
    sku: 'mvp_power_boost',
    name: 'Super Fan MVP Boost',
    description: 'Golden celebration burst for your Player of the Match pick.',
    goldCost: 50,
  },
];

/**
 * Isolated @devvit/payments service.
 * Feature-flagged behind `config:payments_enabled` (default: false)
 * until Stripe verification and Reddit SKU review are approved.
 */
export class GoldService {
  static async isPaymentsEnabled(): Promise<boolean> {
    const val = await redis.get(PAYMENTS_FLAG_KEY);
    return val === 'true';
  }

  static getCatalog(): GoldSku[] {
    return GOLD_SKU_CATALOG;
  }
}
