import React from "react";
import { Link } from "wouter";
import { ArrowRight, Bookmark, Cloud, CloudOff } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { ProductCard } from "@/components/ProductCard";
import { useStore } from "@/contexts/StoreContext";

export default function Saved() {
  const { isAuthenticated, user } = useAuth();
  const { savedProducts, savedIds, savedRevision } = useStore();

  return (
    <div className="studio-shell py-8 lg:py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#D8CABB]">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <span className="studio-rule" />
            <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
              Shortlist & Bookmarks
            </span>
          </div>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">
            Saved machines
          </h1>
          <p className="text-sm text-[#62584E] mt-2">
            {isAuthenticated ? (
              <span className="inline-flex items-center gap-1.5 text-[#2F5E3F]">
                <Cloud className="w-4 h-4" />
                Synced across your devices as {user?.name || user?.email} (rev {savedRevision})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <CloudOff className="w-4 h-4" />
                Saved on this device. Sign in to merge and access your shortlist on desktop and mobile.
              </span>
            )}
          </p>
        </div>

        {!isAuthenticated && (
          <button type="button" onClick={() => startLogin()} className="studio-btn-outline text-xs">
            Sign in to sync across devices
          </button>
        )}
      </div>

      {savedIds.length === 0 ? (
        <div className="mt-10 border border-[#D8CABB] bg-[#FFFCF6] p-10 text-center space-y-4">
          <Bookmark className="w-8 h-8 text-[#62584E] mx-auto" />
          <h2 className="font-editorial text-3xl text-[#211E1B]">No saved machines yet</h2>
          <p className="text-sm text-[#62584E] max-w-md mx-auto">
            Bookmark machines while browsing to compare specifications or request a consolidated
            quote later.
          </p>
          <div className="pt-2">
            <Link href="/catalog" className="studio-btn-primary">
              <span>Explore catalog</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {savedProducts.map(product => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
