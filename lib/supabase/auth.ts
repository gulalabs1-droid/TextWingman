/**
 * Unified authentication helper for API routes
 * Supports both Bearer token (iOS/Mac native apps) and cookie-based auth (web)
 */

import { createClient as createServerClient } from './server';
import { createClient } from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';

export interface AuthenticatedUser {
  user: User | null;
  userId: string | null;
  email: string | null;
  authMethod: 'bearer' | 'cookie' | 'none';
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Get authenticated user from request
 * Checks Authorization: Bearer <token> first (for native apps)
 * Falls back to cookie-based auth (for web)
 */
export async function getAuthenticatedUser(request: Request): Promise<AuthenticatedUser> {
  const authHeader = request.headers.get('Authorization');
  
  // Check for Bearer token (native iOS/Mac app)
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    if (token) {
      const admin = getSupabaseAdmin();
      if (admin) {
        const { data: { user }, error } = await admin.auth.getUser(token);
        if (!error && user) {
          return {
            user,
            userId: user.id,
            email: user.email || null,
            authMethod: 'bearer',
          };
        }
      }
    }
  }
  
  // Fall back to cookie-based auth (web)
  try {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      return {
        user,
        userId: user.id,
        email: user.email || null,
        authMethod: 'cookie',
      };
    }
  } catch {
    // Cookie auth failed, return unauthenticated
  }
  
  return {
    user: null,
    userId: null,
    email: null,
    authMethod: 'none',
  };
}

/**
 * Require authentication - returns user or throws 401 response
 */
export async function requireAuth(request: Request): Promise<AuthenticatedUser & { user: User; userId: string }> {
  const auth = await getAuthenticatedUser(request);
  if (!auth.user || !auth.userId) {
    throw new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return auth as AuthenticatedUser & { user: User; userId: string };
}
