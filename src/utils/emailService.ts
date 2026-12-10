import { Order, OrderEmailLinkItem, OrderEmailLog } from '../types';
import { formatAccessDurationLabel, formatMalaysiaDateTime } from './accessControl';

export interface EmailEnvConfig {
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_WEBHOOK_URL?: string;
  EMAIL_WEBHOOK_SECRET?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function validateEmailWebhookUrl(rawUrl: string | undefined): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getConfiguredEmailProvider(env: EmailEnvConfig): {
  configured: boolean;
  provider: 'resend' | 'webhook' | 'unconfigured';
  emailFrom: string;
} {
  const resendKey = String(env.RESEND_API_KEY || '').trim();
  const webhookUrl = validateEmailWebhookUrl(env.EMAIL_WEBHOOK_URL);
  const emailFrom = String(env.EMAIL_FROM || '').trim() || 'JomGame PWA <onboarding@resend.dev>';

  if (resendKey) {
    return { configured: true, provider: 'resend', emailFrom };
  }
  if (webhookUrl) {
    return { configured: true, provider: 'webhook', emailFrom };
  }
  return { configured: false, provider: 'unconfigured', emailFrom };
}

export function buildPurchaseEmailContent(params: {
  order: Order;
  links: OrderEmailLinkItem[];
  expiresAt: string;
  durationMinutes: number;
}): { subject: string; htmlBody: string; textBody: string } {
  const { order, links, expiresAt, durationMinutes } = params;
  const durationLabel = formatAccessDurationLabel(durationMinutes);
  const expiryDisplay = formatMalaysiaDateTime(expiresAt);

  const subject = `Pautan Khas Game PWA Anda (#${order.orderId}) — Sah ${durationLabel}`;

  const linksHtml = links
    .map(
      item => `
      <div style="margin:14px 0;padding:16px;border-radius:12px;background:#0f172a;border:1px solid #334155;">
        <div style="font-size:15px;font-weight:700;color:#ffffff;margin-bottom:6px;">${escapeHtml(item.gameTitle)}</div>
        <div style="font-size:12px;color:#94a3b8;margin-bottom:12px;">
          Kunci Lesen: <code style="color:#34d399;font-family:monospace;font-weight:700;">${escapeHtml(item.licenseKey)}</code>
        </div>
        <a href="${escapeHtml(item.url)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#4f46e5;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;">
          Buka &amp; Main Game PWA Sekarang
        </a>
        <div style="margin-top:10px;font-size:11px;color:#cbd5e1;word-break:break-all;">
          Pautan khas anda: <span style="color:#818cf8;">${escapeHtml(item.url)}</span>
        </div>
      </div>`
    )
    .join('\n');

  const htmlBody = `<!doctype html>
<html lang="ms">
  <body style="margin:0;padding:24px;background:#020617;color:#e2e8f0;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:600px;margin:0 auto;background:#090d16;border:1px solid #1e293b;border-radius:16px;padding:28px;">
      <div style="font-size:18px;font-weight:800;color:#ffffff;margin-bottom:4px;">JomGame PWA Malaysia</div>
      <div style="font-size:12px;color:#818cf8;margin-bottom:20px;">Pengesahan Pembayaran &amp; Pautan Akses Khas</div>

      <p style="font-size:14px;line-height:1.6;color:#e2e8f0;">Hai <strong>${escapeHtml(order.customerName)}</strong>,</p>
      <p style="font-size:13px;line-height:1.6;color:#cbd5e1;">
        Terima kasih atas pembelian anda! Pembayaran untuk pesanan <strong style="color:#ffffff;">${escapeHtml(order.orderId)}</strong>
        ${order.toyyibRefNo ? `(Ruj: ${escapeHtml(order.toyyibRefNo)})` : ''} telah berjaya disahkan.
      </p>

      <div style="margin:18px 0;padding:14px 16px;border-radius:10px;background:#451a03;border:1px solid #b45309;color:#fde68a;font-size:12px;line-height:1.5;">
        <strong>Tempoh Akses Pautan Khas:</strong> ${escapeHtml(durationLabel)}<br />
        <strong>Akses Tamat Pada:</strong> ${escapeHtml(expiryDisplay)} (Waktu Malaysia)<br />
        Pautan di bawah hanya sah sepanjang tempoh tersebut dan akan dikunci secara automatik selepas tamat tempoh.
      </div>

      ${linksHtml}

      <p style="margin-top:22px;font-size:11px;color:#64748b;line-height:1.5;">
        Emel ini dijana secara automatik untuk ${escapeHtml(order.customerEmail)}. Jangan kongsikan pautan peribadi ini dengan orang lain.
      </p>
    </div>
  </body>
</html>`;

  const linksText = links
    .map(
      item =>
        `- ${item.gameTitle}\n  Kunci Lesen: ${item.licenseKey}\n  Pautan Khas: ${item.url}`
    )
    .join('\n\n');

  const textBody = [
    `Hai ${order.customerName},`,
    '',
    `Pembayaran untuk pesanan ${order.orderId} telah disahkan.`,
    `Tempoh Akses Pautan Khas: ${durationLabel}`,
    `Akses Akan Tamat Pada: ${expiryDisplay} (Waktu Malaysia)`,
    '',
    'Pautan Khas Game PWA Anda:',
    linksText,
    '',
    'Pautan ini akan kehilangan akses secara automatik selepas tempoh di atas tamat.',
    '',
    'Terima kasih,',
    'JomGame PWA Malaysia'
  ].join('\n');

  return { subject, htmlBody, textBody };
}

export async function dispatchPurchaseEmail(params: {
  env: EmailEnvConfig;
  order: Order;
  links: OrderEmailLinkItem[];
  expiresAt: string;
  durationMinutes: number;
}): Promise<OrderEmailLog> {
  const { env, order, links, expiresAt, durationMinutes } = params;
  const { subject, htmlBody, textBody } = buildPurchaseEmailContent({
    order,
    links,
    expiresAt,
    durationMinutes
  });

  const nowIso = new Date().toISOString();
  const providerConfig = getConfiguredEmailProvider(env);

  if (providerConfig.provider === 'resend') {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${String(env.RESEND_API_KEY).trim()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: providerConfig.emailFrom,
          to: [order.customerEmail],
          subject,
          html: htmlBody,
          text: textBody
        })
      });

      const payload = (await response.json().catch(() => ({}))) as { id?: string; message?: string };

      if (!response.ok) {
        return {
          orderId: order.orderId,
          to: order.customerEmail,
          subject,
          htmlBody,
          textBody,
          links,
          status: 'FAILED',
          provider: 'resend',
          errorMessage: payload?.message || `Resend HTTP ${response.status}`,
          expiresAt,
          durationMinutes,
          updatedAt: nowIso
        };
      }

      return {
        orderId: order.orderId,
        to: order.customerEmail,
        subject,
        htmlBody,
        textBody,
        links,
        status: 'SENT',
        provider: 'resend',
        messageId: payload?.id,
        expiresAt,
        durationMinutes,
        updatedAt: nowIso
      };
    } catch (err) {
      return {
        orderId: order.orderId,
        to: order.customerEmail,
        subject,
        htmlBody,
        textBody,
        links,
        status: 'FAILED',
        provider: 'resend',
        errorMessage: err instanceof Error ? err.message : 'Gagal menghubungi pelayan emel Resend.',
        expiresAt,
        durationMinutes,
        updatedAt: nowIso
      };
    }
  }

  const webhookUrl = validateEmailWebhookUrl(env.EMAIL_WEBHOOK_URL);
  if (providerConfig.provider === 'webhook' && webhookUrl) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      const webhookSecret = String(env.EMAIL_WEBHOOK_SECRET || '').trim();
      if (webhookSecret) {
        headers.Authorization = `Bearer ${webhookSecret}`;
      }

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type: 'jomgame_purchase_access_link',
          to: order.customerEmail,
          customerName: order.customerName,
          orderId: order.orderId,
          billCode: order.billCode,
          toyyibRefNo: order.toyyibRefNo,
          expiresAt,
          durationMinutes,
          durationLabel: formatAccessDurationLabel(durationMinutes),
          links,
          subject,
          html: htmlBody,
          text: textBody
        })
      });

      if (!response.ok) {
        return {
          orderId: order.orderId,
          to: order.customerEmail,
          subject,
          htmlBody,
          textBody,
          links,
          status: 'FAILED',
          provider: 'webhook',
          errorMessage: `Webhook emel memulangkan status ${response.status}`,
          expiresAt,
          durationMinutes,
          updatedAt: nowIso
        };
      }

      return {
        orderId: order.orderId,
        to: order.customerEmail,
        subject,
        htmlBody,
        textBody,
        links,
        status: 'SENT',
        provider: 'webhook',
        expiresAt,
        durationMinutes,
        updatedAt: nowIso
      };
    } catch (err) {
      return {
        orderId: order.orderId,
        to: order.customerEmail,
        subject,
        htmlBody,
        textBody,
        links,
        status: 'FAILED',
        provider: 'webhook',
        errorMessage: err instanceof Error ? err.message : 'Gagal menghubungi webhook emel.',
        expiresAt,
        durationMinutes,
        updatedAt: nowIso
      };
    }
  }

  return {
    orderId: order.orderId,
    to: order.customerEmail,
    subject,
    htmlBody,
    textBody,
    links,
    status: 'PENDING_CONFIG',
    provider: 'preview',
    expiresAt,
    durationMinutes,
    updatedAt: nowIso
  };
}
