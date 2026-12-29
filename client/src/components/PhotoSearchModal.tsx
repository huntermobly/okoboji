import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Crop,
  ExternalLink,
  Loader2,
  RotateCw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/contexts/StoreContext";
import { trpc } from "@/lib/trpc";
import { formatInr, resolveBuyAction } from "../../../shared/catalog";
import type { PhotoMatchResult } from "../../../server/photoMatch";

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

/**
 * Re-encodes any uploaded photo through HTMLCanvasElement to:
 * 1) Strip EXIF & GPS location metadata before upload
 * 2) Apply user rotation (0/90/180/270) and optional centered crop
 * 3) Resize within 1400px max edge for fast upload & <2s local matching
 */
async function processImageViaCanvas(
  sourceDataUrl: string,
  rotationDeg: number,
  cropTight: boolean
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const srcW = img.naturalWidth;
      const srcH = img.naturalHeight;
      const cropMargin = cropTight ? 0.14 : 0;
      const sx = Math.round(srcW * cropMargin);
      const sy = Math.round(srcH * cropMargin);
      const sw = Math.max(64, Math.round(srcW * (1 - cropMargin * 2)));
      const sh = Math.max(64, Math.round(srcH * (1 - cropMargin * 2)));

      const swapped = rotationDeg % 180 !== 0;
      const maxEdge = 1280;
      const scale = Math.min(1, maxEdge / Math.max(sw, sh));
      const outW = Math.round((swapped ? sh : sw) * scale);
      const outH = Math.round((swapped ? sw : sh) * scale);

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas unavailable"));
        return;
      }
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate((rotationDeg * Math.PI) / 180);
      ctx.drawImage(
        img,
        sx,
        sy,
        sw,
        sh,
        (-sw * scale) / 2,
        (-sh * scale) / 2,
        sw * scale,
        sh * scale
      );
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("Could not decode image file"));
    img.src = sourceDataUrl;
  });
}

