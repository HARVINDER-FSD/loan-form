const express = require('express');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// MongoDB Connection
let lastDbError = null;
const mongoURI = process.env.MONGODB_URI;

if (!mongoURI) {
  lastDbError = 'process.env.MONGODB_URI is MISSING on this server. Add it in Render Environment Variables.';
  console.error(lastDbError);
} else {
  mongoose.connect(mongoURI)
    .then(() => {
      console.log('MongoDB connected successfully');
      lastDbError = null;
    })
    .catch(err => {
      lastDbError = err.message;
      console.error('MongoDB connection error:', err.message);
    });
}

// Client Schema
const clientSchema = new mongoose.Schema({
  name: String,
  email: String,
  phone: String,
  lendingPage: String,
  expiryDuration: String,
  expires: String,
  accessUrl: String,
  token: String,
  status: { type: String, default: 'pending' },
  createdAt: { type: Date, default: Date.now }
});

const Client = mongoose.model('Client', clientSchema);

// Nodemailer Transporter (Gmail SMTP)
const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  family: 4,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  },
  tls: {
    rejectUnauthorized: false
  },
  connectionTimeout: 5000,
  greetingTimeout: 5000,
  socketTimeout: 10000
});

// Verify email setup on startup (non-blocking with timeout)
if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
  // Verify asynchronously with timeout to avoid blocking server startup
  setTimeout(() => {
    transporter.verify((err) => {
      if (err) {
        console.error('⚠️ Nodemailer verification failed:', err.message);
      } else {
        console.log('✅ Nodemailer (Gmail SMTP) verified - primary email provider ready');
        if (process.env.GOOGLE_SCRIPT_URL) {
          console.log('✅ Google Apps Script URL detected - fallback provider ready');
        }
      }
    });
  }, 100); // Start verification after server boots
  
  // Log immediately without verification
  console.log('✅ Nodemailer (Gmail SMTP) configured - primary email provider ready');
  if (process.env.GOOGLE_SCRIPT_URL) {
    console.log('✅ Google Apps Script URL detected - fallback provider ready');
  }
} else if (process.env.GOOGLE_SCRIPT_URL) {
  console.log('✅ Google Apps Script URL detected - fallback provider ready (Nodemailer not configured)');
} else {
  console.error('❌ CRITICAL: Neither Nodemailer (EMAIL_USER/EMAIL_PASS) nor Google Apps Script (GOOGLE_SCRIPT_URL) is configured. Email sending will fail!');
}

