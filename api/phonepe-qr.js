import {
  calculateAuthoritativeAmount,
  isRateLimited,
  registerOrder,
  getRegisteredOrder,
  transitionOrderStatus,
  ORDER_STATES,
  applySecurityHeaders
} from './_security.js';
import { logPaymentEvent } from './_logger.js';

export default async function handler(req, res) {
  applySecurityHeaders(req, res, ['POST', 'OPTIONS']);

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  const clientIp = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
    .toString().split(',')[0].trim();
  if (isRateLimited(`qr_${clientIp}`, 15, 60000)) {
    return res.status(429).json({ success: false, message: 'Too many requests. Please try again in a minute.' });
  }

  try {
    const { transactionId, customerDetails, eventId, tickets } = req.body || {};

    if (!transactionId || typeof transactionId !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(transactionId)) {
      return res.status(400).json({ success: false, message: 'Invalid transaction identifier' });
    }

    const existingOrder = await getRegisteredOrder(transactionId);
    if (existingOrder) {
      return res.status(409).json({ success: false, message: 'Transaction ID already initiated' });
    }

    const priceCalculation = await calculateAuthoritativeAmount(eventId, tickets);
    if (!priceCalculation.valid) {
      return res.status(400).json({ success: false, message: priceCalculation.error || 'Price calculation failed' });
    }

    const authoritativeAmount = priceCalculation.amountInRupees;
    const amountInPaise = Math.round(authoritativeAmount * 100);

    const clientId = process.env.PHONEPE_CLIENT_ID;
    const clientSecret = process.env.PHONEPE_CLIENT_SECRET;
    const clientVersion = process.env.PHONEPE_CLIENT_VERSION || '1';
    const env = process.env.PHONEPE_ENV || 'PRODUCTION';

    if (!clientId || !clientSecret) {
      return res.status(500).json({ success: false, message: 'Payment gateway configuration unavailable' });
    }

    const isProduction = env.toUpperCase() === 'PRODUCTION';
    const authUrl = isProduction
      ? 'https://api.phonepe.com/apis/identity-manager/v1/oauth/token'
      : 'https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token';
    const checkoutBaseUrl = isProduction
      ? 'https://api.phonepe.com/apis/pg'
      : 'https://api-preprod.phonepe.com/apis/pg-sandbox';

    const authParams = new URLSearchParams();
    authParams.append('client_id', clientId.trim());
    authParams.append('client_secret', clientSecret.trim());
    authParams.append('client_version', clientVersion.toString().trim());
    authParams.append('grant_type', 'client_credentials');

    const tokenResponse = await fetch(authUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: authParams.toString()
    });
    const tokenData = await tokenResponse.json();
    if (!tokenData.access_token) {
      return res.status(502).json({ success: false, message: 'Authentication with payment gateway failed' });
    }

    const fullName = (customerDetails?.fullName || '').toString().trim().slice(0, 80);
    const mobile = (customerDetails?.mobile || '').toString().replace(/[^0-9]/g, '').slice(-10);
    const email = (customerDetails?.email || '').toString().trim().slice(0, 100);

    const payload = {
      merchantOrderId: transactionId,
      amount: amountInPaise,
      expireAfter: 1200,
      paymentFlow: {
        type: 'PG',
        paymentMode: {
          type: 'UPI_QR'
        }
      },
      metaInfo: {
        udf1: fullName,
        udf2: mobile,
        udf3: email
      }
    };

    const payResponse = await fetch(`${checkoutBaseUrl}/payments/v2/pay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `O-Bearer ${tokenData.access_token}`
      },
      body: JSON.stringify(payload)
    });

    const payData = await payResponse.json();
    const qrString = payData?.intentUrl || payData?.qrData || payData?.data?.intentUrl || payData?.data?.qrData;

    if (qrString) {
      await registerOrder(transactionId, {
        eventId,
        amountInRupees: authoritativeAmount,
        fullName,
        mobile,
        email,
        phonePeOrderId: payData.orderId || null,
        status: 'CREATED'
      });

      await transitionOrderStatus(transactionId, ORDER_STATES.PAYMENT_PENDING, {
        phonePeOrderId: payData.orderId || null
      });

      logPaymentEvent('info', 'CUSTOM_QR_CREATED', {
        transactionId,
        orderId: payData.orderId,
        amount: authoritativeAmount,
        status: ORDER_STATES.PAYMENT_PENDING
      });

      return res.status(200).json({
        success: true,
        qrString,
        orderId: payData.orderId || null,
        amount: authoritativeAmount,
        transactionId
      });
    }

    logPaymentEvent('warn', 'CUSTOM_QR_REJECTED', {
      transactionId,
      errorCode: payData?.code || 'CUSTOM_QR_FAILED'
    });

    return res.status(400).json({
      success: false,
      message: payData?.message || 'Custom UPI QR not enabled yet on this Merchant ID. Please use Standard Checkout below.'
    });
  } catch (error) {
    logPaymentEvent('error', 'CUSTOM_QR_ERROR', { error });
    return res.status(500).json({
      success: false,
      message: 'Internal server error generating UPI QR'
    });
  }
}
