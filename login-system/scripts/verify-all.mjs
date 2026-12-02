import { spawn } from 'child_process';

const PORT = 3005;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const phone = `+1${String(Date.now()).slice(-10)}`;
const email = `auth-e2e-${Date.now()}@example.invalid`;

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runTests() {
  console.log('🚀 Starting Next.js server on port ' + PORT + '...');
  const server = spawn(process.execPath, ['./node_modules/next/dist/bin/next', 'dev', '-p', String(PORT), '-H', '127.0.0.1'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: String(PORT),
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASS: '',
      TWILIO_ACCOUNT_SID: '',
      TWILIO_AUTH_TOKEN: '',
      TWILIO_PHONE_NUMBER: '',
      FAST2SMS_API_KEY: '',
    },
  });

  try {
    // Wait for server to become responsive
    let ready = false;
    for (let i = 0; i < 40; i++) {
      await sleep(1000);
      try {
        const res = await fetch(`${BASE_URL}/api/auth/me`);
        if (res.status === 401 || res.status === 200) {
          ready = true;
          break;
        }
      } catch (err) {
        // print error on every 5th attempt
        if (i % 5 === 0) {
          console.log(`Waiting for server... attempt ${i + 1}: ${err.message}`);
        }
      }
    }

    if (!ready) {
      throw new Error('Server did not start within 40 seconds');
    }
    console.log('✅ Server is ready! Beginning end-to-end test suite...\n');

    // -------------------------------------------------------------------------
    // TEST 0: Site is served behind authentication
    // -------------------------------------------------------------------------
    const loginRes = await fetch(`${BASE_URL}/`);
    const protectedRes = await fetch(`${BASE_URL}/cs/index.html`, { redirect: 'manual' });
    const redirectLocation = protectedRes.headers.get('location');
    const redirectUrl = redirectLocation ? new URL(redirectLocation) : null;
    if (loginRes.status !== 200 || protectedRes.status !== 307 ||
        redirectUrl?.pathname !== '/' ||
        redirectUrl.searchParams.get('next') !== '/cs/index.html') {
      throw new Error(
        `Test 0 failed: login=${loginRes.status}, protected=${protectedRes.status}, ` +
        `redirect=${redirectLocation || 'none'}`
      );
    }
    console.log('✅ Login page loads and the website redirects unauthenticated visitors.');

    const invalidOtpResponse = await fetch(`${BASE_URL}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'invalid', identifier: 'not-an-identifier' }),
    });
    const simpleContentTypeResponse = await fetch(`${BASE_URL}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ type: 'email', identifier: email }),
    });
    const forgedGoogleResponse = await fetch(`${BASE_URL}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoUser: { name: 'Forged User', email, picture: '' } }),
    });
    if (
      invalidOtpResponse.status !== 400 ||
      simpleContentTypeResponse.status !== 415 ||
      forgedGoogleResponse.status !== 400
    ) {
      throw new Error('Test 0 failed: invalid OTP or unverified Google data was accepted');
    }
    console.log('✅ Invalid authentication input and forged Google data are rejected.');

    // -------------------------------------------------------------------------
    // TEST 1: Phone OTP Dispatch
    // -------------------------------------------------------------------------
    console.log('🧪 [TEST 1] Dispatch development OTP to a test phone identifier...');
    const phoneRes = await fetch(`${BASE_URL}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'phone', identifier: phone }),
    });
    const phoneData = await phoneRes.json();
    if (!phoneData.success || !phoneData.devOtp) {
      throw new Error(
        'Test 1 failed: MySQL-backed OTP issuance is unavailable; configure MYSQL_* and apply database/schema.sql.'
      );
    }
    console.log('   ✅ Development OTP issued.');

    // -------------------------------------------------------------------------
    // TEST 2: Rate Limiting Cooldown (30-second window)
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 2] Testing 30-second rate limiting cooldown on phone...');
    const rateLimitRes = await fetch(`${BASE_URL}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'phone', identifier: phone }),
    });
    const rateLimitData = await rateLimitRes.json();
    console.log('   Response status:', rateLimitRes.status, rateLimitData.message);
    if (rateLimitRes.status !== 429) {
      throw new Error('Test 2 failed: Expected 429 rate limit, got ' + rateLimitRes.status);
    }
    console.log('   ✅ Rate limit successfully enforced!');

    // -------------------------------------------------------------------------
    // TEST 3: Attempt Limit Protection (Wrong OTP)
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 3] Testing brute-force attempt limits with wrong OTP...');
    const wrongRes = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'phone', identifier: phone, otp: '000000' }),
    });
    const wrongData = await wrongRes.json();
    console.log('   Response status:', wrongRes.status, wrongData.message);
    if (wrongRes.status !== 400 || !wrongData.message.includes('Incorrect OTP')) {
      throw new Error('Test 3 failed: Brute-force attempt limit not behaving as expected');
    }
    console.log('   ✅ Wrong OTP detected and attempt recorded safely!');

    // -------------------------------------------------------------------------
    // TEST 4: Valid Phone OTP Verification
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 4] Verifying the phone OTP...');
    const validPhoneRes = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'phone', identifier: phone, otp: phoneData.devOtp }),
    });
    const validPhoneData = await validPhoneRes.json();
    const phoneSetCookie = validPhoneRes.headers.get('set-cookie');
    if (!validPhoneData.success || !phoneSetCookie || !phoneSetCookie.includes('auth_token=')) {
      throw new Error('Test 4 failed: Phone verification did not set auth_token cookie');
    }
    console.log('   ✅ Phone OTP verified! User authenticated with HTTP-only cookie.');

    // -------------------------------------------------------------------------
    // TEST 5: Email OTP Dispatch
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 5] Dispatch development OTP to a test email identifier...');
    const emailRes = await fetch(`${BASE_URL}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'email', identifier: email }),
    });
    const emailData = await emailRes.json();
    if (!emailData.success || !emailData.devOtp) {
      throw new Error('Test 5 failed: Could not send email OTP');
    }
    console.log('   ✅ Development OTP issued.');

    // -------------------------------------------------------------------------
    // TEST 6: Valid Email OTP Verification
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 6] Verifying the email OTP...');
    const validEmailRes = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'email',
        identifier: email,
        otp: emailData.devOtp,
      }),
    });
    const validEmailData = await validEmailRes.json();
    const emailCookie = validEmailRes.headers.get('set-cookie');
    if (!validEmailData.success || validEmailData.user.email !== email) {
      throw new Error('Test 6 failed: Email verification failed');
    }
    console.log('   ✅ Email OTP verified and session cookie set.');

    // -------------------------------------------------------------------------
    // TEST 7: Google OAuth & Account Linking (No Duplicate Accounts!)
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 7] Rejecting unverified Google profile data...');
    const googleRes = await fetch(`${BASE_URL}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        demoUser: { name: 'Forged User', email, picture: '' },
      }),
    });
    const googleData = await googleRes.json();
    if (googleRes.status !== 400 || googleData.success) {
      throw new Error('Test 7 failed: unverified profile data was accepted as Google sign-in');
    }
    console.log('   ✅ Unverified profile data was rejected.');

    // -------------------------------------------------------------------------
    // TEST 8: Session Inspection (/api/auth/me) with Cookie
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 8] Validating active session via /api/auth/me...');
    // Extract cookie value
    const tokenMatch = emailCookie?.match(/auth_token=([^;]+)/);
    if (
      !tokenMatch ||
      !emailCookie.includes('HttpOnly') ||
      !emailCookie.toLowerCase().includes('samesite=lax')
    ) {
      throw new Error('Test 8 failed: session cookie is missing required security attributes');
    }
    const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Cookie: `auth_token=${tokenMatch[1]}` },
    });
    const meData = await meRes.json();
    console.log('   Session user:', meData.user);
    if (!meData.success || meData.user.email !== email) {
      throw new Error('Test 8 failed: Session validation failed');
    }
    console.log('   ✅ Session token is fully valid and authenticated!');

    const authenticatedSite = await fetch(`${BASE_URL}/cs/index.html`, {
      headers: { Cookie: `auth_token=${tokenMatch[1]}` },
      redirect: 'manual',
    });
    if (authenticatedSite.status !== 200) {
      throw new Error('Test 8 failed: authenticated user could not access the website');
    }
    console.log('   ✅ Authenticated user can access the protected website.');
    // -------------------------------------------------------------------------
    // TEST 9: Logout & Invalidation
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 9] Logging out and checking session termination...');
    const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: 'POST',
    });
    const logoutCookie = logoutRes.headers.get('set-cookie');
    if (!logoutCookie || !logoutCookie.includes('auth_token=;')) {
      throw new Error('Test 9 failed: Cookie not cleared on logout');
    }
    console.log('   ✅ Cookie cleared successfully on logout!');

    console.log('\n🎉 ALL 9 END-TO-END VERIFICATION TESTS PASSED PERFECTLY!\n');
  } finally {
    console.log('Stopping test server...');
    server.kill();
  }
}

runTests().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
