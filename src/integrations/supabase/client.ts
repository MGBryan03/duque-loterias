import { createClient } from '@supabase/supabase-js';

// DEFINIÇÃO ESTÁTICA BLINDADA DAS VARIÁVEIS
// Substitui a leitura dinâmica do .env para impedir falhas de renderização no TanStack Start
const supabaseUrl = "https://nededztdiesuodgpoegr.supabase.co/rest/v1/";
const supabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5lZGVkenRkaWVzdW9kZ3BvZWdyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAxNjQ2NTksImV4cCI6MjEwNTc0MDY1OX0.5SzDjHOSUzKqLVDO4FiakDLkgOSVPAR1aKpKnaGQYBk";

if (!supabaseUrl || !supabaseAnonKey || supabaseAnonKey.includes("COLE_AQUI")) {
  console.warn("Aviso: Chaves do Supabase não configuradas no client.ts.");
}

// Inicializa o cliente do Supabase exportando para todo o ecossistema do Lovable
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
