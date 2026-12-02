import type { Identity } from "./types";

const IDENTITY_KEY = "offline-freeze-desk:identity:v1";
export const IDENTITY_NAMES = ["林夏", "陈默", "苏禾", "陆川", "闻溪"];

function randomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let index = 0; index < 4; index += 1) {
    result += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return result;
}

function createIdentity(): Identity {
  const tab = randomCode();
  return {
    id: `op_${crypto.randomUUID()}`,
    name: IDENTITY_NAMES[Math.floor(Math.random() * IDENTITY_NAMES.length)],
    tab,
  };
}

export function loadIdentity(): Identity {
  try {
    const raw = sessionStorage.getItem(IDENTITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Identity>;
      if (parsed.id && parsed.name && parsed.tab) {
        return parsed as Identity;
      }
    }
  } catch {
    // A fresh identity is safe if session storage is unavailable.
  }
  const identity = createIdentity();
  saveIdentity(identity);
  return identity;
}

export function saveIdentity(identity: Identity): void {
  sessionStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
}

export function renameIdentity(identity: Identity, name: string): Identity {
  const next = { ...identity, name };
  saveIdentity(next);
  return next;
}
