import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('TutorPay API')
      .setDescription(
        '강사 급여 정산 도메인 REST API. 금액은 서버에서만 계산해 강의 행에 스냅샷으로 저장하고, ' +
          '확정(잠금)된 달의 강의는 수정·삭제가 거부된다. 오류 응답은 { code, message, details? } 봉투를 쓴다.',
      )
      .setVersion('1')
      .build(),
  );
  SwaggerModule.setup('docs', app, document);

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`listening on http://localhost:${port} (docs: /docs)`, 'Bootstrap');
}

bootstrap().catch((err: unknown) => {
  Logger.error(err, undefined, 'Bootstrap');
  process.exit(1);
});
