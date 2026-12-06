import { db } from "@/lib/dexie";
import type {
  Warehouse,
  WarehouseEnquiryInput,
  WarehouseEnquiryRecord,
} from "@/lib/types";

export type WarehouseSortOption = "price_asc" | "capacity_desc";

export interface WarehouseFilterCriteria {
  district: string; // "all" or district code
  maxPricePerTon: number;
  minCapacity: number;
  wdraOnly: boolean;
  sortBy: WarehouseSortOption;
}

export interface SubmitEnquiryResult {
  ok: true;
  mode: "local_demo" | "remote";
  record: WarehouseEnquiryRecord;
}

/** Converts INR per metric ton per month to INR per quintal per month (1 ton = 10 qtl). */
export function storageCostPerQuintal(pricePerTon: number): number {
  if (!Number.isFinite(pricePerTon) || pricePerTon < 0) return 0;
  return Math.round((pricePerTon / 10) * 10) / 10;
}

/** Normalizes and validates a 10-digit Indian mobile number starting with 6-9. */
export function normalizeIndianMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  const stripped =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
        ? digits.slice(1)
        : digits;

  if (!/^[6-9]\d{9}$/.test(stripped)) {
    return null;
  }
  return stripped;
}

/** Filters and sorts warehouse directory listings deterministically. */
export function filterAndSortWarehouses(
  warehouses: ReadonlyArray<Warehouse>,
  criteria: WarehouseFilterCriteria
): ReadonlyArray<Warehouse> {
  const filtered = warehouses.filter((w) => {
    if (
      criteria.district !== "all" &&
      w.district.toLowerCase() !== criteria.district.toLowerCase()
    ) {
      return false;
    }
    if (w.pricePerTon > criteria.maxPricePerTon) {
      return false;
    }
    if (w.capacity < criteria.minCapacity) {
      return false;
    }
    if (criteria.wdraOnly && w.wdraRegistered !== true) {
      return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (criteria.sortBy === "capacity_desc") {
      return b.capacity - a.capacity;
    }
    return a.pricePerTon - b.pricePerTon;
  });
}

export const MAX_ENQUIRY_MESSAGE_CHARS = 500;

export function validateEnquiryMessage(message?: string): boolean {
  if (!message) return true;
  return message.trim().length <= MAX_ENQUIRY_MESSAGE_CHARS;
}

/**
 * Storage enquiry submission adapter.
 * Submits authenticated enquiries to Supabase `/api/warehouses/enquiry` and caches locally in Dexie.
 */
export async function submitEnquiry(
  input: WarehouseEnquiryInput
): Promise<SubmitEnquiryResult> {
  const normalizedPhone = normalizeIndianMobile(input.phone);
  if (!normalizedPhone) {
    throw new Error("invalid_mobile");
  }
  if (!input.consentGiven) {
    throw new Error("consent_required");
  }
  if (!input.name.trim()) {
    throw new Error("name_required");
  }
  const cleanMessage = (input.message ?? "").trim();
  if (cleanMessage.length > MAX_ENQUIRY_MESSAGE_CHARS) {
    throw new Error("message_too_long");
  }

  let remoteSaved = false;
  let createdAt = new Date().toISOString();
  let remoteId: string | undefined;

  if (
    typeof window !== "undefined" &&
    window.location?.origin?.startsWith("http")
  ) {
    const res = await fetch("/api/warehouses/enquiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        warehouseRef: input.warehouseId || input.warehouseName,
        crop: input.crop,
        quantityQtl: input.quantityQtl,
        message: cleanMessage || undefined,
        phone: normalizedPhone,
      }),
    });
    if (res.status === 401) {
      throw new Error("auth_required");
    }
    if (!res.ok) {
      const errJson: unknown = await res.json().catch(() => null);
      const code =
        typeof errJson === "object" &&
        errJson !== null &&
        "code" in errJson &&
        typeof (errJson as { code: unknown }).code === "string"
          ? (errJson as { code: string }).code
          : "submit_failed";
      throw new Error(code);
    }
    const okJson: unknown = await res.json().catch(() => null);
    if (
      typeof okJson === "object" &&
      okJson !== null &&
      "item" in okJson &&
      typeof (okJson as { item: unknown }).item === "object" &&
      (okJson as { item: unknown }).item !== null
    ) {
      const item = (okJson as { item: { id?: string; created_at?: string } }).item;
      remoteId = typeof item.id === "string" ? item.id : undefined;
      createdAt = typeof item.created_at === "string" ? item.created_at : createdAt;
    }
    remoteSaved = true;
  }

  const record: WarehouseEnquiryRecord = {
    ...input,
    name: input.name.trim(),
    phone: normalizedPhone,
    message: cleanMessage || undefined,
    id: remoteId ?? `we-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt,
    demo: !remoteSaved,
  };

  await db.warehouseEnquiries.put(record);

  return {
    ok: true,
    mode: remoteSaved ? "remote" : "local_demo",
    record,
  };
}
