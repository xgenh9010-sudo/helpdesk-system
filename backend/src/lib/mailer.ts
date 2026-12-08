import nodemailer from 'nodemailer';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) return null;

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

async function sendEmail(opts: {
  to: string;
  subject: string;
  text: string;
  html: string;
  contextLabel: string;
}): Promise<void> {
  const transporter = getTransporter();
  if (!transporter) {
    console.info(
      `[Mailer] SMTP ยังไม่ได้ตั้งค่าใน .env — ข้ามการส่งอีเมลถึง ${opts.to} (${opts.contextLabel})`
    );
    return;
  }

  const from = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER!.trim();
  try {
    const info = await transporter.sendMail({
      from,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    });
    console.info(`✅ [Mailer] ส่งอีเมลสำเร็จถึง ${opts.to} (${opts.contextLabel}) [ID: ${info.messageId}]`);
  } catch (err) {
    console.error(`❌ [Mailer] ส่งอีเมลแจ้งเตือน (${opts.contextLabel}) ไม่สำเร็จ:`, err);
  }
}

export interface RepairAssignedEmailPayload {
  to: string;
  technicianName: string;
  assignedByName: string;
  requestId: number;
  title: string;
  description: string;
  priorityLabel: string;
  requesterName: string;
  equipmentLabel?: string | null;
  locationLabel?: string | null;
  note?: string | null;
}

export async function sendRepairAssignedEmail(payload: RepairAssignedEmailPayload): Promise<void> {
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
  const detailUrl = `${frontendUrl}/repairs/${payload.requestId}`;
  const subject = `[งานซ่อมใหม่ #${payload.requestId}] ${payload.title}`;

  const text = [
    `เรียน คุณ${payload.technicianName}`,
    '',
    `คุณได้รับมอบหมายงานซ่อมใหม่ #${payload.requestId} "${payload.title}"`,
    `ระดับความเร่งด่วน: ${payload.priorityLabel}`,
    `ผู้แจ้งซ่อม: ${payload.requesterName}`,
    payload.equipmentLabel ? `อุปกรณ์: ${payload.equipmentLabel}` : null,
    payload.locationLabel ? `สถานที่: ${payload.locationLabel}` : null,
    `รายละเอียดปัญหา: ${payload.description}`,
    payload.note ? `หมายเหตุจากผู้มอบหมาย (${payload.assignedByName}): ${payload.note}` : `มอบหมายโดย: ${payload.assignedByName}`,
    '',
    `เปิดดูรายละเอียดและกดรับงานได้ที่: ${detailUrl}`,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #142B4A; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">คุณได้รับมอบหมายงานซ่อมใหม่ (#${payload.requestId})</h2>
      </div>
      <div style="padding: 24px; line-height: 1.6;">
        <p style="margin-top: 0;">เรียน คุณ<strong>${escapeHtml(payload.technicianName)}</strong>,</p>
        <p>มีคำร้องแจ้งซ่อมที่มอบหมายให้คุณดำเนินการ โดยมีรายละเอียดดังนี้:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
          <tr>
            <td style="padding: 8px 0; color: #64748b; width: 140px;">หัวข้อปัญหา</td>
            <td style="padding: 8px 0; font-weight: 600;">${escapeHtml(payload.title)}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b;">ความเร่งด่วน</td>
            <td style="padding: 8px 0; font-weight: 600;">${escapeHtml(payload.priorityLabel)}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b;">ผู้แจ้งซ่อม</td>
            <td style="padding: 8px 0;">${escapeHtml(payload.requesterName)}</td>
          </tr>
          ${
            payload.equipmentLabel
              ? `<tr><td style="padding: 8px 0; color: #64748b;">อุปกรณ์</td><td style="padding: 8px 0;">${escapeHtml(payload.equipmentLabel)}</td></tr>`
              : ''
          }
          ${
            payload.locationLabel
              ? `<tr><td style="padding: 8px 0; color: #64748b;">สถานที่</td><td style="padding: 8px 0;">${escapeHtml(payload.locationLabel)}</td></tr>`
              : ''
          }
          <tr>
            <td style="padding: 8px 0; color: #64748b; vertical-align: top;">อาการ / รายละเอียด</td>
            <td style="padding: 8px 0;">${escapeHtml(payload.description)}</td>
          </tr>
          ${
            payload.note
              ? `<tr><td style="padding: 8px 0; color: #64748b; vertical-align: top;">หมายเหตุ</td><td style="padding: 8px 0;">${escapeHtml(payload.note)}</td></tr>`
              : ''
          }
          <tr>
            <td style="padding: 8px 0; color: #64748b;">มอบหมายโดย</td>
            <td style="padding: 8px 0;">${escapeHtml(payload.assignedByName)}</td>
          </tr>
        </table>
        <div style="margin-top: 24px;">
          <a href="${escapeHtml(detailUrl)}" style="display: inline-block; background: #2865B5; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 8px; font-weight: 600; font-size: 14px;">
            เปิดดูงานซ่อม / กดรับงาน
          </a>
        </div>
      </div>
    </div>
  `;

  await sendEmail({
    to: payload.to,
    subject,
    text,
    html,
    contextLabel: `มอบหมายงาน #${payload.requestId}: ${payload.title}`,
  });
}

