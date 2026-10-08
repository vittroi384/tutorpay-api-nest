import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiResponse } from '@nestjs/swagger';

export class ErrorEnvelopeDto {
  @ApiProperty({ example: 'MONTH_LOCKED' })
  code!: string;

  @ApiProperty({ example: 'settlement for 2026-03 is locked' })
  message!: string;

  @ApiPropertyOptional({ example: { year: 2026, month: 3 } })
  details?: unknown;
}

const DESCRIPTION: Record<number, string> = {
  400: '요청 검증 실패 (VALIDATION_ERROR)',
  404: '대상 없음 (*_NOT_FOUND)',
  409: '충돌 (MONTH_LOCKED, ALREADY_LOCKED, DUPLICATE)',
  422: '계산 불가 (RATE_TABLE_NOT_FOUND, RATE_ITEM_NOT_FOUND)',
  503: 'DB 연결 불가 (DB_UNAVAILABLE)',
};

/** 오류 봉투 `{ code, message, details? }` 를 쓰는 응답을 Swagger 에 한 번에 선언 */
export function ApiErrorResponses(...statuses: number[]): MethodDecorator {
  return applyDecorators(
    ...statuses.map((status) =>
      ApiResponse({ status, type: ErrorEnvelopeDto, description: DESCRIPTION[status] }),
    ),
  );
}
