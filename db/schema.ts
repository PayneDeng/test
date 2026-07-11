import { sql } from "drizzle-orm";
import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * A person's stable, workplace-facing profile. Contact details live in the
 * one-to-one personnel_contacts table so they can be managed independently.
 */
export const personnel = sqliteTable(
  "personnel",
  {
    id: text("id").primaryKey(),
    employeeNo: text("employee_no").notNull().unique(),
    name: text("name").notNull(),
    gender: text("gender").notNull().default("未填写"),
    school: text("school").notNull().default(""),
    department: text("department").notNull().default(""),
    position: text("position").notNull().default(""),
    status: text("status").notNull().default("在职"),
    joinDate: text("join_date").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("personnel_name_idx").on(table.name),
    index("personnel_status_idx").on(table.status),
    index("personnel_department_idx").on(table.department),
  ]
);

export const personnelContacts = sqliteTable(
  "personnel_contacts",
  {
    personnelId: text("personnel_id")
      .primaryKey()
      .references(() => personnel.id, { onDelete: "cascade" }),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    emergencyContact: text("emergency_contact").notNull().default(""),
    address: text("address").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("personnel_contacts_phone_idx").on(table.phone),
    index("personnel_contacts_email_idx").on(table.email),
  ]
);
