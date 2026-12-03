import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookOpen, Download, FileText } from "lucide-react";
import { api, type DocContent } from "../services/api";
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

function downloadMarkdown(content: string, filename: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function DocumentationPage() {
  const docs = useApi(api.docs, "docs");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!docs.data || selectedKey) return;
    const first = docs.data.find((doc) => doc.exists) ?? docs.data[0];
    setSelectedKey(first?.key ?? null);
  }, [docs.data, selectedKey]);

  const content = useApi<DocContent | null>(
    () => (selectedKey ? api.doc(selectedKey) : Promise.resolve(null)),
    selectedKey ?? "none",
  );

  const active = docs.data?.find((doc) => doc.key === selectedKey) ?? null;

  return (
    <div>
      <PageHeader
        eyebrow="Knowledge"
        title="Documentation"
        subtitle="Project documentation rendered from the Markdown sources shipped with Day 01."
        actions={
          content.data ? (
            <Button
              variant="secondary"
              icon={<Download className="h-4 w-4" />}
              onClick={() => downloadMarkdown(content.data!.content, `${content.data!.key}.md`)}
            >
              Download .md
            </Button>
          ) : undefined
        }
      />

      {docs.error && <ErrorState message={docs.error} onRetry={docs.reload} />}

      {docs.loading && !docs.data ? (
        <Spinner label="Loading documentation index…" />
      ) : docs.data && docs.data.length === 0 ? (
        <EmptyState
          title="No documentation found"
          description="Markdown files were not detected in the project."
          icon={<BookOpen className="h-6 w-6" />}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-4">
          <Card className="h-fit">
            <CardHeader title="Contents" subtitle={`${docs.data?.length ?? 0} documents`} />
            <div className="space-y-1 p-2">
              {docs.data?.map((doc) => (
                <button
                  key={doc.key}
                  onClick={() => setSelectedKey(doc.key)}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                    selectedKey === doc.key
                      ? "bg-brand-50 text-brand-700"
                      : "text-slate-600 hover:bg-slate-50",
                  )}
                >
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{doc.title}</span>
                    <span className="block truncate font-mono text-[10px] text-slate-400">{doc.path}</span>
                  </span>
                  {!doc.exists && <Badge tone="warning">missing</Badge>}
                </button>
              ))}
            </div>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader
              title={active?.title ?? "Document"}
              subtitle={active?.path}
              actions={active ? <Badge tone={active.exists ? "success" : "warning"}>{active.exists ? "available" : "missing"}</Badge> : undefined}
            />
            <div className="px-6 py-5">
              {content.loading && !content.data ? (
                <Spinner label="Loading document…" />
              ) : content.error ? (
                <ErrorState message={content.error} onRetry={content.reload} />
              ) : content.data ? (
                <article className="prose-doc max-w-none">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{content.data.content}</ReactMarkdown>
                </article>
              ) : (
                <EmptyState
                  title="Select a document"
                  description="Choose a Markdown file from the contents list."
                  icon={<BookOpen className="h-6 w-6" />}
                />
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
