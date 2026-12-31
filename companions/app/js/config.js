// Online accounts (Supabase). Leave both blank and the app keeps everything on this device only.
// Only the Project URL and the PUBLISHABLE (or "anon") key go here. Both are safe to be public:
// the database rules in supabase/schema.sql decide who can see what.
// NEVER put the secret / service_role key in this file.
export const SUPABASE_URL = 'https://rxwgubefmdlozhfravwi.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_ZMVIAaCieal05yZEIhecQA_9Ls38oSO';

// Where people write to about their account or their data. The same address is in privacy.html.
export const CONTACT_EMAIL = 'oberonandomega@gmail.com';
// Password reset by email. Turn this on only once Supabase has its own email sender set up and its
// "Reset password" email shows the code ({{ .Token }}). Until then people are told to write instead.
export const PASSWORD_RESET = false;
