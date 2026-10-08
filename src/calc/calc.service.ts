import { Injectable } from '@nestjs/common';
import { DEFAULT_TIER_LIMIT, Grade, PayType, Role, TAX_PER_MILLE, TaxType } from '../common/domain';
import { RateItemNotFoundException } from '../common/exceptions';

/** 단가표 버전 선택에 필요한 최소 형태 */
export interface RateTableLike {
  id: number;
  effectiveFrom: string;
}

/** 단가 칸(등급 × 지급유형 × 역할)의 최소 형태 */
export interface RateItemLike {
  id: number;
  grade: Grade;
  payType: PayType;
  role: Role;
  amount: number;
  amountAfter: number | null;
  tierLimit: number | null;
}

export interface CalcInput {
  /** null = 강사 미배정 → 단가 0 */
  grade: Grade | null;
  payType: PayType;
  role: Role;
  sessions: number;
  taxType: TaxType;
  items: readonly RateItemLike[];
}

export interface CalcResult {
  rateItemId: number | null;
  unitPrice: number;
  grossAmount: number;
  withholding: number;
  netAmount: number;
}

/**
 * 순수 계산 서비스. DB 에 닿지 않으며 원본 TutorPay `src/lib/calc.ts` 의 규칙을 옮겼다.
 *  - findRateTable : effective_from <= date 인 최신 버전
 *  - pickRateItem  : 등급 × 지급유형 × 역할 칸
 *  - grossOf       : tier_limit 차시까지 amount, 이후 amount_after (0.5 차시 비례)
 *  - netOf         : 세금 구분별 원천징수, 원 단위 절사
 */
@Injectable()
export class CalcService {
  findRateTable<T extends RateTableLike>(tables: readonly T[], date: string): T | undefined {
    let best: T | undefined;
    for (const t of tables) {
      if (t.effectiveFrom <= date && (!best || t.effectiveFrom > best.effectiveFrom)) best = t;
    }
    return best;
  }

  pickRateItem(
    items: readonly RateItemLike[],
    grade: Grade,
    payType: PayType,
    role: Role,
  ): RateItemLike | undefined {
    return items.find((i) => i.grade === grade && i.payType === payType && i.role === role);
  }

  grossOf(
    sessions: number,
    item: Pick<RateItemLike, 'amount' | 'amountAfter' | 'tierLimit'>,
  ): number {
    if (item.amountAfter === null) return Math.round(sessions * item.amount);
    const limit = item.tierLimit ?? DEFAULT_TIER_LIMIT;
    const first = Math.min(sessions, limit);
    const rest = Math.max(0, sessions - limit);
    return Math.round(first * item.amount + rest * item.amountAfter);
  }

  /** 세후 = floor(세전 × (1000 − 천분율) / 1000). 정수 연산으로 오차를 막고 원 단위 절사 */
  netOf(gross: number, taxType: TaxType): number {
    return Math.floor((gross * (1000 - TAX_PER_MILLE[taxType])) / 1000);
  }

  calculate(input: CalcInput): CalcResult {
    if (input.grade === null) {
      return { rateItemId: null, unitPrice: 0, grossAmount: 0, withholding: 0, netAmount: 0 };
    }
    const item = this.pickRateItem(input.items, input.grade, input.payType, input.role);
    if (!item) {
      throw new RateItemNotFoundException({
        grade: input.grade,
        payType: input.payType,
        role: input.role,
      });
    }
    const grossAmount = this.grossOf(input.sessions, item);
    const netAmount = this.netOf(grossAmount, input.taxType);
    return {
      rateItemId: item.id,
      unitPrice: item.amount,
      grossAmount,
      withholding: grossAmount - netAmount,
      netAmount,
    };
  }
}
