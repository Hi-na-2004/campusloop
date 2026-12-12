import nodemailer from 'nodemailer';
import { env, isProd } from './env.js';
import { logger } from '../utils/logger.js';
import { AppError } from '../utils/AppError.js';

const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null;

export async function sendOtpEmail(to, otp) {
  if (!transporter) {
    if (isProd) {
      throw new AppError(503, 'Email sign-up is turned off on this server. Use "Try live demo" on the login page.');
    }
    logger.info(`[DEV] SMTP not configured. OTP for ${to}: ${otp}`);
    return;
  }
  try {
    await transporter.sendMail({
      from: env.EMAIL_FROM,
      to,
      subject: `Your CampusLoop code: ${otp}`,
      text: `Your CampusLoop verification code is ${otp}. It expires in 5 minutes.\n\nIf you did not sign up, ignore this email.`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:420px">
        <h2 style="margin:0 0 12px">Verify your college email</h2>
        <p>Enter this code in CampusLoop. It expires in 5 minutes.</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:700;margin:16px 0">${otp}</p>
        <p style="color:#666">If you did not sign up, you can ignore this email.</p></div>`,
    });
  } catch (err) {
    logger.error('failed to send OTP email:', err.message);
    throw new AppError(502, 'We could not send the verification email. Try again in a moment.');
  }
}
