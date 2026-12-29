import React, { useState } from "react";
import { ArrowRightCircle, Check, Search, Truck } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { formatInr } from "../../../../shared/catalog";

export function AdminOrdersView() {
  const utils = trpc.useUtils();
  const [q, setQ] = useState("");
  const [orderStatus, setOrderStatus] = useState<
    "all" | "confirmed" | "pending_payment" | "cancelled" | "failed"
  >("all");
  const [fulfillmentStatus, setFulfillmentStatus] = useState<
    "all" | "unfulfilled" | "processing" | "packed" | "shipped" | "delivered" | "cancelled"
  >("all");

  const ordersQuery = trpc.admin.orders.list.useQuery({
    q: q.trim() || undefined,
    orderStatus,
    fulfillmentStatus,
  });
  const updateMut = trpc.admin.orders.update.useMutation();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selectedOrder = ordersQuery.data?.find(o => o.id === selectedId) ?? null;

  const [editOrderStatus, setEditOrderStatus] = useState<
    "confirmed" | "pending_payment" | "cancelled" | "failed"
  >("confirmed");
  const [editFulfillment, setEditFulfillment] = useState<
    "unfulfilled" | "processing" | "packed" | "shipped" | "delivered" | "cancelled"
  >("unfulfilled");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [carrier, setCarrier] = useState("");
  const [adminNotes, setAdminNotes] = useState("");

  const selectOrder = (o: NonNullable<typeof ordersQuery.data>[number]) => {
    setSelectedId(o.id);
    setEditOrderStatus(o.orderStatus);
    setEditFulfillment(o.fulfillmentStatus);
    setTrackingNumber(o.trackingNumber ?? "");
    setCarrier(o.carrier ?? "");
    setAdminNotes(o.adminNotes ?? "");
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    try {
      await updateMut.mutateAsync({
        orderId: selectedOrder.id,
        orderStatus: editOrderStatus,
        fulfillmentStatus: editFulfillment,
        trackingNumber: trackingNumber.trim() || null,
        carrier: carrier.trim() || null,
        adminNotes: adminNotes.trim() || null,
      });
      toast.success(`Updated order ${selectedOrder.orderNumber}`);
      utils.admin.orders.list.invalidate();
      utils.admin.dashboard.invalidate();
      utils.admin.inventory.list.invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update order");
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#FFFCF6] border border-[#D8CABB] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#62584E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search order #, buyer, phone, city…"
            className="w-full min-h-[40px] pl-9 pr-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
          />
        </div>
        <select
          value={orderStatus}
          onChange={e => setOrderStatus(e.target.value as typeof orderStatus)}
          className="min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
        >
          <option value="all">All Payment / Order Statuses</option>
          <option value="confirmed">Confirmed</option>
          <option value="pending_payment">Pending Payment</option>
          <option value="cancelled">Cancelled</option>
          <option value="failed">Failed</option>
        </select>
        <select
          value={fulfillmentStatus}
          onChange={e => setFulfillmentStatus(e.target.value as typeof fulfillmentStatus)}
          className="min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
        >
          <option value="all">All Fulfillment Stages</option>
          <option value="unfulfilled">Unfulfilled</option>
          <option value="processing">Processing</option>
          <option value="packed">Packed</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#FFFCF6] border border-[#D8CABB] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#D8CABB] bg-[#F7F2E8] text-[0.68rem] uppercase tracking-[0.12em] text-[#62584E]">
                <th className="p-3">Order #</th>
                <th className="p-3">Buyer</th>
                <th className="p-3">Total</th>
                <th className="p-3">Status</th>
                <th className="p-3">Fulfillment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8CABB]/70">
              {ordersQuery.isLoading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[#62584E]">
                    Loading orders…
                  </td>
                </tr>
              ) : (ordersQuery.data?.length ?? 0) === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[#62584E]">
                    No orders found matching filters.
                  </td>
                </tr>
              ) : (
                ordersQuery.data!.map(o => (
                  <tr
                    key={o.id}
                    onClick={() => selectOrder(o)}
                    className={`cursor-pointer transition-colors ${
                      selectedId === o.id ? "bg-[#A34F2A]/10" : "hover:bg-[#F7F2E8]/60"
                    }`}
                  >
                    <td className="p-3 font-semibold tabular-nums text-[#211E1B]">
                      {o.orderNumber}
                      <p className="text-[0.68rem] font-normal text-[#62584E]">
                        {new Date(o.createdAt).toLocaleDateString("en-IN")}
                      </p>
                    </td>
                    <td className="p-3">
                      <p className="font-medium text-[#211E1B]">{o.customerName}</p>
                      <p className="text-[0.68rem] text-[#62584E]">
                        {o.deliveryCity || o.customerPhone || "—"}
                      </p>
                    </td>
                    <td className="p-3 font-semibold tabular-nums">
                      {formatInr(o.totalInr)}
                      {o.couponCode && (
                        <p className="text-[0.65rem] text-[#2F5E3F]">{o.couponCode}</p>
                      )}
                    </td>
                    <td className="p-3 uppercase text-[0.68rem] font-semibold">{o.orderStatus}</td>
                    <td className="p-3 uppercase text-[0.68rem] text-[#A34F2A] font-semibold">
                      {o.fulfillmentStatus}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Order Detail & Fulfillment Inspector */}
        <div className="lg:col-span-5 bg-[#FFFCF6] border border-[#D8CABB] p-5">
          {!selectedOrder ? (
            <div className="py-16 text-center text-xs text-[#62584E] space-y-2">
              <Truck className="w-6 h-6 mx-auto text-[#A34F2A]" />
              <p>Select an order to update fulfillment, add freight tracking, or view timeline.</p>
            </div>
          ) : (
            <form onSubmit={handleSaveOrder} className="space-y-4 text-xs">
              <div className="border-b border-[#D8CABB] pb-3">
                <p className="text-[0.68rem] uppercase tracking-[0.12em] text-[#A34F2A] font-semibold">
                  Order Inspector
                </p>
                <h3 className="font-editorial text-2xl text-[#211E1B]">
                  {selectedOrder.orderNumber}
                </h3>
                <p className="text-[#62584E] mt-0.5">
                  {selectedOrder.customerName}
                  {selectedOrder.companyName ? ` · ${selectedOrder.companyName}` : ""} ·{" "}
                  {selectedOrder.customerPhone || selectedOrder.customerEmail}
                </p>
              </div>

              <div className="bg-[#F7F2E8] p-3 border border-[#D8CABB] space-y-1.5">
                {selectedOrder.items.map(item => (
                  <div key={item.id} className="flex justify-between gap-2">
                    <span className="truncate">
                      {item.productName} × {item.quantity}
                    </span>
                    <span className="font-semibold tabular-nums shrink-0">
                      {formatInr(item.lineTotalInr)}
                    </span>
                  </div>
                ))}
                {selectedOrder.discountInr > 0 && (
                  <div className="flex justify-between text-[#2F5E3F]">
                    <span>Discount ({selectedOrder.couponCode})</span>
                    <span className="tabular-nums">−{formatInr(selectedOrder.discountInr)}</span>
                  </div>
                )}
                {selectedOrder.taxInr > 0 && (
                  <div className="flex justify-between text-[#62584E]">
                    <span>GST</span>
                    <span className="tabular-nums">{formatInr(selectedOrder.taxInr)}</span>
                  </div>
                )}
                <div className="flex justify-between font-semibold pt-1.5 border-t border-[#D8CABB]">
                  <span>Total</span>
                  <span className="tabular-nums">{formatInr(selectedOrder.totalInr)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#62584E] mb-1">Order Status</label>
                  <select
                    value={editOrderStatus}
                    onChange={e => setEditOrderStatus(e.target.value as typeof editOrderStatus)}
                    className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="pending_payment">Pending Payment</option>
                    <option value="cancelled">Cancelled (restores stock)</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#62584E] mb-1">Fulfillment Stage</label>
                  <select
                    value={editFulfillment}
                    onChange={e => setEditFulfillment(e.target.value as typeof editFulfillment)}
                    className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                  >
                    <option value="unfulfilled">Unfulfilled</option>
                    <option value="processing">Processing</option>
                    <option value="packed">Packed / Crated</option>
                    <option value="shipped">Shipped / Dispatched</option>
                    <option value="delivered">Delivered & Installed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#62584E] mb-1">Freight Carrier</label>
                  <input
                    value={carrier}
                    onChange={e => setCarrier(e.target.value)}
                    placeholder="e.g. TCI Freight / VRL"
                    className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
                <div>
                  <label className="block text-[#62584E] mb-1">LR / Tracking Number</label>
                  <input
                    value={trackingNumber}
                    onChange={e => setTrackingNumber(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#62584E] mb-1">Internal Dispatch Notes</label>
                <textarea
                  rows={2}
                  value={adminNotes}
                  onChange={e => setAdminNotes(e.target.value)}
                  className="w-full p-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>

              <button
                type="submit"
                disabled={updateMut.isPending}
                className="studio-btn-primary w-full text-xs"
              >
                <Check className="w-4 h-4" />
                <span>{updateMut.isPending ? "Updating…" : "Save Order Update"}</span>
              </button>

              {selectedOrder.events.length > 0 && (
                <div className="pt-3 border-t border-[#D8CABB] space-y-2">
                  <p className="text-[0.68rem] uppercase tracking-[0.12em] font-semibold text-[#62584E]">
                    Order Timeline
                  </p>
                  <ul className="space-y-1.5">
                    {selectedOrder.events.map(ev => (
                      <li key={ev.id} className="text-[0.72rem] text-[#62584E]">
                        <strong className="text-[#211E1B]">
                          {ev.note || `${ev.eventType}${ev.toStatus ? ` → ${ev.toStatus}` : ""}`}
                        </strong>{" "}
                        ·{" "}
                        {new Date(ev.createdAt).toLocaleString("en-IN")}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminQuotesView() {
  const utils = trpc.useUtils();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "submitted" | "reviewing" | "quoted" | "closed">(
    "all"
  );
  const [requestType, setRequestType] = useState<"all" | "quote" | "sourcing" | "availability">(
    "all"
  );

  const quotesQuery = trpc.admin.quotes.list.useQuery({
    q: q.trim() || undefined,
    status,
    requestType,
  });
  const updateMut = trpc.admin.quotes.update.useMutation();
  const convertMut = trpc.admin.quotes.convertToOrder.useMutation();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = quotesQuery.data?.find(r => r.id === selectedId) ?? null;

  const [editStatus, setEditStatus] = useState<"submitted" | "reviewing" | "quoted" | "closed">(
    "reviewing"
  );
  const [quotedAmount, setQuotedAmount] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [adminNotes, setAdminNotes] = useState("");

  const pickQuote = (row: NonNullable<typeof quotesQuery.data>[number]) => {
    setSelectedId(row.id);
    setEditStatus(row.status);
    setQuotedAmount(row.quotedAmountInr != null ? String(row.quotedAmountInr) : "");
    setAssignedTo(row.assignedTo ?? "");
    setAdminNotes(row.adminNotes ?? "");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    try {
      await updateMut.mutateAsync({
        quoteId: selected.id,
        status: editStatus,
        quotedAmountInr: quotedAmount.trim() ? Number(quotedAmount) : null,
        assignedTo: assignedTo.trim() || null,
        adminNotes: adminNotes.trim() || null,
      });
      toast.success(`Updated quote ${selected.referenceNumber}`);
      utils.admin.quotes.list.invalidate();
      utils.admin.dashboard.invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update quote");
    }
  };

  const handleConvert = async () => {
    if (!selected) return;
    try {
      const order = await convertMut.mutateAsync({ quoteId: selected.id });
      toast.success(`Converted ${selected.referenceNumber} into Order ${order.orderNumber}`);
      utils.admin.quotes.list.invalidate();
      utils.admin.orders.list.invalidate();
      utils.admin.dashboard.invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Conversion failed");
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#FFFCF6] border border-[#D8CABB] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#62584E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search ref #, buyer, company, city…"
            className="w-full min-h-[40px] pl-9 pr-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
          />
        </div>
        <select
          value={status}
          onChange={e => setStatus(e.target.value as typeof status)}
          className="min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
        >
          <option value="all">All Pipeline Stages</option>
          <option value="submitted">Submitted</option>
          <option value="reviewing">Reviewing</option>
          <option value="quoted">Quoted</option>
          <option value="closed">Closed / Won</option>
        </select>
        <select
          value={requestType}
          onChange={e => setRequestType(e.target.value as typeof requestType)}
          className="min-h-[40px] px-3 bg-[#F7F2E8] border border-[#D8CABB] text-xs"
        >
          <option value="all">All Request Types</option>
          <option value="quote">B2B Quote</option>
          <option value="sourcing">Photo / Custom Sourcing</option>
          <option value="availability">Availability Check</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#FFFCF6] border border-[#D8CABB] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#D8CABB] bg-[#F7F2E8] text-[0.68rem] uppercase tracking-[0.12em] text-[#62584E]">
                <th className="p-3">Reference</th>
                <th className="p-3">Buyer / Workshop</th>
                <th className="p-3">Type</th>
                <th className="p-3">Quoted (INR)</th>
                <th className="p-3">Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8CABB]/70">
              {(quotesQuery.data?.length ?? 0) === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[#62584E]">
                    No B2B quotes or sourcing requests match the filters.
                  </td>
                </tr>
              ) : (
                quotesQuery.data!.map(r => (
                  <tr
                    key={r.id}
                    onClick={() => pickQuote(r)}
                    className={`cursor-pointer ${
                      selectedId === r.id ? "bg-[#A34F2A]/10" : "hover:bg-[#F7F2E8]/60"
                    }`}
                  >
                    <td className="p-3 font-semibold text-[#A34F2A] tabular-nums">
                      {r.referenceNumber}
                    </td>
                    <td className="p-3">
                      <p className="font-medium text-[#211E1B]">{r.customerName}</p>
                      <p className="text-[0.68rem] text-[#62584E]">
                        {r.companyName || r.deliveryLocation || r.customerPhone}
                      </p>
                    </td>
                    <td className="p-3 capitalize">{r.requestType}</td>
                    <td className="p-3 tabular-nums font-semibold">
                      {r.quotedAmountInr ? formatInr(r.quotedAmountInr) : "—"}
                    </td>
                    <td className="p-3 uppercase text-[0.68rem] font-semibold">{r.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5 bg-[#FFFCF6] border border-[#D8CABB] p-5">
          {!selected ? (
            <div className="py-16 text-center text-xs text-[#62584E]">
              Select a B2B quote to enter formal INR pricing, update pipeline stage, or convert it
              directly into an order.
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="border-b border-[#D8CABB] pb-3">
                <p className="text-[0.68rem] uppercase tracking-[0.12em] text-[#A34F2A] font-semibold">
                  {selected.requestType} pipeline
                </p>
                <h3 className="font-editorial text-2xl text-[#211E1B]">
                  {selected.referenceNumber}
                </h3>
                <p className="text-[#62584E]">
                  {selected.customerName} · {selected.customerPhone || selected.customerEmail}
                </p>
              </div>

              <div className="p-3 bg-[#F7F2E8] border border-[#D8CABB] space-y-1.5">
                {(selected.itemsJson ?? []).map((item, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span className="font-medium text-[#211E1B]">{item.productName}</span>
                    <span className="tabular-nums">×{item.quantity}</span>
                  </div>
                ))}
                {selected.jobDescription && (
                  <p className="text-[#62584E] pt-1.5 border-t border-[#D8CABB]">
                    {selected.jobDescription}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#62584E] mb-1">Pipeline Stage</label>
                  <select
                    value={editStatus}
                    onChange={e => setEditStatus(e.target.value as typeof editStatus)}
                    className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                  >
                    <option value="submitted">Submitted</option>
                    <option value="reviewing">Reviewing</option>
                    <option value="quoted">Quoted</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#62584E] mb-1">Formal Quote (₹ INR)</label>
                  <input
                    type="number"
                    min={0}
                    value={quotedAmount}
                    onChange={e => setQuotedAmount(e.target.value)}
                    placeholder="e.g. 245000"
                    className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#62584E] mb-1">Assigned Sales Specialist</label>
                <input
                  value={assignedTo}
                  onChange={e => setAssignedTo(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>

              <div>
                <label className="block text-[#62584E] mb-1">Internal B2B Notes</label>
                <textarea
                  rows={2}
                  value={adminNotes}
                  onChange={e => setAdminNotes(e.target.value)}
                  className="w-full p-2.5 bg-[#F7F2E8] border border-[#D8CABB]"
                />
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={updateMut.isPending}
                  className="studio-btn-primary w-full text-xs"
                >
                  {updateMut.isPending ? "Saving…" : "Save Quote Update"}
                </button>
                {!selected.convertedOrderId ? (
                  <button
                    type="button"
                    disabled={convertMut.isPending}
                    onClick={handleConvert}
                    className="studio-btn-outline w-full text-xs"
                  >
                    <ArrowRightCircle className="w-4 h-4 text-[#A34F2A]" />
                    <span>
                      {convertMut.isPending ? "Converting…" : "Convert Approved Quote to Order"}
                    </span>
                  </button>
                ) : (
                  <p className="text-center text-[#2F5E3F] font-semibold">
                    Converted to Order #{selected.convertedOrderId}
                  </p>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
