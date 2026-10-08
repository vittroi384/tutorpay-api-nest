import { HttpException, HttpStatus } from '@nestjs/common';

/** 응답 본문 `{ code, message, details? }` 를 가진 도메인 예외의 공통 부모 */
export class DomainException extends HttpException {
  constructor(
    status: HttpStatus,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }
}

export class NotFoundDomainException extends DomainException {
  constructor(entity: string, id: number | string) {
    super(HttpStatus.NOT_FOUND, `${entity.toUpperCase()}_NOT_FOUND`, `${entity} ${id} not found`);
  }
}

export class MonthLockedException extends DomainException {
  constructor(year: number, month: number) {
    super(
      HttpStatus.CONFLICT,
      'MONTH_LOCKED',
      `settlement for ${year}-${String(month).padStart(2, '0')} is locked`,
      { year, month },
    );
  }
}

export class AlreadyLockedException extends DomainException {
  constructor(year: number, month: number) {
    super(
      HttpStatus.CONFLICT,
      'ALREADY_LOCKED',
      `settlement for ${year}-${month} is already locked`,
      {
        year,
        month,
      },
    );
  }
}

export class RateTableNotFoundException extends DomainException {
  constructor(date: string) {
    super(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'RATE_TABLE_NOT_FOUND',
      `no rate table is effective on ${date}`,
      { date },
    );
  }
}

export class RateItemNotFoundException extends DomainException {
  constructor(details: { grade: string; payType: string; role: string }) {
    super(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'RATE_ITEM_NOT_FOUND',
      `no rate item for ${details.grade} x ${details.payType} x ${details.role}`,
      details,
    );
  }
}

export class DuplicateException extends DomainException {
  constructor(message: string, details?: unknown) {
    super(HttpStatus.CONFLICT, 'DUPLICATE', message, details);
  }
}
