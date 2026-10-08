import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1791442129131 implements MigrationInterface {
  name = 'Init1791442129131';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "audit_logs" ("id" SERIAL NOT NULL, "entity" text NOT NULL, "entity_id" text NOT NULL, "action" text NOT NULL, "before" jsonb, "after" jsonb, "actor" text NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" ("entity", "entity_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "instructors" ("id" SERIAL NOT NULL, "name" text NOT NULL, "grade" text, "region_group" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "instructors_name_uq" UNIQUE ("name"), CONSTRAINT "PK_95e3da69ca76176ea4ab8435098" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "rate_tables" ("id" SERIAL NOT NULL, "effective_from" date NOT NULL, "note" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "rate_tables_effective_from_uq" UNIQUE ("effective_from"), CONSTRAINT "PK_817555c4d3ed729e9775313f378" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "rate_items" ("id" SERIAL NOT NULL, "rate_table_id" integer NOT NULL, "grade" text NOT NULL, "pay_type" text NOT NULL, "role" text NOT NULL, "amount" integer NOT NULL, "amount_after" integer, "tier_limit" numeric(4,1), CONSTRAINT "rate_items_cell_uq" UNIQUE ("rate_table_id", "grade", "pay_type", "role"), CONSTRAINT "PK_842c88824248556a43b756af185" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "rate_items_table_idx" ON "rate_items" ("rate_table_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "lectures" ("id" SERIAL NOT NULL, "instructor_id" integer, "date" date NOT NULL, "pay_type" text NOT NULL, "role" text NOT NULL, "sessions" numeric(4,1) NOT NULL, "tax_type" text NOT NULL, "unit_price" integer NOT NULL, "gross_amount" integer NOT NULL, "net_amount" integer NOT NULL, "rate_table_id" integer, "rate_item_id" integer, "status" text NOT NULL DEFAULT 'SCHEDULED', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_0fbf04287eb4e401af19caf7677" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "lectures_instructor_date_idx" ON "lectures" ("instructor_id", "date") `,
    );
    await queryRunner.query(`CREATE INDEX "lectures_date_idx" ON "lectures" ("date") `);
    await queryRunner.query(
      `CREATE TABLE "settlement_locks" ("year" integer NOT NULL, "month" integer NOT NULL, "locked_by" text NOT NULL, "locked_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_2ebd78bea743978a5f16a738b5c" PRIMARY KEY ("year", "month"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "rate_items" ADD CONSTRAINT "FK_d97c5d31b98ce30ed480628fa4f" FOREIGN KEY ("rate_table_id") REFERENCES "rate_tables"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lectures" ADD CONSTRAINT "FK_c0d7522aa06724e31953fa7f547" FOREIGN KEY ("instructor_id") REFERENCES "instructors"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lectures" ADD CONSTRAINT "FK_0cbe0809b63ab87519129bf8fc0" FOREIGN KEY ("rate_table_id") REFERENCES "rate_tables"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lectures" ADD CONSTRAINT "FK_1962a060387ffff93d53c4bffa9" FOREIGN KEY ("rate_item_id") REFERENCES "rate_items"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "lectures" DROP CONSTRAINT "FK_1962a060387ffff93d53c4bffa9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lectures" DROP CONSTRAINT "FK_0cbe0809b63ab87519129bf8fc0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lectures" DROP CONSTRAINT "FK_c0d7522aa06724e31953fa7f547"`,
    );
    await queryRunner.query(
      `ALTER TABLE "rate_items" DROP CONSTRAINT "FK_d97c5d31b98ce30ed480628fa4f"`,
    );
    await queryRunner.query(`DROP TABLE "settlement_locks"`);
    await queryRunner.query(`DROP INDEX "public"."lectures_date_idx"`);
    await queryRunner.query(`DROP INDEX "public"."lectures_instructor_date_idx"`);
    await queryRunner.query(`DROP TABLE "lectures"`);
    await queryRunner.query(`DROP INDEX "public"."rate_items_table_idx"`);
    await queryRunner.query(`DROP TABLE "rate_items"`);
    await queryRunner.query(`DROP TABLE "rate_tables"`);
    await queryRunner.query(`DROP TABLE "instructors"`);
    await queryRunner.query(`DROP INDEX "public"."audit_logs_entity_idx"`);
    await queryRunner.query(`DROP TABLE "audit_logs"`);
  }
}
