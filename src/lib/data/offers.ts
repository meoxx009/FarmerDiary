import type { BuyerOffer } from "@/lib/types";

/**
 * Verified Buyer Offer Board adapter.
 * MVP strictly returns an empty list — private/corporate offers are never fabricated.
 */
export async function listVerifiedOffers(): Promise<ReadonlyArray<BuyerOffer>> {
  return [];
}
