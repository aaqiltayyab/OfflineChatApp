// src/services/supabase.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
    console.error("Supabase URL or Anon Key is missing! Please check your .env file.");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// 🌐 Whenever internet is available, update the current logged-in user's
// last_login_at in Supabase. If there's no internet, it silently skips —
// the rest of the app keeps working fully offline.
export const syncLastSeenIfOnline = async () => {
    try {
        const currentUser = await AsyncStorage.getItem("@Ora_current_user");
        if (!currentUser) return; // no one is logged in right now

        const netState = await NetInfo.fetch();
        if (!netState.isConnected || !netState.isInternetReachable) {
            return; // no internet, do nothing
        }

        const { error } = await supabase
            .from("users_safe_zone")
            .update({ last_login_at: new Date().toISOString() })
            .eq("user_id", currentUser);

        if (error) {
            console.log("last_login_at sync failed:", error.message);
        }
    } catch (error) {
        // Silent fail — internet dropped mid-request or some other issue,
        // this should never affect the offline flow of the app
        console.log("syncLastSeenIfOnline error:", error.message);
    }
};