export interface RepairCompletedEmailPayload {
  to: string;
  requesterName: string;
  requestId: number;
  title: string;
  equipmentLabel?: string | null;
  locationLabel?: string | null;
  workDescription: string;
  technicianName: string;
}

export async function sendRepairCompletedEmail(payload: RepairCompletedEmailPayload): Promise<void> {
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
  const detailUrl = `${frontendUrl}/repairs/${payload.requestId}`;
  const subject = `[แจ้งซ่อม #${payload.requestId}] งานซ่อมเสร็จสิ้นแล้ว: ${payload.title}`;

  const text = [
    `เรียน คุณ${payload.requesterName}`,
    '',
    `คำร้องแจ้งซ่อม #${payload.requestId} "${payload.title}" ดำเนินการซ่อมเสร็จสิ้นแล้ว`,
    payload.equipmentLabel ? `อุปกรณ์: ${payload.equipmentLabel}` : null,
    payload.locationLabel ? `สถานที่: ${payload.locationLabel}` : null,
    `ช่างผู้ดำเนินการ: ${payload.technicianName}`,
    `สรุปผลการซ่อม: ${payload.workDescription}`,
    '',
    `ดูรายละเอียดและประเมินความพึงพอใจได้ที่: ${detailUrl}`,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #142B4A; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">งานซ่อมเสร็จสิ้นแล้ว (#${payload.requestId})</h2>
      </div>
      <div style="padding: 24px; line-height: 1.6;">
        <p style="margin-top: 0;">เรียน คุณ<strong>${escapeHtml(payload.requesterName)}</strong>,</p>
        <p>คำร้องแจ้งซ่อมของท่านดำเนินการเสร็จสิ้นแล้ว โดยมีรายละเอียดดังนี้:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
          <tr>
            <td style="padding: 8px 0; color: #64748b; width: 140px;">หัวข้อปัญหา</td>
            <td style="padding: 8px 0; font-weight: 600;">${escapeHtml(payload.title)}</td>
          </tr>
          ${
            payload.equipmentLabel
              ? `<tr><td style="padding: 8px 0; color: #64748b;">อุปกรณ์</td><td style="padding: 8px 0;">${escapeHtml(payload.equipmentLabel)}</td></tr>`
              : ''
          }
          ${
            payload.locationLabel
              ? `<tr><td style="padding: 8px 0; color: #64748b;">สถานที่</td><td style="padding: 8px 0;">${escapeHtml(payload.locationLabel)}</td></tr>`
              : ''
          }
          <tr>
            <td style="padding: 8px 0; color: #64748b;">ช่างผู้ดำเนินการ</td>
            <td style="padding: 8px 0;">${escapeHtml(payload.technicianName)}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b; vertical-align: top;">สรุปผลการซ่อม</td>
            <td style="padding: 8px 0;">${escapeHtml(payload.workDescription)}</td>
          </tr>
        </table>
        <div style="margin-top: 24px;">
          <a href="${escapeHtml(detailUrl)}" style="display: inline-block; background: #2865B5; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 8px; font-weight: 600; font-size: 14px;">
            ดูรายละเอียด / ประเมินความพึงพอใจ
          </a>
        </div>
      </div>
    </div>
  `;

  await sendEmail({
    to: payload.to,
    subject,
    text,
    html,
    contextLabel: `ซ่อมเสร็จสิ้น #${payload.requestId}: ${payload.title}`,
  });
}
