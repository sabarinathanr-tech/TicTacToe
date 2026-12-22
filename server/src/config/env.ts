import dotenv from 'dotenv';

dotenv.config();

const rawOrigins = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

export const env = {
  port: Number(process.env.PORT || 4000),
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  clientOrigins: rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};

export function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  if (env.clientOrigins.includes('*')) return true;
  if (env.clientOrigins.includes(origin)) return true;
  // Allow Capacitor native Android / iOS origins
  if (origin === 'http://localhost' || origin === 'https://localhost' || origin === 'capacitor://localhost') {
    return true;
  }
  return false;
}
