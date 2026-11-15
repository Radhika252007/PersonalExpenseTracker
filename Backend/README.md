# Backend configuration

The API reads its configuration from `Backend/.env`. In addition to the database
and authentication settings, configure these values to send email notifications:

```env
RESEND_API_KEY=your-resend-api-key
EMAIL_FROM=Personal Expense Tracker <verified-sender@example.com>
```

Resend must have the sender address verified. New accounts receive a welcome
email. A budget alert is sent once per category and calendar month when spending
reaches 80% of that category's budget. Budget alerts respect the user's
`budgetAlerts` notification preference. Email delivery failures are logged and
do not fail registration or transaction requests.
