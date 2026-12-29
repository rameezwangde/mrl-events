import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck, Download, Smartphone, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useBooking } from '../context/BookingContext';
import { dummyEvents } from './EventsPage';
import { fetchLiveEventById } from '../lib/supabase';

export default function BookingFlow() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const { 
    selectedEvent, setSelectedEvent, 
    selectedTickets, setSelectedTickets, 
    customerDetails, setCustomerDetails,
    totalAmount, setBookingId
  } = useBooking();
  
  const [step, setStep] = useState(1);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [qrData, setQrData] = useState(null); // { qrString, transactionId, amount }
  const [isLoadingQr, setIsLoadingQr] = useState(false);

  // Load event if missing or if URL eventId changed, and strip any stale tickets not in this event
  useEffect(() => {
    if (eventId && (!selectedEvent || selectedEvent.id !== eventId)) {
      setSelectedTickets([]);
      const event = dummyEvents.find(e => e.id === eventId);
      if (event) {
        setSelectedEvent(event);
      } else {
        fetchLiveEventById(eventId).then((live) => {
          if (live) {
            setSelectedEvent(live);
          } else {
            navigate('/events');
          }
        });
      }
    } else if (selectedEvent && selectedTickets.length > 0) {
      const validIds = new Set((selectedEvent.tickets || []).map(t => t.id));
      const filtered = selectedTickets.filter(t => validIds.has(t.id));
      if (filtered.length !== selectedTickets.length) {
        setSelectedTickets(filtered);
      }
    }
  }, [eventId, selectedEvent, selectedTickets, setSelectedEvent, setSelectedTickets, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  if (!selectedEvent) return null;

  const handleTicketQuantity = (ticket, change) => {
    const existing = selectedTickets.find(t => t.id === ticket.id);
    let newQuantity = existing ? existing.quantity + change : change;
    
    // Limits
    if (newQuantity < 0) newQuantity = 0;
    if (newQuantity > 6) newQuantity = 6;
    
    let updated;
    if (newQuantity === 0) {
      updated = selectedTickets.filter(t => t.id !== ticket.id);
    } else if (existing) {
      updated = selectedTickets.map(t => t.id === ticket.id ? { ...t, quantity: newQuantity } : t);
    } else {
      updated = [...selectedTickets, { ...ticket, quantity: newQuantity }];
    }
    
    setSelectedTickets(updated);
  };

  const getQuantity = (ticketId) => {
    const t = selectedTickets.find(t => t.id === ticketId);
    return t ? t.quantity : 0;
  };

  const handleDetailsChange = (e) => {
    setCustomerDetails({
      ...customerDetails,
      [e.target.name]: e.target.value
    });
  };

  const isDetailsValid = customerDetails.fullName.trim() !== '' && 
                         customerDetails.email.trim() !== '' && 
                         customerDetails.mobile.trim() !== '';

  // Poll PhonePe verification when Custom UPI QR is displayed
  useEffect(() => {
    if (!qrData?.transactionId) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/phonepe-verify?id=${encodeURIComponent(qrData.transactionId)}`);
        const data = await res.json();
        if (data.verified && data.state === 'PAID') {
          clearInterval(interval);
          setBookingId(qrData.transactionId);
          navigate(`/booking-success?bookingId=${encodeURIComponent(qrData.transactionId)}`);
        }
      } catch {}
    }, 3000);
    return () => clearInterval(interval);
  }, [qrData, navigate, setBookingId]);

  const generateCustomQr = async () => {
    setIsLoadingQr(true);
    setErrorMessage('');
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    const txnId = `MRL-2027-${code}`;

    try {
      const response = await fetch('/api/phonepe-qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionId: txnId,
          customerDetails,
          eventId: selectedEvent.id,
          tickets: selectedTickets.map(t => ({ id: t.id, quantity: t.quantity }))
        })
      });
      const data = await response.json();
      if (data.success && data.qrString) {
        setQrData(data);
        setBookingId(txnId);
      } else {
        setErrorMessage(data.message || 'Could not generate UPI QR. Please use PhonePe Checkout below.');
      }
    } catch {
      setErrorMessage('Could not connect to payment gateway.');
    }
    setIsLoadingQr(false);
  };

  const downloadQrImage = () => {
    const svg = document.getElementById('mrl-upi-qr');
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width + 40;
      canvas.height = img.height + 40;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 20, 20);
      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `MRL-Pay-${qrData?.transactionId || 'QR'}.png`;
      link.href = pngUrl;
      link.click();
    };
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
  };

  const processPayment = async () => {
    setIsProcessing(true);
    setErrorMessage('');

    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    const txnId = `MRL-2027-${code}`;

    try {
      const response = await fetch('/api/phonepe-init', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          transactionId: txnId,
          customerDetails,
          eventId: selectedEvent.id,
          tickets: selectedTickets.map(t => ({ id: t.id, quantity: t.quantity }))
        })
      });

      const data = await response.json();

      if (data.success && data.redirectUrl) {
        // Open Redirect Protection: Validate redirect URL points strictly to official PhonePe domains
        try {
          const parsedUrl = new URL(data.redirectUrl);
          const isPhonePeHost = parsedUrl.protocol === 'https:' && (
            parsedUrl.hostname === 'mercury.phonepe.com' ||
            parsedUrl.hostname === 'mercury-uat.phonepe.com' ||
            parsedUrl.hostname.endsWith('.phonepe.com')
          );

          if (!isPhonePeHost) {
            setErrorMessage('Invalid redirect received from payment gateway.');
            setIsProcessing(false);
            return;
          }

          // Store current booking details so user has them on return
          setBookingId(txnId);
          window.location.assign(parsedUrl.href);
        } catch (e) {
          setErrorMessage('Malformed redirect URL received from payment gateway.');
          setIsProcessing(false);
        }
      } else {
        // Fallback or show error
        const detailedErr = data.message ? `${data.message}${data.code ? ` (${data.code})` : ''}` : 'Payment initiation failed. Please check credentials or try again.';
        setErrorMessage(detailedErr);
        setIsProcessing(false);
      }
    } catch (err) {
      setErrorMessage('Could not connect to payment gateway. Please make sure the backend is reachable.');
      setIsProcessing(false);
    }
  };

  const progressSteps = ['TICKETS', 'DETAILS', 'PAYMENT', 'CONFIRMED'];

  const inputStyle = {
    width: '100%', background: 'var(--beige)', border: '1.5px solid var(--border-light)',
    borderRadius: '10px', padding: '14px 18px', fontSize: '14px', color: 'var(--charcoal)',
    outline: 'none', transition: 'border-color 0.25s ease', fontFamily: 'var(--body)',
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--beige)', color: 'var(--charcoal)', paddingTop: '110px', paddingBottom: '100px' }}>
      {/* Progress Bar */}
      <div className="container" style={{ marginBottom: '50px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '550px', margin: '0 auto', position: 'relative' }}>
          <div style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', width: '100%', height: '2px', background: 'var(--border-light)', zIndex: 0 }}></div>
          {progressSteps.map((s, i) => {
            const current = i + 1 === step;
            const past = i + 1 < step;
            return (
              <div key={s} style={{ position: 'relative', zIndex: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', background: 'var(--beige)', padding: '0 8px' }}>
                <div style={{
                  width: '36px', height: '36px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '12px', fontWeight: '800', transition: 'all 0.3s ease',
                  background: current ? 'var(--red)' : past ? 'var(--charcoal)' : 'var(--off-white)',
                  color: current || past ? '#fff' : 'var(--charcoal-muted)',
                  border: current ? 'none' : past ? 'none' : '1.5px solid var(--border-medium)',
                  boxShadow: current ? '0 4px 16px rgba(183,25,46,0.3)' : 'none',
                }}>
                  {past ? <CheckCircle2 size={16} /> : i + 1}
                </div>
                <span style={{ fontSize: '9px', letterSpacing: '0.15em', fontWeight: '800', color: current ? 'var(--red)' : past ? 'var(--charcoal)' : 'var(--charcoal-muted)' }}>
                  {s}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="container" style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: '40px' }}>
        
        {/* Main Content Area */}
        <div>
          
          {/* STEP 1: TICKETS */}
          {step === 1 && (
            <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '32px' }}>
                <div>
                  <h2 style={{ fontSize: '28px', fontFamily: 'var(--display)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.01em', marginBottom: '6px' }}>Select Your Experience</h2>
                  <p style={{ color: 'var(--charcoal-muted)', fontSize: '14px' }}>{selectedEvent.title}</p>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {selectedEvent.tickets.map((ticket) => {
                  const qty = getQuantity(ticket.id);
                  const selected = qty > 0;
                  
                  return (
                    <div 
                      key={ticket.id}
                      style={{
                        position: 'relative', borderRadius: '14px', padding: '28px', transition: 'all 0.3s ease', overflow: 'hidden',
                        background: selected ? 'var(--off-white)' : 'var(--off-white)',
                        border: selected ? '2px solid var(--red)' : '1.5px solid var(--border-light)',
                        boxShadow: selected ? '0 8px 30px rgba(183,25,46,0.08)' : 'none',
                      }}
                    >
                      {selected && (
                        <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', background: 'var(--red)', borderRadius: '2px 0 0 2px' }}></div>
                      )}
                      
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '24px', flexWrap: 'wrap' }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                            <h3 style={{ fontFamily: 'var(--display)', fontSize: '22px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.02em', color: selected ? 'var(--red)' : 'var(--charcoal)' }}>
                              {ticket.name}
                            </h3>
                            <span style={{ fontSize: '20px', fontWeight: '800', color: 'var(--red)', fontFamily: 'var(--display)' }}>₹{ticket.price}</span>
                          </div>
                          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {ticket.benefits.map((b, i) => <li key={i} style={{ fontSize: '13px', color: 'var(--charcoal-muted)' }}>• {b}</li>)}
                          </ul>
                        </div>
                        
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--beige)', borderRadius: '10px', padding: '6px', border: '1px solid var(--border-light)' }}>
                          <button 
                            onClick={() => handleTicketQuantity(ticket, -1)}
                            disabled={qty === 0}
                            style={{
                              width: '40px', height: '40px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontWeight: '700', fontSize: '18px', border: 'none', cursor: qty > 0 ? 'pointer' : 'not-allowed',
                              background: qty > 0 ? 'var(--off-white)' : 'transparent', color: qty > 0 ? 'var(--charcoal)' : 'var(--charcoal-muted)', opacity: qty > 0 ? 1 : 0.3,
                              transition: 'all 0.2s ease',
                            }}
                          >−</button>
                          <span style={{ width: '28px', textAlign: 'center', fontWeight: '800', fontSize: '16px' }}>{qty}</span>
                          <button 
                            onClick={() => handleTicketQuantity(ticket, 1)}
                            disabled={qty >= 6}
                            style={{
                              width: '40px', height: '40px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontWeight: '700', fontSize: '18px', border: 'none', cursor: qty < 6 ? 'pointer' : 'not-allowed',
                              background: qty < 6 ? 'var(--off-white)' : 'transparent', color: qty < 6 ? 'var(--charcoal)' : 'var(--charcoal-muted)', opacity: qty < 6 ? 1 : 0.3,
                              transition: 'all 0.2s ease',
                            }}
                          >+</button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* STEP 2: DETAILS */}
          {step === 2 && (
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
              <div style={{ marginBottom: '32px' }}>
                <button onClick={() => setStep(1)} style={{ color: 'var(--charcoal-muted)', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '24px', background: 'none', border: 'none', cursor: 'pointer' }}>
                  <ArrowLeft size={14} /> Back to Tickets
                </button>
                <h2 style={{ fontSize: '28px', fontFamily: 'var(--display)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.01em', marginBottom: '6px' }}>Your Details</h2>
                <p style={{ color: 'var(--charcoal-muted)', fontSize: '14px' }}>Please provide your information for the digital ticket.</p>
              </div>

              <div style={{ background: 'var(--off-white)', border: '1px solid var(--border-light)', borderRadius: '16px', padding: '36px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--charcoal-muted)' }}>Full Name *</label>
                    <input type="text" name="fullName" value={customerDetails.fullName} onChange={handleDetailsChange} style={inputStyle} placeholder="John Doe"
                      onFocus={(e) => e.target.style.borderColor = 'var(--red)'}
                      onBlur={(e) => e.target.style.borderColor = 'var(--border-light)'}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--charcoal-muted)' }}>Email Address *</label>
                    <input type="email" name="email" value={customerDetails.email} onChange={handleDetailsChange} style={inputStyle} placeholder="john@example.com"
                      onFocus={(e) => e.target.style.borderColor = 'var(--red)'}
                      onBlur={(e) => e.target.style.borderColor = 'var(--border-light)'}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--charcoal-muted)' }}>Mobile Number *</label>
                    <input type="tel" name="mobile" value={customerDetails.mobile} onChange={handleDetailsChange} style={inputStyle} placeholder="+91 98765 43210"
                      onFocus={(e) => e.target.style.borderColor = 'var(--red)'}
                      onBlur={(e) => e.target.style.borderColor = 'var(--border-light)'}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--charcoal-muted)' }}>City (Optional)</label>
                    <input type="text" name="city" value={customerDetails.city} onChange={handleDetailsChange} style={inputStyle} placeholder="Mumbai"
                      onFocus={(e) => e.target.style.borderColor = 'var(--red)'}
                      onBlur={(e) => e.target.style.borderColor = 'var(--border-light)'}
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 3: PAYMENT */}
          {step === 3 && (
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
              <div style={{ marginBottom: '32px' }}>
                <button onClick={() => setStep(2)} disabled={isProcessing} style={{ color: 'var(--charcoal-muted)', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '24px', background: 'none', border: 'none', cursor: 'pointer', opacity: isProcessing ? 0.5 : 1 }}>
                  <ArrowLeft size={14} /> Back to Details
                </button>
                <h2 style={{ fontSize: '28px', fontFamily: 'var(--display)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.01em', marginBottom: '6px' }}>Complete Your Booking</h2>
              </div>

              <div style={{ background: 'var(--off-white)', border: '1px solid var(--border-light)', borderRadius: '16px', padding: '36px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', paddingBottom: '32px', borderBottom: '1px solid var(--border-light)' }}>
                  <div>
                    <p style={{ fontSize: '13px', color: 'var(--charcoal-muted)', marginBottom: '4px' }}>Amount to pay</p>
                    <h3 style={{ fontSize: '36px', fontFamily: 'var(--display)', fontWeight: '900', color: 'var(--red)', margin: 0 }}>₹{totalAmount}</h3>
                  </div>
                  <ShieldCheck size={36} style={{ color: 'var(--border-light)' }} />
                </div>

                {errorMessage && (
                  <div style={{ background: '#fef2f2', border: '1px solid #f87171', borderRadius: '10px', padding: '12px 16px', marginBottom: '20px', color: '#991b1b', fontSize: '13px' }}>
                    {errorMessage}
                  </div>
                )}

                <div style={{ background: 'var(--beige)', borderRadius: '10px', padding: '20px', marginBottom: '28px', border: '1px solid var(--border-light)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                    <ShieldCheck size={20} color="var(--red)" />
                    <span style={{ fontSize: '13px', fontWeight: '800', letterSpacing: '0.05em', color: 'var(--charcoal)' }}>PHONEPE SECURE CHECKOUT</span>
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--charcoal-muted)', margin: 0, lineHeight: '1.6' }}>
                    You will be redirected to PhonePe's official checkout page to complete the payment via UPI (PhonePe, GPay, Paytm), Credit/Debit Cards, or NetBanking.
                  </p>
                  <p style={{ fontSize: '11px', color: 'var(--charcoal-muted)', marginTop: '8px', marginBottom: 0, opacity: 0.8 }}>
                    🔒 256-bit Encrypted • PCI-DSS Certified • No card or UPI PIN is ever collected on this website.
                  </p>
                </div>

                {qrData && (
                  <div style={{ background: '#fff', borderRadius: '14px', padding: '24px', marginBottom: '24px', border: '1.5px solid var(--border-medium)', textAlign: 'center' }}>
                    <p style={{ fontSize: '12px', fontWeight: '800', letterSpacing: '0.08em', color: 'var(--charcoal)', marginBottom: '16px', textTransform: 'uppercase' }}>
                      Scan QR or Tap a UPI App to Pay ₹{qrData.amount}
                    </p>
                    <div style={{ display: 'inline-block', padding: '12px', background: '#fff', borderRadius: '12px', border: '1px solid var(--border-light)', marginBottom: '16px' }}>
                      <QRCodeSVG id="mrl-upi-qr" value={qrData.qrString} size={180} level="M" />
                    </div>
                    <div style={{ marginBottom: '16px' }}>
                      <button type="button" onClick={downloadQrImage} className="button secondary" style={{ padding: '10px 18px', fontSize: '12px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <Download size={14} /> Download QR Code
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px', marginBottom: '12px' }}>
                      <a href={qrData.qrString.replace(/^upi:\/\//, 'tez://upi/')} className="button secondary" style={{ padding: '10px', fontSize: '12px', borderRadius: '8px', textDecoration: 'none', justifyContent: 'center' }}>Google Pay</a>
                      <a href={qrData.qrString.replace(/^upi:\/\//, 'phonepe://')} className="button secondary" style={{ padding: '10px', fontSize: '12px', borderRadius: '8px', textDecoration: 'none', justifyContent: 'center' }}>PhonePe</a>
                      <a href={qrData.qrString.replace(/^upi:\/\//, 'paytmmp://')} className="button secondary" style={{ padding: '10px', fontSize: '12px', borderRadius: '8px', textDecoration: 'none', justifyContent: 'center' }}>Paytm</a>
                      <a href={qrData.qrString} className="button primary" style={{ padding: '10px', fontSize: '12px', borderRadius: '8px', textDecoration: 'none', justifyContent: 'center' }}>Default UPI App</a>
                    </div>
                    <p style={{ fontSize: '11px', color: 'var(--charcoal-muted)', margin: 0 }}>
                      Waiting for payment confirmation... This page will update automatically once paid.
                    </p>
                  </div>
                )}

                {!qrData && (
                  <button
                    type="button"
                    onClick={generateCustomQr}
                    disabled={isLoadingQr || isProcessing}
                    className="button secondary"
                    style={{ width: '100%', padding: '14px', fontSize: '13px', borderRadius: '10px', marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  >
                    <QrCode size={16} />
                    {isLoadingQr ? 'GENERATING UPI QR...' : `PAY VIA UPI QR / GPAY / PHONEPE / PAYTM (₹${totalAmount})`}
                  </button>
                )}

                <button 
                  onClick={processPayment}
                  disabled={isProcessing}
                  className="button primary"
                  style={{ width: '100%', padding: '18px', fontSize: '14px', borderRadius: '10px', opacity: isProcessing ? 0.7 : 1, cursor: isProcessing ? 'wait' : 'pointer', position: 'relative', overflow: 'hidden' }}
                >
                  <AnimatePresence mode="wait">
                    {isProcessing ? (
                      <motion.div key="processing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
                        <div style={{ width: '16px', height: '16px', border: '2px solid rgba(255,255,255,0.3)', borderTop: '2px solid #fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }}></div>
                        PROCESSING PAYMENT...
                      </motion.div>
                    ) : (
                      <motion.div key="pay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        PAY ₹{totalAmount}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </button>
              </div>
            </motion.div>
          )}

        </div>

        {/* ORDER SUMMARY (Sticky Sidebar) */}
        <div>
          <div style={{ position: 'sticky', top: '100px', background: 'var(--off-white)', border: '1px solid var(--border-light)', borderRadius: '16px', padding: '28px', boxShadow: '0 8px 30px rgba(183,25,46,0.04)' }}>
            <h3 style={{ fontSize: '12px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--charcoal-muted)', marginBottom: '24px' }}>Your Booking</h3>
            
            <div style={{ display: 'flex', gap: '14px', alignItems: 'center', marginBottom: '24px', paddingBottom: '24px', borderBottom: '1px solid var(--border-light)' }}>
              <div style={{ width: '60px', height: '60px', borderRadius: '10px', overflow: 'hidden', flexShrink: 0 }}>
                <img src={selectedEvent.image} alt={selectedEvent.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
              <div>
                <h4 style={{ fontWeight: '700', color: 'var(--charcoal)', lineHeight: '1.2', margin: 0, fontSize: '14px' }}>{selectedEvent.title}</h4>
                <p style={{ fontSize: '12px', color: 'var(--charcoal-muted)', marginTop: '4px' }}>{selectedEvent.date}</p>
              </div>
            </div>

            {selectedTickets.length === 0 ? (
              <p style={{ fontSize: '13px', color: 'var(--charcoal-muted)', padding: '16px 0', textAlign: 'center' }}>No tickets selected yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px', paddingBottom: '20px', borderBottom: '1px solid var(--border-light)' }}>
                {selectedTickets.map(t => (
                  <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                    <span style={{ color: 'var(--charcoal-light)' }}>{t.name} × {t.quantity}</span>
                    <span style={{ color: 'var(--charcoal)', fontWeight: '600' }}>₹{t.price * t.quantity}</span>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--charcoal-muted)' }}>
                <span>Subtotal</span>
                <span>₹{totalAmount}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--charcoal-muted)' }}>
                <span>Convenience Fee</span>
                <span>₹0</span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '28px', paddingTop: '16px', borderTop: '1px solid var(--border-light)' }}>
              <span style={{ fontSize: '12px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--charcoal)' }}>Total</span>
              <span style={{ fontSize: '26px', fontFamily: 'var(--display)', fontWeight: '900', color: 'var(--red)' }}>₹{totalAmount}</span>
            </div>

            {step === 1 && (
              <button 
                onClick={() => setStep(2)}
                disabled={totalAmount === 0}
                className="button primary"
                style={{ width: '100%', padding: '16px', borderRadius: '8px', opacity: totalAmount === 0 ? 0.5 : 1, cursor: totalAmount === 0 ? 'not-allowed' : 'pointer' }}
              >
                CONTINUE <ArrowRight />
              </button>
            )}
            
            {step === 2 && (
              <button 
                onClick={() => setStep(3)}
                disabled={!isDetailsValid}
                className="button primary"
                style={{ width: '100%', padding: '16px', borderRadius: '8px', opacity: !isDetailsValid ? 0.5 : 1, cursor: !isDetailsValid ? 'not-allowed' : 'pointer' }}
              >
                CONTINUE TO PAYMENT <ArrowRight />
              </button>
            )}
          </div>
        </div>

      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