// Send email function with retry logic - Nodemailer (SMTP) with Google Apps Script fallback
async function sendEmailNotification({ to, toName, subject, text, html }, retryCount = 0) {
  const MAX_RETRIES = 2;
  const TIMEOUT_MS = 15000;

  // 1. Primary: Nodemailer SMTP (Gmail)
  if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    try {
      const info = await transporter.sendMail({
        from: `"Loan Hub" <${process.env.EMAIL_USER}>`,
        to: toName ? `"${toName}" <${to}>` : to,
        subject,
        text,
        html
      });

      return { success: true, messageId: info.messageId, provider: 'Nodemailer' };
    } catch (err) {
      const errorMsg = err.message || String(err);
      const isTransient = /timeout|ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND/i.test(errorMsg);

      console.error(`[EMAIL ATTEMPT ${retryCount + 1}/${MAX_RETRIES + 1}] Nodemailer error: ${errorMsg}`);

      if (isTransient && retryCount < MAX_RETRIES) {
        const waitTime = 1000 * (retryCount + 1);
        console.log(`⏳ Retrying Nodemailer in ${waitTime}ms (attempt ${retryCount + 2}/${MAX_RETRIES + 1})...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return sendEmailNotification({ to, toName, subject, text, html }, retryCount + 1);
      }

      console.warn('⚠️ Nodemailer failed. Falling back to Google Apps Script.');
      // Fall through to Google Apps Script fallback
    }
  }

  // 2. Fallback: Google Apps Script Web App (Port 443 HTTPS)
  if (process.env.GOOGLE_SCRIPT_URL) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

      const resp = await fetch(process.env.GOOGLE_SCRIPT_URL, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to,
          toName: toName || '',
          subject,
          text,
          html,
          secret: process.env.GOOGLE_SCRIPT_SECRET || ''
        })
      });

      clearTimeout(timeoutId);
      const rawText = await resp.text();
      
      // Check if response is HTML (error page from Google)
      if (rawText.trim().startsWith('<!DOCTYPE') || rawText.trim().startsWith('<html')) {
        throw new Error(`Google Script returned HTML (possible login/error page). Status: ${resp.status}`);
      }
      
      let data;
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(`Unexpected response from Google Script (${resp.status}): ${rawText.slice(0, 150)}`);
      }

      if (!resp.ok || data.success === false) {
        throw new Error(data.error || `Google Script Error (${resp.status})`);
      }

      return { success: true, messageId: data.messageId || 'apps-script', provider: 'GoogleAppsScript' };
    } catch (err) {
      const errorMsg = err.message || String(err);
      console.error(`[EMAIL FALLBACK] Google Script error: ${errorMsg}`);
      throw new Error(`Email sending failed - Nodemailer: ${errorMsg}`);
    }
  }

  throw new Error('Neither Nodemailer (EMAIL_USER/EMAIL_PASS) nor Google Apps Script (GOOGLE_SCRIPT_URL) is configured. Email sending is disabled.');
}

// Health check route
app.get('/api/health', (req, res) => {
  const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  const hasEmailCreds = Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);
  const hasGoogleScript = Boolean(process.env.GOOGLE_SCRIPT_URL);
  res.json({
    status: 'ok',
    database: dbStatus,
    hasMongoUri: Boolean(process.env.MONGODB_URI),
    hasEmailCreds,
    hasGoogleScript,
    emailProvider: hasEmailCreds
      ? 'Nodemailer (Gmail SMTP - Primary) + Google Apps Script fallback'
      : hasGoogleScript
        ? 'Google Apps Script (Fallback only)'
        : 'None - MISCONFIGURED',
    lastError: lastDbError
  });
});

// Middleware to check and auto-reconnect DB if needed
const checkDbConnection = async (req, res, next) => {
  if (mongoose.connection.readyState === 1) {
    return next();
  }

  if (!mongoURI) {
    return res.status(503).json({
      error: 'process.env.MONGODB_URI is missing. Add it in Render Environment Variables.'
    });
  }

  try {
    await mongoose.connect(mongoURI);
    lastDbError = null;
    console.log('MongoDB auto-reconnected successfully');
    next();
  } catch (err) {
    lastDbError = err.message;
    console.error('MongoDB retry failed:', err.message);
    return res.status(503).json({
      error: `Database connection error: ${err.message}`
    });
  }
};

// Get all clients
app.get('/api/clients', checkDbConnection, async (req, res) => {
  try {
    const clients = await Client.find().sort({ createdAt: -1 });
    res.json(clients);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add new client
app.post('/api/clients', checkDbConnection, async (req, res) => {
  try {
    const { name, email, phone, lendingPage, expiryDuration, expires, accessUrl, token } = req.body;
    const clientToken = token || (accessUrl && accessUrl.includes('token=') ? accessUrl.split('token=')[1].split('&')[0] : '');

    const newClient = new Client({
      name,
      email,
      phone: phone || '',
      lendingPage,
      expiryDuration,
      expires,
      accessUrl,
      token: clientToken
    });

    await newClient.save();

    // Client email details
    const clientEmailSubject = `Your Loan Application Access Link - ${name}`;
    const clientEmailText = `Hello ${name},\n\nYour access has been granted for: ${lendingPage}\n\nYou can access your application form using this link:\n${accessUrl}\n\nExpires on: ${expires} (${expiryDuration})\n\nThank you,\nLoan Hub Team`;
    const clientEmailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }
          .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
          .header { background: linear-gradient(135deg, #1e40af, #3b82f6); padding: 32px 24px; text-align: center; color: #ffffff; }
          .header h1 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
          .header p { margin: 6px 0 0; font-size: 14px; opacity: 0.9; }
          .body { padding: 32px 28px; }
          .greeting { font-size: 17px; font-weight: 600; color: #0f172a; margin-bottom: 14px; }
          .text { font-size: 15px; line-height: 1.6; color: #475569; margin: 0 0 20px; }
          .info-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin-bottom: 24px; }
          .info-row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 14px; }
          .info-label { color: #64748b; font-weight: 500; }
          .info-value { color: #0f172a; font-weight: 600; }
          .btn-wrapper { text-align: center; margin: 28px 0; }
          .cta-btn { display: inline-block; background-color: #2563eb; color: #ffffff !important; text-decoration: none; padding: 14px 32px; border-radius: 10px; font-size: 16px; font-weight: 700; box-shadow: 0 4px 10px rgba(37,99,235,0.25); }
          .url-box { background: #eff6ff; border: 1px dashed #93c5fd; border-radius: 10px; padding: 14px; font-size: 13px; color: #1d4ed8; word-break: break-all; margin-top: 20px; line-height: 1.5; }
          .footer { padding: 20px 28px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #94a3b8; text-align: center; line-height: 1.6; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Loan Hub Portal Access</h1>
            <p>Your secure loan application link is ready</p>
          </div>
          <div class="body">
            <div class="greeting">Hello ${name},</div>
            <p class="text">You have been granted access to complete your loan application online. Please use the secure link below to open your form:</p>
            
            <div class="info-card">
              <div class="info-row"><span class="info-label">Application Form:</span> <span class="info-value">${lendingPage}</span></div>
              ${phone ? `<div class="info-row"><span class="info-label">Phone Number:</span> <span class="info-value">${phone}</span></div>` : ''}
              <div class="info-row"><span class="info-label">Access Duration:</span> <span class="info-value">${expiryDuration}</span></div>
              <div class="info-row" style="margin-bottom:0;"><span class="info-label">Expires On:</span> <span class="info-value" style="color: #dc2626;">${expires}</span></div>
            </div>

            <div class="btn-wrapper">
              <a href="${accessUrl}" class="cta-btn" target="_blank">Access Loan Application Form</a>
            </div>

            <div class="url-box">
              <strong>Or copy and paste this link in your browser:</strong><br>
              <a href="${accessUrl}" style="color: #2563eb; text-decoration: underline;">${accessUrl}</a>
            </div>
          </div>
          <div class="footer">
            This is an automated notification. If you did not request this loan application, please ignore this email.<br>
            &copy; ${new Date().getFullYear()} Loan Hub. All rights reserved.
          </div>
        </div>
      </body>
      </html>
    `;

    // Company email details
    const companyTarget = process.env.COMPANY_EMAIL || process.env.EMAIL_USER;
    const companyEmailSubject = `New Client Added: ${name} (${lendingPage})`;
    const companyEmailHtml = `
      <div style="font-family: sans-serif; max-width: 560px; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
        <h2 style="color: #1e293b; margin-top: 0;">New Client Added Successfully</h2>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-top: 16px;">
          <tr><td style="padding: 8px 0; color: #64748b; font-weight: bold; width: 140px;">Client Name:</td><td style="color: #0f172a;">${name}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b; font-weight: bold;">Client Email:</td><td style="color: #0f172a;"><a href="mailto:${email}">${email}</a></td></tr>
          <tr><td style="padding: 8px 0; color: #64748b; font-weight: bold;">Client Phone:</td><td style="color: #0f172a;">${phone || 'Not provided'}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b; font-weight: bold;">Selected Page:</td><td style="color: #0f172a;">${lendingPage}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b; font-weight: bold;">Token Expiry:</td><td style="color: #dc2626;">${expires} (${expiryDuration})</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b; font-weight: bold;">Access URL:</td><td><a href="${accessUrl}">${accessUrl}</a></td></tr>
          <tr><td style="padding: 8px 0; color: #64748b; font-weight: bold;">Added At:</td><td style="color: #64748b;">${new Date().toLocaleString()}</td></tr>
        </table>
      </div>
    `;

    // Send emails to both client and company, then report actual status
    const emailPromises = [
      sendEmailNotification({
        to: email,
        toName: name,
        subject: clientEmailSubject,
        text: clientEmailText,
        html: clientEmailHtml
      })
    ];

    if (companyTarget) {
      emailPromises.push(
        sendEmailNotification({
          to: companyTarget,
          toName: 'Admin',
          subject: companyEmailSubject,
          text: `New Client: ${name} (${email}) - ${lendingPage}`,
          html: companyEmailHtml
        })
      );
    }

    const results = await Promise.allSettled(emailPromises);
    const clientResult = results[0];
    const companyResult = results[1];

    const clientEmailSent = clientResult?.status === 'fulfilled';
    const companyEmailSent = companyTarget ? companyResult?.status === 'fulfilled' : false;
    const errors = [];

    if (clientEmailSent) {
      console.log(`[EMAIL SUCCESS] Sent to client (${email}) via ${clientResult.value?.provider} - ID: ${clientResult.value?.messageId}`);
    } else {
      const msg = clientResult?.reason?.message || String(clientResult?.reason || 'Unknown error');
      console.error(`[EMAIL CLIENT FAILED] ${msg}`);
      errors.push(`Client email failed: ${msg}`);
    }

    if (companyResult) {
      if (companyEmailSent) {
        console.log(`[EMAIL SUCCESS] Sent to company (${companyTarget}) via ${companyResult.value?.provider} - ID: ${companyResult.value?.messageId}`);
      } else {
        const msg = companyResult?.reason?.message || String(companyResult?.reason || 'Unknown error');
        console.error(`[EMAIL COMPANY FAILED] ${msg}`);
        errors.push(`Company email failed: ${msg}`);
      }
    }

    res.status(201).json({
      ...newClient.toObject(),
      emailSent: clientEmailSent && (!companyTarget || companyEmailSent),
      clientEmailSent,
      companyEmailSent,
      emailError: errors.length > 0 ? errors.join(' | ') : null
    });
  } catch (err) {
    console.error('POST /api/clients error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Update client status
app.patch('/api/clients/:id', async (req, res) => {
  try {
    const { status } = req.body;
    const client = await Client.findByIdAndUpdate(req.params.id, { status }, { new: true });
    res.json(client);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
