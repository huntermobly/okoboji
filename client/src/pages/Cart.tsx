import React from "react";
import { Link } from "wouter";
import { ArrowRight, FileText, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useStore } from "@/contexts/StoreContext";
import { formatInr, resolveBuyAction } from "../../../shared/catalog";

export default function Cart() {
  const { cartItems, updateCartQty, addToQuote } = useStore();

  const subtotalInr = cartItems.reduce((sum, item) => {
    const price = item.product
      ? resolveBuyAction(item.product).displayPrice ?? 0
      : 0;
    return sum + price * item.quantity;
  }, 0);

  return (
    <div className="studio-shell py-8 lg:py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#D8CABB]">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <span className="studio-rule" />
            <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
              Direct Purchase Cart
            </span>
          </div>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">Shopping cart</h1>
          <p className="text-sm text-[#62584E] mt-2">
            Kept separate from your quote & sourcing list. Stock and totals are revalidated by the
            server at checkout.
          </p>
        </div>

        <Link href="/quote" className="studio-btn-outline text-xs">
          <FileText className="w-4 h-4" />
          <span>Open separate Quote list</span>
        </Link>
      </div>

      {cartItems.length === 0 ? (
        <div className="mt-10 border border-[#D8CABB] bg-[#FFFCF6] p-10 text-center space-y-4">
          <ShoppingBag className="w-8 h-8 text-[#62584E] mx-auto" />
          <h2 className="font-editorial text-3xl text-[#211E1B]">Your cart is empty</h2>
          <p className="text-sm text-[#62584E] max-w-md mx-auto">
            Add in-stock Okoboji machines to proceed to sandbox checkout, or build a custom quote
            list for project pricing.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link href="/catalog" className="studio-btn-primary">
              <span>Browse machines</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Line Items */}
          <div className="lg:col-span-8 divide-y divide-[#D8CABB] border border-[#D8CABB] bg-[#FFFCF6]">
            {cartItems.map(item => {
              const p = item.product;
              const buy = p ? resolveBuyAction(p) : null;
              const unitPrice = buy?.displayPrice ?? 0;

              return (
                <div
                  key={`${item.productId}-${item.variantKey}`}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:items-center"
                >
                  <div className="w-24 h-24 bg-[#F7F2E8] border border-[#D8CABB]/60 flex items-center justify-center p-2 shrink-0">
                    {p?.imagesJson?.[0] ? (
                      <img
                        src={p.imagesJson[0]}
                        alt={p.name}
                        className="max-w-full max-h-full object-contain machine-cutout"
                      />
                    ) : (
                      <span className="text-xs text-[#62584E]">Machine</span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-[#62584E] uppercase tracking-[0.08em]">
                      {p?.sku || `ID #${item.productId}`} · Variant: {item.variantKey}
                    </p>
                    {p ? (
                      <Link
                        href={`/product/${p.slug}`}
                        className="font-semibold text-base text-[#211E1B] hover:text-[#A34F2A] block mt-0.5"
                      >
                        {p.name}
                      </Link>
                    ) : (
                      <p className="font-semibold text-base">Loading machine…</p>
                    )}

                    <p className="text-sm font-semibold tabular-nums text-[#211E1B] mt-1">
                      {formatInr(unitPrice)}{" "}
                      <span className="text-xs font-normal text-[#62584E]">each</span>
                    </p>

                    <div className="flex flex-wrap items-center gap-4 mt-3">
                      <div className="inline-flex items-center border border-[#D8CABB] bg-[#F7F2E8]">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center hover:bg-[#EFE7D8]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-9 text-center text-sm font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center hover:bg-[#EFE7D8]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {p && (
                        <button
                          type="button"
                          onClick={async () => {
                            await addToQuote(p, item.quantity);
                            await updateCartQty(item.productId, 0);
                          }}
                          className="text-xs underline text-[#62584E] hover:text-[#211E1B] py-1"
                        >
                          Move to quote list
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, 0)}
                        aria-label={`Remove ${p?.name || "item"}`}
                        className="inline-flex items-center gap-1 text-xs text-[#9A2C22] hover:underline py-1 ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className="text-xs text-[#62584E]">Line total</p>
                    <p className="text-lg font-semibold tabular-nums text-[#211E1B]">
                      {formatInr(unitPrice * item.quantity)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Summary Panel */}
          <aside className="lg:col-span-4 bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-5">
            <h2 className="font-editorial text-2xl text-[#211E1B]">Order summary</h2>
            <div className="space-y-2.5 text-sm border-y border-[#D8CABB] py-4">
              <div className="flex justify-between">
                <span className="text-[#62584E]">Items subtotal</span>
                <span className="font-semibold tabular-nums">{formatInr(subtotalInr)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#62584E]">GST & freight</span>
                <span className="text-xs text-[#62584E]">Confirmed at invoicing</span>
              </div>
            </div>

            <div className="flex justify-between items-baseline">
              <span className="font-semibold text-[#211E1B]">Estimated total</span>
              <span className="text-2xl font-semibold tabular-nums text-[#211E1B]">
                {formatInr(subtotalInr)}
              </span>
            </div>

            <Link href="/checkout" className="studio-btn-primary w-full">
              <span>Proceed to sandbox checkout</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <p className="text-xs text-[#62584E] leading-relaxed">
              Sandbox mode: no real payments are charged. Final prices and stock availability are
              verified on the server before order confirmation.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
