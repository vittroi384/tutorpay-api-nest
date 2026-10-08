import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './data-source';

/** 미적용 마이그레이션 실행. 컨테이너 시작 시(start:prod)와 `npm run migration:run` 에서 호출 */
async function main(): Promise<void> {
  const ds = new DataSource(buildDataSourceOptions());
  await ds.initialize();
  try {
    const applied = await ds.runMigrations({ transaction: 'each' });
    console.log(
      applied.length === 0
        ? 'migrations: nothing to apply'
        : `migrations: applied ${applied.map((m) => m.name).join(', ')}`,
    );
  } finally {
    await ds.destroy();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
