const API_BASE = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      detail = body.detail ?? JSON.stringify(body);
    } catch {
      /* keep statusText */
    }
    throw new ApiError(typeof detail === "string" ? detail : "Request failed", response.status);
  }
  return (await response.json()) as T;
}

/* ----------------------------- types ----------------------------- */
export interface HealthResponse {
  status: string;
  time: string;
  checks: Record<string, boolean>;
  busy: boolean;
  active_job: string | null;
}

export interface DocumentedBenchmarks {
  models: number;
  seeds: number;
  expected_checks: number;
  data_tests: number;
  singular_tests: number;
  build_time_seconds: number;
  source_seed: number;
}

export interface RunSummary {
  available: boolean;
  message?: string;
  total_checks: number;
  checks_passed: number;
  tests_total: number;
  tests_passed: number;
  failed: number;
  warned: number;
  skipped: number;
  success_pct: number;
  elapsed_seconds: number | null;
  last_command: string | null;
  generated_at: string | null;
  invocation_id?: string;
  overall: string;
  latest_test_result: string;
  resource_counts?: Record<string, number>;
  manifest_node_count?: number;
}

export interface Kpis {
  total_orders: number;
  delivered_orders: number;
  revenue: number;
  avg_order_value: number;
  on_time_rate: number;
  avg_delivery_days: number;
}

export interface SummaryResponse {
  project: {
    name: string;
    subtitle: string;
    date: string;
    challenge: string;
    architecture: string[];
  };
  documented: DocumentedBenchmarks;
  manifest: { available: boolean; models: number | null; seeds: number | null };
  live: {
    available: boolean;
    kpis: Kpis | null;
    table_counts: Record<string, number> | null;
  };
  last_run: RunSummary;
  data_source: string;
  paths: { project: string; database: string; target: string };
}

export interface TestItem {
  unique_id: string;
  name: string;
  model: string;
  status: string;
  severity: string;
  description: string;
  execution_time: number;
  failures: number | null;
  message: string | null;
  singular: boolean;
  depends_on: string[];
  compiled_code: string;
}

export interface TestsResponse {
  summary: RunSummary;
  tests: TestItem[];
  documented: DocumentedBenchmarks;
}

export interface RevenueRow {
  year: number;
  month: number;
  month_name: string;
  orders: number;
  revenue: number;
  avg_order_value: number;
  mom_growth_pct: number | null;
}

export interface CategoryRow {
  product_category_name: string;
  orders: number;
  units: number;
  revenue: number;
  avg_item_price: number;
  freight_revenue: number;
}

export interface RfmRow {
  segment: string;
  customers: number;
  avg_recency_days: number;
  avg_frequency: number;
  avg_monetary: number;
  total_revenue: number;
}

export interface OrderStatusRow {
  order_status: string;
  orders: number;
  revenue: number;
}

export interface DeliveryResponse {
  summary: {
    on_time: number;
    late: number;
    pending: number;
    avg_delivery_days: number;
    on_time_rate: number;
  };
  buckets: Array<{ bucket: string; orders: number }>;
}

export interface LineageNode {
  id: string;
  name: string;
  resource_type: string;
  layer: string;
  schema: string;
  materialized: string | null;
  description: string;
  columns: Array<{ name: string; type: string }>;
  tests: string[];
  status: string;
  depends_on: string[];
}

export interface LineageEdge {
  id: string;
  source: string;
  target: string;
}

export interface StarFact {
  name: string;
  grain: string;
  primary_key: string[];
  dimensions: Array<{ name: string; key: string }>;
  measures: string[];
}

export interface StarDimension {
  name: string;
  key: string;
  attributes: string[];
}

export interface LineageResponse {
  source: string;
  nodes: LineageNode[];
  edges: LineageEdge[];
  star_schema: { facts: StarFact[]; dimensions: StarDimension[] };
}

