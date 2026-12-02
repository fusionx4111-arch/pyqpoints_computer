import { randomInt } from 'node:crypto';
import nodemailer from 'nodemailer';

const host = process.env.SMTP_HOST?.trim();
const port = Number(process.env.SMTP_PORT || '587');
const user = process.env.SMTP_USER?.trim();
const pass = process.env.SMTP_PASS;
const recipient = process.env.TEST_EMAIL_TO?.trim();

if (!host || !user || !pass || !recipient || !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and TEST_EMAIL_TO to run this test.');
  process.exitCode = 1;
} else {
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  try {
    console.log('Verifying SMTP connection...');
    await transporter.verify();
    console.log('SMTP credentials verified.');

    const testOtp = String(randomInt(100000, 1000000));
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || user,
      to: recipient,
      subject: 'SMTP test message',
      text: `This is a test message. Verification code: ${testOtp}`,
    });

    console.log('Test message sent:', info.messageId);
  } catch (error) {
    console.error('SMTP test failed:', error instanceof Error ? error.message : 'Unknown SMTP error');
    process.exitCode = 1;
  } finally {
    transporter.close();
  }
}