export function PhotoSearchModal() {
  const [, setLocation] = useLocation();
  const { photoSearchOpen, closePhotoSearch, addCustomModelToQuote, addToQuote } = useStore();

  const [primaryRaw, setPrimaryRaw] = useState<string | null>(null);
  const [labelRaw, setLabelRaw] = useState<string | null>(null);
  const [rotation, setRotation] = useState(0);
  const [cropTight, setCropTight] = useState(false);

  const [brandField, setBrandField] = useState("");
  const [modelField, setModelField] = useState("");
  const [typeField, setTypeField] = useState("");
  const [widthField, setWidthField] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [result, setResult] = useState<PhotoMatchResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const labelInputRef = useRef<HTMLInputElement>(null);
  const dialogCloseRef = useRef<HTMLButtonElement>(null);

  const identifyMut = trpc.photoSearch.identify.useMutation();

  useEffect(() => {
    if (!photoSearchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePhotoSearch();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [photoSearchOpen, closePhotoSearch]);

  if (!photoSearchOpen) return null;

  const readFile = (file: File, target: "primary" | "label") => {
    setUploadError(null);
    if (!ALLOWED_MIME.has(file.type)) {
      setUploadError("Unsupported format. Please choose a PNG, JPG, or WebP photo.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setUploadError("File exceeds the 8 MB limit. Please choose a smaller photo.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      if (target === "primary") {
        setPrimaryRaw(dataUrl);
        setRotation(0);
        setCropTight(false);
        setResult(null);
      } else {
        setLabelRaw(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzePhotos = async () => {
    setUploadError(null);
    try {
      const cleanPrimary = primaryRaw
        ? await processImageViaCanvas(primaryRaw, rotation, cropTight)
        : undefined;
      const cleanLabel = labelRaw
        ? await processImageViaCanvas(labelRaw, 0, false)
        : undefined;

      const parsedWidth = widthField.trim() ? Number(widthField.trim()) : undefined;
      const res = await identifyMut.mutateAsync({
        primaryImageDataUrl: cleanPrimary,
        labelImageDataUrl: cleanLabel,
        manualBrand: brandField.trim() || undefined,
        manualModel: modelField.trim() || undefined,
        manualMachineType: typeField.trim() || undefined,
        manualWidthMm: parsedWidth && Number.isFinite(parsedWidth) ? parsedWidth : undefined,
      });

      setResult(res);
      setBrandField(res.extracted.brand || brandField);
      setModelField(res.extracted.modelIdentifier || modelField);
      setTypeField(res.extracted.machineType || typeField);
      if (res.extracted.widthHintMm) setWidthField(String(res.extracted.widthHintMm));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not analyze photo");
    }
  };

  const handleRefineByText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandField.trim() && !modelField.trim() && !typeField.trim()) {
      toast.error("Enter a brand, model number, or machine type to search.");
      return;
    }
    const parsedWidth = widthField.trim() ? Number(widthField.trim()) : undefined;
    const res = await identifyMut.mutateAsync({
      manualBrand: brandField.trim() || undefined,
      manualModel: modelField.trim() || undefined,
      manualMachineType: typeField.trim() || undefined,
      manualWidthMm: parsedWidth && Number.isFinite(parsedWidth) ? parsedWidth : undefined,
    });
    setResult(res);
  };

  const handleSourceRequest = async () => {
    await addCustomModelToQuote({
      brand: brandField.trim() || result?.extracted.brand || "",
      modelName: modelField.trim() || result?.extracted.modelIdentifier || typeField.trim() || "Unlisted machine",
      workingWidth: widthField.trim() ? `${widthField.trim()} mm` : undefined,
      notes: result?.extracted.ocrNotes || "Identified via Search by photo",
      photoSummary: [
        brandField && `Brand: ${brandField}`,
        modelField && `Model: ${modelField}`,
        typeField && `Type: ${typeField}`,
        widthField && `Width: ${widthField}mm`,
      ]
        .filter(Boolean)
        .join(" | "),
    });
    closePhotoSearch();
    setLocation("/quote");
  };

  const resetAll = () => {
    setPrimaryRaw(null);
    setLabelRaw(null);
    setRotation(0);
    setCropTight(false);
    setResult(null);
    setUploadError(null);
    setCameraError(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-search-title"
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-[#211E1B]/55 sm:p-4 overflow-y-auto"
    >
      <div className="w-full sm:max-w-3xl bg-[#FFFCF6] sm:border sm:border-[#D8CABB] shadow-2xl flex flex-col max-h-full sm:max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-7 py-5 bg-[#F7F2E8] border-b border-[#D8CABB]">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <span className="studio-rule" />
              <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-medium">
                Visual & Model-Plate Identification
              </span>
            </div>
            <h2
              id="photo-search-title"
              className="font-editorial text-2xl sm:text-3xl text-[#211E1B]"
            >
              Upload a machine photo
            </h2>
            <p className="text-sm text-[#62584E] mt-1">
              For a closer match, include the model plate.
            </p>
          </div>

          <button
            ref={dialogCloseRef}
            type="button"
            onClick={closePhotoSearch}
            aria-label="Close Search by photo"
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -mr-2 text-[#211E1B] hover:text-[#A34F2A]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-6">
          {/* Upload Format & Privacy Rules */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#62584E] bg-[#F7F2E8]/80 border border-[#D8CABB] px-3.5 py-2.5">
            <span>Supported: PNG, JPG, WebP · Up to 8 MB per photo.</span>
            <span className="inline-flex items-center gap-1.5 text-[#211E1B]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#A34F2A]" aria-hidden="true" />
              Location EXIF stripped automatically
            </span>
          </div>

          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 border border-[#9A2C22]/40 bg-[#9A2C22]/5 text-sm text-[#9A2C22]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* Hidden file inputs */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) readFile(f, "primary");
              e.target.value = "";
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) readFile(f, "primary");
              e.target.value = "";
            }}
          />
          <input
            ref={labelInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) readFile(f, "label");
              e.target.value = "";
            }}
          />

          {/* Capture / Preview Area */}
          {!primaryRaw ? (
            <div className="border border-dashed border-[#A34F2A]/60 bg-[#F7F2E8]/60 p-6 sm:p-8 text-center space-y-4">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setCameraError(null);
                    cameraInputRef.current?.click();
                  }}
                  className="studio-btn-primary"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>Take photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="studio-btn-outline"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Choose a file</span>
                </button>
              </div>
              <p className="text-xs text-[#62584E] max-w-md mx-auto">
                Photograph the front of the machine in clear light. If camera permission is denied
                or unavailable on this device, choose a file or enter the model details directly below.
              </p>
              {cameraError && <p className="text-xs text-[#9A2C22]">{cameraError}</p>}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
              {/* Primary Machine Preview with Rotate / Crop / Replace */}
              <div className="sm:col-span-7 border border-[#D8CABB] bg-[#F7F2E8]/70 p-3 space-y-3">
                <div className="relative h-56 flex items-center justify-center overflow-hidden bg-[#EFE7D8]/50">
                  <img
                    src={primaryRaw}
                    alt="Uploaded machine preview"
                    style={{
                      transform: `rotate(${rotation}deg) scale(${cropTight ? 1.28 : 1})`,
                    }}
                    className="max-h-full max-w-full object-contain transition-transform"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRotation(r => (r + 90) % 360)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 border border-[#D8CABB] bg-[#FFFCF6] text-xs font-medium hover:border-[#211E1B]"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Rotate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCropTight(v => !v)}
                    aria-pressed={cropTight}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 border text-xs font-medium ${
                      cropTight
                        ? "border-[#A34F2A] bg-[#A34F2A]/10 text-[#A34F2A]"
                        : "border-[#D8CABB] bg-[#FFFCF6] hover:border-[#211E1B]"
                    }`}
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>{cropTight ? "Cropped center" : "Crop center"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 border border-[#D8CABB] bg-[#FFFCF6] text-xs font-medium hover:border-[#211E1B]"
                  >
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetAll}
                    className="ml-auto text-xs text-[#62584E] hover:text-[#9A2C22] px-2 py-1"
                  >
                    Cancel photo
                  </button>
                </div>
              </div>

              {/* Optional Second Photo: Model Plate */}
              <div className="sm:col-span-5 border border-[#D8CABB] bg-[#F7F2E8]/50 p-3 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#62584E]">
                  Optional: Model Plate
                </p>
                {labelRaw ? (
                  <div className="space-y-2">
                    <div className="h-32 flex items-center justify-center bg-[#EFE7D8]/50 overflow-hidden">
                      <img
                        src={labelRaw}
                        alt="Model plate preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setLabelRaw(null)}
                      className="text-xs text-[#9A2C22] hover:underline"
                    >
                      Remove label photo
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5 py-3">
                    <p className="text-xs text-[#62584E] leading-relaxed">
                      Add a close-up of the nameplate, serial sticker, or control panel for exact OCR
                      model verification.
                    </p>
                    <button
                      type="button"
                      onClick={() => labelInputRef.current?.click()}
                      className="studio-btn-outline w-full text-xs py-2"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Add model plate photo</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={identifyMut.isPending}
                  onClick={handleAnalyzePhotos}
                  className="studio-btn-primary w-full"
                >
                  {identifyMut.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Identifying machine…</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      <span>Identify & match catalog</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Editable Brand / Model / Type Fields (works both as manual fallback & OCR refinement) */}
          <form
            onSubmit={handleRefineByText}
            className="border-t border-[#D8CABB] pt-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                {result ? "Confirm or edit detected details" : "Or enter model plate manually"}
              </p>
              {result && (
                <span className="text-xs text-[#62584E] tabular-nums">
                  Local search: {result.latencyMs} ms
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="ps-brand" className="block text-xs text-[#62584E] mb-1">
                  Brand
                </label>
                <input
                  id="ps-brand"
                  type="text"
                  value={brandField}
                  onChange={e => setBrandField(e.target.value)}
                  placeholder="e.g. Okoboji"
                  className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB] rounded-[2px]"
                />
              </div>
              <div>
                <label htmlFor="ps-model" className="block text-xs text-[#62584E] mb-1">
                  Model / SKU
                </label>
                <input
                  id="ps-model"
                  type="text"
                  value={modelField}
                  onChange={e => setModelField(e.target.value)}
                  placeholder="e.g. 520H, K330C"
                  className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB] rounded-[2px]"
                />
              </div>
              <div>
                <label htmlFor="ps-type" className="block text-xs text-[#62584E] mb-1">
                  Machine Type
                </label>
                <input
                  id="ps-type"
                  type="text"
                  value={typeField}
                  onChange={e => setTypeField(e.target.value)}
                  placeholder="e.g. Hydraulic cutter"
                  className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB] rounded-[2px]"
                />
              </div>
              <div>
                <label htmlFor="ps-width" className="block text-xs text-[#62584E] mb-1">
                  Width (mm)
                </label>
                <input
                  id="ps-width"
                  type="number"
                  value={widthField}
                  onChange={e => setWidthField(e.target.value)}
                  placeholder="e.g. 520"
                  className="w-full min-h-[44px] px-3 bg-[#F7F2E8] border border-[#D8CABB] rounded-[2px]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={identifyMut.isPending}
                className="studio-btn-outline text-xs"
              >
                {identifyMut.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>Match Okoboji catalog</span>
              </button>
            </div>
          </form>

          {/* Evidence-based Match Results */}
          {result && (
            <div aria-live="polite" className="space-y-5 border-t border-[#D8CABB] pt-5">
              <div
                className={`p-4 border ${
                  result.status === "exact_match"
                    ? "border-[#2F5E3F]/40 bg-[#2F5E3F]/5"
                    : result.status === "service_error"
                      ? "border-[#9A2C22]/40 bg-[#9A2C22]/5"
                      : "border-[#A34F2A]/40 bg-[#F7F2E8]"
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  {result.status === "exact_match" ? (
                    <CheckCircle2 className="w-4 h-4 text-[#2F5E3F]" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#A34F2A]" />
                  )}
                  <h3 className="font-editorial text-xl text-[#211E1B]">{result.headline}</h3>
                </div>
                <p className="text-sm text-[#62584E] leading-relaxed">{result.guidance}</p>
              </div>

              {/* Okoboji Local Matches First */}
              {result.okobojiMatches.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                    Okoboji Catalog Matches ({result.okobojiMatches.length})
                  </p>
                  <div className="divide-y divide-[#D8CABB] border border-[#D8CABB] bg-[#FFFCF6]">
                    {result.okobojiMatches.map(entry => {
                      const buy = resolveBuyAction(entry.product);
                      return (
                        <div
                          key={entry.product.id}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-center gap-4"
                        >
                          <div className="w-16 h-16 bg-[#F7F2E8] border border-[#D8CABB]/60 flex items-center justify-center p-1.5 shrink-0">
                            {entry.product.imagesJson?.[0] ? (
                              <img
                                src={entry.product.imagesJson[0]}
                                alt={entry.product.name}
                                className="max-w-full max-h-full object-contain"
                              />
                            ) : (
                              <span className="text-[10px] text-[#62584E]">No photo</span>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-0.5">
                              <span className="text-xs font-semibold text-[#A34F2A]">
                                {entry.product.sku || entry.product.primaryProcess}
                              </span>
                              <span className="text-xs text-[#62584E]">
                                ·{" "}
                                {entry.product.stockStatus === "in_stock"
                                  ? "In stock"
                                  : entry.product.stockStatus === "backorder"
                                    ? "On order — confirm availability"
                                    : "Quote required"}
                              </span>
                            </div>
                            <p className="font-semibold text-sm text-[#211E1B]">
                              {entry.product.name}
                            </p>
                            <p className="text-xs text-[#62584E] mt-0.5">
                              Matched: {entry.matchedBy.join(" · ")}
                            </p>
                            {entry.differences.length > 0 && (
                              <p className="text-xs text-[#8C5A1E] mt-0.5">
                                Difference: {entry.differences.join("; ")}
                              </p>
                            )}
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                            <span className="font-semibold text-sm tabular-nums text-[#211E1B]">
                              {formatInr(buy.displayPrice)}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  addToQuote(entry.product, 1);
                                  closePhotoSearch();
                                  setLocation("/quote");
                                }}
                                className="text-xs underline text-[#62584E] hover:text-[#211E1B] px-1"
                              >
                                Quote
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  closePhotoSearch();
                                  setLocation(`/product/${entry.product.slug}`);
                                }}
                                className="studio-btn-outline text-xs min-h-[38px] px-3 py-1.5"
                              >
                                <span>View</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Absent Model: Ask Okoboji to Source It + Separate Outside Suppliers */}
              {(result.status === "absent_with_similar" || result.status === "no_match") && (
                <div className="space-y-4">
                  <div className="p-4 border border-[#211E1B] bg-[#F7F2E8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-sm text-[#211E1B]">
                        Need this exact machine? Ask Okoboji to source it
                      </p>
                      <p className="text-xs text-[#62584E] mt-0.5">
                        Carries your confirmed brand, model and working-width notes into a sourcing
                        request.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSourceRequest}
                      className="studio-btn-primary text-xs shrink-0"
                    >
                      <span>Ask Okoboji to source it</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {result.outsideSuppliers.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
                        Other Suppliers (External Indian Directories — Unaffiliated)
                      </p>
                      <p className="text-xs text-[#62584E]">
                        External links search by confirmed text only. Stock, pricing and warranty
                        are not verified by Okoboji.
                      </p>
                      <div className="divide-y divide-[#D8CABB] border border-[#D8CABB]">
                        {result.outsideSuppliers.map(sup => (
                          <div
                            key={sup.domain}
                            className="p-3.5 flex items-center justify-between gap-3 bg-[#FFFCF6]"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#211E1B]">
                                {sup.supplierName}{" "}
                                <span className="text-xs font-normal text-[#62584E]">
                                  ({sup.domain})
                                </span>
                              </p>
                              <p className="text-xs text-[#62584E] mt-0.5">{sup.evidenceNote}</p>
                            </div>
                            <a
                              href={sup.productUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A34F2A] hover:underline shrink-0"
                            >
                              <span>Open listing</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.outsideSearchState === "timed_out" && (
                    <p className="text-xs text-[#8C5A1E]">
                      External supplier lookup timed out; local Okoboji results remain visible above.
                    </p>
                  )}
                </div>
              )}

              <p className="text-[0.72rem] text-[#62584E]">{result.privacyNotice}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
