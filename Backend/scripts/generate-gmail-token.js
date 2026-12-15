import { createServer } from 'node:http';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { google } from 'googleapis';

dotenv.config();

const LOCAL_REDIRECT_URI = 'http://localhost:3000/oauth2callback';
const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI } = process.env;

if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
  console.error('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Backend/.env first.');
  process.exitCode = 1;
} else if (GOOGLE_REDIRECT_URI !== LOCAL_REDIRECT_URI) {
  console.error(`Set GOOGLE_REDIRECT_URI to ${LOCAL_REDIRECT_URI} in Backend/.env first.`);
  process.exitCode = 1;
} else {
  const state = crypto.randomBytes(32).toString('hex');
  const oauth2Client = new google.auth.OAuth2(
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    LOCAL_REDIRECT_URI,
  );
  const authorizationUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [GMAIL_SCOPE],
    state,
  });
  let handlingCallback = false;

  const server = createServer(async (request, response) => {
    const callbackUrl = new URL(request.url, LOCAL_REDIRECT_URI);
    if (request.method !== 'GET' || callbackUrl.pathname !== '/oauth2callback') {
      response.writeHead(404).end('Not found');
      return;
    }

    if (handlingCallback) {
      response.writeHead(409).end('Authorization callback already handled');
      return;
    }
    handlingCallback = true;

    const returnedState = callbackUrl.searchParams.get('state') || '';
    const received = Buffer.from(returnedState);
    const expected = Buffer.from(state);
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
      response.writeHead(400).end('Invalid OAuth state. You can close this page.');
      console.error('OAuth state validation failed; no token was requested.');
      server.close();
      return;
    }

    const code = callbackUrl.searchParams.get('code');
    if (callbackUrl.searchParams.has('error') || !code) {
      response.writeHead(400).end('Authorization was not completed. You can close this page.');
      console.error('Google authorization was not completed; no token was requested.');
      server.close();
      return;
    }

    try {
      const { tokens } = await oauth2Client.getToken(code);
      if (!tokens.refresh_token) {
        throw new Error('Google did not return a refresh token.');
      }

      response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Authorization complete. You can close this page and return to the terminal.');
      console.log('Store this value securely as GOOGLE_REFRESH_TOKEN in Render:');
      console.log(tokens.refresh_token);
    } catch {
      response.writeHead(500).end('Could not complete authorization. Check the terminal output.');
      console.error('Could not exchange the authorization code for a refresh token.');
      process.exitCode = 1;
    } finally {
      server.close();
    }
  });

  server.on('error', () => {
    console.error('Could not start the local OAuth callback server on port 3000.');
    process.exitCode = 1;
  });
  server.listen(3000, '127.0.0.1', () => {
    console.log('Open this URL in your browser and authorize the application:');
    console.log(authorizationUrl);
  });
}
