function createFakeGmail(sentEmails) {
  return {
    users: {
      messages: {
        send: async ({ requestBody }) => {
          const base64 = requestBody.raw
            .replace(/-/g, '+')
            .replace(/_/g, '/');
          const mime = Buffer.from(
            base64 + '='.repeat((4 - base64.length % 4) % 4),
            'base64',
          ).toString('utf8');
          const plainPart = mime.match(
            /Content-Type: text\/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/,
          );
          const encodedText = plainPart?.[1].replace(/\s/g, '') || '';

          sentEmails.push({
            to: [mime.match(/^To: (.+)$/m)?.[1]],
            subject: mime.match(/^Subject: (.+)$/m)?.[1],
            text: Buffer.from(encodedText, 'base64').toString('utf8'),
          });
        },
      },
    },
  };
}

export { createFakeGmail };
