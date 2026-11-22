import cfg from '../config.js';

let configurationWarningLogged = false;

function isEmailConfigured() {
  const configured = Boolean(cfg.resendApiKey && cfg.emailFrom);
  if (!configured && !configurationWarningLogged) {
    console.warn('Email notifications are disabled: configure RESEND_API_KEY and EMAIL_FROM');
    configurationWarningLogged = true;
  }
  return configured;
}

async function sendEmail({ to, subject, html, text }) {
  if (!isEmailConfigured()) {
    return false;
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.emailFrom,
        to: [to],
        subject,
        html,
        text,
      }),
    });

    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Resend request failed (${response.status}): ${details}`);
    }
    return true;
  } catch (error) {
    console.error('Email notification delivery failed:', error);
    return false;
  }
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
  sendWelcomeEmail,
};
