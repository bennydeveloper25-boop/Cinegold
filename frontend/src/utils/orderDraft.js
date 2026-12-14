const STORAGE_KEY = 'cinegold_order_draft';

const EMPTY_DRAFT = {
  movie: null,
  function: null,
  seats: [],
  candy: [],
};

function syncDraftToServer(draft) {
  if (!window.localStorage.getItem('cinegold_token')) return;
  const API_ORIGIN = import.meta.env.VITE_API_ORIGIN || 'http://localhost:5000';
  fetch(`${API_ORIGIN}/api/carrito`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${window.localStorage.getItem('cinegold_token')}`,
    },
    body: JSON.stringify(draft),
  }).catch(() => {});
}

function readDraft() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? { ...EMPTY_DRAFT, ...JSON.parse(raw) } : { ...EMPTY_DRAFT };
  } catch {
    return { ...EMPTY_DRAFT };
  }
}

function writeDraft(draft) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  syncDraftToServer(draft);
}

export function getOrderDraft() {
  if (typeof window === 'undefined') return { ...EMPTY_DRAFT };
  return readDraft();
}

export function setOrderDraft(patch) {
  if (typeof window === 'undefined') return { ...EMPTY_DRAFT, ...patch };
  const next = { ...readDraft(), ...patch };
  writeDraft(next);
  return next;
}

export function clearOrderDraft() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
  syncDraftToServer(EMPTY_DRAFT);
}

export async function syncOrderDraftForAccount() {
  if (typeof window === 'undefined' || !window.localStorage.getItem('cinegold_token')) return;
  const API_ORIGIN = import.meta.env.VITE_API_ORIGIN || 'http://localhost:5000';
  try {
    const response = await fetch(`${API_ORIGIN}/api/carrito`, {
      headers: { Authorization: `Bearer ${window.localStorage.getItem('cinegold_token')}` },
      cache: 'no-store',
    });
    if (!response.ok) return;
    const payload = await response.json();
    if (payload?.data) writeDraft({ ...EMPTY_DRAFT, ...payload.data });
    else syncDraftToServer(readDraft());
  } catch {
    // Se conserva el borrador local si el servidor no está disponible.
  }
}

export function mergeOrderDraft(patch) {
  const current = getOrderDraft();
  const next = {
    ...current,
    ...patch,
    candy: patch.candy ?? current.candy ?? [],
    seats: patch.seats ?? current.seats ?? [],
  };
  return setOrderDraft(next);
}
