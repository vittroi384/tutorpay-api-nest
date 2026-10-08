import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { DomainException } from './exceptions';

export interface ErrorEnvelope {
  code: string;
  message: string;
  details?: unknown;
}

const CODE_BY_STATUS: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
};

/** 모든 예외를 `{ code, message, details? }` 봉투로 통일한다 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.toEnvelope(exception);
    if (status >= 500) this.logger.error(exception);
    res.status(status).json(body);
  }

  private toEnvelope(exception: unknown): { status: number; body: ErrorEnvelope } {
    if (exception instanceof DomainException) {
      return {
        status: exception.getStatus(),
        body: { code: exception.code, message: exception.message, details: exception.details },
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      // ValidationPipe 는 message 에 문자열 배열을 담는다 → details 로 옮긴다
      const messages =
        typeof raw === 'object' && 'message' in raw && Array.isArray(raw.message)
          ? (raw.message as string[])
          : undefined;
      return {
        status,
        body: {
          code: CODE_BY_STATUS[status] ?? 'HTTP_ERROR',
          message: messages ? 'request validation failed' : exception.message,
          details: messages,
        },
      };
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { code: 'INTERNAL_ERROR', message: 'internal server error' },
    };
  }
}
