"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type PersonnelRecord = {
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
};

type PersonnelStats = {
  total: number;
  active: number;
  onLeave: number;
  departed: number;
  departments: number;
};

type ListResponse = {
  records: PersonnelRecord[];
  total: number;
  stats: PersonnelStats;
  page: number;
  pageSize: number;
};

type PersonnelForm = Omit<PersonnelRecord, "id" | "createdAt" | "updatedAt">;

type DrawerState =
  | { mode: "create"; record: null }
  | { mode: "edit"; record: PersonnelRecord };

type Toast = {
  id: number;
  tone: "success" | "error";
  message: string;
};

const PAGE_SIZE = 12;

const EMPTY_STATS: PersonnelStats = {
  total: 0,
  active: 0,
  onLeave: 0,
  departed: 0,
  departments: 0,
};

const EMPTY_FORM: PersonnelForm = {
  employeeNo: "",
  name: "",
  gender: "未填写",
  school: "",
  department: "",
  position: "",
  status: "在职",
  joinDate: "",
  phone: "",
  email: "",
  emergencyContact: "",
  address: "",
  notes: "",
};

const STATUS_OPTIONS = ["全部", "在职", "休假", "离职"];
const FORM_STATUS_OPTIONS = ["在职", "休假", "离职"];
const GENDER_OPTIONS = ["未填写", "男", "女", "其他"];

function getErrorMessage(value: unknown, fallback: string) {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  ) {
    return value.error;
  }
  return fallback;
}

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("zh-CN").format(value);
}

function formatDate(value: string) {
  const datePart = value?.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return "—";
  const [year, month, day] = datePart.split("-");
  return `${year}.${month}.${day}`;
}

function personInitial(name: string) {
  return Array.from(name.trim())[0] || "人";
}

function statusClass(status: string) {
  if (status === "在职") return "status-active";
  if (status === "休假") return "status-leave";
  if (status === "离职") return "status-departed";
  return "status-neutral";
}

function formFromRecord(record: PersonnelRecord): PersonnelForm {
  return {
    employeeNo: record.employeeNo,
    name: record.name,
    gender: record.gender,
    school: record.school,
    department: record.department,
    position: record.position,
    status: record.status,
    joinDate: record.joinDate,
    phone: record.phone,
    email: record.email,
    emergencyContact: record.emergencyContact,
    address: record.address,
    notes: record.notes,
  };
}

function csvCell(value: string) {
  const guarded = /^[\t\r ]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${guarded.replaceAll('"', '""')}"`;
}

function ContactValue({
  value,
  type,
}: {
  value: string;
  type: "phone" | "email";
}) {
  if (!value) return <span className="muted-value">未填写</span>;
  return (
    <a
      className="contact-link"
      href={`${type === "phone" ? "tel" : "mailto"}:${value}`}
      onClick={(event) => event.stopPropagation()}
    >
      {value}
    </a>
  );
}

function StatCard({
  label,
  value,
  note,
  mark,
  tone,
  loading,
}: {
  label: string;
  value: number;
  note: string;
  mark: string;
  tone: string;
  loading: boolean;
}) {
  return (
    <article className={`stat-card ${tone}`}>
      <div className="stat-card-heading">
        <span>{label}</span>
        <span className="stat-mark" aria-hidden="true">
          {mark}
        </span>
      </div>
      {loading ? (
        <span className="stat-skeleton" aria-hidden="true" />
      ) : (
        <strong>{formatNumber(value)}</strong>
      )}
      <p>{note}</p>
    </article>
  );
}

