import { RateItemNotFoundException } from '../common/exceptions';
import { CalcService, RateItemLike } from './calc.service';

const item = (over: Partial<RateItemLike> = {}): RateItemLike => ({
  id: 1,
  grade: 'A',
  payType: 'IN_REGION',
  role: 'MAIN',
  amount: 50_000,
  amountAfter: 30_000,
  tierLimit: 2,
  ...over,
});

describe('CalcService', () => {
  const calc = new CalcService();

  describe('findRateTable', () => {
    const tables = [
      { id: 1, effectiveFrom: '2026-01-01' },
      { id: 2, effectiveFrom: '2026-07-01' },
      { id: 3, effectiveFrom: '2027-01-01' },
    ];

    it('returns the latest table whose effective_from <= date', () => {
      expect(calc.findRateTable(tables, '2026-09-15')?.id).toBe(2);
    });
    it('treats the effective date itself as included', () => {
      expect(calc.findRateTable(tables, '2026-07-01')?.id).toBe(2);
    });
    it('returns the first version the day before the next one starts', () => {
      expect(calc.findRateTable(tables, '2026-06-30')?.id).toBe(1);
    });
    it('returns undefined when the date precedes every version', () => {
      expect(calc.findRateTable(tables, '2025-12-31')).toBeUndefined();
    });
    it('does not depend on input ordering', () => {
      expect(calc.findRateTable([...tables].reverse(), '2026-03-01')?.id).toBe(1);
    });
    it('returns undefined for an empty list', () => {
      const none: typeof tables = [];
      expect(calc.findRateTable(none, '2026-03-01')).toBeUndefined();
    });
  });

  describe('pickRateItem', () => {
    const items = [
      item({ id: 1, grade: 'A', payType: 'IN_REGION', role: 'MAIN' }),
      item({ id: 2, grade: 'A', payType: 'IN_REGION', role: 'ASSISTANT' }),
      item({ id: 3, grade: 'S', payType: 'CENTER', role: 'MAIN' }),
    ];
    it('matches grade x payType x role', () => {
      expect(calc.pickRateItem(items, 'A', 'IN_REGION', 'ASSISTANT')?.id).toBe(2);
    });
    it('returns undefined when the combination is missing', () => {
      expect(calc.pickRateItem(items, 'B', 'IN_REGION', 'MAIN')).toBeUndefined();
    });
  });

  describe('grossOf (tier rule)', () => {
    it('flat rate when amountAfter is null', () => {
      expect(calc.grossOf(3, item({ amountAfter: null }))).toBe(150_000);
    });
    it('sessions below the tier limit use the base amount', () => {
      expect(calc.grossOf(1, item())).toBe(50_000);
    });
    it('sessions equal to the tier limit use only the base amount', () => {
      expect(calc.grossOf(2, item())).toBe(100_000);
    });
    it('sessions beyond the tier limit use amountAfter', () => {
      expect(calc.grossOf(3, item())).toBe(130_000);
    });
    it('0.5 session inside the tier is proportional', () => {
      expect(calc.grossOf(1.5, item())).toBe(75_000);
    });
    it('0.5 session beyond the tier is proportional to amountAfter', () => {
      expect(calc.grossOf(2.5, item())).toBe(115_000);
    });
    it('defaults tierLimit to 2 when null', () => {
      expect(calc.grossOf(3, item({ tierLimit: null }))).toBe(130_000);
    });
    it('honours a custom tierLimit', () => {
      expect(calc.grossOf(4, item({ tierLimit: 3 }))).toBe(180_000);
    });
    it('zero sessions gives zero', () => {
      expect(calc.grossOf(0, item())).toBe(0);
    });
    it('rounds to whole won', () => {
      expect(calc.grossOf(0.5, item({ amount: 33_333, amountAfter: null }))).toBe(16_667);
    });
  });

  describe('netOf (withholding)', () => {
    it('BUSINESS withholds 3.3%', () => {
      expect(calc.netOf(100_000, 'BUSINESS')).toBe(96_700);
    });
    it('OTHER withholds 8.8%', () => {
      expect(calc.netOf(100_000, 'OTHER')).toBe(91_200);
    });
    it('EXEMPT withholds nothing', () => {
      expect(calc.netOf(100_000, 'EXEMPT')).toBe(100_000);
    });
    it('truncates fractional won instead of rounding', () => {
      // 33333 * 0.967 = 32233.011 -> 32233 ; 33333 * 0.912 = 30399.696 -> 30399
      expect(calc.netOf(33_333, 'BUSINESS')).toBe(32_233);
      expect(calc.netOf(33_333, 'OTHER')).toBe(30_399);
    });
    it('uses integer arithmetic so floating point drift does not change the result', () => {
      // 110 * 0.967 = 106.37 -> 106
      expect(calc.netOf(110, 'BUSINESS')).toBe(106);
    });
    it('zero gross gives zero net', () => {
      expect(calc.netOf(0, 'OTHER')).toBe(0);
    });
  });

  describe('calculate', () => {
    const items = [
      item({ id: 10, grade: 'A', payType: 'IN_REGION', role: 'MAIN' }),
      item({
        id: 11,
        grade: 'A',
        payType: 'IN_REGION',
        role: 'ASSISTANT',
        amount: 35_000,
        amountAfter: null,
      }),
      item({
        id: 12,
        grade: 'RESEARCHER',
        payType: 'IN_REGION',
        role: 'MAIN',
        amount: 0,
        amountAfter: null,
      }),
    ];
    const base = { payType: 'IN_REGION', role: 'MAIN', items } as const;

    it('snapshots unit price, gross, withholding and net', () => {
      expect(calc.calculate({ ...base, grade: 'A', sessions: 3, taxType: 'BUSINESS' })).toEqual({
        rateItemId: 10,
        unitPrice: 50_000,
        grossAmount: 130_000,
        withholding: 4_290,
        netAmount: 125_710,
      });
    });
    it('applies OTHER tax on a tiered amount', () => {
      const r = calc.calculate({ ...base, grade: 'A', sessions: 2.5, taxType: 'OTHER' });
      expect(r.grossAmount).toBe(115_000);
      expect(r.netAmount).toBe(104_880);
      expect(r.withholding).toBe(10_120);
    });
    it('applies EXEMPT tax', () => {
      const r = calc.calculate({
        ...base,
        role: 'ASSISTANT',
        grade: 'A',
        sessions: 2,
        taxType: 'EXEMPT',
      });
      expect(r).toEqual({
        rateItemId: 11,
        unitPrice: 35_000,
        grossAmount: 70_000,
        withholding: 0,
        netAmount: 70_000,
      });
    });
    it('unassigned instructor (grade null) yields zeros without consulting items', () => {
      expect(
        calc.calculate({
          grade: null,
          payType: 'CENTER',
          role: 'MAIN',
          sessions: 2,
          taxType: 'BUSINESS',
          items: [],
        }),
      ).toEqual({ rateItemId: null, unitPrice: 0, grossAmount: 0, withholding: 0, netAmount: 0 });
    });
    it('a zero-amount cell (researcher) yields zero amounts but keeps the rate item id', () => {
      const r = calc.calculate({ ...base, grade: 'RESEARCHER', sessions: 2, taxType: 'BUSINESS' });
      expect(r).toEqual({
        rateItemId: 12,
        unitPrice: 0,
        grossAmount: 0,
        withholding: 0,
        netAmount: 0,
      });
    });
    it('throws RateItemNotFoundException when the cell is missing', () => {
      expect(() =>
        calc.calculate({
          ...base,
          grade: 'S',
          payType: 'OUT_REGION',
          sessions: 1,
          taxType: 'BUSINESS',
        }),
      ).toThrow(RateItemNotFoundException);
    });
    it('reports the missing combination with status 422', () => {
      let caught: unknown;
      try {
        calc.calculate({
          ...base,
          grade: 'B',
          payType: 'WEEKEND',
          role: 'ASSISTANT',
          sessions: 1,
          taxType: 'BUSINESS',
        });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(RateItemNotFoundException);
      const err = caught as RateItemNotFoundException;
      expect(err.getStatus()).toBe(422);
      expect(err.code).toBe('RATE_ITEM_NOT_FOUND');
      expect(err.details).toEqual({ grade: 'B', payType: 'WEEKEND', role: 'ASSISTANT' });
    });
    it('net + withholding equals gross', () => {
      const r = calc.calculate({ ...base, grade: 'A', sessions: 1.5, taxType: 'OTHER' });
      expect(r.netAmount + r.withholding).toBe(r.grossAmount);
    });
  });
});
