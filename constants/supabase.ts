// Create a free project at supabase.com then paste credentials here.
// Project Settings → API → Project URL + anon/public key
export const SUPABASE_URL      = 'https://utshlbvqwlojovnlnhxd.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV0c2hsYnZxd2xvam92bmxuaHhkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIzNTc5OTUsImV4cCI6MjA5NzkzMzk5NX0.ONnNsAMfyVsImezJ1IhVzw9vEgo8N1LUw9AnMPsjJtE';

// This is now a private, on-device life tracker: no accounts, no cloud sync,
// no analytics. With this off, the Supabase client is never created, so the
// app makes no network calls of its own. (Flip to true to bring the old Thai
// account/sync back.)
export const CLOUD_ENABLED = false;

export const SUPABASE_CONFIGURED =
  CLOUD_ENABLED &&
  !SUPABASE_URL.includes('YOUR_PROJECT') &&
  !SUPABASE_ANON_KEY.includes('YOUR_ANON_KEY');
