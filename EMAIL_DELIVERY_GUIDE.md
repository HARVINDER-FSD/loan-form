# Email Delivery Troubleshooting Guide

## 🔴 Problem: Emails Sent But Not Received

**What we see:**
```
✅ [EMAIL SUCCESS] Sent to client via Brevo - ID: <messageid>
✅ [EMAIL SUCCESS] Sent to company via Brevo - ID: <messageid>
```

**But:** Email doesn't appear in inbox ❌

---

## 🔍 Step 1: Check Spam Folder (FIRST!)

This is the #1 reason emails don't appear.

### Gmail:
1. Go to your **Gmail inbox**
2. Click **"More"** → **"All Mail"** (or search for sender)
3. Look in **Spam** folder
4. Look in **Promotions** tab
5. Look in **Trash** (just in case)

### Why it happens:
- Gmail flags emails from unfamiliar senders as spam
- Brevo is a third-party service
- Personal Gmail accounts have stricter filters

### How to fix:
1. **Find the email** in Spam folder
2. Click **"Not Spam"** button
3. This trains Gmail to accept future emails

---

## ✅ Step 2: Try These Quick Fixes

### Fix #1: Add Sender to Contacts
1. In Gmail, click **Contacts** (left sidebar)
2. Create new contact:
   - Name: `Loan Hub`
   - Email: `reacherdoon@gmail.com`
3. Save
4. Send another test email

### Fix #2: Whitelist the Sender
1. In Gmail settings, go to **Filters and Blocked Addresses**
2. Create filter:
   - From: `reacherdoon@gmail.com`
   - Apply label: `Loan Hub` (or none)
   - Skip spam: ✅ Check this
3. Create filter

### Fix #3: Check Email Headers
1. Open any test email from Brevo (in spam)
2. Click **Show original**
3. Look for:
   - `Delivered-To:` - Should be your email
   - `From:` - Should be reacherdoon@gmail.com
   - `SPF:` - Look for pass/fail
   - `DKIM:` - Look for pass/fail

---

## 🚀 Step 3: Verify Domain (Recommended)

For production, you should **verify a custom domain** in Brevo.

### Why it matters:
- Emails from custom domains have better deliverability
- Personal Gmail accounts trigger spam filters
- Most professional email is from company domains

### How to set up:

#### Option A: If you have a domain (best)
1. Go to: https://app.brevo.com/settings/senders/
2. Click **"Add a sender"**
3. Enter your domain (e.g., `yourcompany.com`)
4. Add SPF record to your DNS:
   ```
   v=spf1 sendingservice=brevo ~all
   ```
5. Add DKIM record (Brevo will show you the values)
6. Wait for verification (usually 10-30 minutes)

#### Option B: If you only have Gmail
Stick with Gmail but:
1. Add to Brevo as verified sender
2. Users should mark as "not spam"
3. This is temporary - consider getting a domain later

---

## 🧪 Step 4: Test with Different Recipient

This helps identify if it's a Gmail-specific issue.

### Test recipients:
1. **Your Outlook account** (if you have one)
2. **Your hotmail** account (if you have one)
3. **Yahoo mail** account
4. **Another Gmail address** you own
5. **Professional email** (work email)

### Expected results:
- If email arrives in some but not others → Gmail spam filter issue
- If email never arrives → Brevo configuration problem
- If email always arrives → Your Gmail is filtering it

---

## 🔧 Step 5: Check Brevo Configuration

### Verify sender is registered:
1. Go to: https://app.brevo.com/settings/senders/
2. Look for `reacherdoon@gmail.com`
3. Check if it's **"Verified"** or **"Pending"**

### If not verified:
1. Brevo will send a verification email to your Gmail
2. Click the link in that email
3. Wait for verification (usually instant)

### If verified but emails still not arriving:
1. Check **Sending Domain** in settings
2. Make sure SPF/DKIM records are correct
3. Contact Brevo support: https://help.brevo.com/

---

## 📊 Brevo Email Logs

### Check if Brevo actually sent the email:

1. Go to: https://app.brevo.com/transactional/logs/
2. Search for the recipient email or message ID
3. Look for status:
   - 🟢 **Delivered** - Email reached Gmail's server
   - 🟡 **Soft bounce** - Temporary delivery issue
   - 🔴 **Hard bounce** - Invalid email address
   - ⚠️ **Spam** - Gmail marked as spam
   - ⏳ **Pending** - Still being processed

### Message ID from server:
```
<202612060801.31039683205@smtp-relay.mailin.fr>
```
Use this to track the email in Brevo logs.

---

## 💡 Best Solutions (In Order)

| Priority | Solution | Difficulty | Result |
|----------|----------|-----------|--------|
| 1 | Check spam folder | ⭐ Easy | Might find it |
| 2 | Add to contacts | ⭐ Easy | Improves delivery |
| 3 | Whitelist sender | ⭐ Easy | Should fix it |
| 4 | Test different email | ⭐⭐ Easy | Diagnose issue |
| 5 | Verify domain in Brevo | ⭐⭐ Medium | Long-term solution |
| 6 | Use custom domain | ⭐⭐⭐ Hard | Professional setup |

---

## 🎯 For Production (What to do)

### Minimum (get it working now):
1. ✅ Check spam folder
2. ✅ Add sender to contacts
3. ✅ Whitelist sender
4. ✅ Test multiple times

### Recommended (before going live):
1. ✅ Set up custom domain
2. ✅ Verify domain in Brevo
3. ✅ Add SPF/DKIM records
4. ✅ Test with multiple recipients
5. ✅ Monitor Brevo logs

### Professional (best practice):
1. ✅ Use company domain for emails
2. ✅ Monitor sending reputation
3. ✅ Track bounce rates
4. ✅ Adjust sending based on feedback
5. ✅ Set up email authentication

---

## 🆘 If Still Not Working

### Try this test:

**Server code test:**
```javascript
async function sendTestEmail() {
  const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      sender: { name: 'Test', email: 'your-email@example.com' },
      to: [{ email: 'your-email@example.com' }],
      subject: 'Test Email',
      htmlContent: '<p>Test</p>',
      textContent: 'Test'
    })
  });

  const data = await resp.json();
  console.log('Response:', data);
  
  // Go to https://app.brevo.com/transactional/logs/
  // Search for this message ID
  console.log('Message ID:', data.messageId);
}
```

### Contact Support:
- **Brevo Support:** https://help.brevo.com/
- **Gmail Help:** https://support.google.com/mail/
- **Our server logs:** Check `server/` directory for detailed logs

---

## 📝 Summary

**Most likely cause:** Gmail spam filter
**Quick fix:** Check spam folder + whitelist sender
**Long-term fix:** Verify domain in Brevo
**Best practice:** Use custom domain for production

**Next steps:**
1. Check your spam folder now
2. Click "Not Spam" on the test email
3. Try sending another email
4. It should arrive in inbox this time

---

**Still stuck?** Create a test with different email providers to identify the pattern!
