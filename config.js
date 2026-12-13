// Little Calendar - Supabase Configuration

const SUPABASE_URL = "https://kikqrztezqqsbbszpcqx.supabase.co";

const SUPABASE_KEY = "sb_publishable_zmOC1NYsEpJLJosMlhKt8A_doUzP5zK";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);
