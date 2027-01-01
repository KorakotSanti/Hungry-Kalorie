// Database tests wipe their tables, so they only run on a database with "test" in its name:
//   TEST_DATABASE_URL=postgres://postgres@localhost:5432/hk_test npm run test:db
import { db, ready } from "../../lib/db";

const url = process.env.TEST_DATABASE_URL ?? "";
if (!/\/[^/?]*test[^/?]*(\?|$)/.test(url)) throw new Error('Set TEST_DATABASE_URL to a database with "test" in its name');
process.env.DATABASE_URL = url;

export async function reset() {
  const sql = await ready();
  const tables = await sql<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  for (const { tablename } of tables) await sql`TRUNCATE ${sql(tablename)} RESTART IDENTITY CASCADE`;
}
export const close = () => db().end();