export function PersonnelDashboard() {
  const [records, setRecords] = useState<PersonnelRecord[]>([]);
  const [stats, setStats] = useState<PersonnelStats>(EMPTY_STATS);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("全部");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const [form, setForm] = useState<PersonnelForm>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof PersonnelForm, string>>
  >({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PersonnelRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [initialFormSnapshot, setInitialFormSnapshot] = useState(
    JSON.stringify(EMPTY_FORM)
  );

  const drawerRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(searchInput.trim()) || status !== "全部";
  const formIsDirty = JSON.stringify(form) !== initialFormSnapshot;

  const showToast = useCallback(
    (message: string, tone: Toast["tone"] = "success") => {
      setToast({ id: Date.now(), message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadRecords() {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({
        search,
        status,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });

      try {
        const response = await fetch(`/api/personnel?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const payload = await readJson<ListResponse | { error?: string }>(response);
        if (!response.ok) {
          throw new Error(getErrorMessage(payload, "人员信息加载失败"));
        }

        const result = payload as ListResponse;
        if (!active) return;
        setRecords(Array.isArray(result.records) ? result.records : []);
        setTotal(Number(result.total) || 0);
        setStats(result.stats ?? EMPTY_STATS);

        const lastPage = Math.max(
          1,
          Math.ceil((Number(result.total) || 0) / PAGE_SIZE)
        );
        if (page > lastPage) setPage(lastPage);
      } catch (loadError) {
        if (!active || (loadError instanceof Error && loadError.name === "AbortError")) {
          return;
        }
        setError(
          loadError instanceof Error
            ? loadError.message
            : "人员信息加载失败，请稍后重试"
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadRecords();
    return () => {
      active = false;
      controller.abort();
    };
  }, [page, reloadKey, search, status]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (drawer && !dialog.open) dialog.showModal();
    if (!drawer && dialog.open) dialog.close();
    if (drawer) {
      window.requestAnimationFrame(() => nameInputRef.current?.focus());
    }
  }, [drawer]);

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (deleteTarget && !dialog.open) dialog.showModal();
    if (!deleteTarget && dialog.open) dialog.close();
    if (deleteTarget) {
      window.requestAnimationFrame(() => deleteCancelRef.current?.focus());
    }
  }, [deleteTarget]);

  const visiblePages = useMemo(() => {
    const start = Math.max(1, Math.min(page - 1, pageCount - 2));
    return Array.from(
      { length: Math.min(3, pageCount) },
      (_, index) => start + index
    );
  }, [page, pageCount]);

  function rememberFocus() {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
  }

  function openCreate() {
    rememberFocus();
    const nextForm = { ...EMPTY_FORM };
    setForm(nextForm);
    setInitialFormSnapshot(JSON.stringify(nextForm));
    setFieldErrors({});
    setFormError("");
    setDrawer({ mode: "create", record: null });
  }

  function openEdit(record: PersonnelRecord) {
    rememberFocus();
    const nextForm = formFromRecord(record);
    setForm(nextForm);
    setInitialFormSnapshot(JSON.stringify(nextForm));
    setFieldErrors({});
    setFormError("");
    setDrawer({ mode: "edit", record });
  }

  function finishCloseDrawer() {
    if (drawerRef.current?.open) drawerRef.current.close();
    setDrawer(null);
    window.requestAnimationFrame(() => returnFocusRef.current?.focus());
  }

  function requestCloseDrawer() {
    if (saving || deleting) return;
    if (
      formIsDirty &&
      !window.confirm("尚有未保存的修改，确定要关闭吗？")
    ) {
      return;
    }
    finishCloseDrawer();
  }

  function setFormField<Key extends keyof PersonnelForm>(
    field: Key,
    value: PersonnelForm[Key]
  ) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setFormError("");
  }

  function validateForm() {
    const nextErrors: Partial<Record<keyof PersonnelForm, string>> = {};
    if (!form.name.trim()) nextErrors.name = "请输入姓名";
    if (drawer?.mode === "edit" && !form.employeeNo.trim()) {
      nextErrors.employeeNo = "请输入人员编号";
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      nextErrors.email = "请输入有效的邮箱地址";
    }
    if (form.joinDate && !/^\d{4}-\d{2}-\d{2}$/.test(form.joinDate)) {
      nextErrors.joinDate = "请选择有效日期";
    }
    setFieldErrors(nextErrors);
    const firstInvalid = Object.keys(nextErrors)[0];
    if (firstInvalid) {
      window.requestAnimationFrame(() => {
        drawerRef.current
          ?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)
          ?.focus();
      });
      return false;
    }
    return true;
  }

  async function savePersonnel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!drawer || !validateForm()) return;
    setSaving(true);
    setFormError("");

    const isEditing = drawer.mode === "edit";
    const endpoint = isEditing
      ? `/api/personnel/${encodeURIComponent(drawer.record.id)}`
      : "/api/personnel";

    try {
      const response = await fetch(endpoint, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await readJson<
        { record?: PersonnelRecord } | { error?: string }
      >(response);
      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, isEditing ? "保存修改失败" : "新增人员失败")
        );
      }

      finishCloseDrawer();
      setReloadKey((value) => value + 1);
      showToast(isEditing ? "人员资料已更新" : "人员资料已添加");
    } catch (saveError) {
      setFormError(
        saveError instanceof Error ? saveError.message : "保存失败，请稍后重试"
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await fetch(
        `/api/personnel/${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      const payload = await readJson<{ success?: boolean; error?: string }>(response);
      if (!response.ok) {
        throw new Error(getErrorMessage(payload, "删除失败"));
      }
      setDeleteTarget(null);
      finishCloseDrawer();
      setReloadKey((value) => value + 1);
      showToast(`已删除 ${deleteTarget.name} 的人员资料`);
    } catch (deleteError) {
      setDeleteTarget(null);
      showToast(
        deleteError instanceof Error
          ? deleteError.message
          : "删除失败，请稍后重试",
        "error"
      );
    } finally {
      setDeleting(false);
    }
  }

  async function exportCsv() {
    if (exporting) return;
    setExporting(true);
    try {
      const allRecords: PersonnelRecord[] = [];
      let exportPage = 1;
      let expectedTotal = 0;

      do {
        const params = new URLSearchParams({
          search,
          status,
          page: String(exportPage),
          pageSize: "100",
        });
        const response = await fetch(`/api/personnel?${params.toString()}`, {
          cache: "no-store",
        });
        const payload = await readJson<ListResponse | { error?: string }>(response);
        if (!response.ok) {
          throw new Error(getErrorMessage(payload, "导出数据读取失败"));
        }
        const result = payload as ListResponse;
        allRecords.push(...result.records);
        expectedTotal = result.total;
        exportPage += 1;
        if (result.records.length === 0 || exportPage > 1000) break;
      } while (allRecords.length < expectedTotal);

      if (!allRecords.length) {
        showToast("当前筛选下没有可导出的人员", "error");
        return;
      }

      const headings = [
        "人员编号",
        "姓名",
        "性别",
        "状态",
        "学校",
        "部门",
        "职位",
        "入职日期",
        "手机号",
        "邮箱",
        "紧急联系人",
        "地址",
        "备注",
        "更新时间",
      ];
      const lines = allRecords.map((record) =>
        [
          record.employeeNo,
          record.name,
          record.gender,
          record.status,
          record.school,
          record.department,
          record.position,
          record.joinDate,
          record.phone,
          record.email,
          record.emergencyContact,
          record.address,
          record.notes,
          record.updatedAt,
        ]
          .map((value) => csvCell(value ?? ""))
          .join(",")
      );
      const csv = `\uFEFF${headings.map(csvCell).join(",")}\r\n${lines.join(
        "\r\n"
      )}`;
      const url = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `人员信息_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast(`已导出 ${allRecords.length} 条人员资料`);
    } catch (exportError) {
      showToast(
        exportError instanceof Error
          ? exportError.message
          : "导出失败，请稍后重试",
        "error"
      );
    } finally {
      setExporting(false);
    }
  }

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setStatus("全部");
    setPage(1);
  }

  const showInitialSkeleton = loading && records.length === 0 && !error;
  const firstVisible = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastVisible = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="personnel-app">
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>

      <header className="app-header">
        <div className="header-inner">
          <div className="brand" aria-label="人事簿人员信息管理">
            <span className="brand-mark" aria-hidden="true">
              人
            </span>
            <span className="brand-copy">
              <strong>人事簿</strong>
              <small>人员信息管理</small>
            </span>
          </div>
          <div className="header-status" aria-label="数据服务状态正常">
            <span className="live-dot" aria-hidden="true" />
            <span>数据已连接</span>
          </div>
        </div>
      </header>

      <main id="main-content" className="main-content">
        <section className="page-heading" aria-labelledby="page-title">
          <div>
            <p className="eyebrow">信息管理 · 人员档案</p>
            <h1 id="page-title">人员档案</h1>
            <p className="page-description">
              统一维护基础资料与联系方式，让每一次更新都有条不紊。
            </p>
          </div>
          <div className="heading-actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={() => void exportCsv()}
              disabled={exporting}
            >
              <span className="button-symbol" aria-hidden="true">
                ⇩
              </span>
              {exporting ? "正在导出…" : "导出 CSV"}
            </button>
            <button className="button button-primary" type="button" onClick={openCreate}>
              <span className="button-symbol" aria-hidden="true">
                ＋
              </span>
              新增人员
            </button>
          </div>
        </section>

        <section className="stats-grid" aria-label="人员概况">
          <StatCard
            label="人员总数"
            value={stats.total}
            note="当前全部档案"
            mark="人"
            tone="stat-primary"
            loading={showInitialSkeleton}
          />
          <StatCard
            label="在职人员"
            value={stats.active}
            note={stats.total ? `占总人数 ${Math.round((stats.active / stats.total) * 100)}%` : "暂无统计"}
            mark="在"
            tone="stat-green"
            loading={showInitialSkeleton}
          />
          <StatCard
            label="部门数量"
            value={stats.departments}
            note="已登记的部门"
            mark="部"
            tone="stat-blue"
            loading={showInitialSkeleton}
          />
          <StatCard
            label="休假人员"
            value={stats.onLeave}
            note={stats.departed ? `另有 ${stats.departed} 人已离职` : "当前休假状态"}
            mark="休"
            tone="stat-amber"
            loading={showInitialSkeleton}
          />
        </section>

        <section className="directory-card" aria-labelledby="directory-title">
          <div className="directory-toolbar">
            <div className="directory-title-wrap">
              <h2 id="directory-title">人员列表</h2>
              <span className="record-count">{formatNumber(total)} 条记录</span>
            </div>

            <div className="filters" role="search">
              <label className="search-field">
                <span className="visually-hidden">搜索人员</span>
                <span className="search-icon" aria-hidden="true" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="搜索姓名、编号、手机或邮箱"
                  maxLength={100}
                />
                {searchInput ? (
                  <button
                    className="clear-search"
                    type="button"
                    onClick={() => setSearchInput("")}
                    aria-label="清空搜索"
                  >
                    ×
                  </button>
                ) : null}
              </label>

              <label className="select-field">
                <span className="visually-hidden">按状态筛选</span>
                <select
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value);
                    setPage(1);
                  }}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option === "全部" ? "全部状态" : option}
                    </option>
                  ))}
                </select>
              </label>

              {hasFilters ? (
                <button className="clear-filters" type="button" onClick={clearFilters}>
                  清除筛选
                </button>
              ) : null}
            </div>
          </div>

          {loading && records.length > 0 ? (
            <div className="loading-line" role="status" aria-label="正在更新列表" />
          ) : null}

          {error ? (
            <div className="inline-alert" role="alert">
              <span className="alert-mark" aria-hidden="true">
                !
              </span>
              <div>
                <strong>暂时无法读取人员信息</strong>
                <p>{error}</p>
              </div>
              <button
                type="button"
                className="text-button"
                onClick={() => setReloadKey((value) => value + 1)}
              >
                重新加载
              </button>
            </div>
          ) : null}

          {showInitialSkeleton ? (
            <div className="table-skeleton" role="status" aria-label="正在加载人员列表">
              {Array.from({ length: 6 }, (_, index) => (
                <div className="skeleton-row" key={index}>
                  <span className="skeleton-avatar" />
                  <span className="skeleton-line skeleton-wide" />
                  <span className="skeleton-line" />
                  <span className="skeleton-line skeleton-medium" />
                  <span className="skeleton-line skeleton-wide" />
                </div>
              ))}
            </div>
          ) : records.length ? (
            <>
              <div className={`table-wrap ${loading ? "is-refreshing" : ""}`}>
                <table>
                  <caption className="visually-hidden">
                    人员基础资料与联系方式
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">人员</th>
                      <th scope="col">部门 / 职位</th>
                      <th scope="col">学校</th>
                      <th scope="col">联系方式</th>
                      <th scope="col">状态</th>
                      <th scope="col">最近更新</th>
                      <th scope="col">
                        <span className="visually-hidden">操作</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((record) => (
                      <tr key={record.id}>
                        <td>
                          <button
                            type="button"
                            className="person-cell"
                            onClick={() => openEdit(record)}
                            aria-label={`编辑 ${record.name} 的资料`}
                          >
                            <span className="avatar" aria-hidden="true">
                              {personInitial(record.name)}
                            </span>
                            <span className="person-copy">
                              <strong>{record.name}</strong>
                              <small>{record.employeeNo || "暂无编号"}</small>
                            </span>
                          </button>
                        </td>
                        <td>
                          <div className="stacked-value">
                            <strong>{record.department || "未分配部门"}</strong>
                            <span>{record.position || "未填写职位"}</span>
                          </div>
                        </td>
                        <td>
                          <span className={record.school ? "school-value" : "muted-value"}>
                            {record.school || "未填写"}
                          </span>
                        </td>
                        <td>
                          <div className="contact-stack">
                            <ContactValue value={record.phone} type="phone" />
                            <ContactValue value={record.email} type="email" />
                          </div>
                        </td>
                        <td>
                          <span className={`status-badge ${statusClass(record.status)}`}>
                            <span aria-hidden="true" />
                            {record.status || "未设置"}
                          </span>
                        </td>
                        <td>
                          <time className="date-value" dateTime={record.updatedAt}>
                            {formatDate(record.updatedAt)}
                          </time>
                        </td>
                        <td className="action-cell">
                          <button
                            type="button"
                            className="row-action"
                            onClick={() => openEdit(record)}
                            aria-label={`编辑 ${record.name}`}
                          >
                            编辑
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className={`mobile-card-list ${loading ? "is-refreshing" : ""}`}>
                {records.map((record) => (
                  <article className="person-card" key={record.id}>
                    <div className="person-card-head">
                      <span className="avatar" aria-hidden="true">
                        {personInitial(record.name)}
                      </span>
                      <div className="person-card-title">
                        <strong>{record.name}</strong>
                        <span>{record.employeeNo || "暂无编号"}</span>
                      </div>
                      <span className={`status-badge ${statusClass(record.status)}`}>
                        <span aria-hidden="true" />
                        {record.status || "未设置"}
                      </span>
                    </div>
                    <dl className="person-card-details">
                      <div>
                        <dt>部门 / 职位</dt>
                        <dd>
                          {record.department || "未分配部门"}
                          {record.position ? ` · ${record.position}` : ""}
                        </dd>
                      </div>
                      <div>
                        <dt>学校</dt>
                        <dd>{record.school || "未填写"}</dd>
                      </div>
                      <div>
                        <dt>手机</dt>
                        <dd>
                          <ContactValue value={record.phone} type="phone" />
                        </dd>
                      </div>
                      <div>
                        <dt>邮箱</dt>
                        <dd>
                          <ContactValue value={record.email} type="email" />
                        </dd>
                      </div>
                    </dl>
                    <div className="person-card-foot">
                      <span>更新于 {formatDate(record.updatedAt)}</span>
                      <button type="button" onClick={() => openEdit(record)}>
                        查看并编辑
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              <nav className="pagination" aria-label="人员列表分页">
                <p>
                  显示 {firstVisible}–{lastVisible}，共 {formatNumber(total)} 条
                </p>
                <div className="page-controls">
                  <button
                    type="button"
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    disabled={page === 1 || loading}
                    aria-label="上一页"
                  >
                    ‹
                  </button>
                  {visiblePages.map((pageNumber) => (
                    <button
                      type="button"
                      key={pageNumber}
                      className={pageNumber === page ? "current" : ""}
                      onClick={() => setPage(pageNumber)}
                      aria-current={pageNumber === page ? "page" : undefined}
                      disabled={loading}
                    >
                      {pageNumber}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                    disabled={page === pageCount || loading}
                    aria-label="下一页"
                  >
                    ›
                  </button>
                </div>
              </nav>
            </>
          ) : !error ? (
            <div className="empty-state">
              <span className="empty-mark" aria-hidden="true">
                人
              </span>
              <h3>{hasFilters ? "没有找到匹配的人员" : "还没有人员档案"}</h3>
              <p>
                {hasFilters
                  ? "试试调整关键词或状态筛选。"
                  : "添加第一位人员，开始维护基础资料与联系方式。"}
              </p>
              {hasFilters ? (
                <button className="button button-secondary" type="button" onClick={clearFilters}>
                  清除筛选
                </button>
              ) : (
                <button className="button button-primary" type="button" onClick={openCreate}>
                  ＋ 新增人员
                </button>
              )}
            </div>
          ) : null}
        </section>
      </main>

      <dialog
        ref={drawerRef}
        className="drawer-dialog"
        aria-labelledby="drawer-title"
        onCancel={(event) => {
          event.preventDefault();
          requestCloseDrawer();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) requestCloseDrawer();
        }}
      >
        <div className="drawer-panel">
          <div className="drawer-header">
            <div>
              <p>{drawer?.mode === "edit" ? "人员档案" : "新增档案"}</p>
              <h2 id="drawer-title">
                {drawer?.mode === "edit" ? "编辑人员资料" : "新增人员"}
              </h2>
            </div>
            <button
              className="icon-button"
              type="button"
              onClick={requestCloseDrawer}
              aria-label="关闭编辑面板"
            >
              ×
            </button>
          </div>

          <form className="personnel-form" onSubmit={savePersonnel} noValidate>
            <div className="drawer-body">
              {formError ? (
                <div className="form-alert" role="alert">
                  <span aria-hidden="true">!</span>
                  {formError}
                </div>
              ) : null}

              <fieldset>
                <legend>
                  <span className="section-mark" aria-hidden="true">
                    基
                  </span>
                  <span>
                    <strong>基础信息</strong>
                    <small>用于快速识别和归类人员</small>
                  </span>
                </legend>
                <div className="form-grid">
                  <label className="form-field">
                    <span>
                      姓名 <b aria-hidden="true">*</b>
                    </span>
                    <input
                      ref={nameInputRef}
                      name="name"
                      value={form.name}
                      onChange={(event) => setFormField("name", event.target.value)}
                      maxLength={80}
                      autoComplete="name"
                      aria-invalid={Boolean(fieldErrors.name)}
                      aria-describedby={fieldErrors.name ? "name-error" : undefined}
                      placeholder="请输入姓名"
                    />
                    {fieldErrors.name ? (
                      <small className="field-error" id="name-error">
                        {fieldErrors.name}
                      </small>
                    ) : null}
                  </label>

                  <label className="form-field">
                    <span>
                      人员编号
                      {drawer?.mode === "create" ? <em>留空自动生成</em> : <b aria-hidden="true">*</b>}
                    </span>
                    <input
                      name="employeeNo"
                      value={form.employeeNo}
                      onChange={(event) =>
                        setFormField("employeeNo", event.target.value)
                      }
                      maxLength={40}
                      aria-invalid={Boolean(fieldErrors.employeeNo)}
                      aria-describedby={
                        fieldErrors.employeeNo ? "employee-no-error" : undefined
                      }
                      placeholder="例如：RY-2026-001"
                    />
                    {fieldErrors.employeeNo ? (
                      <small className="field-error" id="employee-no-error">
                        {fieldErrors.employeeNo}
                      </small>
                    ) : null}
                  </label>

                  <label className="form-field">
                    <span>性别</span>
                    <select
                      name="gender"
                      value={form.gender}
                      onChange={(event) => setFormField("gender", event.target.value)}
                    >
                      {GENDER_OPTIONS.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </label>

                  <label className="form-field">
                    <span>人员状态</span>
                    <select
                      name="status"
                      value={form.status}
                      onChange={(event) => setFormField("status", event.target.value)}
                    >
                      {FORM_STATUS_OPTIONS.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </label>

                  <label className="form-field form-field-wide">
                    <span>毕业学校</span>
                    <input
                      name="school"
                      value={form.school}
                      onChange={(event) => setFormField("school", event.target.value)}
                      maxLength={160}
                      placeholder="请输入学校名称"
                    />
                  </label>

                  <label className="form-field">
                    <span>部门</span>
                    <input
                      name="department"
                      value={form.department}
                      onChange={(event) =>
                        setFormField("department", event.target.value)
                      }
                      maxLength={100}
                      placeholder="例如：产品设计部"
                    />
                  </label>

                  <label className="form-field">
                    <span>职位</span>
                    <input
                      name="position"
                      value={form.position}
                      onChange={(event) => setFormField("position", event.target.value)}
                      maxLength={100}
                      placeholder="例如：产品经理"
                    />
                  </label>

                  <label className="form-field">
                    <span>入职日期</span>
                    <input
                      name="joinDate"
                      type="date"
                      value={form.joinDate}
                      onChange={(event) => setFormField("joinDate", event.target.value)}
                      aria-invalid={Boolean(fieldErrors.joinDate)}
                      aria-describedby={
                        fieldErrors.joinDate ? "join-date-error" : undefined
                      }
                    />
                    {fieldErrors.joinDate ? (
                      <small className="field-error" id="join-date-error">
                        {fieldErrors.joinDate}
                      </small>
                    ) : null}
                  </label>
                </div>
              </fieldset>

              <fieldset>
                <legend>
                  <span className="section-mark section-contact" aria-hidden="true">
                    联
                  </span>
                  <span>
                    <strong>联系方式</strong>
                    <small>手机、邮箱与紧急联系信息</small>
                  </span>
                </legend>
                <div className="form-grid">
                  <label className="form-field">
                    <span>手机号码</span>
                    <input
                      name="phone"
                      type="tel"
                      value={form.phone}
                      onChange={(event) => setFormField("phone", event.target.value)}
                      maxLength={50}
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder="请输入手机号码"
                    />
                  </label>

                  <label className="form-field">
                    <span>电子邮箱</span>
                    <input
                      name="email"
                      type="email"
                      value={form.email}
                      onChange={(event) => setFormField("email", event.target.value)}
                      maxLength={254}
                      autoComplete="email"
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? "email-error" : undefined}
                      placeholder="name@example.com"
                    />
                    {fieldErrors.email ? (
                      <small className="field-error" id="email-error">
                        {fieldErrors.email}
                      </small>
                    ) : null}
                  </label>

                  <label className="form-field form-field-wide">
                    <span>紧急联系人</span>
                    <input
                      name="emergencyContact"
                      value={form.emergencyContact}
                      onChange={(event) =>
                        setFormField("emergencyContact", event.target.value)
                      }
                      maxLength={120}
                      placeholder="姓名及联系电话"
                    />
                  </label>

                  <label className="form-field form-field-wide">
                    <span>联系地址</span>
                    <input
                      name="address"
                      value={form.address}
                      onChange={(event) => setFormField("address", event.target.value)}
                      maxLength={300}
                      autoComplete="street-address"
                      placeholder="请输入联系地址"
                    />
                  </label>
                </div>
              </fieldset>

              <fieldset>
                <legend>
                  <span className="section-mark section-note" aria-hidden="true">
                    记
                  </span>
                  <span>
                    <strong>备注</strong>
                    <small>记录必要的补充信息</small>
                  </span>
                </legend>
                <label className="form-field">
                  <span className="visually-hidden">备注内容</span>
                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={(event) => setFormField("notes", event.target.value)}
                    maxLength={2000}
                    rows={4}
                    placeholder="可填写其他需要关注的信息…"
                  />
                  <small className="character-count">{form.notes.length} / 2000</small>
                </label>
              </fieldset>
            </div>

            <div className="drawer-footer">
              {drawer?.mode === "edit" ? (
                <button
                  type="button"
                  className="delete-link"
                  onClick={() => setDeleteTarget(drawer.record)}
                  disabled={saving}
                >
                  删除此人员
                </button>
              ) : (
                <span />
              )}
              <div>
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={requestCloseDrawer}
                  disabled={saving}
                >
                  取消
                </button>
                <button className="button button-primary" type="submit" disabled={saving}>
                  {saving ? (
                    <span className="button-spinner" aria-hidden="true" />
                  ) : null}
                  {saving
                    ? "保存中…"
                    : drawer?.mode === "edit"
                      ? "保存更改"
                      : "添加人员"}
                </button>
              </div>
            </div>
          </form>
        </div>
      </dialog>

      <dialog
        ref={deleteDialogRef}
        className="confirm-dialog"
        aria-labelledby="delete-title"
        aria-describedby="delete-description"
        onCancel={(event) => {
          event.preventDefault();
          if (!deleting) setDeleteTarget(null);
        }}
      >
        <div className="confirm-mark" aria-hidden="true">
          !
        </div>
        <h2 id="delete-title">确定删除人员档案？</h2>
        <p id="delete-description">
          删除后，<strong>{deleteTarget?.name}</strong>
          的基础资料与联系方式将无法恢复。
        </p>
        <div className="confirm-actions">
          <button
            ref={deleteCancelRef}
            type="button"
            className="button button-secondary"
            onClick={() => setDeleteTarget(null)}
            disabled={deleting}
          >
            取消
          </button>
          <button
            type="button"
            className="button button-danger"
            onClick={() => void confirmDelete()}
            disabled={deleting}
          >
            {deleting ? "正在删除…" : "确认删除"}
          </button>
        </div>
      </dialog>

      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toast ? (
          <div className={`toast toast-${toast.tone}`} key={toast.id} role="status">
            <span className="toast-mark" aria-hidden="true">
              {toast.tone === "success" ? "✓" : "!"}
            </span>
            <span>{toast.message}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="关闭通知">
              ×
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
