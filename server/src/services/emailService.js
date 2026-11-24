import crypto from 'crypto';
import { config } from '../config/index.js';

const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * Service to simulate and handle project invitation emails.
 * Generates invitation tokens and responsive HTML invitation emails.
 */
export const emailService = {
  /**
   * Generate secure unique invite token
   */
  generateInviteToken() {
    return crypto.randomBytes(24).toString('hex');
  },

  buildInviteUrl(inviteToken, projectKey, toEmail) {
    const url = new URL('/', config.publicAppUrl);
    if (inviteToken) url.searchParams.set('invite', inviteToken);
    url.searchParams.set('project', projectKey);
    url.searchParams.set('email', toEmail);
    return url.toString();
  },

  /**
   * Send or simulate sending project invitation email
   */
  async sendProjectInviteEmail({ toEmail, inviterName = 'Project Admin', projectTitle, projectKey, role = 'Developer', inviteToken }) {
    const inviteUrl = this.buildInviteUrl(inviteToken, projectKey, toEmail);
    const safe = { projectKey: escapeHtml(projectKey), projectTitle: escapeHtml(projectTitle), inviterName: escapeHtml(inviterName), role: escapeHtml(role), inviteUrl: escapeHtml(inviteUrl) };

    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b0f19; color: #f8fafc; margin: 0; padding: 40px 20px; }
    .card { max-width: 560px; margin: 0 auto; background-color: #111827; border: 1px solid #1f2937; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
    .header { background: linear-gradient(135deg, #2563eb, #7c3aed); padding: 32px 24px; text-align: center; }
    .header h1 { margin: 0; color: #ffffff; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
    .header p { margin: 6px 0 0 0; color: rgba(255,255,255,0.85); font-size: 13px; }
    .body { padding: 32px 28px; }
    .project-pill { display: inline-block; background-color: #1e293b; border: 1px solid #334155; padding: 6px 14px; border-radius: 9999px; font-size: 12px; font-weight: bold; color: #38bdf8; margin-bottom: 20px; }
    .role-badge { display: inline-block; background-color: rgba(59, 130, 246, 0.2); border: 1px solid rgba(59, 130, 246, 0.4); color: #60a5fa; padding: 4px 10px; border-radius: 8px; font-size: 12px; font-weight: 600; }
    .btn { display: inline-block; background-color: #2563eb; color: #ffffff; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 12px; margin-top: 24px; box-shadow: 0 4px 14px rgba(37, 99, 235, 0.4); }
    .footer { padding: 20px 28px; border-top: 1px solid #1f2937; text-align: center; font-size: 11px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>Kyra Project Invitation</h1>
      <p>Agile Project Management & Git Hub for High-Performing Teams</p>
    </div>
    <div class="body">
      <span class="project-pill">${safe.projectKey} &bull; ${safe.projectTitle}</span>
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #ffffff;">You've been invited to join the project!</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #94a3b8; margin: 0 0 16px 0;">
        <strong>${safe.inviterName}</strong> has invited you to collaborate on <strong>${safe.projectTitle}</strong> on Kyra.
      </p>
      <p style="font-size: 13px; color: #94a3b8; margin: 0 0 20px 0;">
        Assigned Role: <span class="role-badge">${safe.role}</span>
      </p>
      <div style="text-align: center;">
        <a href="${safe.inviteUrl}" class="btn">Accept Invitation & Join Project</a>
      </div>
      <p style="font-size: 11px; color: #64748b; margin-top: 28px; word-break: break-all;">
        Direct link: <a href="${safe.inviteUrl}" style="color: #38bdf8;">${safe.inviteUrl}</a>
      </p>
    </div>
    <div class="footer">
      Sent by Kyra &bull; Intelligent Project & Code Workspace
    </div>
  </div>
</body>
</html>
`;

    console.log('\n================== [EMAIL INVITATION DISPATCHED] ==================');
    console.log(`To: ${toEmail}`);
    console.log(`Subject: Invitation to collaborate on ${projectTitle} (${projectKey})`);
    console.log(`Invited by: ${inviterName} | Role: ${role}`);
    console.log(`Invite URL: ${inviteUrl}`);
    console.log('===================================================================\n');

    return {
      success: true,
      to: toEmail,
      inviteToken,
      inviteUrl,
      // The rendered email, so a real mail transport can send exactly this.
      html: htmlContent,
      sentAt: new Date().toISOString()
    };
  }
};
