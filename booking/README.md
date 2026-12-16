# Booking preview

Use Node 24 and run `npm ci` here. Start with `MODE=preview PORT=3172 node server.mjs`, then visit http://localhost:3172/booking/#book. Use fictional data only. Run `node check.mjs` against a fresh preview. Preview mode returns the reviewer token to the client for testing and simulates payments in memory. Never deploy it for real bookings.

Sandbox mode requires MODE=sandbox, PUBLIC_URL (HTTPS), STRIPE_SECRET_KEY (test), STRIPE_WEBHOOK_SECRET and REVIEW_TOKEN. Keep all credentials outside Git. Forward checkout.session.completed to /booking/webhook. This version queues email records only. Live operation still requires persistent server hosting, mail delivery, validated live Stripe configuration and end-to-end testing.
