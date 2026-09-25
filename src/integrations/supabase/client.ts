import { createClient } from "@supabase/supabase-js";

// Credenciais exatas extraídas do seu arquivo de configuração
const FINAL_URL = "https://nededztdiesuodgpoegr.supabase.co";
const FINAL_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5lZGVkenRkaWVzdW9kZ3BvZWdyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAxNjQ2NTksImV4cCI6MjEwNTc0MDY1OX0.5SzDjHOSUzKqLVDO4FiakDLkgOSVPAR1aKpKnaGQYBk";

export const supabase = createClient(FINAL_URL, FINAL_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  global: {
    headers: {
      "apikey": FINAL_KEY,
    },
  },
});
