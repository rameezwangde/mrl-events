import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Trash2, Plus, Upload, LogOut, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';

const emptyTier = () => ({
  id: `tier-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
  name: '',
  price: '',
  benefits: 'General Admission'
});

export default function AdminPage() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(true);

  const [events, setEvents] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // New Event Form State
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [venue, setVenue] = useState('');
  const [image, setImage] = useState('/assets/live-performance.png');
  const [sellingFast, setSellingFast] = useState(false);
  const [description, setDescription] = useState('');
  const [about, setAbout] = useState('');
  const [infoText, setInfoText] = useState('Gates open 1 hour before showtime, All ages welcome');
  const [tiers, setTiers] = useState([
    { id: 'early-bird', name: 'EARLY BIRD', price: '499', benefits: 'General Admission, Early Entry' },
    { id: 'golden', name: 'GOLDEN TICKET', price: '1499', benefits: 'Priority Entry, Premium Viewing Area' }
  ]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setLoading(false);
      if (s) loadEvents();
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (s) loadEvents();
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadEvents = async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('events')
      .select('*, ticket_tiers(*)')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setEvents(data);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (!supabase) {
      setAuthError('Supabase is not configured in environment variables.');
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(error.message);
    }
  };

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut();
    setSession(null);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !supabase) return;

    setUploadingImage(true);
    setErrorMsg('');
    const ext = file.name.split('.').pop();
    const fileName = `poster-${Date.now()}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from('event-posters')
      .upload(fileName, file, { upsert: true });

    if (uploadErr) {
      setErrorMsg(`Image upload failed: ${uploadErr.message}`);
      setUploadingImage(false);
      return;
    }

    const { data: publicData } = supabase.storage
      .from('event-posters')
      .getPublicUrl(fileName);

    if (publicData?.publicUrl) {
      setImage(publicData.publicUrl);
      setStatusMsg('Poster uploaded successfully!');
    }
    setUploadingImage(false);
  };

  const handleAddTier = () => {
    setTiers([...tiers, emptyTier()]);
  };

  const handleRemoveTier = (idx) => {
    if (tiers.length <= 1) return;
    setTiers(tiers.filter((_, i) => i !== idx));
  };

  const handleTierChange = (idx, field, value) => {
    const updated = [...tiers];
    updated[idx][field] = value;
    setTiers(updated);
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    if (!supabase) return;

    setSubmitting(true);
    setErrorMsg('');
    setStatusMsg('');

    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'event';
    const eventId = `${slug}-${Date.now().toString().slice(-4)}`;

    const validTiers = tiers
      .filter((t) => t.name.trim() && Number(t.price) >= 1)
      .map((t, idx) => ({
        id: t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `tier-${idx}`,
        event_id: eventId,
        name: t.name.trim().toUpperCase(),
        price: Math.round(Number(t.price)),
        benefits: t.benefits.split(',').map((b) => b.trim()).filter(Boolean),
        available: true,
        sort_order: idx
      }));

    if (validTiers.length === 0) {
      setErrorMsg('Please add at least one valid ticket tier with a name and price (minimum ₹1).');
      setSubmitting(false);
      return;
    }

    const { error: evErr } = await supabase.from('events').insert({
      id: eventId,
      title: title.trim().toUpperCase(),
      date: date.trim(),
      time: time.trim(),
      venue: venue.trim(),
      image: image.trim() || '/assets/live-performance.png',
      selling_fast: sellingFast,
      description: description.trim(),
      about: about.trim() || description.trim(),
      information: infoText.split(',').map((i) => i.trim()).filter(Boolean),
      is_active: true
    });

    if (evErr) {
      setErrorMsg(`Failed to create event: ${evErr.message}`);
      setSubmitting(false);
      return;
    }

    const { error: tierErr } = await supabase.from('ticket_tiers').insert(validTiers);
    if (tierErr) {
      setErrorMsg(`Event created, but ticket tiers failed: ${tierErr.message}`);
      setSubmitting(false);
      return;
    }

    setStatusMsg(`Event "${title.toUpperCase()}" published live!`);
    setTitle('');
    setDate('');
    setTime('');
    setVenue('');
    setDescription('');
    setAbout('');
    setSellingFast(false);
    setTiers([emptyTier()]);
    await loadEvents();
    setSubmitting(false);
  };

  const handleToggleActive = async (ev) => {
    if (!supabase) return;
    await supabase.from('events').update({ is_active: !ev.is_active }).eq('id', ev.id);
    loadEvents();
  };

  const handleDeleteEvent = async (ev) => {
    if (!supabase) return;
    if (!window.confirm(`Delete "${ev.title}" permanently?`)) return;
    await supabase.from('events').delete().eq('id', ev.id);
    loadEvents();
  };

  const inputStyle = {
    width: '100%',
    background: 'var(--beige)',
    border: '1.5px solid var(--border-light)',
    borderRadius: '10px',
    padding: '12px 16px',
    fontSize: '14px',
    color: 'var(--charcoal)',
    outline: 'none',
    fontFamily: 'var(--body)'
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--beige)', paddingTop: '160px', textAlign: 'center' }}>
        <p>Loading Admin Portal...</p>
      </div>
    );
  }

  if (!supabase) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--beige)', padding: '160px 20px', textAlign: 'center' }}>
        <div style={{ maxWidth: '500px', margin: '0 auto', background: 'var(--off-white)', padding: '40px', borderRadius: '16px', border: '1px solid var(--border-light)' }}>
          <AlertCircle size={40} color="var(--red)" style={{ marginBottom: '16px' }} />
          <h2 style={{ fontFamily: 'var(--display)', marginBottom: '12px' }}>Supabase Not Configured</h2>
          <p style={{ fontSize: '14px', color: 'var(--charcoal-muted)' }}>
            Please add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to your environment variables and redeploy.
          </p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--beige)', padding: '160px 20px 80px', display: 'flex', justifyContent: 'center' }}>
        <form onSubmit={handleLogin} style={{ width: '100%', maxWidth: '420px', background: 'var(--off-white)', padding: '40px', borderRadius: '18px', border: '1px solid var(--border-light)', height: 'fit-content' }}>
          <div className="eyebrow" style={{ marginBottom: '12px' }}><span></span>MRL Events</div>
          <h1 style={{ fontFamily: 'var(--display)', fontSize: '32px', fontWeight: '900', marginBottom: '24px', color: 'var(--charcoal)' }}>ADMIN LOGIN</h1>

          {authError && (
            <div style={{ background: '#fef2f2', border: '1px solid #f87171', color: '#991b1b', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', marginBottom: '16px' }}>
              {authError}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'block', marginBottom: '6px' }}>Admin Email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} placeholder="admin@mrlevents.com" />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'block', marginBottom: '6px' }}>Password</label>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} placeholder="••••••••" />
            </div>
          </div>

          <button type="submit" className="button primary" style={{ width: '100%', padding: '14px', borderRadius: '10px' }}>
            SIGN IN TO DASHBOARD
          </button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--beige)', paddingTop: '120px', paddingBottom: '100px' }}>
      <div className="container" style={{ maxWidth: '1100px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '40px' }}>
          <div>
            <div className="eyebrow" style={{ marginBottom: '8px' }}><span></span>Event Management</div>
            <h1 style={{ fontFamily: 'var(--display)', fontSize: 'clamp(28px, 4vw, 44px)', fontWeight: '900', margin: 0, color: 'var(--charcoal)' }}>
              MRL ADMIN <span style={{ color: 'var(--red)' }}>DASHBOARD</span>
            </h1>
          </div>
          <button onClick={handleLogout} className="button secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px', borderRadius: '8px' }}>
            <LogOut size={16} /> Sign Out
          </button>
        </div>

        {statusMsg && (
          <div style={{ background: '#f0fdf4', border: '1px solid #86efac', color: '#166534', padding: '14px 18px', borderRadius: '10px', marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px' }}>
            <CheckCircle2 size={18} /> {statusMsg}
          </div>
        )}

        {errorMsg && (
          <div style={{ background: '#fef2f2', border: '1px solid #f87171', color: '#991b1b', padding: '14px 18px', borderRadius: '10px', marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px' }}>
            <AlertCircle size={18} /> {errorMsg}
          </div>
        )}

        {/* CREATE NEW EVENT FORM */}
        <form onSubmit={handleCreateEvent} style={{ background: 'var(--off-white)', border: '1px solid var(--border-light)', borderRadius: '18px', padding: '32px', marginBottom: '48px' }}>
          <h2 style={{ fontFamily: 'var(--display)', fontSize: '22px', fontWeight: '800', marginBottom: '24px', color: 'var(--charcoal)' }}>
            + ADD NEW EVENT
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginBottom: '20px' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>Event Title *</label>
              <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} style={inputStyle} placeholder="e.g. SHIVKRISHNA MAHOTSAV" />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>Date *</label>
              <input type="text" required value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} placeholder="e.g. 24 October 2026" />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>Time *</label>
              <input type="text" required value={time} onChange={(e) => setTime(e.target.value)} style={inputStyle} placeholder="e.g. 7:00 PM" />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>Venue *</label>
              <input type="text" required value={venue} onChange={(e) => setVenue(e.target.value)} style={inputStyle} placeholder="e.g. Grand Arena, Mumbai" />
            </div>
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>Cover Poster (Upload or Paste URL)</label>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input type="text" value={image} onChange={(e) => setImage(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: '220px' }} placeholder="https://..." />
              <label className="button secondary" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 18px', borderRadius: '10px', margin: 0 }}>
                <Upload size={16} /> {uploadingImage ? 'Uploading...' : 'Upload Poster'}
                <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
              </label>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '20px' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>Short Description *</label>
              <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} style={inputStyle} placeholder="Brief overview shown on event cards..." />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>Event Info (comma separated)</label>
              <textarea rows={3} value={infoText} onChange={(e) => setInfoText(e.target.value)} style={inputStyle} placeholder="Gates open at 5 PM, All ages welcome" />
            </div>
          </div>

          <div style={{ marginBottom: '28px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <input type="checkbox" id="sellingFast" checked={sellingFast} onChange={(e) => setSellingFast(e.target.checked)} />
            <label htmlFor="sellingFast" style={{ fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}>Show "SELLING FAST" badge</label>
          </div>

          {/* TICKET TIERS */}
          <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '24px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '14px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0 }}>
                Ticket Tiers & Pricing
              </h3>
              <button type="button" onClick={handleAddTier} className="button secondary" style={{ padding: '8px 14px', fontSize: '12px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Plus size={14} /> Add Tier
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {tiers.map((tier, idx) => (
                <div key={tier.id} style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr 1.8fr auto', gap: '12px', alignItems: 'center', background: 'var(--beige)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-light)' }}>
                  <input type="text" required placeholder="Tier Name (e.g. Early Bird)" value={tier.name} onChange={(e) => handleTierChange(idx, 'name', e.target.value)} style={{ ...inputStyle, background: '#fff' }} />
                  <input type="number" required min="1" placeholder="Price (₹)" value={tier.price} onChange={(e) => handleTierChange(idx, 'price', e.target.value)} style={{ ...inputStyle, background: '#fff' }} />
                  <input type="text" placeholder="Benefits (comma separated)" value={tier.benefits} onChange={(e) => handleTierChange(idx, 'benefits', e.target.value)} style={{ ...inputStyle, background: '#fff' }} />
                  <button type="button" onClick={() => handleRemoveTier(idx)} disabled={tiers.length <= 1} style={{ background: 'none', border: 'none', color: tiers.length <= 1 ? '#ccc' : 'var(--red)', cursor: tiers.length <= 1 ? 'not-allowed' : 'pointer', padding: '8px' }}>
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button type="submit" disabled={submitting} className="button primary" style={{ padding: '16px 32px', borderRadius: '10px', fontSize: '14px' }}>
            {submitting ? 'PUBLISHING...' : 'PUBLISH EVENT LIVE'}
          </button>
        </form>

        {/* EXISTING EVENTS LIST */}
        <h2 style={{ fontFamily: 'var(--display)', fontSize: '22px', fontWeight: '800', marginBottom: '20px', color: 'var(--charcoal)' }}>
          LIVE & ARCHIVED EVENTS ({events.length})
        </h2>

        {events.length === 0 ? (
          <div style={{ background: 'var(--off-white)', padding: '32px', borderRadius: '16px', textAlign: 'center', color: 'var(--charcoal-muted)' }}>
            No custom events in database yet. Add your first event above!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {events.map((ev) => (
              <div key={ev.id} style={{ background: 'var(--off-white)', border: '1px solid var(--border-light)', borderRadius: '14px', padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', opacity: ev.is_active ? 1 : 0.6 }}>
                <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                  <img src={ev.image} alt={ev.title} style={{ width: '72px', height: '72px', borderRadius: '10px', objectFit: 'cover' }} />
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: 'var(--charcoal)' }}>{ev.title}</h3>
                    <p style={{ margin: '4px 0', fontSize: '13px', color: 'var(--charcoal-muted)' }}>{ev.date} • {ev.time} • {ev.venue}</p>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                      {(ev.ticket_tiers || []).map((t) => (
                        <span key={t.id} style={{ fontSize: '11px', fontWeight: '700', background: 'var(--beige)', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--border-light)' }}>
                          {t.name}: ₹{t.price}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={() => handleToggleActive(ev)} className="button secondary" style={{ padding: '8px 14px', fontSize: '12px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {ev.is_active ? <><EyeOff size={14} /> Hide</> : <><Eye size={14} /> Show</>}
                  </button>
                  <button onClick={() => handleDeleteEvent(ev)} style={{ padding: '8px 14px', fontSize: '12px', borderRadius: '8px', background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700' }}>
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
