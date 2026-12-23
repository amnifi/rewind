import nodemailer from "nodemailer";

type Mail = { to: string; subject: string; text: string; html?: string };

const smtpPort = Number(process.env.SMTP_PORT ?? 587);

// No SMTP host (local dev without mail): log the message instead of failing.
const transport = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
    })
  : null;

export async function sendMail({ to, subject, text, html }: Mail) {
  if (!transport) {
    console.info(`[email] to=${to} subject="${subject}"\n${text}`);
    return;
  }
  await transport.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject,
    text,
    html,
  });
}

/** Fire and forget: callers don't wait, and a failed send is only logged. */
export function queueMail(mail: Mail) {
  sendMail(mail).catch((error) => {
    console.error(`[email] failed to send to ${mail.to}`, error);
  });
}
