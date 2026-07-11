import { ensurePersonnelSchema, getD1 } from "./index";

export interface PersonnelRecord {
  id: string;
  employeeNo: string;
  name: string;
  gender: string;
  school: string;
  department: string;
  position: string;
  status: string;
  joinDate: string;
  phone: string;
  email: string;
  emergencyContact: string;
  address: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonnelStats {
  total: number;
  active: number;
  onLeave: number;
  departed: number;
  departments: number;
}

export class PersonnelInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PersonnelInputError";
  }
}

export class PersonnelNotFoundError extends Error {
  constructor() {
    super("人员记录不存在");
    this.name = "PersonnelNotFoundError";
  }
}

export class PersonnelConflictError extends Error {
  constructor(message = "人员编号已存在") {
    super(message);
    this.name = "PersonnelConflictError";
  }
}

const selectJoinedRecord = `
  SELECT
    p.id AS id,
    p.employee_no AS employeeNo,
    p.name AS name,
    p.gender AS gender,
    p.school AS school,
    p.department AS department,
    p.position AS position,
    p.status AS status,
    p.join_date AS joinDate,
    COALESCE(c.phone, '') AS phone,
    COALESCE(c.email, '') AS email,
    COALESCE(c.emergency_contact, '') AS emergencyContact,
    COALESCE(c.address, '') AS address,
    p.notes AS notes,
    p.created_at AS createdAt,
    p.updated_at AS updatedAt
  FROM personnel p
  LEFT JOIN personnel_contacts c ON c.personnel_id = p.id
`;

const basicColumns = {
  employeeNo: "employee_no",
  name: "name",
  gender: "gender",
  school: "school",
  department: "department",
  position: "position",
  status: "status",
  joinDate: "join_date",
  notes: "notes",
} as const;

const contactColumns = {
  phone: "phone",
  email: "email",
  emergencyContact: "emergency_contact",
  address: "address",
} as const;

type BasicField = keyof typeof basicColumns;
type ContactField = keyof typeof contactColumns;
type EditableField = BasicField | ContactField;

type PersonnelValues = Record<EditableField, string>;

const limits: Record<EditableField, number> = {
  employeeNo: 40,
  name: 80,
  gender: 20,
  school: 160,
  department: 100,
  position: 100,
  status: 30,
  joinDate: 20,
  notes: 2000,
  phone: 50,
  email: 254,
  emergencyContact: 120,
  address: 300,
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(
  payload: Record<string, unknown>,
  field: EditableField,
  required = false
): string | undefined {
  const value = payload[field];
  if (value === undefined) return undefined;
  if (value !== null && typeof value !== "string") {
    throw new PersonnelInputError(`${field} 必须是文本`);
  }

  const text = typeof value === "string" ? value.trim() : "";
  if (required && !text) {
    throw new PersonnelInputError(`${field} 为必填项`);
  }
  if (text.length > limits[field]) {
    throw new PersonnelInputError(`${field} 不能超过 ${limits[field]} 个字符`);
  }
  return text;
}

function validateEmail(email: string | undefined) {
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new PersonnelInputError("邮箱格式不正确");
  }
}

function validateJoinDate(joinDate: string | undefined) {
  if (joinDate && !/^\d{4}-\d{2}-\d{2}$/.test(joinDate)) {
    throw new PersonnelInputError("入职日期格式应为 YYYY-MM-DD");
  }
}

