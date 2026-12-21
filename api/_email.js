import { logPaymentEvent } from './_logger.js';
import { AUTHORITATIVE_CATALOG } from './_security.js';

/**
 * Sends a booking confirmation email with ticket details via Resend.
 * Only called after server-side PhonePe verification confirms PAID.
 */
export async function sendTicketConfirmationEmail({
  to,
  customerName,
  transactionId,
  eventId,
  amountInRupees
}) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) {
    return { sent: false, reason: 'Missing RESEND_API_KEY or recipient email' };
  }

  const eventTitle =
    AUTHORITATIVE_CATALOG[eventId]?.title || 'MRL Events Booking';
  const safeName = (customerName || 'Guest').toString().slice(0, 80);

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #F2E8DC; padding: 32px; border-radius: 12px; color: #1D1D1D;">
      <div style="background: #FFFFFF; padding: 32px; border-radius: 10px; border-top: 4px solid #B7192E;">
        <p style="font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #B7192E; font-weight: bold; margin: 0 0 8px;">MRL EVENTS • BOOKING CONFIRMED</p>
        <h1 style="font-size: 24px; margin: 0 0 16px; color: #1D1D1D;">You're In, ${safeName}!</h1>
        <p style="font-size: 14px; line-height: 1.6; color: #555; margin: 0 0 24px;">
          Thank you for booking with MRL Events. Your payment has been verified and your ticket is confirmed.
        </p>
        <div style="background: #F9F5F0; padding: 18px; border-radius: 8px; margin-bottom: 24px;">
          <p style="margin: 0 0 8px; font-size: 13px;"><strong>Event:</strong> ${eventTitle}</p>
          <p style="margin: 0 0 8px; font-size: 13px;"><strong>Booking ID:</strong> ${transactionId}</p>
          <p style="margin: 0; font-size: 13px;"><strong>Amount Paid:</strong> ₹${amountInRupees}</p>
        </div>
        <a href="https://www.mrlevents.com/booking-success?bookingId=${encodeURIComponent(transactionId)}"
           style="display: inline-block; background: #B7192E; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 13px; font-weight: bold;">
          VIEW DIGITAL TICKET
        </a>
        <p style="font-size: 12px; color: #888; margin-top: 24px; margin-bottom: 0;">
          Need help? Contact us at mrlevents2023@gmail.com or +91 98198 66075.
        </p>
      </div>
    </div>
  `;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`
      },
      body: JSON.stringify({
        from: 'MRL Events <tickets@mrlevents.com>',
        to: [to.trim()],
        subject: `Ticket Confirmed: ${eventTitle} (${transactionId})`,
        html
      })
    });

    if (response.ok) {
      logPaymentEvent('info', 'TICKET_EMAIL_SENT', {
        transactionId,
        status: 'EMAIL_SENT'
      });
      return { sent: true };
    }

    logPaymentEvent('warn', 'TICKET_EMAIL_FAILED', {
      transactionId,
      errorCode: `HTTP_${response.status}`
    });
    return { sent: false };
  } catch (error) {
    logPaymentEvent('error', 'TICKET_EMAIL_EXCEPTION', {
      transactionId,
      error
    });
    return { sent: false };
  }
}
