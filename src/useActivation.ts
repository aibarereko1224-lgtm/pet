import type { SupabaseClient } from '@supabase/supabase-js';
import { useState } from 'react';

const ACTIVATION_KEY = 'itabag-studio-activated-v2';
const DEV_ACTIVATION_KEY = 'itabag-studio-activated-dev';
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
let client: SupabaseClient | undefined;

export type ActivationResult = 'success' | 'invalid' | 'unavailable' | 'not-configured';

async function verifyAndUse(code: string): Promise<ActivationResult> {
  if (!supabaseUrl || !supabaseAnonKey) return 'not-configured';
  try {
    if (!client) {
      const { createClient } = await import('@supabase/supabase-js');
      client = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
    }
  } catch {
    return 'not-configured';
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await client.rpc('verify_and_use_code', { p_code: code }).abortSignal(controller.signal);
    if (error) return 'unavailable';
    return data === true ? 'success' : 'invalid';
  } catch {
    return 'unavailable';
  } finally {
    window.clearTimeout(timeout);
  }
}

export function useActivation() {
  const [isActivated, setActivated] = useState(() => {
    try {
      return localStorage.getItem(ACTIVATION_KEY) === 'true'
        || (import.meta.env.DEV && localStorage.getItem(DEV_ACTIVATION_KEY) === 'true');
    } catch {
      return false;
    }
  });

  async function activate(rawCode: string): Promise<ActivationResult> {
    const code = rawCode.trim().toUpperCase();
    if (!code) return 'invalid';
    const isDevCode = import.meta.env.DEV && code === 'ITABAG2026';
    const result = isDevCode ? 'success' : await verifyAndUse(code);
    if (result === 'success') {
      setActivated(true);
      try {
        localStorage.setItem(isDevCode ? DEV_ACTIVATION_KEY : ACTIVATION_KEY, 'true');
      } catch {
        // Activation remains available for this session if storage is blocked.
      }
    }
    return result;
  }

  return { isActivated, activate };
}
