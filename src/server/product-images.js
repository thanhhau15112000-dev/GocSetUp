// Product images live in the Supabase Storage bucket `product-images`, but the browser loads them from the app
// at /media/product-images/<storage path> (same origin). A page served over https cannot load an http Supabase URL
// (mixed content), so the app proxies the object instead.
export const productImageBucket = 'product-images';
export const productImageRoute = '/media/product-images/';

const storagePathPattern = /^products\/[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\.(?:jpg|jpeg|png|webp)$/i;

export function productImageUrl(storagePath) {
  return productImageRoute + storagePath;
}

// Rewrites an absolute Storage URL stored by earlier imports to the same-origin route. Other values pass through.
export function toProxyImageUrl(image, supabaseUrl) {
  if (typeof image !== 'string' || !supabaseUrl) return image;
  const storagePrefix = supabaseUrl.replace(/\/+$/, '') + '/storage/v1/object/public/' + productImageBucket + '/';
  return image.startsWith(storagePrefix) ? productImageUrl(image.slice(storagePrefix.length)) : image;
}

// Returns the Storage path for a /media/product-images/... request, or null when the request is not a valid product image path.
export function storagePathFromRoute(pathname) {
  if (!pathname.startsWith(productImageRoute)) return null;
  let storagePath;
  try {
    storagePath = decodeURIComponent(pathname.slice(productImageRoute.length));
  } catch {
    return null;
  }
  if (storagePath.includes('..') || !storagePathPattern.test(storagePath)) return null;
  return storagePath;
}
