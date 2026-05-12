import {GoogleSignin} from '@react-native-google-signin/google-signin';

// Google's Web Client ID from Firebase Console → Authentication → Sign-in method → Google.
// This is the OAuth 2.0 client ID for the *web* (it's what Firebase uses to verify
// Google ID tokens), even though we never run on web. The same value is used on iOS
// and Android.
export const GOOGLE_WEB_CLIENT_ID =
  '1026588312885-3sa523oqtbsgot306v62kekcesqoa8nv.apps.googleusercontent.com';

let configured = false;
export function configureGoogleSignIn() {
  if (configured) return;
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    offlineAccess: false,
  });
  configured = true;
}
