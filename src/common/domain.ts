/**
 * 도메인 코드값. 원본 TutorPay의 한글 코드(S등급·관내·주강사·사업소득 등)를
 * API 친화적인 영문 코드로 옮겼다. 대응 관계는 README 참고.
 */
export const GRADES = ['S', 'A', 'B', 'RESEARCHER'] as const;
export type Grade = (typeof GRADES)[number];

export const PAY_TYPES = ['IN_REGION', 'OUT_REGION', 'CENTER', 'WEEKEND'] as const;
export type PayType = (typeof PAY_TYPES)[number];

export const ROLES = ['MAIN', 'ASSISTANT'] as const;
export type Role = (typeof ROLES)[number];

/** 세금 구분: 사업소득 3.3% / 기타소득 8.8% / 비과세 0%. 천분율 정수로 보관해 부동소수 오차를 피한다 */
export const TAX_TYPES = ['BUSINESS', 'OTHER', 'EXEMPT'] as const;
export type TaxType = (typeof TAX_TYPES)[number];
export const TAX_PER_MILLE: Record<TaxType, number> = { BUSINESS: 33, OTHER: 88, EXEMPT: 0 };

export const LECTURE_STATUSES = ['SCHEDULED', 'DONE'] as const;
export type LectureStatus = (typeof LECTURE_STATUSES)[number];

export const DEFAULT_TIER_LIMIT = 2;

export interface YearMonth {
  year: number;
  month: number;
}

/** 'YYYY-MM-DD' 문자열에서 연·월 추출 */
export function yearMonthOf(date: string): YearMonth {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}
