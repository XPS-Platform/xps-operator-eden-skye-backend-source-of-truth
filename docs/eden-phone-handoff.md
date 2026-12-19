# Handoff — put Eden on the phone

Give this to whoever has Twilio Console access. Everything in the app is already built.

## What exists

- App: `https://xps-operator.base44.app`
- Voice + SMS endpoint (already written, in the repo): `https://xps-operator.base44.app/api/public-routes/twilio-inbound`
- It answers a call, listens, answers out loud, and keeps the loop going. Every turn is saved as a `Message` row for review.

## Step 0 — publish first (app owner only)

In the Base44 editor, press **Publish** (top of the editor). The voice endpoint does not exist on the published app until this is done. Nothing else in this handoff will work before it.

## Step 1 — point the number at the endpoint

1. Twilio Console → **Phone Numbers** → the business number.
2. **Voice Configuration** → *A call comes in* → **Webhook**.
3. URL: `https://xps-operator.base44.app/api/public-routes/twilio-inbound`
4. Method: **HTTP POST**. Save.
5. Leave the **Messaging** webhook on the same URL, HTTP POST — it already handles SMS and MMS.

## Step 2 — verify

Call the number from a phone.

1. She answers: "Xtreme Polishing Systems. This is Eden. What can I do for you?" Then silence, listening.
2. Say one short sentence. She replies in one or two sentences, then listens again.
3. Say nothing twice. She says "Sorry, I didn't catch that.", then "Still here when you're ready.", then ends the call politely.

Pass = all three. A browser visiting the URL returns `401 {"error":"Invalid signature"}` — that is correct, not a fault.

## Constraints

- Do not create, read out, or change any Twilio credentials. No secrets in this handoff, by design.
- Do not edit the app's TwiML. It lives in `src/routes/api/public-routes/twilio-inbound.js`.
- Inbound voice does **not** need A2P 10DLC. That registration is only for SMS.

## If it fails

| Symptom | Cause | Fix |
| --- | --- | --- |
| "An application error has occurred" on the call | Webhook method is GET, or the app was not published | Method → POST; publish the app |
| 401 on the call | Twilio auth token in the app does not match the account | Re-enter `TWILIO_AUTH_TOKEN` in the app's secrets |
| She speaks but never answers | Speech recognition heard nothing | Check the Twilio call log for `SpeechResult`; try again from a quieter line |
| Twilio rejects the voice name | `Polly.Joanna-Neural` not available on the account | Change `VOICE` to `Polly.Joanna` in the route |
