import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import type { Product } from "../../../drizzle/schema";
import {
  DEFAULT_STORE_SETTINGS,
  toPublicStoreSettings,
  type PublicStoreSettings,
} from "../../../shared/settings";

export interface LocalCartItem {
  productId: number;
  variantKey: string;
  quantity: number;
  product?: Product;
}

export interface LocalQuoteItem {
  key: string;
  draftId?: number;
  productId: number | null;
  productName: string;
  sku?: string | null;
  quantity: number;
  notes?: string | null;
  product?: Product | null;
}

export interface PhotoSourcingSeed {
  modelName: string;
  brand?: string;
  workingWidth?: string;
  notes?: string;
  photoSummary?: string;
}

interface StoreContextValue {
  // Saved machines
  savedIds: number[];
  savedProducts: Product[];
  savedRevision: number;
  isSaved: (productId: number) => boolean;
  toggleSave: (product: Product) => Promise<void>;

  // Cart (purchasable items only)
  cartItems: LocalCartItem[];
  cartCount: number;
  cartRevision: number;
  addToCart: (product: Product, quantity?: number) => Promise<void>;
  updateCartQty: (productId: number, quantity: number) => Promise<void>;
  clearCart: () => Promise<void>;

  // Quote list (kept strictly separate from cart)
  quoteItems: LocalQuoteItem[];
  quoteCount: number;
  quoteRevision: number;
  addToQuote: (product: Product, quantity?: number, notes?: string) => Promise<void>;
  addCustomModelToQuote: (seed: PhotoSourcingSeed) => Promise<void>;
  updateQuoteQty: (key: string, quantity: number) => Promise<void>;
  removeQuoteItem: (key: string) => Promise<void>;
  clearQuoteItems: () => void;
  pendingPhotoSummary: string | null;
  setPendingPhotoSummary: (val: string | null) => void;

  // Compare (up to 3 machines from one process category)
  compareIds: number[];
  compareProcess: string | null;
  isComparing: (productId: number) => boolean;
  toggleCompare: (product: Product) => void;
  clearCompare: () => void;

  // Photo search dialog
  photoSearchOpen: boolean;
  openPhotoSearch: () => void;
  closePhotoSearch: () => void;

  // Live backend store settings & feature flags
  storeSettings: PublicStoreSettings;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const LS_SAVED = "okoboji_saved_v1";
const LS_CART = "okoboji_cart_v1";
const LS_QUOTE = "okoboji_quote_v1";
const LS_COMPARE = "okoboji_compare_v1";

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const utils = trpc.useUtils();

  const [guestSavedIds, setGuestSavedIds] = useState<number[]>(() =>
    readStorage<number[]>(LS_SAVED, [])
  );
  const [guestCart, setGuestCart] = useState<LocalCartItem[]>(() =>
    readStorage<LocalCartItem[]>(LS_CART, [])
  );
  const [guestQuotes, setGuestQuotes] = useState<LocalQuoteItem[]>(() =>
    readStorage<LocalQuoteItem[]>(LS_QUOTE, [])
  );
  const [compareState, setCompareState] = useState<{ ids: number[]; process: string | null }>(() =>
    readStorage(LS_COMPARE, { ids: [], process: null })
  );
  const [photoSearchOpen, setPhotoSearchOpen] = useState(false);
  const [pendingPhotoSummary, setPendingPhotoSummary] = useState<string | null>(null);

  const mergedForUserRef = useRef<number | null>(null);

  const settingsQuery = trpc.settings.public.useQuery(undefined, {
    staleTime: 60_000,
  });
  const storeSettings = useMemo(
    () => settingsQuery.data ?? toPublicStoreSettings(DEFAULT_STORE_SETTINGS),
    [settingsQuery.data]
  );

