/**
 * adminApi.js — Admin JWT session helpers + API client
 *
 * All admin auth state is stored in localStorage under two keys:
 *   chainiq_admin_token   — raw Bearer token
 *   chainiq_admin_profile — JSON-encoded admin object (for synchronous restore on mount)
 *
 * mapAdminToUser() converts the backend shape { office_id, team_id } to the
 * camelCase shape { officeId, teamId } that the CRM panels expect.
 */

const TOKEN_KEY   = 'chainiq_admin_token';
const PROFILE_KEY = 'chainiq_admin_profile';

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------

export function getAdminToken() {
  try { return localStorage.getItem(TOKEN_KEY) || null; } catch { return null; }
}

function setAdminToken(token) {
  try { localStorage.setItem(TOKEN_KEY, token); } catch {}
}

export function clearAdminToken() {
  try { localStorage.removeItem(TOKEN_KEY); } catch {}
}

export function getStoredAdminProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function setStoredAdminProfile(admin) {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(admin)); } catch {}
}

export function clearAdminSession() {
  clearAdminToken();
  try { localStorage.removeItem(PROFILE_KEY); } catch {}
}

// ---------------------------------------------------------------------------
// Shape conversion
// ---------------------------------------------------------------------------

/**
 * Maps the backend admin object (snake_case) to the frontend user shape
 * (camelCase) that RolePage / panels expect inside data.users.
 */
export function mapAdminToUser(admin) {
  return {
    id:          admin.id,
    name:        admin.name,
    email:       admin.email,
    role:        admin.role,
    officeId:    admin.office_id  ?? null,
    teamId:      admin.team_id    ?? null,
    isLoggedIn:  true,
    lastLoginAt: admin.last_login_at ?? null,
    // password is never stored on the client for real admins — the JWT is the credential
    password:    null,
  };
}

// ---------------------------------------------------------------------------
// Network calls
// ---------------------------------------------------------------------------

/**
 * POST /api/admin/login
 * Stores the token + profile in localStorage on success.
 * Throws an Error with a human-readable message on failure.
 */
export async function adminLogin(email, password) {
  const res = await fetch('/api/admin/login', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body.message || 'Login failed. Please try again.');
  }
  setAdminToken(body.token);
  setStoredAdminProfile(body.admin);
  return body.admin;    // raw backend shape { id, name, email, role, office_id, team_id, … }
}

/**
 * GET /api/admin/me
 * Validates the stored token and returns a fresh admin profile.
 * Throws if the token is missing, expired, or the account is disabled.
 */
export async function fetchAdminMe() {
  const token = getAdminToken();
  if (!token) throw new Error('no_token');
  const res = await fetch('/api/admin/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  if (!res.ok) {
    clearAdminSession();
    throw new Error(body.message || 'Session expired. Please log in again.');
  }
  setStoredAdminProfile(body.admin);
  return body.admin;
}
