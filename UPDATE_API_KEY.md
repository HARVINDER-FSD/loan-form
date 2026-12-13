# Update Brevo API Key

## 🔴 URGENT: Your old API key has been removed from `.env`

The `.env` file now has a placeholder:
```
BREVO_API_KEY=YOUR_NEW_API_KEY_HERE
```

## Steps to Fix

### 1. Generate New Brevo API Key

1. Go to: **https://app.brevo.com/settings/keys-api/**
2. Click **"Create a new API key"** (or **"Generate key"**)
3. Enter a name like: `loan-form-prod`
4. Copy the entire API key (starts with `xkeysib-`)
5. Keep this somewhere safe

### 2. Update Your Local `.env`

Edit `server/.env` and replace:
```
BREVO_API_KEY=YOUR_NEW_API_KEY_HERE
```

With your new key:
```
BREVO_API_KEY=xkeysib-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
```

**Save the file!**

### 3. Test Locally

```bash
cd server
npm start
```

You should see:
```
✅ Brevo API key detected - email provider ready
```

### 4. Test Email Sending

Send a test request:
```bash
curl -X POST http://localhost:5000/api/clients \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test User",
    "email": "reacherdoon@gmail.com",
    "phone": "+1-234-567-8900",
    "lendingPage": "Personal Loan",
    "expiryDuration": "7 days",
    "expires": "2024-12-15",
    "accessUrl": "https://example.com/form?token=test123"
  }'
```

**Expected response:**
```json
{
  "emailSent": true,
  "clientEmailSent": true,
  "companyEmailSent": true,
  "emailError": null
}
```

**Expected server logs:**
```
✅ [EMAIL SUCCESS] Sent to client via Brevo
✅ [EMAIL SUCCESS] Sent to company via Brevo
```

### 5. Update Production (Render/AWS/etc.)

Go to your deployment platform and update the environment variable:

**For Render:**
1. Go to your service dashboard
2. Settings → Environment
3. Update `BREVO_API_KEY` with your new key
4. Click **Save**
5. The service will auto-redeploy

**For AWS/Heroku/Other:**
Follow your platform's guide for updating environment variables

### 6. Verify on Production

Once deployed, check:
```bash
curl https://your-app-domain.com/api/health
```

Should show:
```json
{
  "status": "ok",
  "hasBrevoKey": true,
  "emailProvider": "Brevo (HTTPS API - Primary)"
}
```

## ⚠️ Important Notes

- **Never commit `.env` to GitHub** - it's excluded in `.gitignore`
- **Never share your API key** in emails, Slack, documentation
- **Keep backups** of active API keys somewhere safe (1Password, etc.)
- **Rotate keys regularly** for security best practices

## If Emails Still Don't Work

1. **Check `.env` has the new key** - no typos
2. **Restart the server** - `npm start`
3. **Check the error message** in server logs
4. **Verify the key is active** at https://app.brevo.com/settings/keys-api/
5. **Check API rate limits** - Brevo has usage limits

## Delete Old Key

Once everything is working with the new key, delete the old exposed key:

1. Go to: https://app.brevo.com/settings/keys-api/
2. Find the old key (marked as deleted/inactive)
3. Click the trash icon
4. Confirm deletion

---

**Once you update the key and test it locally, your email system will be fully functional!**