export interface TableInfo {
  schema: string;
  name: string;
  type: string;
  row_count: number | null;
}

export interface TableDetail {
  schema: string;
  name: string;
  row_count: number;
  columns: Array<{ name: string; type: string; nullable: boolean }>;
  rows: Array<Record<string, unknown>>;
  limit: number;
}

export interface QueryResult {
  columns: string[];
  rows: Array<Record<string, unknown>>;
  row_count: number;
  limit: number;
  truncated: boolean;
}

export interface JobLog {
  ts: string;
  stream: string;
  message: string;
}

export interface JobResponse {
  id: string;
  action: string;
  name: string;
  status: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  exit_code: number | null;
  error: string | null;
  log_count: number;
  logs: JobLog[];
}

export interface StageInfo {
  key: string;
  label: string;
  description: string;
  model_count: number;
  status: string;
  duration_seconds: number | null;
  outputs?: string[];
}

export interface PipelineStatus {
  busy: boolean;
  active_job: string | null;
  stages: StageInfo[];
  last_run: RunSummary;
  recent_jobs: JobResponse[];
}

export interface DemoStatus {
  seed_exists: boolean;
  backup_exists: boolean;
  state: "healthy" | "broken";
  negative_price_rows: number;
  min_price: number | null;
  seed_path: string;
  backup_path: string;
  can_break: boolean;
  can_restore: boolean;
  busy: boolean;
}

export interface DocInfo {
  key: string;
  title: string;
  path: string;
  exists: boolean;
}

export interface DocContent extends DocInfo {
  content: string;
}

export interface DemoActionResult {
  broken?: boolean;
  restored?: boolean;
  modified?: {
    order_id: string;
    order_item_id: string;
    original_price: string;
    new_price: string;
  };
  job_id: string;
  job: JobResponse;
  expected: string;
}

/* --------------------------- endpoints --------------------------- */
export const api = {
  health: () => request<HealthResponse>("/api/health"),
  summary: () => request<SummaryResponse>("/api/project/summary"),
  pipelineStatus: () => request<PipelineStatus>("/api/pipeline/status"),
  runAction: (action: string) =>
    request<JobResponse>(`/api/pipeline/${action}`, { method: "POST" }),
  getJob: (id: string, since = 0) =>
    request<JobResponse>(`/api/jobs/${id}?since=${since}`),
  listJobs: (limit = 10) => request<JobResponse[]>(`/api/jobs?limit=${limit}`),

  testsResults: () => request<TestsResponse>("/api/tests/results"),

  kpis: () => request<Kpis>("/api/analytics/kpis"),
  revenue: () => request<RevenueRow[]>("/api/analytics/revenue"),
  categories: (limit = 10) =>
    request<CategoryRow[]>(`/api/analytics/categories?limit=${limit}`),
  rfm: () => request<RfmRow[]>("/api/analytics/rfm"),
  orderStatus: () => request<OrderStatusRow[]>("/api/analytics/order-status"),
  delivery: () => request<DeliveryResponse>("/api/analytics/delivery"),

  lineage: () => request<LineageResponse>("/api/lineage"),

  tables: () => request<TableInfo[]>("/api/database/tables"),
  table: (schema: string, name: string, limit = 100) =>
    request<TableDetail>(`/api/database/table/${schema}/${name}?limit=${limit}`),
  query: (sql: string, limit?: number) =>
    request<QueryResult>("/api/database/query", {
      method: "POST",
      body: JSON.stringify({ sql, limit }),
    }),

  demoStatus: () => request<DemoStatus>("/api/demo/status"),
  demoBreak: () =>
    request<DemoActionResult>("/api/demo/break-data", { method: "POST" }),
  demoRestore: () =>
    request<DemoActionResult>("/api/demo/restore-data", { method: "POST" }),

  docs: () => request<DocInfo[]>("/api/docs"),
  doc: (key: string) => request<DocContent>(`/api/docs/${key}`),
};
