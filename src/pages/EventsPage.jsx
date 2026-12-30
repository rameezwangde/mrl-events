import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, ArrowRight, Calendar, MapPin, Clock } from 'lucide-react';
import { fetchLiveEvents } from '../lib/supabase';

export const dummyEvents = [
  {
    id: 'retro-rewind-aditya-narayan-2026',
    title: 'RETRO REWIND - ADITYA NARAYAN LIVE',
    date: 'Saturday, 6 February 2027',
    time: '7:00 PM',
    venue: 'Mega Lawn, Rajpath Club, Ahmedabad',
    price: 999,
    image: '/assets/retro-rewind-cover.jpeg',
    sellingFast: true,
    description: 'Step into a night of timeless melodies and pure nostalgia at Retro Rewind ft. Aditya Narayan, a live tribute to the iconic Bollywood music of the \'60s, \'70s, \'80s and \'90s.',
    about: 'Aditya Narayan brings the golden era of Bollywood to the stage with evergreen classics that have defined generations. From soulful melodies and romantic favourites to disco anthems and high-energy retro hits, the concert brings together the songs you grew up humming and the tracks that still get you dancing. Join hundreds of music lovers for an evening of singing along, dancing and reliving the memories behind your favourite songs.',
    information: [
      'Gates open at 6:00 PM | Duration: 2:30 Hours',
      'Age limit: Above 5 years | Language: Hindi',
      'Seating: First Come First Serve Basis',
      'Parking available at venue (Chargeable)',
      'Re-entry & late entry allowed'
    ],
    tickets: [
      { id: 'eb-silver-chair', name: 'EB SILVER CHAIR', price: 999, benefits: ['Grant Entry for 1', 'Chair', 'General Area', 'Inclusive of GST'], available: true },
      { id: 'eb-gold-chair', name: 'EB GOLD CHAIR', price: 1499, benefits: ['Grant Entry for 1', 'Chair', 'Middle Area', 'Inclusive of GST'], available: true },
      { id: 'eb-platinum-chair', name: 'EB PLATINUM CHAIR', price: 1999, benefits: ['Grant Entry for 1', 'Chair', 'Platinum Area for Seating', 'Inclusive of GST'], available: true },
      { id: 'eb-diamond-sofa', name: 'EB DIAMOND SOFA', price: 8999, benefits: ['Grant Entry for 3', 'Sofa For 3 Person', 'VIP Area for Seating', 'Inclusive of GST'], available: true }
    ]
  }
];

