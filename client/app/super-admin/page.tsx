"use client";

import { useEffect, useState } from "react";
import StatCard from "@/app/components/admin/ui/stat-card";
import PageHeader from "@/app/components/admin/ui/page-header";
import { CardGridSkeleton, TableSkeleton } from "@/app/components/admin/ui/skeleton";
import { useOrders } from "@/lib/admin/use-orders";
import { api } from "@/lib/api";
import { usePanel } from "@/lib/admin/use-panel";
import { useAdminSession } from "@/lib/admin/session";

type DashboardStats = {
  total_orders: number;
  active_orders: number;
  revenue: number;
  today_revenue: number;
  /** Per-status totals, so the tiles describe the whole set rather than one page. */
  status_counts?: Record<string, number>;
  /** Sent only to staff with the Menu tab, so the page no longer loads the whole menu for one number. */
  menu_items?: number;
};

const statusColors: Record<string, string> = {
  pending: "bg-yellow-500/20 text-yellow-400",
  preparing: "bg-blue-500/20 text-blue-400",
  ready: "bg-green-500/20 text-green-400",
  "out-for-delivery": "bg-purple-500/20 text-purple-400",
  delivered: "bg-white/10 text-white/50",
  cancelled: "bg-red-500/20 text-red-400",
};

const statusLabels: Record<string, string> = {
  pending: "Pending",
  preparing: "Preparing",
  ready: "Ready",
  "out-for-delivery": "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export default function AdminDashboard() {
  const panel = usePanel();
  const { user, tabs } = useAdminSession();
  const branchName = user?.branches?.[0]?.name;
  const { orders, loading: ordersLoading, fetchOrders } = useOrders();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  useEffect(() => {
    // The orders hook records its own failures instead of rejecting, so a 403
    // or 502 no longer becomes an unhandled rejection here. The menu count comes
    // with the stats, so the whole menu is no longer loaded for one tile.
    if (tabs.includes("orders")) void fetchOrders();
    api.get<DashboardStats>("/admin/dashboard/stats").then(setStats).catch((err) => {
      if (process.env.NODE_ENV === "development") console.warn("Failed to load dashboard stats:", err);
    });
  }, [fetchOrders, tabs]);

  const loading = tabs.includes("orders") && ordersLoading;

  // The order list is a single page now, so per-status counts come from the
  // aggregate endpoint rather than from counting the rows on screen. The
  // fallbacks keep the previous behaviour if that request fails.
  const preparingCount = stats?.status_counts?.preparing ?? orders.filter((o) => o.status === "preparing").length;
  const readyCount = stats?.status_counts?.ready ?? orders.filter((o) => o.status === "ready").length;

  const statCards = [
    {
      title: "Total Orders",
      value: stats?.total_orders?.toString() ?? orders.length.toString(),
      change: "",
      changeType: "neutral" as const,
      icon: (
        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
      ),
    },
    {
      title: "Revenue",
      value: `£${(stats?.revenue ?? orders.reduce((sum, o) => sum + o.total, 0)).toFixed(0)}`,
      change: "",
      changeType: "neutral" as const,
      icon: (
        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      title: "Active Orders",
      value: (stats?.active_orders ?? orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled").length).toString(),
      change: `${preparingCount} preparing, ${readyCount} ready`,
      changeType: "neutral" as const,
      icon: (
        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      title: "Menu Items",
      value: (stats?.menu_items ?? 0).toString(),
      change: "",
      changeType: "neutral" as const,
      icon: (
        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
        </svg>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={branchName ? `Today at ${branchName}.` : "Every branch, in one place."}
      />

      {loading ? (
        <div>
          <CardGridSkeleton count={4} />
          <div className="mt-8"><TableSkeleton rows={4} /></div>
        </div>
      ) : (
        <div>
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => (
          <div key={stat.title} className="stat-card">
            <StatCard {...stat} />
          </div>
        ))}
      </div>

      <div className="orders-section rounded-xl border border-white/10 bg-white/5">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 className="font-display text-xl tracking-wide text-white">Recent Orders</h2>
          <a
            href={panel.href("orders")}
            className="cursor-pointer text-sm text-brand-red transition-colors hover:text-red-400"
          >
            View all
          </a>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/10 text-left text-xs font-medium uppercase tracking-wider text-white/50">
                <th className="px-6 py-3">Order</th>
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Items</th>
                <th className="px-6 py-3">Total</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {orders.slice(0, 5).map((order) => (
                <tr key={order.id} className="cursor-pointer transition-colors hover:bg-white/5">
                  <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-white">
                    {String(order.id).slice(0, 8)}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-white/70">
                    {order.customer}
                  </td>
                  <td className="max-w-xs truncate px-6 py-4 text-sm text-white/70">
                    {order.items.map((item) => `${item.quantity}x ${item.name}`).join(", ")}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-white">
                    £{order.total.toFixed(2)}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        statusColors[order.status] ?? "bg-white/10 text-white/50"
                      }`}
                    >
                      {statusLabels[order.status] ?? order.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </div>
      )}
    </div>
  );
}
