import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CircleDollarSign,
  Clock3,
  Percent,
  ShoppingCart,
  Target,
  Truck,
} from "lucide-react";
import { api } from "../services/api";
import { useApi } from "../hooks/useApi";
import {
  Badge,
  Card,
  CardHeader,
  ErrorState,
  PageHeader,
  Spinner,
  StatCard,
} from "../components/ui";
import { formatMoney, formatNumber, formatPct } from "../lib/format";

const tooltipStyle = {
  backgroundColor: "#fff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  fontSize: 12,
  boxShadow: "0 6px 20px rgba(15,23,42,0.08)",
};

const palette = ["#3661e8", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#06b6d4", "#ec4899"];

const segmentColors: Record<string, string> = {
  Champions: "#10b981",
  Loyal: "#3661e8",
  "At Risk": "#f59e0b",
  Occasional: "#8b5cf6",
  Lost: "#ef4444",
};

function ChartCard({
  title,
  subtitle,
  badge,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader title={title} subtitle={subtitle} actions={badge ? <Badge tone="info">{badge}</Badge> : undefined} />
      <div className="px-2 py-4">{children}</div>
    </Card>
  );
}

export default function AnalyticsPage() {
  const kpis = useApi(api.kpis, "kpis");
  const revenue = useApi(api.revenue, "revenue");
  const categories = useApi(() => api.categories(10), "categories");
  const rfm = useApi(api.rfm, "rfm");
  const orderStatus = useApi(api.orderStatus, "order-status");
  const delivery = useApi(api.delivery, "delivery");

  const loading =
    kpis.loading || revenue.loading || categories.loading || rfm.loading || orderStatus.loading || delivery.loading;
  const firstError =
    kpis.error || revenue.error || categories.error || rfm.error || orderStatus.error || delivery.error;

  if (loading && !kpis.data) return <Spinner label="Querying analytics marts…" />;
  if (firstError && !kpis.data) {
    return <ErrorState message={firstError} onRetry={() => kpis.reload()} />;
  }

  const k = kpis.data;
  const revenueSeries = (revenue.data ?? []).map((row) => ({
    label: `${row.month_name.slice(0, 3)} ${String(row.year).slice(2)}`,
    revenue: Number(Number(row.revenue).toFixed(2)),
    orders: row.orders,
  }));
  const categorySeries = (categories.data ?? []).map((row) => ({
    name: row.product_category_name,
    revenue: Number(Number(row.revenue).toFixed(2)),
    orders: row.orders,
  }));
  const rfmSeries = (rfm.data ?? []).map((row) => ({
    name: row.segment,
    value: row.customers,
    revenue: row.total_revenue,
  }));
  const statusSeries = (orderStatus.data ?? []).map((row) => ({
    name: row.order_status,
    value: row.orders,
    revenue: row.revenue,
  }));
  const deliveryBuckets = delivery.data?.buckets ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Business intelligence"
        title="Analytics"
        subtitle="Live metrics queried directly from the DuckDB star schema — no pre-aggregated snapshots."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Total orders"
          value={k ? formatNumber(k.total_orders) : "—"}
          hint="All statuses"
          icon={<ShoppingCart className="h-4 w-4" />}
          tone="info"
          tag="Live"
        />
        <StatCard
          label="Delivered revenue"
          value={k ? formatMoney(k.revenue) : "—"}
          hint="Sum of delivered order totals"
          icon={<CircleDollarSign className="h-4 w-4" />}
          tone="success"
          tag="Live"
        />
        <StatCard
          label="Average order value"
          value={k ? formatMoney(k.avg_order_value) : "—"}
          hint={`${k ? formatNumber(k.delivered_orders) : "—"} delivered orders`}
          icon={<Target className="h-4 w-4" />}
          tone="info"
          tag="Live"
        />
        <StatCard
          label="On-time delivery"
          value={k ? formatPct(k.on_time_rate) : "—"}
          hint="Delivered before estimated date"
          icon={<Percent className="h-4 w-4" />}
          tone="warning"
          tag="Live"
        />
        <StatCard
          label="Avg delivery time"
          value={k ? `${Number(k.avg_delivery_days).toFixed(2)} days` : "—"}
          hint="Purchase to customer"
          icon={<Clock3 className="h-4 w-4" />}
          tone="info"
          tag="Live"
        />
        <StatCard
          label="RFM segments"
          value={rfm.data ? rfm.data.length : "—"}
          hint="Champions, Loyal, At Risk, Occasional, Lost"
          icon={<Truck className="h-4 w-4" />}
          tone="success"
          tag="Live"
        />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          title="Revenue trend"
          subtitle="Monthly delivered revenue vs order volume"
          badge="fct_orders"
        >
          {revenueSeries.length === 0 ? (
            <NoData />
          ) : (
            <ResponsiveContainer width="100%" height={278}>
              <ComposedChart data={revenueSeries} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tickFormatter={(value) => formatNumber(Number(value))}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  tickLine={false}
                  axisLine={false}
                  width={36}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value, name) =>
                    name === "Revenue" ? [formatMoney(Number(value)), name] : [formatNumber(Number(value)), name]
                  }
                />
                <Bar yAxisId="right" dataKey="orders" name="Orders" fill="#dbe6ff" radius={[4, 4, 0, 0]} barSize={16} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke="#3661e8"
                  strokeWidth={2.5}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Order status mix" subtitle="Share of orders by status" badge="live">
          {statusSeries.length === 0 ? (
            <NoData />
          ) : (
            <ResponsiveContainer width="100%" height={278}>
              <PieChart>
                <Pie data={statusSeries} dataKey="value" nameKey="name" innerRadius={58} outerRadius={92} paddingAngle={2}>
                  {statusSeries.map((entry, index) => (
                    <Cell key={entry.name} fill={palette[index % palette.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [formatNumber(Number(value)), "Orders"]}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 px-3">
            {statusSeries.map((entry, index) => (
              <span key={entry.name} className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: palette[index % palette.length] }}
                />
                {entry.name}
              </span>
            ))}
          </div>
        </ChartCard>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Top categories by revenue" subtitle="Top 10 product categories" badge="dim_products">
          {categorySeries.length === 0 ? (
            <NoData />
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={categorySeries} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => formatNumber(Number(value))}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  tick={{ fontSize: 10, fill: "#64748b" }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [formatMoney(Number(value)), "Revenue"]}
                />
                <Bar dataKey="revenue" fill="#3661e8" radius={[0, 4, 4, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="RFM customer segments" subtitle="Customers and revenue per segment" badge="rfm">
          {rfmSeries.length === 0 ? (
            <NoData />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={rfmSeries}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={84}
                    paddingAngle={2}
                  >
                    {rfmSeries.map((entry) => (
                      <Cell key={entry.name} fill={segmentColors[entry.name] ?? "#94a3b8"} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => [formatNumber(Number(value)), "Customers"]}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 self-center">
                {rfmSeries.map((entry) => (
                  <div key={entry.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: segmentColors[entry.name] ?? "#94a3b8" }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-medium text-slate-800">{formatNumber(entry.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Delivery performance" subtitle="Delivered orders bucketed by delay" badge="fct_orders">
          {deliveryBuckets.length === 0 ? (
            <NoData />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={deliveryBuckets} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tickFormatter={(value) => formatNumber(Number(value))}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [formatNumber(Number(value)), "Orders"]}
                />
                <Bar dataKey="orders" fill="#10b981" radius={[4, 4, 0, 0]} barSize={36} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <Card>
          <CardHeader title="Segment economics" subtitle="Recency, frequency and monetary averages" />
          <div className="overflow-x-auto px-2 py-3">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] uppercase tracking-wide text-slate-400">
                  <th className="px-3 py-2">Segment</th>
                  <th className="px-3 py-2 text-right">Customers</th>
                  <th className="px-3 py-2 text-right">Avg recency</th>
                  <th className="px-3 py-2 text-right">Avg freq.</th>
                  <th className="px-3 py-2 text-right">Avg monetary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(rfm.data ?? []).map((row) => (
                  <tr key={row.segment} className="text-slate-700">
                    <td className="px-3 py-2 font-medium">{row.segment}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(row.customers)}</td>
                    <td className="px-3 py-2 text-right">{Number(row.avg_recency_days).toFixed(1)}d</td>
                    <td className="px-3 py-2 text-right">{Number(row.avg_frequency).toFixed(2)}</td>
                    <td className="px-3 py-2 text-right">{formatMoney(row.avg_monetary)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

function NoData() {
  return <p className="py-16 text-center text-xs text-slate-400">No rows available — build the warehouse first.</p>;
}