export default function EventsPage() {
  const navigate = useNavigate();
  const [events, setEvents] = useState(dummyEvents);

  useEffect(() => {
    let mounted = true;
    fetchLiveEvents().then((live) => {
      if (mounted && live && live.length > 0) {
        setEvents(live);
      }
    });
    return () => { mounted = false; };
  }, []);

  const featured = events[0];
  const others = events.slice(1);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--beige)' }}>
      
      {/* HERO SECTION */}
      <div style={{ position: 'relative', paddingTop: '180px', paddingBottom: '100px', background: 'var(--charcoal)', color: '#fff', overflow: 'hidden', marginBottom: '60px' }}>
        <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
          <img 
            src="/assets/events_hero.jpg" 
            alt="Events Background" 
            style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.35, mixBlendMode: 'luminosity' }}
          />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, var(--charcoal) 0%, transparent 40%, rgba(29,29,29,0.6) 100%)' }}></div>
        </div>

        <div className="container" style={{ position: 'relative', zIndex: 10 }}>
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="eyebrow eyebrow-light" style={{ marginBottom: '20px' }}><span></span>Upcoming Events</div>
            <h1 style={{ fontFamily: 'var(--display)', fontSize: 'clamp(48px, 7vw, 100px)', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '-0.02em', lineHeight: '0.9', margin: 0, marginBottom: '20px' }}>
              Experience <span style={{ color: 'var(--red)' }}>The Magic</span>
            </h1>
            <p style={{ opacity: 0.9, maxWidth: '500px', fontSize: 'clamp(18px, 2vw, 22px)', lineHeight: '1.5', margin: 0 }}>
              Discover our upcoming premium events and book your tickets now.
            </p>
          </motion.div>
        </div>
      </div>

      <div className="container">
        {/* Featured Event — Large Card */}
        <motion.div
          className="featured-event-card"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          onClick={() => navigate(`/events/${featured.id}`)}
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(280px, 400px) 1fr',
            alignItems: 'stretch',
            background: 'var(--off-white)',
            borderRadius: '16px',
            overflow: 'hidden',
            border: '1px solid var(--border-light)',
            cursor: 'pointer',
            marginBottom: '40px',
            transition: 'box-shadow 0.4s ease, transform 0.4s ease',
          }}
          whileHover={{ y: -4, boxShadow: '0 20px 50px rgba(183, 25, 46, 0.08)' }}
        >
          <div style={{ position: 'relative', width: '100%', overflow: 'hidden', background: '#0a0a0a' }}>
            <motion.img 
              src={featured.image} alt={featured.title}
              style={{ width: '100%', height: 'auto', objectFit: 'contain', display: 'block' }}
              whileHover={{ scale: 1.03 }}
              transition={{ duration: 0.7 }}
            />
            {featured.sellingFast && (
              <div style={{ position: 'absolute', top: '20px', left: '20px', background: 'var(--red)', color: '#fff', fontSize: '10px', fontWeight: '800', padding: '6px 14px', borderRadius: '4px', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                Selling Fast
              </div>
            )}
          </div>
          <div style={{ padding: '44px 40px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '10px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.15em', color: 'var(--red)', background: 'rgba(183,25,46,0.08)', padding: '6px 12px', borderRadius: '999px', marginBottom: '18px' }}>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--red)' }}></span>
                Featured Live Concert
              </div>
              <h2 style={{ fontFamily: 'var(--display)', fontSize: 'clamp(30px, 3vw, 44px)', fontWeight: '900', textTransform: 'uppercase', lineHeight: '0.96', color: 'var(--charcoal)', margin: '0 0 16px', letterSpacing: '-0.01em' }}>
                {featured.title}
              </h2>
              {featured.description && (
                <p style={{ fontSize: '14px', lineHeight: '1.6', color: 'var(--charcoal-muted)', margin: '0 0 24px', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {featured.description}
                </p>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '28px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--charcoal-muted)', fontSize: '14px' }}>
                <Calendar size={16} style={{ color: 'var(--red)' }} />
                <span>{featured.date}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--charcoal-muted)', fontSize: '14px' }}>
                <Clock size={16} style={{ color: 'var(--red)', opacity: 0.7 }} />
                <span>{featured.time}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--charcoal-muted)', fontSize: '14px' }}>
                <MapPin size={16} style={{ color: 'var(--red)', opacity: 0.5 }} />
                <span>{featured.venue}</span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-light)', paddingTop: '24px' }}>
              <div>
                <span style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--charcoal-muted)', display: 'block', marginBottom: '4px' }}>Tickets From</span>
                <span style={{ fontSize: '28px', fontFamily: 'var(--display)', fontWeight: '800', color: 'var(--charcoal)' }}>₹{featured.price}</span>
              </div>
                <button 
                  className="button primary"
                  onClick={(e) => { e.stopPropagation(); navigate(`/events/${featured.id}`); }}
                >
                  Book Tickets <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Other Events — Smaller Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))', gap: '28px' }}>
          {others.map((event, i) => (
            <motion.div 
              key={event.id}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + i * 0.1 }}
              onClick={() => navigate(`/events/${event.id}`)}
              style={{
                background: 'var(--off-white)',
                borderRadius: '14px',
                overflow: 'hidden',
                border: '1px solid var(--border-light)',
                cursor: 'pointer',
                transition: 'box-shadow 0.4s ease, transform 0.4s ease',
              }}
              whileHover={{ y: -4, boxShadow: '0 16px 40px rgba(183, 25, 46, 0.06)' }}
            >
              <div style={{ position: 'relative', height: '220px', overflow: 'hidden' }}>
                <motion.img 
                  src={event.image} alt={event.title}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  whileHover={{ scale: 1.04 }}
                  transition={{ duration: 0.7 }}
                />
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, rgba(29,29,29,0.3) 0%, transparent 50%)' }}></div>
                {event.sellingFast && (
                  <div style={{ position: 'absolute', top: '16px', right: '16px', background: 'var(--red)', color: '#fff', fontSize: '9px', fontWeight: '800', padding: '5px 12px', borderRadius: '4px', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                    Selling Fast
                  </div>
                )}
              </div>
              
              <div style={{ padding: '28px' }}>
                <h3 style={{ fontFamily: 'var(--display)', fontSize: '26px', fontWeight: '800', textTransform: 'uppercase', marginBottom: '16px', color: 'var(--charcoal)', lineHeight: '1', letterSpacing: '-0.01em' }}>
                  {event.title}
                </h3>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--charcoal-muted)', fontSize: '13px' }}>
                    <Calendar size={14} style={{ color: 'var(--red)' }} />
                    <span>{event.date}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--charcoal-muted)', fontSize: '13px' }}>
                    <Clock size={14} style={{ color: 'var(--red)', opacity: 0.7 }} />
                    <span>{event.time}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--charcoal-muted)', fontSize: '13px' }}>
                    <MapPin size={14} style={{ color: 'var(--red)', opacity: 0.5 }} />
                    <span>{event.venue}</span>
                  </div>
                </div>
                
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-light)', paddingTop: '20px' }}>
                  <div>
                    <span style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--charcoal-muted)', display: 'block', marginBottom: '3px' }}>Tickets From</span>
                    <span style={{ fontSize: '22px', fontFamily: 'var(--display)', fontWeight: '800', color: 'var(--charcoal)' }}>₹{event.price}</span>
                  </div>
                  <button 
                    onClick={(e) => { e.stopPropagation(); navigate(`/events/${event.id}`); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      background: 'transparent', border: '1.5px solid var(--border-medium)',
                      padding: '10px 20px', fontSize: '11px', fontWeight: '700',
                      letterSpacing: '0.06em', textTransform: 'uppercase',
                      borderRadius: '6px', color: 'var(--charcoal)',
                      cursor: 'pointer', transition: 'all 0.3s ease',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--red)'; e.currentTarget.style.borderColor = 'var(--red)'; e.currentTarget.style.color = '#fff'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = 'var(--border-medium)'; e.currentTarget.style.color = 'var(--charcoal)'; }}
                  >
                    View Event <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
      <style>{`
        @media (max-width: 768px) {
          .featured-event-card {
            grid-template-columns: 1fr !important;
          }
          .featured-event-card > div:last-child {
            padding: 28px 20px !important;
          }
        }
      `}</style>
    </div>
  );
}
