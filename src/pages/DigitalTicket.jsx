import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useBooking } from '../context/BookingContext';
import { dummyEvents } from './EventsPage';
import { fetchLiveEventById } from '../lib/supabase';
import { ArrowLeft, ArrowRight, Download, ShieldAlert } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toPng } from 'html-to-image';

export default function DigitalTicket() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryId = searchParams.get('id');
  const { selectedEvent, setSelectedEvent, selectedTickets, setSelectedTickets, customerDetails, setCustomerDetails, bookingId, setBookingId } = useBooking();
  
  const [currentTicketIndex, setCurrentTicketIndex] = useState(0);
  const [showToast, setShowToast] = useState(false);
  const [ticketStatus, setTicketStatus] = useState('verifying'); // 'verifying', 'valid', 'invalid'
  const ticketRef = useRef(null);

  const activeBookingId = queryId || bookingId;

  // Flatten tickets into individual items
  const allTickets = selectedTickets.flatMap(ticket => 
    Array(ticket.quantity).fill({ ...ticket, quantity: 1 })
  );

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!activeBookingId) {
      navigate('/events');
      return;
    }

    if (queryId && queryId !== bookingId) {
      setBookingId(queryId);
    }

    // Verify order is legitimately PAID on the server before granting ticket
    let isMounted = true;
    fetch(`/api/phonepe-verify?id=${encodeURIComponent(activeBookingId)}`)
      .then(res => res.json())
      .then(async (data) => {
        if (!isMounted) return;
        if (data.verified && data.state === 'PAID') {
          // Hydrate event & ticket if opened via QR scan on another device
          if (!selectedEvent) {
            const targetId = data.eventId || dummyEvents[0].id;
            const localEvt = dummyEvents.find(e => e.id === targetId) || await fetchLiveEventById(targetId) || dummyEvents[0];
            if (localEvt && isMounted) {
              setSelectedEvent(localEvt);
              if (selectedTickets.length === 0) {
                const matchedTier = localEvt.tickets.find(t => t.price === data.amount) || localEvt.tickets[0];
                if (matchedTier) {
                  setSelectedTickets([{ ...matchedTier, quantity: 1 }]);
                }
              }
            }
          }
          if (data.customerName && !customerDetails.fullName) {
            setCustomerDetails(prev => ({ ...prev, fullName: data.customerName }));
          }
          setTicketStatus('valid');
        } else {
          setTicketStatus('invalid');
        }
      })
      .catch(() => {
        if (isMounted) setTicketStatus('invalid');
      });

    return () => { isMounted = false; };
  }, [activeBookingId, queryId, bookingId, selectedEvent, selectedTickets.length, customerDetails.fullName, navigate, setBookingId, setSelectedEvent, setSelectedTickets, setCustomerDetails]);

  if (ticketStatus === 'verifying' || !selectedEvent || allTickets.length === 0) {
    if (ticketStatus === 'invalid') {
      return (
        <div style={{ minHeight: '100vh', background: 'var(--beige)', padding: '120px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ background: '#fff', padding: '40px', borderRadius: '16px', maxWidth: '440px', border: '1px solid var(--border-light)', boxShadow: '0 10px 30px rgba(0,0,0,0.05)' }}>
            <ShieldAlert size={48} color="var(--red)" style={{ marginBottom: '16px' }} />
            <h2 style={{ fontSize: '20px', fontWeight: '800', marginBottom: '12px', color: 'var(--charcoal)' }}>Ticket Access Restricted</h2>
            <p style={{ fontSize: '14px', color: 'var(--charcoal-muted)', marginBottom: '24px', lineHeight: '1.5' }}>
              Payment could not be verified by PhonePe for this booking identifier. Tickets are issued strictly after payment confirmation.
            </p>
            <button onClick={() => navigate('/events')} className="button primary" style={{ width: '100%', padding: '14px', borderRadius: '8px' }}>
              Back to Events
            </button>
          </div>
        </div>
      );
    }
    return (
      <div style={{ minHeight: '100vh', background: 'var(--beige)', paddingTop: '160px', textAlign: 'center' }}>
        <p style={{ color: 'var(--charcoal-muted)' }}>Verifying your digital pass...</p>
      </div>
    );
  }

  if (ticketStatus === 'invalid') {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--beige)', padding: '120px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={{ background: '#fff', padding: '40px', borderRadius: '16px', maxWidth: '440px', border: '1px solid var(--border-light)', boxShadow: '0 10px 30px rgba(0,0,0,0.05)' }}>
          <ShieldAlert size={48} color="var(--red)" style={{ marginBottom: '16px' }} />
          <h2 style={{ fontSize: '20px', fontWeight: '800', marginBottom: '12px', color: 'var(--charcoal)' }}>Ticket Access Restricted</h2>
          <p style={{ fontSize: '14px', color: 'var(--charcoal-muted)', marginBottom: '24px', lineHeight: '1.5' }}>
            Payment could not be verified by PhonePe for this booking identifier. Tickets are issued strictly after payment confirmation.
          </p>
          <button onClick={() => navigate('/events')} className="button primary" style={{ width: '100%', padding: '14px', borderRadius: '8px' }}>
            Back to Events
          </button>
        </div>
      </div>
    );
  }

  const handleDownload = async () => {
    if (!ticketRef.current) return;
    try {
      const dataUrl = await toPng(ticketRef.current, { pixelRatio: 2, cacheBust: true });
      const link = document.createElement('a');
      link.download = `MRL-Ticket-${activeBookingId || 'Pass'}.png`;
      link.href = dataUrl;
      link.click();
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
    } catch {
      window.print();
    }
  };

  const currentTicket = allTickets[currentTicketIndex];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--beige)', padding: '100px 20px 80px', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      
      {/* Background glow */}
      <div style={{ position: 'absolute', top: '20%', left: '50%', transform: 'translateX(-50%)', width: '600px', height: '400px', background: 'rgba(183,25,46,0.03)', borderRadius: '50%', filter: 'blur(100px)', pointerEvents: 'none' }}></div>

      <div style={{ width: '100%', maxWidth: '420px', position: 'relative', zIndex: 10 }}>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
          <button 
            onClick={() => navigate('/booking-success')}
            style={{ color: 'var(--charcoal-muted)', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', cursor: 'pointer' }}
          >
            <ArrowLeft size={14} /> Back
          </button>
          
          <button 
            onClick={handleDownload}
            style={{
              color: 'var(--red)', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em',
              display: 'flex', alignItems: 'center', gap: '8px',
              background: 'rgba(183,25,46,0.06)', border: '1px solid rgba(183,25,46,0.15)',
              padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', transition: 'all 0.25s ease',
            }}
          >
            <Download size={14} /> Download
          </button>
        </div>

        {/* Ticket Container */}
        <div ref={ticketRef} style={{ position: 'relative' }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={currentTicketIndex}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.4 }}
              style={{ width: '100%', boxShadow: '0 20px 60px rgba(29,29,29,0.12)' }}
            >
              
              {/* Top Half: Event Details */}
              <div style={{ background: 'var(--off-white)', borderRadius: '18px 18px 0 0', border: '1px solid var(--border-light)', borderBottom: 'none', overflow: 'hidden', position: 'relative' }}>
                
                {/* Brand Header */}
                <div style={{ background: 'var(--red)', padding: '14px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', background: '#fff', padding: '4px 8px', borderRadius: '6px' }}>
                    <img src="/assets/mrl-logo.png" alt="MRL Events" style={{ height: '26px', width: 'auto', display: 'block' }} />
                  </div>
                  <div style={{ fontSize: '9px', fontWeight: '800', letterSpacing: '0.15em', color: 'rgba(255,255,255,0.85)', textTransform: 'uppercase' }}>DIGITAL PASS</div>
                </div>

                {/* Event Image */}
                <div style={{ position: 'relative', background: '#0a0a0a' }}>
                  <img src={selectedEvent.image} alt={selectedEvent.title} style={{ width: '100%', height: 'auto', maxHeight: '320px', objectFit: 'contain', display: 'block' }} />
                  <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, rgba(0,0,0,0.5) 0%, transparent 40%)', pointerEvents: 'none' }}></div>
                  
                  {/* Category Badge */}
                  <div style={{ position: 'absolute', bottom: '14px', right: '14px', background: 'var(--charcoal)', color: 'var(--off-white)', fontFamily: 'var(--display)', fontWeight: '800', letterSpacing: '0.08em', padding: '6px 14px', fontSize: '16px', borderRadius: '6px' }}>
                    {currentTicket.name}
                  </div>
                </div>

                <div style={{ padding: '20px 28px 28px' }}>
                  <h2 style={{ fontFamily: 'var(--display)', fontSize: '28px', fontWeight: '900', textTransform: 'uppercase', lineHeight: '1', marginBottom: '20px', color: 'var(--charcoal)', letterSpacing: '-0.01em' }}>{selectedEvent.title}</h2>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px 16px' }}>
                    <div>
                      <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.15em', color: 'var(--charcoal-muted)', marginBottom: '3px' }}>Date</span>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--charcoal)', textTransform: 'uppercase' }}>{selectedEvent.date}</span>
                    </div>
                    <div>
                      <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.15em', color: 'var(--charcoal-muted)', marginBottom: '3px' }}>Time</span>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--charcoal)', textTransform: 'uppercase' }}>{selectedEvent.time}</span>
                    </div>
                    <div style={{ gridColumn: 'span 2' }}>
                      <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.15em', color: 'var(--charcoal-muted)', marginBottom: '3px' }}>Venue</span>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--charcoal)', textTransform: 'uppercase' }}>{selectedEvent.venue}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Perforation Line */}
              <div style={{ display: 'flex', background: 'var(--off-white)', alignItems: 'center', padding: '0 4px' }}>
                <div style={{ width: '16px', height: '32px', background: 'var(--beige)', borderRadius: '0 16px 16px 0', marginLeft: '-4px' }}></div>
                <div style={{ flex: 1, height: '2px', borderBottom: '2px dashed var(--border-medium)' }}></div>
                <div style={{ width: '16px', height: '32px', background: 'var(--beige)', borderRadius: '16px 0 0 16px', marginRight: '-4px' }}></div>
              </div>

              {/* Bottom Half: Attendee & QR */}
              <div style={{ background: 'var(--off-white)', borderRadius: '0 0 18px 18px', border: '1px solid var(--border-light)', borderTop: 'none', padding: '24px 28px 28px', position: 'relative', overflow: 'hidden' }}>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', flex: 1 }}>
                    <div>
                      <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.15em', color: 'var(--charcoal-muted)', marginBottom: '3px' }}>Attendee</span>
                      <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--charcoal)', textTransform: 'uppercase' }}>{customerDetails.fullName || 'Guest User'}</span>
                    </div>
                    <div>
                      <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.15em', color: 'var(--charcoal-muted)', marginBottom: '3px' }}>Booking ID</span>
                      <span style={{ fontSize: '12px', fontFamily: 'monospace', color: 'var(--charcoal-light)' }}>{activeBookingId}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '20px' }}>
                      <div>
                        <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.15em', color: 'var(--charcoal-muted)', marginBottom: '3px' }}>Ticket</span>
                        <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--charcoal)' }}>{currentTicketIndex + 1} OF {allTickets.length}</span>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.15em', color: 'var(--charcoal-muted)', marginBottom: '3px' }}>Price</span>
                        <span style={{ fontSize: '12px', fontWeight: '800', color: 'var(--red)' }}>₹{currentTicket.price}</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div style={{ background: '#fff', padding: '8px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--border-light)' }}>
                      <QRCodeSVG
                        value={`https://www.mrlevents.com/ticket?id=${encodeURIComponent(activeBookingId)}`}
                        size={92}
                        level="M"
                      />
                    </div>
                    <span style={{ fontSize: '7px', textTransform: 'uppercase', letterSpacing: '0.15em', color: 'var(--charcoal-muted)', marginTop: '8px', fontWeight: '700' }}>Scan at entry</span>
                  </div>
                </div>
              </div>

            </motion.div>
          </AnimatePresence>
        </div>

        <div style={{ marginTop: '20px' }}>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`🎟️ *MRL Events Digital Pass*\n\n*Event:* ${selectedEvent.title}\n*Date:* ${selectedEvent.date} (${selectedEvent.time})\n*Venue:* ${selectedEvent.venue}\n*Tier:* ${currentTicket.name}\n*Booking ID:* ${activeBookingId}\n\n*View / Download Ticket:*\nhttps://www.mrlevents.com/ticket?id=${encodeURIComponent(activeBookingId)}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="button secondary"
            style={{ width: '100%', padding: '14px', borderRadius: '10px', fontSize: '13px', textDecoration: 'none', justifyContent: 'center', background: '#25D366', color: '#fff', borderColor: '#25D366' }}
          >
            SAVE TICKET ON WHATSAPP
          </a>
        </div>

        {/* Navigation for multiple tickets */}
        {allTickets.length > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '28px' }}>
            <button 
              onClick={() => setCurrentTicketIndex(Math.max(0, currentTicketIndex - 1))}
              disabled={currentTicketIndex === 0}
              style={{ color: 'var(--charcoal-muted)', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', cursor: 'pointer', opacity: currentTicketIndex === 0 ? 0.3 : 1, transition: 'opacity 0.25s' }}
            >
              <ArrowLeft size={14} /> Previous
            </button>
            <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--charcoal)', letterSpacing: '0.1em' }}>
              TICKET {currentTicketIndex + 1} OF {allTickets.length}
            </span>
            <button 
              onClick={() => setCurrentTicketIndex(Math.min(allTickets.length - 1, currentTicketIndex + 1))}
              disabled={currentTicketIndex === allTickets.length - 1}
              style={{ color: 'var(--charcoal-muted)', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', cursor: 'pointer', opacity: currentTicketIndex === allTickets.length - 1 ? 0.3 : 1, transition: 'opacity 0.25s' }}
            >
              Next <ArrowRight size={14} />
            </button>
          </div>
        )}

      </div>

      {/* Toast Notification */}
      <AnimatePresence>
        {showToast && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            style={{
              position: 'fixed', bottom: '32px', left: '50%', transform: 'translateX(-50%)',
              background: 'var(--charcoal)', color: 'var(--off-white)',
              padding: '14px 24px', borderRadius: '10px', fontSize: '13px', fontWeight: '600',
              boxShadow: '0 10px 30px rgba(29,29,29,0.2)', zIndex: 50, whiteSpace: 'nowrap',
            }}
          >
            Ticket download will be enabled in the production version.
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
