import { db } from '@learnsphere/db';
import * as schema from '@learnsphere/db/schema';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { authSecret } from '../config.js';
import { emailService } from '../modules/notifications/services/email-service.js';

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
        message: 'We received a request to reset your password. Click the button below to choose a new password.',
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
    async sendVerificationEmail({ user, url }) {
      const { html, text } = emailService.buildNotificationEmail({
        userName: user.name || user.email,
        title: 'Verify your email address',
        message: 'Welcome to LearnSphere! Please verify your email address to activate all features.',
        actionUrl: url,
        actionLabel: 'Verify Email',
      });
      await emailService.sendEmail({
        to: user.email,
        subject: 'Verify your LearnSphere email address',
        html,
        text,
      });
    },
  },
  secret: authSecret,
});

export type AuthInstance = typeof auth;
