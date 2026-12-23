import { db } from '@learnsphere/db';
import * as schema from '@learnsphere/db/schema';
import { type BetterAuthPlugin, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins';
import { authSecret } from '../config.js';
import { emailService } from '../modules/notifications/services/email-service.js';

const emailOtpPlugin: BetterAuthPlugin = emailOTP({
  otpLength: 6,
  expiresIn: 600,
  sendVerificationOnSignUp: true,
  overrideDefaultEmailVerification: true,
  async sendVerificationOTP({ email, otp, type }) {
    const isReset = type === 'forget-password';
    const title = isReset
      ? 'Your LearnSphere password reset code'
      : 'Your LearnSphere verification code';
    const message = isReset
      ? `Use this 6-digit code to reset your password: ${otp}. It expires in 10 minutes.`
      : `Use this 6-digit code to verify your email address: ${otp}. It expires in 10 minutes.`;

    const { html, text } = emailService.buildNotificationEmail({
      userName: email,
      title,
      message,
    });

    await emailService.sendEmail({
      to: email,
      subject: title,
      html,
      text,
      metadata: { type },
    });
  },
});

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:4000',
  trustedOrigins: [
    ...(process.env.CLIENT_URL ? [process.env.CLIENT_URL.replace(/\/+$/, '')] : []),
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL.replace(/\/+$/, '')] : []),
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ],
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: process.env.REQUIRE_EMAIL_VERIFICATION === 'true',
    async sendResetPassword({ user, url }) {
      const { html, text } = emailService.buildNotificationEmail({
        userName: user.name || user.email,
        title: 'Reset your LearnSphere password',
        message:
          'We received a request to reset your password. Click the button below to choose a new password.',
        actionUrl: url,
        actionLabel: 'Reset Password',
      });
      await emailService.sendEmail({
        to: user.email,
        subject: 'Reset your LearnSphere password',
        html,
        text,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
  },
  secret: authSecret,
  plugins: [emailOtpPlugin],
});

export type AuthInstance = typeof auth;