  // Server queries when signed in
  const savedQuery = trpc.saved.list.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchOnWindowFocus: true,
  });
  const cartQuery = trpc.cart.get.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchOnWindowFocus: true,
  });
  const quoteDraftQuery = trpc.quotes.draft.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchOnWindowFocus: true,
  });

  // Fetch hydrated product details for guest saved/cart IDs
  const guestHydrateIds = useMemo(() => {
    if (isAuthenticated) return [];
    const set = new Set<number>([
      ...guestSavedIds,
      ...guestCart.map(c => c.productId),
      ...guestQuotes.map(q => q.productId).filter((id): id is number => id != null),
    ]);
    return Array.from(set).slice(0, 12);
  }, [isAuthenticated, guestSavedIds, guestCart, guestQuotes]);

  const guestHydrateQuery = trpc.catalog.byIds.useQuery(
    { ids: guestHydrateIds },
    { enabled: !isAuthenticated && guestHydrateIds.length > 0 }
  );
  const guestProductMap = useMemo(() => {
    return new Map((guestHydrateQuery.data ?? []).map(p => [p.id, p]));
  }, [guestHydrateQuery.data]);

  const toggleSavedMut = trpc.saved.toggle.useMutation();
  const mergeSavedMut = trpc.saved.mergeGuest.useMutation();
  const setCartMut = trpc.cart.setItem.useMutation();
  const clearCartMut = trpc.cart.clear.useMutation();
  const upsertQuoteDraftMut = trpc.quotes.upsertDraftItem.useMutation();
  const removeQuoteDraftMut = trpc.quotes.removeDraftItem.useMutation();

  // Persist guest changes to localStorage
  useEffect(() => {
    if (!isAuthenticated) localStorage.setItem(LS_SAVED, JSON.stringify(guestSavedIds));
  }, [guestSavedIds, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) localStorage.setItem(LS_CART, JSON.stringify(guestCart));
  }, [guestCart, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) localStorage.setItem(LS_QUOTE, JSON.stringify(guestQuotes));
  }, [guestQuotes, isAuthenticated]);

  useEffect(() => {
    localStorage.setItem(LS_COMPARE, JSON.stringify(compareState));
  }, [compareState]);

  // Automatic deduplicated merge of guest saved items on sign-in
  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      mergedForUserRef.current = null;
      return;
    }
    if (mergedForUserRef.current === user.id) return;
    mergedForUserRef.current = user.id;

    if (guestSavedIds.length > 0) {
      mergeSavedMut
        .mutateAsync({
          entries: guestSavedIds.map(productId => ({ productId, variantKey: "standard" })),
        })
        .then(() => {
          setGuestSavedIds([]);
          localStorage.removeItem(LS_SAVED);
          utils.saved.list.invalidate();
          toast.success("Your saved machines have been synced to your account.");
        })
        .catch(() => {});
    }
  }, [isAuthenticated, user?.id]);

  // Derived active saved list
  const savedIds = useMemo(() => {
    if (isAuthenticated && savedQuery.data) {
      return savedQuery.data.items.map(i => i.productId);
    }
    return guestSavedIds;
  }, [isAuthenticated, savedQuery.data, guestSavedIds]);

  const savedProducts = useMemo(() => {
    if (isAuthenticated && savedQuery.data) {
      return savedQuery.data.items.map(i => i.product);
    }
    return guestSavedIds
      .map(id => guestProductMap.get(id))
      .filter((p): p is Product => Boolean(p));
  }, [isAuthenticated, savedQuery.data, guestSavedIds, guestProductMap]);

  const savedRevision = savedQuery.data?.revision ?? 1;

  const isSaved = useCallback(
    (productId: number) => savedIds.includes(productId),
    [savedIds]
  );

  const toggleSave = useCallback(
    async (product: Product) => {
      if (isAuthenticated) {
        const res = await toggleSavedMut.mutateAsync({
          productId: product.id,
          variantKey: "standard",
          expectedRevision: savedRevision,
        });
        await utils.saved.list.invalidate();
        if (res.conflict) {
          toast.info("Saved list refreshed from another device. Please try again.");
        } else {
          toast.success(res.saved ? `Saved ${product.name}` : `Removed ${product.name} from saved`);
        }
      } else {
        setGuestSavedIds(prev => {
          const exists = prev.includes(product.id);
          toast.success(
            exists ? `Removed ${product.name} from saved` : `Saved ${product.name}`
          );
          return exists ? prev.filter(id => id !== product.id) : [product.id, ...prev];
        });
      }
    },
    [isAuthenticated, savedRevision, toggleSavedMut, utils.saved.list]
  );

  // Derived active cart
  const cartItems: LocalCartItem[] = useMemo(() => {
    if (isAuthenticated && cartQuery.data) {
      return cartQuery.data.items.map(i => ({
        productId: i.productId,
        variantKey: i.variantKey,
        quantity: i.quantity,
        product: i.product,
      }));
    }
    return guestCart.map(c => ({
      ...c,
      product: c.product ?? guestProductMap.get(c.productId),
    }));
  }, [isAuthenticated, cartQuery.data, guestCart, guestProductMap]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );
  const cartRevision = cartQuery.data?.revision ?? 1;

  const addToCart = useCallback(
    async (product: Product, quantity = 1) => {
      const existing = cartItems.find(i => i.productId === product.id);
      const nextQty = (existing?.quantity ?? 0) + quantity;
      if (isAuthenticated) {
        try {
          const res = await setCartMut.mutateAsync({
            productId: product.id,
            quantity: nextQty,
            variantKey: "standard",
            expectedRevision: cartRevision,
          });
          await utils.cart.get.invalidate();
          if (res.conflict) {
            toast.info("Cart synced from another device. Please repeat your change.");
          } else {
            toast.success(`Added ${product.name} to cart`);
          }
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Could not add machine to cart");
        }
      } else {
        setGuestCart(prev => {
          const found = prev.find(i => i.productId === product.id);
          if (found) {
            return prev.map(i =>
              i.productId === product.id
                ? { ...i, quantity: Math.min(20, i.quantity + quantity), product }
                : i
            );
          }
          return [...prev, { productId: product.id, variantKey: "standard", quantity, product }];
        });
        toast.success(`Added ${product.name} to cart`);
      }
    },
    [cartItems, cartRevision, isAuthenticated, setCartMut, utils.cart.get]
  );

  const updateCartQty = useCallback(
    async (productId: number, quantity: number) => {
      if (isAuthenticated) {
        const res = await setCartMut.mutateAsync({
          productId,
          quantity: Math.max(0, quantity),
          variantKey: "standard",
          expectedRevision: cartRevision,
        });
        await utils.cart.get.invalidate();
        if (res.conflict) {
          toast.info("Cart synced from another device. Please repeat your change.");
        }
      } else {
        setGuestCart(prev =>
          quantity <= 0
            ? prev.filter(i => i.productId !== productId)
            : prev.map(i =>
                i.productId === productId ? { ...i, quantity: Math.min(20, quantity) } : i
              )
        );
      }
    },
    [cartRevision, isAuthenticated, setCartMut, utils.cart.get]
  );

  const clearCart = useCallback(async () => {
    if (isAuthenticated) {
      await clearCartMut.mutateAsync();
      await utils.cart.get.invalidate();
    } else {
      setGuestCart([]);
    }
  }, [isAuthenticated, clearCartMut, utils.cart.get]);

  // Derived quote items (kept strictly separate from cart)
  const quoteItems: LocalQuoteItem[] = useMemo(() => {
    if (isAuthenticated && quoteDraftQuery.data) {
      return quoteDraftQuery.data.items.map(i => ({
        key: i.productId ? `prod-${i.productId}` : `draft-${i.id}`,
        draftId: i.id,
        productId: i.productId,
        productName: i.product?.name ?? i.customModelName ?? "Custom machine request",
        sku: i.product?.sku ?? null,
        quantity: i.quantity,
        notes: i.notes,
        product: i.product,
      }));
    }
    return guestQuotes.map(q => ({
      ...q,
      product: q.product ?? (q.productId ? guestProductMap.get(q.productId) ?? null : null),
    }));
  }, [isAuthenticated, quoteDraftQuery.data, guestQuotes, guestProductMap]);

  const quoteCount = useMemo(
    () => quoteItems.reduce((sum, item) => sum + item.quantity, 0),
    [quoteItems]
  );
  const quoteRevision = quoteDraftQuery.data?.revision ?? 1;

  const addToQuote = useCallback(
    async (product: Product, quantity = 1, notes?: string) => {
      if (isAuthenticated) {
        const existing = quoteItems.find(i => i.productId === product.id);
        const res = await upsertQuoteDraftMut.mutateAsync({
          productId: product.id,
          quantity: (existing?.quantity ?? 0) + quantity,
          notes: notes ?? existing?.notes ?? null,
          expectedRevision: quoteRevision,
        });
        await utils.quotes.draft.invalidate();
        if (res.conflict) {
          toast.info("Quote list synced from another device. Please repeat your change.");
          return;
        }
      } else {
        setGuestQuotes(prev => {
          const key = `prod-${product.id}`;
          const found = prev.find(i => i.key === key);
          if (found) {
            return prev.map(i =>
              i.key === key ? { ...i, quantity: i.quantity + quantity, notes: notes ?? i.notes } : i
            );
          }
          return [
            ...prev,
            {
              key,
              productId: product.id,
              productName: product.name,
              sku: product.sku,
              quantity,
              notes: notes ?? null,
              product,
            },
          ];
        });
      }
      toast.success(`Added ${product.name} to quote list`);
    },
    [isAuthenticated, quoteItems, quoteRevision, upsertQuoteDraftMut, utils.quotes.draft]
  );

  const addCustomModelToQuote = useCallback(
    async (seed: PhotoSourcingSeed) => {
      const label = [seed.brand, seed.modelName].filter(Boolean).join(" ").trim() || "Custom machine";
      if (seed.photoSummary) {
        setPendingPhotoSummary(seed.photoSummary);
      }
      if (isAuthenticated) {
        await upsertQuoteDraftMut.mutateAsync({
          productId: null,
          customModelName: label,
          quantity: 1,
          notes: seed.notes ?? (seed.workingWidth ? `Requested width: ${seed.workingWidth}` : null),
        });
        await utils.quotes.draft.invalidate();
      } else {
        setGuestQuotes(prev => [
          ...prev,
          {
            key: `custom-${Date.now()}`,
            productId: null,
            productName: label,
            sku: null,
            quantity: 1,
            notes: seed.notes ?? (seed.workingWidth ? `Requested width: ${seed.workingWidth}` : null),
            product: null,
          },
        ]);
      }
      toast.success(`Added "${label}" to sourcing & quote list`);
    },
    [isAuthenticated, upsertQuoteDraftMut, utils.quotes.draft]
  );

  const updateQuoteQty = useCallback(
    async (key: string, quantity: number) => {
      const target = quoteItems.find(i => i.key === key);
      if (!target) return;
      if (isAuthenticated) {
        if (target.productId) {
          const res = await upsertQuoteDraftMut.mutateAsync({
            productId: target.productId,
            quantity: Math.max(0, quantity),
            expectedRevision: quoteRevision,
          });
          if (res.conflict) {
            toast.info("Quote list synced from another device. Please repeat your change.");
          }
        } else if (target.draftId) {
          const res = await upsertQuoteDraftMut.mutateAsync({
            draftItemId: target.draftId,
            quantity: Math.max(0, quantity),
            expectedRevision: quoteRevision,
          });
          if (res.conflict) {
            toast.info("Quote list synced from another device. Please repeat your change.");
          }
        }
        await utils.quotes.draft.invalidate();
      } else {
        setGuestQuotes(prev =>
          quantity <= 0
            ? prev.filter(i => i.key !== key)
            : prev.map(i => (i.key === key ? { ...i, quantity: Math.min(50, quantity) } : i))
        );
      }
    },
    [isAuthenticated, quoteItems, quoteRevision, upsertQuoteDraftMut, utils.quotes.draft]
  );

  const removeQuoteItem = useCallback(
    async (key: string) => {
      const target = quoteItems.find(i => i.key === key);
      if (!target) return;
      if (isAuthenticated) {
        if (target.draftId) {
          await removeQuoteDraftMut.mutateAsync({ id: target.draftId });
        } else if (target.productId) {
          await upsertQuoteDraftMut.mutateAsync({ productId: target.productId, quantity: 0 });
        }
        await utils.quotes.draft.invalidate();
      } else {
        setGuestQuotes(prev => prev.filter(i => i.key !== key));
      }
    },
    [isAuthenticated, quoteItems, removeQuoteDraftMut, upsertQuoteDraftMut, utils.quotes.draft]
  );

  const clearQuoteItems = useCallback(() => {
    setGuestQuotes([]);
    localStorage.removeItem(LS_QUOTE);
    setPendingPhotoSummary(null);
  }, []);

  // Compare logic: up to 3 machines from one category
  const isComparing = useCallback(
    (productId: number) => compareState.ids.includes(productId),
    [compareState.ids]
  );

  const toggleCompare = useCallback((product: Product) => {
    setCompareState(prev => {
      if (prev.ids.includes(product.id)) {
        const nextIds = prev.ids.filter(id => id !== product.id);
        toast.info(`Removed ${product.name} from comparison`);
        return { ids: nextIds, process: nextIds.length > 0 ? prev.process : null };
      }
      if (prev.process && prev.process !== product.primaryProcess && prev.ids.length > 0) {
        toast.info(
          `Switched comparison to ${product.primaryProcess} (compare compares machines within one category).`
        );
        return { ids: [product.id], process: product.primaryProcess };
      }
      if (prev.ids.length >= 3) {
        toast.error("You can compare up to 3 machines at a time. Remove one to add another.");
        return prev;
      }
      toast.success(`Added ${product.name} to comparison (${prev.ids.length + 1}/3)`);
      return { ids: [...prev.ids, product.id], process: product.primaryProcess };
    });
  }, []);

  const clearCompare = useCallback(() => {
    setCompareState({ ids: [], process: null });
  }, []);

  const value: StoreContextValue = {
    savedIds,
    savedProducts,
    savedRevision,
    isSaved,
    toggleSave,
    cartItems,
    cartCount,
    cartRevision,
    addToCart,
    updateCartQty,
    clearCart,
    quoteItems,
    quoteCount,
    quoteRevision,
    addToQuote,
    addCustomModelToQuote,
    updateQuoteQty,
    removeQuoteItem,
    clearQuoteItems,
    pendingPhotoSummary,
    setPendingPhotoSummary,
    compareIds: compareState.ids,
    compareProcess: compareState.process,
    isComparing,
    toggleCompare,
    clearCompare,
    photoSearchOpen,
    openPhotoSearch: () => setPhotoSearchOpen(true),
    closePhotoSearch: () => setPhotoSearchOpen(false),
    storeSettings,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
