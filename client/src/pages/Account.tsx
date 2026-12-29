import React from "react";
import { Link } from "wouter";
import { Bookmark, FileText, LogOut, Package, ShieldCheck, User } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { isLoginConfigured, startLogin } from "@/const";
import { useStore } from "@/contexts/StoreContext";
import { trpc } from "@/lib/trpc";
import { formatInr } from "../../../shared/catalog";

export default function Account() {
  const { user, isAuthenticated, loading, logout } = useAuth();
  const { savedProducts, savedRevision } = useStore();

  const ordersQuery = trpc.orders.mine.useQuery(undefined, { enabled: isAuthenticated });
  const quotesQuery = trpc.quotes.mine.useQuery(undefined, { enabled: isAuthenticated });

  if (loading) {
    return (
      <div className="studio-shell py-14">
        <div className="h-48 bg-[#FFFCF6] border border-[#D8CABB] animate-pulse" />
      </div>
    );
  }

  if (!isAuthenticated) {
    const loginReady = isLoginConfigured();
    return (
      <div className="studio-shell py-10 max-w-2xl">
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-8 space-y-5">
          <div className="flex items-center gap-2.5">
            <span className="studio-rule" />
            <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
              Cross-Device Account Sync
            </span>
          </div>
          <h1 className="font-editorial text-4xl text-[#211E1B]">Sign in to Okoboji Paper Studio</h1>
          <p className="text-sm text-[#62584E] leading-relaxed">
            {loginReady
              ? "Sign in to sync saved machines, cart items, quote drafts, order history, and quote statuses across phones, tablets, and desktops. Guest browsing and quote submission remain available without signing in."
              : "This standalone deployment is currently running in guest mode (OAuth sign-in is not configured). You can browse all 224 machines, compare specs, save machines locally, submit quote/sourcing requests, and run sandbox checkout without signing in."}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {loginReady && (
              <button type="button" onClick={() => startLogin()} className="studio-btn-primary">
                <User className="w-4 h-4" />
                <span>Sign in</span>
              </button>
            )}
            <Link href="/quote" className="studio-btn-outline">
              Continue as guest to Quote
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="studio-shell py-8 lg:py-10 space-y-10">
      {/* Account Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#D8CABB]">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <span className="studio-rule" />
            <span className="text-xs uppercase tracking-[0.14em] text-[#2F5E3F] font-semibold inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Owner-Isolated Account History
            </span>
          </div>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">
            {user?.name || "Your Account"}
          </h1>
          {user?.email && <p className="text-sm text-[#62584E] mt-1">{user.email}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {user?.role === "admin" && (
            <Link href="/admin" className="studio-btn-primary text-xs">
              <span>Open Operations Backend (/admin)</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => logout()}
            className="studio-btn-outline text-xs"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {/* Quote & Sourcing Requests */}
      <section aria-labelledby="account-quotes-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="account-quotes-heading" className="font-editorial text-3xl flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#A34F2A]" />
            <span>Quote & sourcing requests</span>
          </h2>
          <Link href="/quote" className="text-xs font-medium text-[#A34F2A] hover:underline">
            New quote request →
          </Link>
        </div>

        {quotesQuery.isLoading ? (
          <div className="h-28 bg-[#FFFCF6] border border-[#D8CABB] animate-pulse" />
        ) : (quotesQuery.data?.length ?? 0) === 0 ? (
          <div className="border border-[#D8CABB] bg-[#FFFCF6] p-6 text-sm text-[#62584E]">
            No submitted quote or sourcing requests yet.
          </div>
        ) : (
          <div className="divide-y divide-[#D8CABB] border border-[#D8CABB] bg-[#FFFCF6]">
            {quotesQuery.data!.map(q => (
              <div key={q.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm tabular-nums text-[#211E1B]">
                      {q.referenceNumber}
                    </span>
                    <span className="text-[0.7rem] uppercase tracking-[0.1em] px-2 py-0.5 bg-[#F7F2E8] border border-[#D8CABB] text-[#A34F2A] font-semibold">
                      {q.status}
                    </span>
                    <span className="text-xs text-[#62584E] capitalize">({q.requestType})</span>
                  </div>
                  <p className="text-sm text-[#211E1B]">
                    {(q.itemsJson ?? []).map(i => `${i.productName} ×${i.quantity}`).join(", ")}
                  </p>
                  {q.workingWidthReq && (
                    <p className="text-xs text-[#62584E]">Working width: {q.workingWidthReq}</p>
                  )}
                </div>
                <span className="text-xs text-[#62584E] shrink-0">
                  {new Date(q.createdAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sandbox Order History */}
      <section aria-labelledby="account-orders-heading" className="space-y-4">
        <h2 id="account-orders-heading" className="font-editorial text-3xl flex items-center gap-2.5">
          <Package className="w-5 h-5 text-[#A34F2A]" />
          <span>Sandbox order history</span>
        </h2>

        {ordersQuery.isLoading ? (
          <div className="h-28 bg-[#FFFCF6] border border-[#D8CABB] animate-pulse" />
        ) : (ordersQuery.data?.length ?? 0) === 0 ? (
          <div className="border border-[#D8CABB] bg-[#FFFCF6] p-6 text-sm text-[#62584E]">
            No sandbox orders recorded for this account yet.
          </div>
        ) : (
          <div className="divide-y divide-[#D8CABB] border border-[#D8CABB] bg-[#FFFCF6]">
            {ordersQuery.data!.map(ord => (
              <div key={ord.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm tabular-nums">{ord.orderNumber}</span>
                    <span className="text-[0.7rem] uppercase tracking-[0.1em] px-2 py-0.5 bg-[#F7F2E8] border border-[#D8CABB] font-semibold">
                      {ord.orderStatus.replace("_", " ")}
                    </span>
                    <span className="text-[0.7rem] text-[#62584E]">Sandbox</span>
                  </div>
                  <p className="text-sm text-[#211E1B]">
                    {ord.items.map(i => `${i.productName} ×${i.quantity}`).join(", ")}
                  </p>
                </div>
                <div className="sm:text-right shrink-0">
                  <p className="font-semibold tabular-nums">{formatInr(ord.totalInr)}</p>
                  <p className="text-xs text-[#62584E]">
                    {new Date(ord.createdAt).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Synced Saved Machines */}
      <section aria-labelledby="account-saved-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="account-saved-heading" className="font-editorial text-3xl flex items-center gap-2.5">
            <Bookmark className="w-5 h-5 text-[#A34F2A]" />
            <span>Saved machines ({savedProducts.length})</span>
          </h2>
          <span className="text-xs text-[#62584E] tabular-nums">Sync revision {savedRevision}</span>
        </div>
        {savedProducts.length === 0 ? (
          <div className="border border-[#D8CABB] bg-[#FFFCF6] p-6 text-sm text-[#62584E]">
            No saved machines yet. Bookmark any machine from the catalog to sync it here.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedProducts.map(p => (
              <Link
                key={p.id}
                href={`/product/${p.slug}`}
                className="p-4 bg-[#FFFCF6] border border-[#D8CABB] hover:border-[#211E1B] flex items-center gap-3.5 transition-colors"
              >
                <div className="w-14 h-14 bg-[#F7F2E8] p-1.5 flex items-center justify-center shrink-0">
                  {p.imagesJson?.[0] && (
                    <img src={p.imagesJson[0]} alt={p.name} className="max-w-full max-h-full object-contain" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{p.name}</p>
                  <p className="text-xs text-[#62584E] tabular-nums">
                    {formatInr(p.salePriceInr ?? p.regularPriceInr)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
