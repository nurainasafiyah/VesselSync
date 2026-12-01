const SUPABASE_URL = "https://hjdcaszrklttanplobrk.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_29gZsZOawCBoaIWbKTSyRw_b6Y9O2p1";
const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
);

window.VesselSyncData = {
  parseJsonArray(value) {
    if (Array.isArray(value)) return value;
    if (typeof value !== "string" || value.trim() === "") return [];

    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn("Unable to parse optional VesselSync list data.", error);
      return [];
    }
  },
};
