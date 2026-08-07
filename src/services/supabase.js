// src/services/supabase.js
import { createClient } from '@supabase/supabase-js';


const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
    console.error("Supabase URL ya Anon Key missing hai! Kripya .env file check karein.");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);