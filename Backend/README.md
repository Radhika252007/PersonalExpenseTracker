# Backend configuration

The API reads its configuration from `Backend/.env`. The same values must be
added to the Render web service's environment settings:

```env
GOOGLE_CLIENT_ID=your-oauth-client-id
GOOGLE_CLIENT_SECRET=your-oauth-client-secret
GOOGLE_REDIRECT_URI=http://localhost:3000/oauth2callback
GOOGLE_REFRESH_TOKEN=your-generated-refresh-token
EMAIL_FROM=Pennywise <your-gmail-address@gmail.com>
```

`EMAIL_FROM` must be the Gmail account used to authorize the application, or a
send-as alias configured for that account. The backend uses Gmail API over
HTTPS with the `gmail.send` scope. OAuth tokens and client credentials are
server-side only; never put them in frontend environment variables or source
control.

## Enable Gmail sending

1. In Google Cloud Console, create/select a project and enable the **Gmail API**.
2. Configure the OAuth consent screen. Set the app audience as needed and add
   your Gmail account as a test user while the app is in Testing.
3. Create an OAuth client ID of type **Web application** and add this exact
   authorized redirect URI: `http://localhost:3000/oauth2callback`.
4. Put the client ID, client secret, and redirect URI in `Backend/.env`. Keep
   `GOOGLE_REDIRECT_URI` exactly as shown above for local token generation.
5. From `Backend`, run `npm run gmail:token` and open the printed Google
   authorization URL. Sign in as the sender account and approve access. The
   one-time local callback validates OAuth state and prints the refresh token
   only in your terminal. Copy it to Render as `GOOGLE_REFRESH_TOKEN`; do not
   share it or commit it.
6. Add all five environment variables to Render and redeploy. Render does not
   need a public OAuth callback route; the callback server exists only in the
   local token-generation script.

For an external consent screen left in **Testing**, Google refresh tokens for
Gmail scopes expire after seven days. For ongoing Render use, publish the
consent application and complete any Google verification requirements, or
expect to generate and replace the refresh token periodically.

The backend sends welcome emails after registration and budget alerts when a
user reaches the existing budget threshold. Delivery failures are logged
without failing registration or transaction requests. This backend currently
does not implement registration verification or password-reset email flows.

To test actual delivery, register a test account whose address differs from
the sender account and confirm it receives the welcome message. Then trigger a
budget threshold alert with email notifications enabled. Check the Render
service logs for provider failures; never log or share OAuth tokens.
