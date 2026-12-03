import { useEffect, useMemo, useRef, useState } from "react";
import {
  Database,
  Download,
  Play,
  Search,
  ShieldAlert,
  Table2,
  TerminalSquare,
} from "lucide-react";
import { api, type TableDetail } from "../services/api";
import { useApi } from "../hooks/useApi";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  PageHeader,
  Spinner,
} from "../components/ui";
import { cn } from "../lib/cn";
import { downloadCsv } from "../lib/download";
import { formatNumber } from "../lib/format";

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function DatabasePage() {
  const tables = useApi(api.tables, "tables");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<{ schema: string; name: string } | null>(null);

  useEffect(() => {
    if (!tables.data || selected) return;
    if (tables.data.length > 0) {
      setSelected({ schema: tables.data[0].schema, name: tables.data[0].name });
    }
  }, [tables.data, selected]);

  const detail = useApi<TableDetail | null>(
    () =>
      selected
        ? api.table(selected.schema, selected.name, 100)
        : Promise.resolve(null),
    selected ? `${selected.schema}.${selected.name}` : "none",
  );

  const filteredTables = useMemo(() => {
    const list = tables.data ?? [];
    const query = search.trim().toLowerCase();
    if (!query) return list;
    return list.filter(
      (table) =>
        table.name.toLowerCase().includes(query) || table.schema.toLowerCase().includes(query),
    );
  }, [tables.data, search]);

  const [sql, setSql] = useState("select * from marts.fct_orders limit 20;");
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [queryResult, setQueryResult] = useState<{
    columns: string[];
    rows: Array<Record<string, unknown>>;
    row_count: number;
    truncated: boolean;
  } | null>(null);
  const autoRan = useRef(false);

  const runQuery = async () => {
    if (!sql.trim() || queryLoading) return;
    setQueryLoading(true);
    setQueryError(null);
    try {
      const result = await api.query(sql, 100);
      setQueryResult(result);
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : String(err));
      setQueryResult(null);
    } finally {
      setQueryLoading(false);
    }
  };

  useEffect(() => {
    if (autoRan.current) return;
    autoRan.current = true;
    void runQuery();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof filteredTables>();
    filteredTables.forEach((table) => {
      const list = map.get(table.schema) ?? [];
      list.push(table);
      map.set(table.schema, list);
    });
    return Array.from(map.entries());
  }, [filteredTables]);

  const isBlocked = Boolean(
    queryError &&
      /only select|forbidden keyword|multiple statements|empty query/i.test(queryError),
  );

  return (
    <div>
      <PageHeader
        eyebrow="Exploration"
        title="Database explorer"
        subtitle="Browse the DuckDB warehouse and run read-only SQL against it. Destructive statements are rejected by the API."
        actions={
          <Badge tone="success" dot>
            read-only
          </Badge>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex h-[560px] flex-col">
          <CardHeader
            title="Tables"
            subtitle={tables.data ? `${tables.data.length} relations` : "Loading…"}
          />
          <div className="border-b border-slate-100 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Filter tables…"
                className="h-8 w-full rounded-lg border border-slate-300 pl-8 pr-2 text-xs focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
          </div>
          <div className="flex-1 overflow-auto p-2">
            {tables.loading && !tables.data ? (
              <Spinner label="Listing tables…" />
            ) : tables.error ? (
              <ErrorState message={tables.error} onRetry={tables.reload} />
            ) : grouped.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-slate-400">No tables match.</p>
            ) : (
              grouped.map(([schema, list]) => (
                <div key={schema} className="mb-2">
                  <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    {schema}
                  </p>
                  {list.map((table) => {
                    const active = selected?.schema === table.schema && selected?.name === table.name;
                    return (
                      <button
                        key={`${table.schema}.${table.name}`}
                        onClick={() => setSelected({ schema: table.schema, name: table.name })}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs",
                          active
                            ? "bg-brand-50 text-brand-700"
                            : "text-slate-600 hover:bg-slate-50",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Table2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate font-mono">{table.name}</span>
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {table.row_count !== null ? formatNumber(table.row_count) : table.type}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title={selected ? `${selected.schema}.${selected.name}` : "Table preview"}
            subtitle={
              detail.data
                ? `${formatNumber(detail.data.row_count)} rows · showing up to ${detail.data.limit}`
                : "Select a table"
            }
            actions={
              detail.data ? (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Download className="h-3.5 w-3.5" />}
                  onClick={() =>
                    downloadCsv(detail.data!.rows, `${detail.data!.name}-preview.csv`)
                  }
                >
                  CSV
                </Button>
              ) : undefined
            }
          />
          <div className="p-4">
            {!selected ? (
              <EmptyState
                title="Pick a table"
                description="Choose a relation from the list to inspect its schema and sample rows."
                icon={<Database className="h-6 w-6" />}
              />
            ) : detail.loading && !detail.data ? (
              <Spinner label="Loading table…" />
            ) : detail.error ? (
              <ErrorState message={detail.error} onRetry={detail.reload} />
            ) : detail.data ? (
              <>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {detail.data.columns.map((column) => (
                    <span
                      key={column.name}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px]"
                    >
                      <span className="font-mono text-slate-700">{column.name}</span>
                      <span className="font-mono text-[10px] text-slate-400">{column.type}</span>
                    </span>
                  ))}
                </div>
                <div className="max-h-[380px] overflow-auto rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="sticky top-0 bg-slate-100">
                      <tr>
                        {detail.data.columns.map((column) => (
                          <th
                            key={column.name}
                            className="whitespace-nowrap px-2.5 py-2 font-semibold text-slate-600"
                          >
                            {column.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.data.rows.map((row, index) => (
                        <tr key={index} className="hover:bg-slate-50">
                          {detail.data!.columns.map((column) => (
                            <td
                              key={column.name}
                              className="max-w-[260px] truncate whitespace-nowrap px-2.5 py-1.5 font-mono text-slate-600"
                              title={cellText(row[column.name])}
                            >
                              {cellText(row[column.name])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {detail.data.rows.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-400">Table is empty.</p>
                )}
              </>
            ) : null}
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="SQL console"
          subtitle="Read-only queries against the DuckDB warehouse."
          actions={
            <Button
              size="sm"
              icon={<Play className="h-3.5 w-3.5" />}
              onClick={runQuery}
              loading={queryLoading}
            >
              Run query
            </Button>
          }
        />
        <div className="grid gap-3 p-4 lg:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <TerminalSquare className="h-3.5 w-3.5" /> SQL
            </div>
            <textarea
              value={sql}
              onChange={(event) => setSql(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  void runQuery();
                }
              }}
              spellCheck={false}
              rows={9}
              className="w-full resize-y rounded-xl border border-slate-800 bg-navy-950 p-3 font-mono text-[12px] leading-relaxed text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-400"
            />
            <p className="mt-1 text-[10px] text-slate-400">Ctrl + Enter to run · max 100 rows</p>
          </div>
          <div>
            {queryLoading && !queryResult && <Spinner label="Running query…" />}
            {!queryLoading && isBlocked && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-800">
                  <ShieldAlert className="h-4 w-4" />
                  Query blocked
                </div>
                <p className="mt-1 text-xs text-amber-700">
                  Only read-only statements are accepted: SELECT, WITH, DESCRIBE, SHOW.
                  Mutating statements are rejected before execution.
                </p>
                <p className="mt-1.5 font-mono text-[10px] text-amber-700/80">{queryError}</p>
              </div>
            )}
            {!queryLoading && queryError && !isBlocked && <ErrorState message={queryError} />}
            {!queryError && queryResult && (
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {queryResult.row_count} row{queryResult.row_count === 1 ? "" : "s"}
                    {queryResult.truncated ? " (truncated)" : ""}
                  </span>
                  <button
                    onClick={() => downloadCsv(queryResult.rows, "query-result.csv")}
                    className="text-brand-600 hover:underline"
                  >
                    Download CSV
                  </button>
                </div>
                <div className="max-h-[260px] overflow-auto rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="sticky top-0 bg-slate-100">
                      <tr>
                        {queryResult.columns.map((column) => (
                          <th key={column} className="whitespace-nowrap px-2.5 py-2 font-semibold text-slate-600">
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {queryResult.rows.map((row, index) => (
                        <tr key={index} className="hover:bg-slate-50">
                          {queryResult.columns.map((column) => (
                            <td
                              key={column}
                              className="max-w-[220px] truncate whitespace-nowrap px-2.5 py-1.5 font-mono text-slate-600"
                            >
                              {cellText(row[column])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {!queryLoading && !queryError && !queryResult && (
              <EmptyState
                title="No results yet"
                description="Write a SELECT statement and run it to preview rows."
                icon={<TerminalSquare className="h-6 w-6" />}
              />
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
