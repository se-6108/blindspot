import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { jsonResponse } from './cors.ts';

export interface AdminAuthResult {
  ok: boolean;
  userId?: string;
  email?: string;
  errorResponse?: Response;
}

/**
 * Verifies that the caller presents a valid Supabase Auth user JWT
 * AND exists in the public.admins table with role = 'admin'.
 */
export async function requireAdmin(
  req: Request,
  corsHeaders: Record<string, string>
): Promise<AdminAuthResult> {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      errorResponse: jsonResponse(
        {
          success: false,
          error: 'Akses ditolak. Login sebagai Admin terlebih dahulu.',
        },
        401,
        corsHeaders
      ),
    };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      errorResponse: jsonResponse(
        {
          success: false,
          error: 'Konfigurasi Supabase Edge Function belum lengkap.',
        },
        500,
        corsHeaders
      ),
    };
  }

  // Create a user-scoped client using the caller's JWT
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData?.user) {
    return {
      ok: false,
      errorResponse: jsonResponse(
        {
          success: false,
          error: 'Sesi login Admin tidak valid atau sudah kedaluwarsa. Silakan login ulang.',
        },
        401,
        corsHeaders
      ),
    };
  }

  const user = userData.user;
  const { data: adminRow, error: adminError } = await supabase
    .from('admins')
    .select('user_id, role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (adminError || !adminRow || adminRow.role !== 'admin') {
    return {
      ok: false,
      errorResponse: jsonResponse(
        {
          success: false,
          error: 'Akses ditolak. Akun Anda tidak terdaftar pada tabel Admin.',
        },
        403,
        corsHeaders
      ),
    };
  }

  return {
    ok: true,
    userId: user.id,
    email: user.email || '',
  };
}