function normalizeCreate(payload: unknown): PersonnelValues {
  if (!isObject(payload)) {
    throw new PersonnelInputError("请求内容必须是 JSON 对象");
  }

  const name = readText(payload, "name", true)!;
  const employeeNo =
    readText(payload, "employeeNo") ||
    `RY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const email = readText(payload, "email") ?? "";
  const joinDate = readText(payload, "joinDate") ?? "";
  validateEmail(email);
  validateJoinDate(joinDate);

  return {
    employeeNo,
    name,
    gender: readText(payload, "gender") || "未填写",
    school: readText(payload, "school") ?? "",
    department: readText(payload, "department") ?? "",
    position: readText(payload, "position") ?? "",
    status: readText(payload, "status") || "在职",
    joinDate,
    notes: readText(payload, "notes") ?? "",
    phone: readText(payload, "phone") ?? "",
    email,
    emergencyContact: readText(payload, "emergencyContact") ?? "",
    address: readText(payload, "address") ?? "",
  };
}

function normalizePatch(payload: unknown): Partial<PersonnelValues> {
  if (!isObject(payload)) {
    throw new PersonnelInputError("请求内容必须是 JSON 对象");
  }

  const result: Partial<PersonnelValues> = {};
  for (const field of Object.keys(limits) as EditableField[]) {
    const value = readText(payload, field, field === "name" || field === "employeeNo");
    if (value !== undefined) result[field] = value;
  }

  if (Object.keys(result).length === 0) {
    throw new PersonnelInputError("没有可更新的字段");
  }
  validateEmail(result.email);
  validateJoinDate(result.joinDate);
  return result;
}

function numberValue(value: unknown): number {
  return typeof value === "number" ? value : Number(value ?? 0);
}

function toConflict(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  if (
    message.includes("UNIQUE constraint failed: personnel.employee_no") ||
    message.includes("personnel.employee_no")
  ) {
    throw new PersonnelConflictError();
  }
  throw error;
}

export async function listPersonnel(options: {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}) {
  await ensurePersonnelSchema();
  const d1 = getD1();
  const page = Math.max(1, Math.floor(options.page || 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(options.pageSize || 12)));
  const search = options.search?.trim().slice(0, 100) ?? "";
  const status = options.status?.trim().slice(0, 30) ?? "";
  const conditions: string[] = [];
  const bindings: string[] = [];

  if (search) {
    conditions.push(`(
      p.employee_no LIKE ? OR p.name LIKE ? OR p.school LIKE ? OR
      p.department LIKE ? OR p.position LIKE ? OR c.phone LIKE ? OR c.email LIKE ?
    )`);
    const pattern = `%${search}%`;
    bindings.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }
  if (status && status !== "全部") {
    conditions.push("p.status = ?");
    bindings.push(status);
  }

  const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
  const recordsStatement = d1
    .prepare(
      `${selectJoinedRecord}${where} ORDER BY p.updated_at DESC, p.created_at DESC, p.id DESC LIMIT ? OFFSET ?`
    )
    .bind(...bindings, pageSize, (page - 1) * pageSize);
  const countStatement = d1
    .prepare(
      `SELECT COUNT(*) AS total FROM personnel p LEFT JOIN personnel_contacts c ON c.personnel_id = p.id${where}`
    )
    .bind(...bindings);
  const statsStatement = d1.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = '在职' THEN 1 ELSE 0 END) AS active,
      SUM(CASE WHEN status = '休假' THEN 1 ELSE 0 END) AS onLeave,
      SUM(CASE WHEN status = '离职' THEN 1 ELSE 0 END) AS departed,
      COUNT(DISTINCT CASE WHEN TRIM(department) <> '' THEN department END) AS departments
    FROM personnel
  `);

  const [recordsResult, countResult, statsResult] = await d1.batch([
    recordsStatement,
    countStatement,
    statsStatement,
  ]);
  const countRow = countResult.results[0] as { total?: unknown } | undefined;
  const statsRow = statsResult.results[0] as Record<string, unknown> | undefined;
  const stats: PersonnelStats = {
    total: numberValue(statsRow?.total),
    active: numberValue(statsRow?.active),
    onLeave: numberValue(statsRow?.onLeave),
    departed: numberValue(statsRow?.departed),
    departments: numberValue(statsRow?.departments),
  };

  return {
    records: recordsResult.results as unknown as PersonnelRecord[],
    total: numberValue(countRow?.total),
    stats,
    page,
    pageSize,
  };
}

export async function getPersonnel(id: string): Promise<PersonnelRecord> {
  await ensurePersonnelSchema();
  const row = await getD1()
    .prepare(`${selectJoinedRecord} WHERE p.id = ? LIMIT 1`)
    .bind(id)
    .first<PersonnelRecord>();

  if (!row) throw new PersonnelNotFoundError();
  return row;
}

export async function createPersonnel(payload: unknown): Promise<PersonnelRecord> {
  await ensurePersonnelSchema();
  const values = normalizeCreate(payload);
  const id = crypto.randomUUID();
  const d1 = getD1();

  try {
    await d1.batch([
      d1
        .prepare(`
          INSERT INTO personnel (
            id, employee_no, name, gender, school, department, position,
            status, join_date, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          id,
          values.employeeNo,
          values.name,
          values.gender,
          values.school,
          values.department,
          values.position,
          values.status,
          values.joinDate,
          values.notes
        ),
      d1
        .prepare(`
          INSERT INTO personnel_contacts (
            personnel_id, phone, email, emergency_contact, address
          ) VALUES (?, ?, ?, ?, ?)
        `)
        .bind(
          id,
          values.phone,
          values.email,
          values.emergencyContact,
          values.address
        ),
    ]);
  } catch (error) {
    toConflict(error);
  }

  return getPersonnel(id);
}

export async function updatePersonnel(
  id: string,
  payload: unknown
): Promise<PersonnelRecord> {
  const values = normalizePatch(payload);
  await getPersonnel(id);
  const d1 = getD1();

  const basicEntries = Object.entries(basicColumns).filter(
    ([field]) => values[field as BasicField] !== undefined
  ) as [BasicField, string][];
  const contactEntries = Object.entries(contactColumns).filter(
    ([field]) => values[field as ContactField] !== undefined
  ) as [ContactField, string][];
  const basicStatement = basicEntries.length
    ? d1
        .prepare(
          `UPDATE personnel SET ${basicEntries
            .map(([, column]) => `${column} = ?`)
            .join(", ")}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
        )
        .bind(...basicEntries.map(([field]) => values[field]), id)
    : d1
        .prepare("UPDATE personnel SET updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .bind(id);
  const statements = [basicStatement];

  if (contactEntries.length) {
    const columns = contactEntries.map(([, column]) => column);
    const placeholders = contactEntries.map(() => "?");
    const assignments = columns.map(
      (column) => `${column} = excluded.${column}`
    );
    statements.push(
      d1
        .prepare(`
          INSERT INTO personnel_contacts (personnel_id, ${columns.join(", ")})
          VALUES (?, ${placeholders.join(", ")})
          ON CONFLICT(personnel_id) DO UPDATE SET
            ${assignments.join(", ")}, updated_at = CURRENT_TIMESTAMP
        `)
        .bind(id, ...contactEntries.map(([field]) => values[field]))
    );
  }

  try {
    await d1.batch(statements);
  } catch (error) {
    toConflict(error);
  }
  return getPersonnel(id);
}

export async function deletePersonnel(id: string): Promise<void> {
  await ensurePersonnelSchema();
  const result = await getD1()
    .prepare("DELETE FROM personnel WHERE id = ?")
    .bind(id)
    .run();
  if (!result.meta.changes) throw new PersonnelNotFoundError();
}
