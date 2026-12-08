import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_ANON;

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

/**
 * Fetches all active events and their ticket tiers from Supabase.
 * Returns null if Supabase is not configured or if an error occurs,
 * allowing callers to fall back gracefully to dummyEvents.
 */
export async function fetchLiveEvents() {
  if (!supabase) return null;

  try {
    const { data, error } = await supabase
      .from('events')
      .select('*, ticket_tiers(*)')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error || !data) return null;

    return data.map((ev) => {
      const sortedTiers = (ev.ticket_tiers || [])
        .filter((t) => t.available !== false)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((t) => ({
          id: t.id,
          name: t.name,
          price: Number(t.price),
          benefits: Array.isArray(t.benefits) ? t.benefits : [],
          available: t.available !== false
        }));

      const lowestPrice =
        sortedTiers.length > 0
          ? Math.min(...sortedTiers.map((t) => t.price))
          : 0;

      return {
        id: ev.id,
        title: ev.title,
        date: ev.date,
        time: ev.time,
        venue: ev.venue,
        price: lowestPrice,
        image: ev.image || '/assets/live-performance.png',
        sellingFast: Boolean(ev.selling_fast),
        description: ev.description || '',
        about: ev.about || '',
        information: Array.isArray(ev.information) ? ev.information : [],
        tickets: sortedTiers
      };
    });
  } catch {
    return null;
  }
}

export async function fetchLiveEventById(eventId) {
  if (!supabase || !eventId) return null;

  try {
    const { data, error } = await supabase
      .from('events')
      .select('*, ticket_tiers(*)')
      .eq('id', eventId)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !data) return null;

    const sortedTiers = (data.ticket_tiers || [])
      .filter((t) => t.available !== false)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((t) => ({
        id: t.id,
        name: t.name,
        price: Number(t.price),
        benefits: Array.isArray(t.benefits) ? t.benefits : [],
        available: t.available !== false
      }));

    const lowestPrice =
      sortedTiers.length > 0
        ? Math.min(...sortedTiers.map((t) => t.price))
        : 0;

    return {
      id: data.id,
      title: data.title,
      date: data.date,
      time: data.time,
      venue: data.venue,
      price: lowestPrice,
      image: data.image || '/assets/live-performance.png',
      sellingFast: Boolean(data.selling_fast),
      description: data.description || '',
      about: data.about || '',
      information: Array.isArray(data.information) ? data.information : [],
      tickets: sortedTiers
    };
  } catch {
    return null;
  }
}
