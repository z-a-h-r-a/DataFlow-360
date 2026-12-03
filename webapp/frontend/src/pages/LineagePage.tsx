import { useEffect, useMemo, useState } from "react";
import { Boxes, GitBranch, KeyRound, Network, ShieldCheck } from "lucide-react";
import { api } from "../services/api";
import { useApi } from "../hooks/useApi";
import { Badge, Card, CardHeader, ErrorState, PageHeader, Spinner, StatusPill, Tabs } from "../components/ui";
import { LineageGraph, layerStyles } from "../components/LineageGraph";
import { StarSchema } from "../components/StarSchema";

type TabKey = "graph" | "star";

export default function LineagePage() {
  const { data, error, loading, reload } = useApi(api.lineage, "lineage");
  const [tab, setTab] = useState<TabKey>("graph");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!data || selectedId) return;
    const mart = data.nodes.find((node) => node.layer === "marts");
    setSelectedId((mart ?? data.nodes[0])?.id ?? null);
  }, [data, selectedId]);

  const selected = useMemo(
    () => data?.nodes.find((node) => node.id === selectedId) ?? null,
    [data, selectedId],
  );

  if (loading && !data) return <Spinner label="Building lineage graph…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  const layers = Array.from(new Set(data.nodes.map((node) => node.layer)));

  return (
    <div>
      <PageHeader
        eyebrow="Architecture"
        title="Data lineage"
        subtitle="Interactive model graph parsed from the dbt manifest, plus the star schema exposed to BI."
        actions={
          <Tabs<TabKey>
            value={tab}
            onChange={setTab}
            items={[
              { key: "graph", label: "Model graph" },
              { key: "star", label: "Star schema" },
            ]}
          />
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 p-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-brand-200 bg-brand-50 text-brand-600">
            <Boxes className="h-4 w-4" />
          </div>
          <div>
            <p className="text-lg font-bold text-slate-900">{data.nodes.length}</p>
            <p className="text-[11px] text-slate-500">manifest nodes</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-violet-200 bg-violet-50 text-violet-600">
            <Network className="h-4 w-4" />
          </div>
          <div>
            <p className="text-lg font-bold text-slate-900">{data.edges.length}</p>
            <p className="text-[11px] text-slate-500">dependency edges</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600">
            <GitBranch className="h-4 w-4" />
          </div>
          <div>
            <p className="text-lg font-bold text-slate-900">
              {data.star_schema.facts.length} + {data.star_schema.dimensions.length}
            </p>
            <p className="text-[11px] text-slate-500">facts + dimensions</p>
          </div>
        </Card>
      </div>

      {tab === "graph" ? (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <LineageGraph
                nodes={data.nodes}
                edges={data.edges}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {layers.map((layer) => {
                  const style = layerStyles[layer] ?? layerStyles.other;
                  return (
                    <span
                      key={layer}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600"
                    >
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: style.dot }} />
                      {style.label}
                    </span>
                  );
                })}
              </div>
            </div>

            <Card className="h-fit">
              <CardHeader title="Node inspector" subtitle="Select a node in the graph" />
              {selected ? (
                <div className="space-y-4 px-5 py-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900">{selected.name}</span>
                      <StatusPill status={selected.status} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone="default">{layerStyles[selected.layer]?.label ?? selected.layer}</Badge>
                      <Badge tone="neutral">{selected.resource_type}</Badge>
                      {selected.materialized && <Badge tone="info">{selected.materialized}</Badge>}
                    </div>
                  </div>

                  {selected.description && selected.description !== "—" && (
                    <p className="text-xs leading-relaxed text-slate-500">{selected.description}</p>
                  )}

                  <div className="text-[11px] text-slate-500">
                    <span className="font-medium text-slate-400">schema</span>{" "}
                    <span className="font-mono">{selected.schema || "—"}</span>
                  </div>

                  <div>
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <KeyRound className="h-3 w-3" /> Columns ({selected.columns.length})
                    </p>
                    <div className="max-h-40 space-y-1 overflow-auto rounded-lg border border-slate-100 bg-slate-50/60 p-2">
                      {selected.columns.length === 0 ? (
                        <p className="text-[11px] text-slate-400">No columns declared.</p>
                      ) : (
                        selected.columns.map((column) => (
                          <div key={column.name} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-slate-700">{column.name}</span>
                            <span className="font-mono text-[10px] text-slate-400">{column.type}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <ShieldCheck className="h-3 w-3" /> Tests ({selected.tests.length})
                    </p>
                    {selected.tests.length === 0 ? (
                      <p className="text-[11px] text-slate-400">No tests attached.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {selected.tests.map((test) => (
                          <span
                            key={test}
                            className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-700"
                          >
                            {test}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Depends on ({selected.depends_on.length})
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {selected.depends_on.length === 0 ? (
                        <span className="text-[11px] text-slate-400">Source node.</span>
                      ) : (
                        selected.depends_on.map((dep) => (
                          <span
                            key={dep}
                            className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                          >
                            {dep}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="px-5 py-8 text-center text-xs text-slate-400">No node selected.</p>
              )}
            </Card>
          </div>
        </>
      ) : (
        <StarSchema facts={data.star_schema.facts} dimensions={data.star_schema.dimensions} />
      )}
    </div>
  );
}
