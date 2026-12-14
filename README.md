# tutorpay-api-nest

강사 급여 정산 도메인을 NestJS REST API 로 구현한 프로젝트. 원본 웹앱 [TutorPay](https://github.com/vittroi384/tutor-pay) 의 급여 계산 규칙(단가표 버전, 차시 구간 단가, 세금 구분별 원천징수)과 월 정산 잠금을 API 계약, DTO 검증, 트랜잭션·동시성 제어, 테스트, OpenAPI 문서 관점에서 다시 작성했다.

모든 데이터는 가상이다. 강사명·지역명은 임의로 만든 값이며 실존 인물·지명과 무관하다. 공개 저장소의 커밋 이력은 압축되어 있다.

## 아키텍처

![tutorpay-api-nest 시스템 아키텍처](assets/architecture.png)

## 구성

| 항목 | 선택 |
| --- | --- |
| 런타임 | Node 22, TypeScript 5.9 (strict) |
| 프레임워크 | NestJS 11 |
| 데이터 | PostgreSQL 16, TypeORM 0.3 (마이그레이션, `synchronize` 미사용) |
| 검증·문서 | class-validator / class-transformer, @nestjs/swagger (`/docs`) |
| 테스트 | Jest (단위), supertest + 실제 PostgreSQL (e2e) |
| 품질 | ESLint (typescript-eslint strictTypeChecked), Prettier |
| 배포 | Docker 멀티스테이지 빌드, docker compose (db + api), GitHub Actions |

## 원본과의 관계

원본 TutorPay 는 Next.js App Router 와 서버 액션으로 화면과 쓰기 로직을 한 코드베이스에 두고, 강사 112명·누적 강의 1,000건 이상 규모의 실무에서 쓰인다. 이 프로젝트는 그중 급여 정산의 핵심만 떼어 REST API 로 재구현한 것이며, 다음은 범위에서 제외했다: 기관·콘텐츠 마스터, 교구 재고, 명세서·엑셀 출력, 인증·권한, 지역 그룹별 특례 단가, 교통비.

### 서버 액션 대신 REST 를 택한 이유

서버 액션은 호출자가 자체 화면 하나일 때 API 계층 없이 타입 안전한 호출을 제공한다. 반면 요청·응답 계약(상태 코드, 오류 형식)이 코드 밖에 드러나지 않고, 원본은 입력의 구조 검증(타입·필수 키)을 두지 않았다. 이 프로젝트는 계약을 명시적으로 두는 것이 목적이므로 리소스 단위 URL, 상태 코드, DTO 검증, OpenAPI 문서를 갖춘 REST 를 택했다. 자세한 내용은 [ADR 0001](docs/adr/0001-rest-over-server-actions.md).

## API

기본 경로 `/api/v1`. 쓰기 요청의 `X-Actor` 헤더 값이 감사 로그의 actor 로 기록된다 (없으면 `anonymous`).

| 메서드 | 경로 | 설명 | 성공 | 오류 |
| --- | --- | --- | --- | --- |
| GET | `/health` | DB ping (접두사 없음) | 200 | 503 `DB_UNAVAILABLE` |
| POST | `/instructors` | 강사 등록 | 201 | 400, 409 `DUPLICATE` |
| GET | `/instructors/:id` | 강사 조회 | 200 | 404 `INSTRUCTOR_NOT_FOUND` |
| POST | `/rate-tables` | 단가표 버전 등록 (항목 포함) | 201 | 400, 409 `DUPLICATE` |
| GET | `/rate-tables?date=` | `date` 에 적용되는 버전 1건, 생략 시 전체 | 200 | 400, 422 `RATE_TABLE_NOT_FOUND` |
| POST | `/lectures` | 강의 등록, 서버가 금액 계산·스냅샷 | 201 | 400, 404, 409 `MONTH_LOCKED`, 422 |
| GET | `/lectures/:id` | 강의 조회 (저장된 스냅샷) | 200 | 404 `LECTURE_NOT_FOUND` |
| PATCH | `/lectures/:id` | 강의 수정, 금액 재계산 | 200 | 400, 404, 409 `MONTH_LOCKED`, 422 |
| DELETE | `/lectures/:id` | 강의 삭제 | 204 | 404, 409 `MONTH_LOCKED` |
| GET | `/settlements/:year/:month` | 강사별 월 합계 + 총계 + 잠금 상태 | 200 | 400 |
| POST | `/settlements/:year/:month/lock` | 월 정산 확정 | 201 | 400, 409 `ALREADY_LOCKED` |
| DELETE | `/settlements/:year/:month/lock` | 확정 해제 | 204 | 400, 404 `SETTLEMENT_LOCK_NOT_FOUND` |

오류 응답은 모두 같은 봉투를 쓴다.

```json
{ "code": "MONTH_LOCKED", "message": "settlement for 2026-03 is locked", "details": { "year": 2026, "month": 3 } }
```

검증 실패는 `code: "VALIDATION_ERROR"` 와 함께 `details` 에 메시지 배열이 담긴다. DTO 에 선언되지 않은 필드(예: 클라이언트가 보낸 `grossAmount`)는 거부된다.

### 코드값

원본의 한글 코드를 API 친화적인 영문 코드로 옮겼다.

| 구분 | 값 | 원본 |
| --- | --- | --- |
| grade | `S` `A` `B` `RESEARCHER` | S등급 · A등급 · B등급 · 연구원 |
| payType | `IN_REGION` `OUT_REGION` `CENTER` `WEEKEND` | 관내 · 관외 · 센터 · 주(주말교육) |
| role | `MAIN` `ASSISTANT` | 주강사 · 보조강사 |
| taxType | `BUSINESS` (3.3%) `OTHER` (8.8%) `EXEMPT` (0%) | 사업소득 · 기타소득 · 비과세 |
| status | `SCHEDULED` `DONE` | 완료 체크 |

### 계산 규칙

강의를 저장할 때 서버가 다음 순서로 계산한다 (`src/calc/calc.service.ts`, 원본 `src/lib/calc.ts` 의 축소판).

1. 강의 날짜 기준 `effective_from <= date` 인 단가표 중 최신 버전을 고른다. 없으면 422.
2. 등급 × 지급유형 × 역할로 단가 칸을 고른다. 없으면 422.
3. 세전 = `tier_limit` 차시까지 `amount`, 초과 차시는 `amount_after` (0.5 차시 비례). `amount_after` 가 없으면 전 차시 동일 단가.
4. 세후 = floor(세전 × (1000 − 세율 천분율) / 1000). 정수 연산으로 원 단위 절사.
5. 강사 미배정 또는 등급 미등록이면 단가 0 으로 저장하고, 배정 후 수정 시 재계산한다.

## 실행

### docker compose (db + api)

```bash
docker compose up --build
# api: http://localhost:3000, docs: http://localhost:3000/docs, db: localhost:5433
```

api 컨테이너는 시작 시 미적용 마이그레이션을 먼저 적용한다 (`npm run start:prod`).

### 로컬 개발

```bash
cp .env.example .env            # DATABASE_URL, PORT
docker compose up -d db         # PostgreSQL 만 컨테이너로
npm ci
npm run migration:run
npm run seed                    # 강사 5명, 단가표 2개 버전, 강의 20건 (가상 데이터)
npm run start:dev               # http://localhost:3000/docs
```

시드 데이터의 5~6월 강의는 2026-01-01 버전, 7~8월 강의는 2026-07-01 버전(+5,000원)으로 계산되어 같은 조건이라도 금액이 다르다. `GET /api/v1/settlements/2026/5` 와 `/2026/7` 을 비교하면 스냅샷 동작을 확인할 수 있다.

### 테스트

```bash
npm run lint
npm run typecheck
npm test              # 단위 테스트 (계산 규칙 32건, DB 불필요)
npm run test:e2e      # e2e 13건, DATABASE_URL 의 실제 PostgreSQL 사용 (테이블을 비운다)
```

e2e 는 마이그레이션을 실행한 뒤 모든 테이블을 TRUNCATE 하므로 전용 DB 를 지정한다. CI (`.github/workflows/ci.yml`) 는 lint, typecheck, 단위, e2e(PostgreSQL 서비스 컨테이너), docker build 순으로 실행한다.

## 설계 결정

| 결정 | 내용 | 문서 |
| --- | --- | --- |
| 금액 스냅샷 | 금액은 서버에서만 계산하고 `unit_price` / `gross_amount` / `net_amount` 와 적용된 `rate_table_id` / `rate_item_id` 를 강의 행에 저장한다. 조회·합계는 재계산하지 않는다 | [ADR 0002](docs/adr/0002-snapshot-and-rate-table-versioning.md) |
| 단가표 버전제 | `effective_from` 이 버전 키(UNIQUE). 개편은 새 버전 추가로만 하고 수정·삭제 엔드포인트가 없다 | ADR 0002 |
| 잠금을 트랜잭션 안에서 | 강의 쓰기와 월 잠금이 같은 달의 advisory lock(`pg_advisory_xact_lock`)을 잡은 뒤 잠금 여부를 검사한다. 행이 없는 달도 직렬화되며 트랜잭션 종료 시 자동 해제 | [ADR 0003](docs/adr/0003-settlement-lock-concurrency.md) |
| 감사 로그를 같은 트랜잭션에 | `audit_logs` (entity, entity_id, action, before, after, actor)를 본 데이터 변경과 같은 `EntityManager` 로 저장해 함께 커밋되거나 함께 롤백된다 | `src/audit/audit.service.ts` |
| 오류 봉투 | 모든 예외를 전역 필터에서 `{ code, message, details? }` 로 변환한다. 도메인 예외는 오류 코드를 직접 갖고, 검증 실패는 `VALIDATION_ERROR` + 메시지 배열 | `src/common/http-exception.filter.ts` |
| 마이그레이션 | `synchronize` 대신 TypeORM 마이그레이션. 엔티티와 스키마의 일치는 `migration:generate` 가 변경 없음을 보고하는 것으로 확인 | `src/database/migrations` |

## 프로젝트 구조

```
src/
  calc/            순수 계산 서비스 + 단위 테스트
  common/          도메인 코드값, 예외, 오류 필터, 검증기, Swagger 보조
  instructors/     강사 엔티티·DTO·서비스·컨트롤러
  rate-tables/     단가표 버전·항목
  lectures/        강의 (스냅샷 저장, 잠금 검사)
  settlements/     월 합계, 잠금, MonthLockService (advisory lock)
  audit/           감사 로그
  health/          DB ping
  database/        DataSource, 마이그레이션, migrate/seed 스크립트
test/              e2e (supertest + PostgreSQL)
docs/adr/          설계 결정 기록
```

## 알려진 한계

- 인증·권한이 없다. actor 는 `X-Actor` 헤더를 신뢰한다.
- 단가표 선택은 날짜 기준 전체 버전을 읽어 메모리에서 고른다. 버전 수가 적다는 전제이며, 많아지면 `effective_from <= date ORDER BY effective_from DESC LIMIT 1` 쿼리로 바꿔야 한다.
- 강의 목록·페이지네이션, 강사·단가표 수정 엔드포인트는 범위 밖이다.
- 동시 수정 충돌(낙관적 잠금)은 감지하지 않는다. 같은 달의 쓰기가 advisory lock 으로 직렬화되므로 나중 쓰기가 이긴다.
- `instructors.region_group` 은 저장만 하며 계산에 쓰지 않는다. 원본의 지역 그룹별 특례 단가는 구현하지 않았다.
- 잠긴 달의 강의도 `GET` 은 가능하며, 잠금 해제 후 수정하면 수정 시점에 등록된 단가표 버전 중 강의 날짜에 적용되는 것으로 재계산된다 (ADR 0002 의 4번 규칙).
- e2e 의 동시성 테스트는 요청 순서를 고정하지 않는다. 검증은 "성공한 쓰기는 모두 잠금 시각 이전" 이라는 불변식이며, 어떤 요청이 먼저 처리됐는지는 실행마다 다르다.

## 라이선스

MIT
