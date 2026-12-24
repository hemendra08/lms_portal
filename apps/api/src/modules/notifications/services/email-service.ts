import type { FastifyBaseLogger } from 'fastify';

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
  metadata?: Record<string, unknown> | undefined;
  logger?: FastifyBaseLogger | undefined;
}

export interface SendEmailResult {
  success: boolean;
  messageId?: string | undefined;
  previewUrl?: string | undefined;
  error?: string | undefined;
}

/**
 * Reusable Email Delivery Service
 *
 * In development / test mode: logs clean, structured JSON previews without external network calls.
 * In production: ready for SMTP / transactional provider when configured.
 * Non-Fatal: never throws or rolls back parent database transactions.
 */
class EmailService {
  async sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
    try {
      const resendApiKey = process.env.RESEND_API_KEY;
      const emailFrom = process.env.EMAIL_FROM || 'LearnSphere <onboarding@resend.dev>';
      const isTestEnv = process.env.NODE_ENV === 'test';

      // Use Resend API whenever RESEND_API_KEY is configured outside of automated tests
      if (!isTestEnv && resendApiKey) {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: emailFrom,
            to: [options.to],
            subject: options.subject,
            html: options.html,
            text: options.text,
          }),
        });

        const data = (await res.json()) as { id?: string; message?: string };
        if (!res.ok) {
          const errMsg = data?.message || `Resend API error (${res.status})`;
          options.logger?.error(
            { status: res.status, to: options.to, errMsg },
            '[EmailService] Resend failed',
          );
          return { success: false, error: errMsg };
        }

        options.logger?.info(
          { messageId: data.id, to: options.to },
          '[EmailService] Sent via Resend',
        );
        return {
          success: true,
          messageId: data.id,
        };
      }

      // Local development (without RESEND_API_KEY) & test environment preview logger
      const previewLog = {
        event: 'EMAIL_DISPATCHED_PREVIEW',
        to: options.to,
        subject: options.subject,
        textPreview: options.text.substring(0, 200),
        timestamp: new Date().toISOString(),
        metadata: options.metadata || {},
      };

      if (options.logger) {
        options.logger.info(previewLog, '[EmailService] Local Email Preview Dispatched');
      } else {
        process.stdout.write(
          `[EmailService Preview] TO: ${options.to} | SUBJECT: "${options.subject}" | MESSAGE: ${options.text.substring(0, 300)}\n`,
        );
      }

      return {
        success: true,
        messageId: `dev-msg-${Date.now()}`,
        previewUrl: `http://localhost:3000/api/dev/emails/preview?to=${encodeURIComponent(options.to)}`,
      };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      if (options.logger) {
        options.logger.error({ err, to: options.to }, '[EmailService] Failed to deliver email');
      }
      return {
        success: false,
        error: errorMessage,
      };
    }
  }

  /**
   * Escapes dynamic text before embedding into HTML email bodies
   */
  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Standardized notification email template builder
   */
  buildNotificationEmail(params: {
    userName: string;
    title: string;
    message: string;
    actionUrl?: string | undefined;
    actionLabel?: string | undefined;
  }): { html: string; text: string } {
    const safeActionUrl = (() => {
      if (!params.actionUrl) return undefined;
      try {
        const parsed = new URL(params.actionUrl);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
          ? parsed.toString()
          : undefined;
      } catch {
        return undefined;
      }
    })();

    const text = `Hello ${params.userName},\n\n${params.title}\n${params.message}\n\n${
      safeActionUrl ? `Visit: ${safeActionUrl}\n\n` : ''
    }— LearnSphere LMS Team`;

    const htmlTitle = this.escapeHtml(params.title);
    const htmlUserName = this.escapeHtml(params.userName);
    const htmlMessage = this.escapeHtml(params.message).replace(/\r?\n/g, '<br />');
    const htmlActionLabel = this.escapeHtml(params.actionLabel || 'View in LearnSphere');
    const htmlActionUrl = safeActionUrl ? this.escapeHtml(safeActionUrl) : undefined;

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="color: #1e293b; margin-top: 0;">${htmlTitle}</h2>
        <p style="color: #475569; font-size: 16px; line-height: 1.5;">Hello ${htmlUserName},</p>
        <p style="color: #475569; font-size: 16px; line-height: 1.5;">${htmlMessage}</p>
        ${
          htmlActionUrl
            ? `<div style="margin: 24px 0;">
                <a href="${htmlActionUrl}" style="background-color: #2563eb; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; display: inline-block;">
                  ${htmlActionLabel}
                </a>
              </div>`
            : ''
        }
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="color: #94a3b8; font-size: 12px;">This is an automated notification from LearnSphere LMS. Manage your preferences in your account settings.</p>
      </div>
    `;

    return { html, text };
  }
}

export const emailService = new EmailService();
