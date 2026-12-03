import { KeyRound, Layers, Link2 } from "lucide-react";
import type { StarDimension, StarFact } from "../services/api";
import { Badge, Card } from "./ui";

export function StarSchema({
  facts,
  dimensions,
}: {
  facts: StarFact[];
  dimensions: StarDimension[];
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        {facts.map((fact) => (
          <Card key={fact.name} className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-brand-100 bg-brand-50/60 px-5 py-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-brand-600" />
                <span className="font-mono text-sm font-semibold text-slate-900">{fact.name}</span>
              </div>
              <Badge tone="info">fact</Badge>
            </div>
            <div className="space-y-4 px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Grain</p>
                <p className="mt-0.5 text-sm text-slate-700">{fact.grain}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Primary key
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {fact.primary_key.map((key) => (
                    <span
                      key={key}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600"
                    >
                      <KeyRound className="h-3 w-3" /> {key}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Dimensions
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {fact.dimensions.map((dim) => (
                    <span
                      key={dim.key}
                      className="inline-flex items-center gap-1 rounded-md border border-brand-100 bg-brand-50 px-2 py-0.5 text-[11px] text-brand-700"
                    >
                      <Link2 className="h-3 w-3" /> {dim.name}
                      <span className="font-mono text-[10px] text-brand-400">({dim.key})</span>
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Measures
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {fact.measures.map((measure) => (
                    <span
                      key={measure}
                      className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600"
                    >
                      {measure}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Conformed dimensions</h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {dimensions.map((dim) => (
            <Card key={dim.name} className="p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-medium text-slate-800">{dim.name}</span>
                <Badge tone="default">dim</Badge>
              </div>
              <p className="mt-1 font-mono text-[11px] text-brand-600">{dim.key}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {dim.attributes.map((attr) => (
                  <span
                    key={attr}
                    className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500"
                  >
                    {attr}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
