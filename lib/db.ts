// Database connection + schema.
// Everything (the phone app AND Claude's MCP tools) reads and writes through here.
import postgres from "postgres";

type Sql = ReturnType<typeof postgres>;

// In development Next.js reloads modules often; keep one connection pool on globalThis.
const g = globalThis as unknown as { _sql?: Sql; _schema?: Promise<void> };

function connect(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See README step 2.");
  // DATABASE_SSL=false for a database on your own machine/Docker network (self-hosting);
  // hosted databases like Neon need SSL. Default: SSL unless the host is local.
  const flag = (process.env.DATABASE_SSL ?? "").toLowerCase();
  const local = /@(localhost|127\.0\.0\.1|db)[:/]/.test(url);
  const ssl = flag === "false" ? false : flag === "true" || flag === "require" ? "require" : local ? false : "require";
  return postgres(url, {
    ssl,
    max: 5,
    prepare: false, // needed for pooled connections (Neon / Supabase poolers)
    onnotice: () => {},
    // Return DATE columns as plain 'YYYY-MM-DD' strings (no timezone surprises)
    types: { date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x } },
  });
}

export function db(): Sql {
  if (!g._sql) g._sql = connect();
  return g._sql;
}

// Creates tables the first time the app runs, so there's no separate migration step.
export async function ready(): Promise<Sql> {
  const sql = db();
  if (!g._schema) {
    g._schema = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS foods (
          id          SERIAL PRIMARY KEY,
          name        TEXT NOT NULL,
          brand       TEXT,
          barcode     TEXT UNIQUE,            -- digits only, leading zeros stripped
          serving_desc TEXT NOT NULL DEFAULT '1 serving',
          calories    DOUBLE PRECISION NOT NULL DEFAULT 0,
          protein_g   DOUBLE PRECISION NOT NULL DEFAULT 0,
          carbs_g     DOUBLE PRECISION NOT NULL DEFAULT 0,
          fat_g       DOUBLE PRECISION NOT NULL DEFAULT 0,
          fiber_g     DOUBLE PRECISION,
          sugar_g     DOUBLE PRECISION,
          sodium_mg   DOUBLE PRECISION,
          source      TEXT NOT NULL DEFAULT 'manual', -- usda | label | manual
          source_ref  TEXT,
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS recipes (
          id           SERIAL PRIMARY KEY,
          name         TEXT NOT NULL,
          servings     DOUBLE PRECISION NOT NULL DEFAULT 1,
          ingredients  JSONB NOT NULL DEFAULT '[]',
          instructions TEXT,
          source_url   TEXT,
          notes        TEXT,
          calories     DOUBLE PRECISION NOT NULL DEFAULT 0,  -- per serving
          protein_g    DOUBLE PRECISION NOT NULL DEFAULT 0,
          carbs_g      DOUBLE PRECISION NOT NULL DEFAULT 0,
          fat_g        DOUBLE PRECISION NOT NULL DEFAULT 0,
          fiber_g      DOUBLE PRECISION,
          created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS log_entries (
          id         SERIAL PRIMARY KEY,
          day        DATE NOT NULL,
          meal       TEXT NOT NULL DEFAULT 'snack', -- breakfast | lunch | dinner | snack
          food_id    INTEGER REFERENCES foods(id) ON DELETE SET NULL,
          recipe_id  INTEGER REFERENCES recipes(id) ON DELETE SET NULL,
          name       TEXT NOT NULL,
          servings   DOUBLE PRECISION NOT NULL DEFAULT 1,
          -- totals for this entry (servings already multiplied in), copied at log time
          -- so editing a food later doesn't rewrite your history
          calories   DOUBLE PRECISION NOT NULL DEFAULT 0,
          protein_g  DOUBLE PRECISION NOT NULL DEFAULT 0,
          carbs_g    DOUBLE PRECISION NOT NULL DEFAULT 0,
          fat_g      DOUBLE PRECISION NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`CREATE INDEX IF NOT EXISTS log_entries_day ON log_entries(day)`;
      await sql`
        CREATE TABLE IF NOT EXISTS pending_barcodes (
          barcode    TEXT PRIMARY KEY,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS settings (
          key   TEXT PRIMARY KEY,
          value JSONB NOT NULL
        )`;
      // Added later: full nutrition + recipe builder. Safe to run on every start.
      await sql`ALTER TABLE foods ADD COLUMN IF NOT EXISTS nutrients JSONB`;
      await sql`
        ALTER TABLE recipes
          ADD COLUMN IF NOT EXISTS nutrients JSONB,                    -- per serving
          ADD COLUMN IF NOT EXISTS cooked_weight_g DOUBLE PRECISION,   -- whole dish
          ADD COLUMN IF NOT EXISTS serving_g DOUBLE PRECISION`;
      await sql`ALTER TABLE log_entries ADD COLUMN IF NOT EXISTS nutrients JSONB`;
      await sql`ALTER TABLE log_entries ADD COLUMN IF NOT EXISTS amount TEXT`; // "6 oz"
      await sql`ALTER TABLE log_entries ADD COLUMN IF NOT EXISTS estimated BOOLEAN NOT NULL DEFAULT false`; // eating out
      await sql`
        CREATE TABLE IF NOT EXISTS day_marks (
          day  DATE PRIMARY KEY,
          mark TEXT NOT NULL              -- untracked | complete
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS weigh_ins (
          day DATE PRIMARY KEY,           -- one per day, the newest wins
          kg  DOUBLE PRECISION NOT NULL
        )`;
      // Entries logged before this existed: fill in what the food/recipe already knew.
      await sql`
        UPDATE log_entries l SET nutrients = jsonb_strip_nulls(jsonb_build_object(
          'fiber_g', f.fiber_g * l.servings, 'sugar_g', f.sugar_g * l.servings, 'sodium_mg', f.sodium_mg * l.servings))
        FROM foods f WHERE l.nutrients IS NULL AND l.food_id = f.id`;
      await sql`
        UPDATE log_entries l SET nutrients = jsonb_strip_nulls(jsonb_build_object('fiber_g', r.fiber_g * l.servings))
        FROM recipes r WHERE l.nutrients IS NULL AND l.recipe_id = r.id`;
    })().catch((e) => {
      g._schema = undefined; // retry next time
      throw e;
    });
  }
  await g._schema;
  return sql;
}
