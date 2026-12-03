import { useMemo } from "react";
import ReactFlow, {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  type Edge,
  type Node,
  type NodeProps,
} from "reactflow";
import "reactflow/dist/style.css";
import type { LineageEdge, LineageNode } from "../services/api";
import { cn } from "../lib/cn";

export const layerStyles: Record<string, { border: string; badge: string; dot: string; label: string }> = {
  source: { border: "border-emerald-300", badge: "bg-emerald-50 text-emerald-700", dot: "#34d399", label: "Source" },
  seed: { border: "border-amber-300", badge: "bg-amber-50 text-amber-700", dot: "#fbbf24", label: "Seed" },
  staging: { border: "border-sky-300", badge: "bg-sky-50 text-sky-700", dot: "#38bdf8", label: "Staging" },
  intermediate: { border: "border-violet-300", badge: "bg-violet-50 text-violet-700", dot: "#a78bfa", label: "Intermediate" },
  marts: { border: "border-brand-300", badge: "bg-brand-50 text-brand-700", dot: "#4f7dfb", label: "Mart" },
  other: { border: "border-slate-300", badge: "bg-slate-100 text-slate-600", dot: "#94a3b8", label: "Other" },
};

const layerOrder = ["source", "seed", "staging", "intermediate", "marts", "other"];

type NodeData = { model: LineageNode; selected: boolean; onSelect: (id: string) => void };

function LineageNodeCard({ data }: NodeProps<NodeData>) {
  const style = layerStyles[data.model.layer] ?? layerStyles.other;
  return (
    <button
      onClick={() => data.onSelect(data.model.id)}
      className={cn(
        "w-[214px] rounded-xl border-2 bg-white px-3 py-2 text-left shadow-sm transition-shadow hover:shadow-md",
        style.border,
        data.selected && "ring-2 ring-brand-400 ring-offset-1",
      )}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-slate-400" />
      <div className="flex items-center justify-between gap-2">
        <span className={cn("rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide", style.badge)}>
          {style.label}
        </span>
        <span className="text-[9px] uppercase text-slate-400">{data.model.materialized ?? "—"}</span>
      </div>
      <p className="mt-1 truncate font-mono text-[12px] font-medium text-slate-800">{data.model.name}</p>
      <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
        <span>{data.model.columns.length} cols</span>
        <span>·</span>
        <span>{data.model.tests.length} tests</span>
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-brand-400" />
    </button>
  );
}

const nodeTypes = { lineage: LineageNodeCard };

export function LineageGraph({
  nodes,
  edges,
  selectedId,
  onSelect,
}: {
  nodes: LineageNode[];
  edges: LineageEdge[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const flowNodes = useMemo<Node<NodeData>[]>(() => {
    const grouped = new Map<string, LineageNode[]>();
    layerOrder.forEach((layer) => grouped.set(layer, []));
    nodes.forEach((node) => {
      const layer = grouped.has(node.layer) ? node.layer : "other";
      grouped.get(layer)!.push(node);
    });
    grouped.forEach((list) => list.sort((a, b) => a.name.localeCompare(b.name)));

    const result: Node<NodeData>[] = [];
    layerOrder.forEach((layer, column) => {
      (grouped.get(layer) ?? []).forEach((model, row) => {
        result.push({
          id: model.id,
          type: "lineage",
          position: { x: column * 290, y: row * 96 + 30 },
          data: { model, selected: model.id === selectedId, onSelect },
        });
      });
    });
    return result;
  }, [nodes, selectedId, onSelect]);

  const flowEdges = useMemo<Edge[]>(
    () =>
      edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: "smoothstep",
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: "#94a3b8" },
        style: { stroke: "#94a3b8", strokeWidth: 1.5 },
      })),
    [edges],
  );

  const nodeColor = (node: Node) => {
    const layer = (node.data as NodeData | undefined)?.model?.layer ?? "other";
    return layerStyles[layer]?.dot ?? "#94a3b8";
  };

  return (
    <div className="h-[560px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.25}
        maxZoom={1.4}
        nodesDraggable={false}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={18} color="#dbe2ea" />
        <Controls showInteractive={false} />
        <MiniMap nodeColor={nodeColor} nodeStrokeWidth={2} pannable zoomable className="!bg-white" />
      </ReactFlow>
    </div>
  );
}
