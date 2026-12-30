import { logPaymentEvent } from './_logger.js';
import { AUTHORITATIVE_CATALOG } from './_security.js';

/**
 * Sends a booking confirmation email with the full Digital Ticket & QR Code
 * embedded directly inside the email body via Resend.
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
    AUTHORITATIVE_CATALOG[eventId]?.title || 'RETRO REWIND - ADITYA NARAYAN LIVE';
  const safeName = (customerName || 'Guest').toString().slice(0, 80);
  const ticketUrl = `https://www.mrlevents.com/ticket?id=${encodeURIComponent(transactionId)}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(ticketUrl)}`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #F2E8DC; padding: 28px 16px; color: #1D1D1D;">
      <div style="background: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 12px 32px rgba(0,0,0,0.08); border: 1px solid #E5DDD3;">
        <!-- Red Brand Header -->
        <table style="width: 100%; background: #B7192E; border-collapse: collapse;">
          <tr>
            <td style="padding: 16px 24px; text-align: left; color: #FFFFFF; font-weight: 900; font-size: 16px; letter-spacing: 1px;">MRL EVENTS</td>
            <td style="padding: 16px 24px; text-align: right; color: rgba(255,255,255,0.85); font-size: 11px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase;">DIGITAL PASS</td>
          </tr>
        </table>

        <!-- Event Poster -->
        <div style="background: #0A0A0A; text-align: center;">
          <img src="https://www.mrlevents.com/assets/retro-rewind-cover.jpeg" alt="${eventTitle}" style="width: 100%; max-height: 260px; object-fit: contain; display: block; margin: 0 auto;" />
        </div>

        <!-- Event Details -->
        <div style="padding: 24px 28px 20px;">
          <h1 style="font-size: 22px; font-weight: 900; margin: 0 0 16px; color: #1D1D1D; text-transform: uppercase;">${eventTitle}</h1>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 12px;">
            <tr>
              <td style="padding: 6px 0; color: #777; font-size: 10px; text-transform: uppercase; letter-spacing: 1px;">Date</td>
              <td style="padding: 6px 0; color: #777; font-size: 10px; text-transform: uppercase; letter-spacing: 1px;">Time</td>
            </tr>
            <tr>
              <td style="padding: 0 0 12px; font-weight: 700; color: #1D1D1D;">SATURDAY, 6 FEBRUARY 2027</td>
              <td style="padding: 0 0 12px; font-weight: 700; color: #1D1D1D;">7:00 PM</td>
            </tr>
            <tr>
              <td colspan="2" style="padding: 6px 0 2px; color: #777; font-size: 10px; text-transform: uppercase; letter-spacing: 1px;">Venue</td>
            </tr>
            <tr>
              <td colspan="2" style="font-weight: 700; color: #1D1D1D;">MEGA LAWN, RAJPATH CLUB, AHMEDABAD</td>
            </tr>
          </table>
        </div>

        <!-- Perforation Divider -->
        <div style="border-top: 2px dashed #D6CEC4; margin: 0 20px;"></div>

        <!-- Attendee & Scannable QR Code -->
        <div style="padding: 24px 28px 28px;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="vertical-align: top; padding-right: 16px;">
                <p style="margin: 0 0 2px; font-size: 10px; color: #777; text-transform: uppercase; letter-spacing: 1px;">Attendee</p>
                <p style="margin: 0 0 14px; font-size: 15px; font-weight: 700; color: #1D1D1D; text-transform: uppercase;">${safeName}</p>

                <p style="margin: 0 0 2px; font-size: 10px; color: #777; text-transform: uppercase; letter-spacing: 1px;">Booking ID</p>
                <p style="margin: 0 0 14px; font-size: 13px; font-family: monospace; font-weight: 700; color: #B7192E;">${transactionId}</p>

                <p style="margin: 0 0 2px; font-size: 10px; color: #777; text-transform: uppercase; letter-spacing: 1px;">Amount Paid</p>
                <p style="margin: 0; font-size: 16px; font-weight: 900; color: #1D1D1D;">₹${amountInRupees}</p>
              </td>
              <td style="vertical-align: top; text-align: center; width: 150px;">
                <div style="background: #FFFFFF; padding: 8px; border: 1px solid #E5DDD3; border-radius: 10px; display: inline-block;">
                  <img src="${qrImageUrl}" alt="Ticket QR Code" width="136" height="136" style="display: block;" />
                </div>
                <p style="margin: 6px 0 0; font-size: 9px; font-weight: 700; color: #777; letter-spacing: 1.5px; text-transform: uppercase;">SCAN AT ENTRY</p>
              </td>
            </tr>
          </table>

          <div style="margin-top: 24px; text-align: center;">
            <a href="${ticketUrl}"
               style="display: inline-block; background: #1D1D1D; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-size: 12px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase;">
              DOWNLOAD / SAVE AS PDF
            </a>
          </div>

          <p style="font-size: 11px; color: #888; margin-top: 20px; margin-bottom: 0; text-align: center;">
            Need help? Contact mrlevents2023@gmail.com or +91 98198 66075.
          </p>
        </div>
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
        subject: `Your Digital Ticket: ${eventTitle} (${transactionId})`,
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
