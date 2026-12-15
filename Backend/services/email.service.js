import crypto from 'node:crypto';
import { google } from 'googleapis';
import cfg from '../config.js';

let configurationWarningLogged = false;
let gmailClient;

function isEmailConfigured() {
  const configured = Boolean(
    cfg.googleClientId
    && cfg.googleClientSecret
    && cfg.googleRedirectUri
    && cfg.googleRefreshToken
    && cfg.emailFrom,
  );
  if (!configured && !configurationWarningLogged) {
    console.warn('Email notifications are disabled: configure Gmail OAuth credentials and EMAIL_FROM');
    configurationWarningLogged = true;
  }
  return configured;
}

function getGmailClient() {
  if (!gmailClient) {
    const auth = new google.auth.OAuth2(
      cfg.googleClientId,
      cfg.googleClientSecret,
      cfg.googleRedirectUri,
    );
    auth.setCredentials({ refresh_token: cfg.googleRefreshToken });
    gmailClient = google.gmail({ version: 'v1', auth });
  }
  return gmailClient;
}

function safeHeader(value) {
  const header = String(value);
  if (/[\r\n]/.test(header)) throw new Error('Invalid email header');
  return header;
}

function encodeSubject(subject) {
  const header = safeHeader(subject);
  return /^[\x00-\x7F]*$/.test(header)
    ? header
    : `=?UTF-8?B?${Buffer.from(header, 'utf8').toString('base64')}?=`;
}

function wrapBase64(value) {
  return value.match(/.{1,76}/g)?.join('\r\n') || '';
}

function htmlToText(html) {
  return html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>|<\/(?:div|p|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function createMimeMessage({ from, to, subject, html, text }) {
  const headers = [
    `From: ${safeHeader(from)}`,
    `To: ${safeHeader(to)}`,
    `Subject: ${encodeSubject(subject)}`,
    'MIME-Version: 1.0',
  ];
  const plainText = text ?? (html ? htmlToText(html) : undefined);

  if (html && plainText) {
    const boundary = `pennywise_${crypto.randomUUID()}`;
    return [
      ...headers,
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      wrapBase64(Buffer.from(plainText, 'utf8').toString('base64')),
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      wrapBase64(Buffer.from(html, 'utf8').toString('base64')),
      `--${boundary}--`,
      '',
    ].join('\r\n');
  }

  const content = html || plainText || '';
  const contentType = html ? 'text/html' : 'text/plain';
  return [
    ...headers,
    `Content-Type: ${contentType}; charset="UTF-8"`,
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(Buffer.from(content, 'utf8').toString('base64')),
    '',
  ].join('\r\n');
}

function encodeBase64Url(value) {
  return Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function sendEmailWithGmail(gmail, { from, to, subject, html, text }) {
  try {
    const raw = encodeBase64Url(createMimeMessage({
      from,
      to,
      subject,
      html,
      text,
    }));
    await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw },
    });
    return true;
  } catch (error) {
    console.error('Gmail email delivery failed:', {
      status: error.response?.status,
      code: error.code,
    });
    return false;
  }
}

async function sendEmail({ to, subject, html, text }) {
  if (!isEmailConfigured()) return false;

  return sendEmailWithGmail(getGmailClient(), {
    from: cfg.emailFrom,
    to,
    subject,
    html,
    text,
  });
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

async function sendWelcomeEmail(user) {
  const name = escapeHtml(user.name);
  return sendEmail({
    to: user.email,
    subject: 'Welcome to Personal Expense Tracker',
    html: `<p>Hi ${name},</p><p>Your Personal Expense Tracker account is ready. Start tracking your income, expenses, and budgets whenever you're ready.</p>`,
    text: `Hi ${user.name},\n\nYour Personal Expense Tracker account is ready. Start tracking your income, expenses, and budgets whenever you're ready.`,
  });
}

async function sendBudgetAlertEmail({ user, category, spent, budget, month, year }) {
  const safeCategory = escapeHtml(category);
  const formattedSpent = new Intl.NumberFormat('en', {
    style: 'currency',
    currency: user.currency,
  }).format(spent);
  const formattedBudget = new Intl.NumberFormat('en', {
    style: 'currency',
    currency: user.currency,
  }).format(budget);
  const period = new Intl.DateTimeFormat('en', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
  const subject = `Budget alert: ${category} is at 80%`;
  const text = `You've spent ${formattedSpent} of your ${formattedBudget} ${category} budget for ${period}. This is at least 80% of your monthly budget.`;

  return sendEmail({
    to: user.email,
    subject,
    html: `<p>Hi ${escapeHtml(user.name)},</p><p>You've spent <strong>${formattedSpent}</strong> of your <strong>${formattedBudget}</strong> ${safeCategory} budget for ${period}.</p><p>You've reached at least 80% of this month's budget.</p>`,
    text,
  });
}

export {
  isEmailConfigured,
  sendBudgetAlertEmail,
  sendEmailWithGmail,
  sendWelcomeEmail,
};
