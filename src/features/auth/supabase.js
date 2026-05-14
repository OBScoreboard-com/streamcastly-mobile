import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

// Supabase project credentials — Project Settings → API in the Supabase dashboard.
export const SUPABASE_URL = 'https://ewwbbayyuqdidhkqdgnd.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV3d2JiYXl5dXFkaWRoa3FkZ25kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1NTcwMTQsImV4cCI6MjA5NDEzMzAxNH0.ORO-nHbaHkTYOPq4zzXrbAbEiLnhHZoRY__7c1x19Q0';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Native Google Sign-In client IDs. The iOS client ID matches the
// REVERSED_CLIENT_ID URL scheme already in Info.plist. The web client ID
// is what Supabase verifies the returned ID token against.
const GOOGLE_IOS_CLIENT_ID =
  '1026588312885-mpgsu6a2eaap4oe4dld3b2ah2vapafg5.apps.googleusercontent.com';
const GOOGLE_WEB_CLIENT_ID =
  '1026588312885-3sa523oqtbsgot306v62kekcesqoa8nv.apps.googleusercontent.com';

let configured = false;
export function configureGoogleSignIn() {
  if (configured) return;
  GoogleSignin.configure({
    iosClientId: GOOGLE_IOS_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
    offlineAccess: false,
  });
  configured = true;
}
