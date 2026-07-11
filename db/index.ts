import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export function getDb() {
  return drizzle(getD1(), { schema });
}

export function getD1() {
  if (!env.DB) {
    throw new Error(
      "Cloudflare D1 binding `DB` is unavailable. Set the `d1` field in .openai/hosting.json to `DB` or let your control plane inject the real binding values before using the database."
    );
  }

  return env.DB;
}

let schemaInitialization: Promise<void> | undefined;

/**
 * Local previews do not run hosted migrations, so routes defensively create
 * their tables and indexes. Each prepare call contains exactly one statement,
 * which is required by D1's prepared-statement API.
 */
export function ensurePersonnelSchema(): Promise<void> {
  if (!schemaInitialization) {
    const d1 = getD1();
    schemaInitialization = d1
      .batch([
        d1.prepare(`
          CREATE TABLE IF NOT EXISTS personnel (
            id TEXT PRIMARY KEY NOT NULL,
            employee_no TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            gender TEXT NOT NULL DEFAULT '未填写',
            school TEXT NOT NULL DEFAULT '',
            department TEXT NOT NULL DEFAULT '',
            position TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT '在职',
            join_date TEXT NOT NULL DEFAULT '',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )
        `),
        d1.prepare(`
          CREATE TABLE IF NOT EXISTS personnel_contacts (
            personnel_id TEXT PRIMARY KEY NOT NULL,
            phone TEXT NOT NULL DEFAULT '',
            email TEXT NOT NULL DEFAULT '',
            emergency_contact TEXT NOT NULL DEFAULT '',
            address TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (personnel_id) REFERENCES personnel(id) ON DELETE CASCADE
          )
        `),
        d1.prepare(
          "CREATE INDEX IF NOT EXISTS personnel_name_idx ON personnel (name)"
        ),
        d1.prepare(
          "CREATE INDEX IF NOT EXISTS personnel_status_idx ON personnel (status)"
        ),
        d1.prepare(
          "CREATE INDEX IF NOT EXISTS personnel_department_idx ON personnel (department)"
        ),
        d1.prepare(
          "CREATE INDEX IF NOT EXISTS personnel_contacts_phone_idx ON personnel_contacts (phone)"
        ),
        d1.prepare(
          "CREATE INDEX IF NOT EXISTS personnel_contacts_email_idx ON personnel_contacts (email)"
        ),
      ])
      .then(() => undefined)
      .catch((error: unknown) => {
        schemaInitialization = undefined;
        throw error;
      });
  }

  return schemaInitialization!;
}
