import { getAuthToken } from './auth-storage.js';

// Swaps the top bar's account icon for the signed-in account's avatar when one is uploaded.
// The image is fetched once per token and kept as an object URL. avatar.js calls setNavAvatar after an upload or
// removal, so the icon updates without a reload.
let token = '';
let avatarUrl = '';
let loaded = false;
let pendingToken = null;

function paint() {
  document.querySelectorAll('[data-account-button]').forEach((button) => {
    const image = button.querySelector('[data-account-avatar]');
    const icon = button.querySelector('[data-account-icon]');
    if (!image || !icon) return;
    if (avatarUrl) {
      if (image.getAttribute('src') !== avatarUrl) image.src = avatarUrl;
    } else {
      image.removeAttribute('src');
    }
    image.hidden = !avatarUrl;
    icon.hidden = Boolean(avatarUrl);
  });
}

function setAvatarUrl(nextUrl) {
  if (avatarUrl) URL.revokeObjectURL(avatarUrl);
  avatarUrl = nextUrl;
  paint();
}

// Resolves to '' when the account has no avatar, to an object URL when it has one, and to null when the request failed.
async function fetchAvatar(current) {
  try {
    const response = await fetch('/api/auth/avatar', { headers: { Authorization: 'Bearer ' + current } });
    if (response.status === 204) return '';
    if (!response.ok) return null;
    return URL.createObjectURL(await response.blob());
  } catch {
    return null;
  }
}

export function refreshNavAvatar() {
  const current = getAuthToken();
  if (current !== token) {
    token = current;
    loaded = false;
    setAvatarUrl('');
  }
  if (!current || loaded || pendingToken === current) return paint();

  pendingToken = current;
  void fetchAvatar(current).then((url) => {
    if (pendingToken === current) pendingToken = null;
    if (url === null) return; // Request failed: the next page render retries.
    if (current !== token || loaded) {
      if (url) URL.revokeObjectURL(url);
      return;
    }
    loaded = true;
    setAvatarUrl(url);
  });
  paint();
}

// Called after a successful upload (blob) or removal (null); marks the avatar as known so the fetch cannot overwrite it.
export function setNavAvatar(blob) {
  loaded = true;
  setAvatarUrl(blob ? URL.createObjectURL(blob) : '');
}
