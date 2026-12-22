# D002 SMS onboarding (prepared; activation blocked)

The user selected email + password as the account identifier and SMS OTP for phone verification instead of SMTP. The code supports a pending password session, a phone-change OTP request, and re-reading the authenticated identity after OTP verification. No browser session may read customer data until the returned phone is confirmed, and the database separately requires the SMS readiness gate.

## Configuration before enabling
1. Identify the existing Bulk SMS provider and approved usage limits. Do not select or purchase a provider implicitly.
2. Configure a supported Supabase SMS provider or signed Send SMS Auth hook for this verified project; store credentials only in provider/secret configuration. Turn on phone confirmations; do not allow phone auto-confirmation.
3. For email/password with SMS-only initial verification, configure the email auth settings deliberately; email is a login identifier, not proof of email ownership. Do not open public signup until these settings and SMS rate limits are reviewed. Retain strong password and abuse controls.
4. Verify real signup and resumed login, correct and incorrect OTP, replay/expiry, duplicate phone/account, identity match, rate limits, provider failure, private-data denial before verification, sign-out, secure recovery, and the full customer dashboard flow with a consenting test account. Test-only codes and mocks do not satisfy readiness.
5. Provision the separately approved Founder account only after identity and phone ownership verification; bind its actual user ID, not user metadata or email claims. Test actual AAL2 MFA. Founder is not currently provisioned.
6. Only after all gates pass, update the private database SMS readiness flag and public UI configuration in a controlled release. Never turn them on merely because the code exists.

## Evidence and limits
- `dashboard/api.mjs`: signup, password session, phone OTP request and OTP check guarded by `smsOnboardingEnabled`; no OTP, password or bearer token stored in browser storage. No automatic resend.
- `dashboard/dashboard.mjs`: registration and OTP screens, hidden until readiness. 
- `db/sms-auth-gate.sql`: mandatory database-side phone and readiness check.
- `tests/sms-onboarding.test.mjs`: locked provider makes no request; successful synthetic flow requires same verified account and number; wrong account rejected.
- Password recovery and production MFA enrollment still require a verified provider and implementation/acceptance review. The user has not supplied the SMS provider name. No actual SMS was sent in these tests.

Official references: https://supabase.com/docs/guides/auth/phone-login/update-phone-number and https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook.
