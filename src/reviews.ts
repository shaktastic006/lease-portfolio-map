// A person's review of each extracted term ("I checked this against the PDF" or "this is wrong"),
// saved in this browser with the date, so there's an audit trail of what a human actually looked at.
import { useCallback, useEffect, useState } from "react";

export type ReviewStatus = "approved" | "flagged";
export interface Review {
  status: ReviewStatus;
  at: string; // ISO timestamp
}
/** leaseId -> term key -> review */
export type Reviews = Record<string, Record<string, Review>>;

const KEY = "lease-reviews";

export function useReviews(): [Reviews, (leaseId: string, key: string, status: ReviewStatus | null) => void] {
  const [reviews, setReviews] = useState<Reviews>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Reviews;
    } catch {
      return {};
    }
  });
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(reviews));
  }, [reviews]);
  const setReview = useCallback((leaseId: string, key: string, status: ReviewStatus | null) => {
    setReviews((r) => {
      const forLease = { ...(r[leaseId] ?? {}) };
      if (status) forLease[key] = { status, at: new Date().toISOString() };
      else delete forLease[key];
      return { ...r, [leaseId]: forLease };
    });
  }, []);
  return [reviews, setReview];
}
