import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/** 감사 로그 actor. 인증은 범위 밖이므로 `X-Actor` 헤더를 그대로 쓰고 없으면 'anonymous' */
export const Actor = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest<Request>();
  const header = req.header('x-actor');
  return header && header.trim().length > 0 ? header.trim().slice(0, 100) : 'anonymous';
});
