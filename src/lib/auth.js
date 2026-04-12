const DEFAULT_LOCAL_API_ORIGIN = "https://api-local.typisch.top";

function getConfiguredLocalApiOrigin() {
  const raw = process.env.NEXT_PUBLIC_API_ORIGIN || DEFAULT_LOCAL_API_ORIGIN;
  return raw.replace(/\/+$/, "");
}

export const LOCAL_API_ORIGIN = getConfiguredLocalApiOrigin();

const LOCAL_AUTH_STATE_KEY = "local_auth_state";
const LOCAL_AUTH_CODE_VERIFIER_KEY = "local_auth_code_verifier";

export function getAccessToken() {
  if (typeof document === "undefined") return "";
  const idMatch = document.cookie.match(/(?:^|; )id_token_ui=([^;]+)/);
  return idMatch ? decodeURIComponent(idMatch[1]) : "";
}

export function isLocalHost(hostname) {
  const value =
    hostname ||
    (typeof window !== "undefined" ? window.location.hostname : "");
  return value === "localhost" || value === "127.0.0.1";
}

export function getApiOrigin() {
  if (typeof window === "undefined") return LOCAL_API_ORIGIN;

  const { origin, protocol, hostname } = window.location;
  if (isLocalHost(hostname)) {
    return LOCAL_API_ORIGIN;
  }

  const match = hostname.match(/^app(-[a-z0-9-]+)?\.(.+)$/i);
  if (!match) return origin;

  return `${protocol}//api${match[1] || ""}.${match[2]}`;
}

function randomBase64Url(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  window.crypto.getRandomValues(bytes);
  const raw = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256Base64Url(value) {
  const encoded = new TextEncoder().encode(value);
  const digest = await window.crypto.subtle.digest("SHA-256", encoded);
  const bytes = new Uint8Array(digest);
  const raw = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function fetchAuthConfig() {
  const response = await fetch(`${getApiOrigin()}/auth/config`, {
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Failed to load auth config.");
  }
  return payload;
}

export async function startLocalLogin() {
  if (typeof window === "undefined") {
    throw new Error("Local login is only available in the browser.");
  }
  if (!isLocalHost()) {
    throw new Error("Local login is only supported on localhost.");
  }

  const authConfig = await fetchAuthConfig();
  const state = randomBase64Url(24);
  const codeVerifier = randomBase64Url(64);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const redirectUri = `${window.location.origin}/auth/callback`;

  window.sessionStorage.setItem(LOCAL_AUTH_STATE_KEY, state);
  window.sessionStorage.setItem(LOCAL_AUTH_CODE_VERIFIER_KEY, codeVerifier);

  const params = new URLSearchParams({
    client_id: authConfig.client_id,
    response_type: "code",
    scope: authConfig.scope || "openid email profile",
    redirect_uri: redirectUri,
    state,
    code_challenge_method: "S256",
    code_challenge: codeChallenge,
  });

  window.location.assign(
    `https://${authConfig.cognito_domain}/oauth2/authorize?${params.toString()}`,
  );
}

function storeLocalIdToken(idToken, expiresInSeconds) {
  const parts = [
    `id_token_ui=${encodeURIComponent(idToken)}`,
    "Path=/",
    "SameSite=Lax",
  ];
  if (Number.isFinite(expiresInSeconds) && expiresInSeconds > 0) {
    parts.push(`Max-Age=${Math.trunc(expiresInSeconds)}`);
  }
  document.cookie = parts.join("; ");
}

function clearLocalAuthState() {
  window.sessionStorage.removeItem(LOCAL_AUTH_STATE_KEY);
  window.sessionStorage.removeItem(LOCAL_AUTH_CODE_VERIFIER_KEY);
}

export async function finishLocalLogin(search) {
  if (typeof window === "undefined") {
    throw new Error("Local login is only available in the browser.");
  }

  const params = new URLSearchParams(search || window.location.search);
  const error = params.get("error");
  const errorDescription = params.get("error_description");
  if (error) {
    throw new Error(errorDescription || error);
  }

  const code = params.get("code");
  const state = params.get("state");
  const expectedState = window.sessionStorage.getItem(LOCAL_AUTH_STATE_KEY) || "";
  const codeVerifier =
    window.sessionStorage.getItem(LOCAL_AUTH_CODE_VERIFIER_KEY) || "";

  if (!code || !state || !expectedState || state !== expectedState) {
    throw new Error("Invalid auth callback state.");
  }
  if (!codeVerifier) {
    throw new Error("Missing PKCE verifier.");
  }

  const redirectUri = `${window.location.origin}/auth/callback`;
  const response = await fetch(`${getApiOrigin()}/auth/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Token exchange failed.");
  }
  if (!payload.id_token) {
    throw new Error("Token exchange returned no id token.");
  }

  storeLocalIdToken(payload.id_token, Number(payload.expires_in) || 0);
  clearLocalAuthState();
  return payload;
}
