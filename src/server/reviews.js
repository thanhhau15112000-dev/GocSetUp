import { createHash, randomUUID } from 'node:crypto';
import { getCatalogRecord, saveCatalogRecord } from './supabase.js';

// A review keeps accountKey (sha256 of the reviewer's email) so the buyer can edit their own review.
// The key is server-only: publicReview() and publicReviews() strip it before anything leaves the server.
export function reviewAccountKey(email) {
  return createHash('sha256').update(String(email).trim().toLowerCase()).digest('hex');
}

export function publicReview(review) {
  if (!review) return null;
  const { id, author, rating, comment, createdAt, updatedAt } = review;
  return { id, author, rating, comment, createdAt, ...(updatedAt ? { updatedAt } : {}) };
}

export function publicReviews(reviews) {
  return Array.isArray(reviews) ? reviews.map((review) => publicReview(review)) : reviews;
}

// Writes are serialized so two concurrent saves cannot overwrite each other's review in the product record.
let queue = Promise.resolve();

// The caller has already checked that the account bought the product. Returns null when the product does not exist.
export function saveAccountReview({ email, name, productId, rating, comment }) {
  const run = queue.then(async () => {
    const product = await getCatalogRecord('products', productId);
    if (!product) return null;
    const accountKey = reviewAccountKey(email);
    const reviews = Array.isArray(product.reviews) ? [...product.reviews] : [];
    const now = new Date().toISOString();
    const index = reviews.findIndex((review) => review.accountKey === accountKey);
    let saved;
    if (index >= 0) {
      saved = { ...reviews[index], rating, comment, updatedAt: now };
      reviews[index] = saved;
    } else {
      saved = { id: 'rv-' + randomUUID(), author: String(name).slice(0, 80), accountKey, rating, comment, createdAt: now };
      reviews.push(saved);
    }
    // A review comes from a buyer, so sold must not be lower than the review count (the admin catalog rule).
    const sold = Math.max(Number.isSafeInteger(product.sold) ? product.sold : 0, reviews.length);
    await saveCatalogRecord('products', { ...product, reviews, sold });
    return publicReview(saved);
  });
  queue = run.catch(() => {});
  return run;
}
