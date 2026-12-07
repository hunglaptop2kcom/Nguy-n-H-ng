import type {
  ErpState,
  JobLocationType,
  RepairTicket,
  ServiceJobData,
  StaffMember,
  StoreSettings,
} from '../types/erp.ts';
import { formatVnd } from './format.ts';
import {
  formatIdleDuration,
  getStaffIdleMinutes,
  isCompanyLunchBreakActive,
} from './dispatchAndSchedule.ts';

export interface TelegramBotCommandMeta {
  command: string;
  description: string;
  stageLabel: string;
  usageHint: string;
}

export const TELEGRAM_BOT_COMMANDS: TelegramBotCommandMeta[] = [
  {
    command: 'tongquan',
    description: 'Báo cáo tình trạng toàn bộ công ty',
    stageLabel: 'Toàn bộ Công ty',
    usageHint: 'Nhân sự, Kèo 1h, Sửa chữa, Bảo hành, Kho & Doanh thu',
  },
  {
    command: 'nhansu',
    description: 'Trạng thái nhân viên rảnh tay, kèo tiệm/ngoài & nghỉ trưa',
    stageLabel: 'Nhân sự & Ca trực',
    usageHint: 'Ai đang rảnh >15p, đang kèo tại tiệm hay đi kèo ngoài',
  },
  {
    command: 'keo',
    description: 'Kèo dịch vụ chat 1 tiếng & tự động chia kèo',
    stageLabel: 'Kèo Chat 1h',
    usageHint: 'Kèo đang chờ, kèo đang chạy 1h (còn bao nhiêu phút/quá hạn)',
  },
  {
    command: 'suachua',
    description: 'Tình trạng sửa chữa 6 bước & máy lưu kho',
    stageLabel: 'Sửa chữa 6 bước',
    usageHint: 'Số lượng từng bước B1–B6, phiếu đang xử lý & máy tồn lâu',
  },
  {
    command: 'baohanh',
    description: 'Quy trình bảo hành lỗi lại (4 bước)',
    stageLabel: 'Bảo hành lỗi lại',
    usageHint: 'Phiếu bảo hành đang xử lý theo từng bước & tỷ lệ hoàn tất',
  },
  {
    command: 'kho',
    description: 'Kho Laptop, PC lắp ráp & Linh kiện sắp hết',
    stageLabel: 'Kho Máy & Linh kiện',
    usageHint: 'Tồn Laptop, PC, máy lỗi thanh lý & cảnh báo hết linh kiện',
  },
  {
    command: 'doanhthu',
    description: 'Doanh thu, chi phí & hoa hồng hôm nay và tháng này',
    stageLabel: 'Doanh thu & Tài chính',
    usageHint: 'Thu sửa chữa, bán máy/POS, chi phí & hoa hồng nhân viên',
  },
  {
    command: 'nghitrua',
    description: 'Kiểm tra trạng thái nghỉ trưa cả công ty off',
    stageLabel: 'Nghỉ trưa Công ty',
    usageHint: 'Lịch nghỉ trưa, trạng thái khóa tự động chia kèo',
  },
  {
    command: 'help',
    description: 'Xem danh sách tất cả câu lệnh theo từng khâu',
    stageLabel: 'Trợ giúp lệnh',
    usageHint: 'Hiển thị menu các lệnh nhanh trên Bot Telegram',
  },
];

const REPAIR_STEP_LABELS: Record<number, string> = {
  1: 'B1. Tiếp nhận',
  2: 'B2. KT & Báo giá',
  3: 'B3. Chờ linh kiện',
  4: 'B4. Đang sửa',
  5: 'B5. QC Test 11 mục',
  6: 'B6. Chờ giao / Thu tiền',
};

const WARRANTY_STEP_LABELS: Record<number, string> = {
  1: 'B1. Tiếp nhận BH',
  2: 'B2. Kiểm tra lỗi lại',
  3: 'B3. Xử lý / Thay LK',
  4: 'B4. QC & Bàn giao BH',
};

function getLocalDateKeyFromDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getLocalMonthKeyFromDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function getLocalDateKey(isoStr?: string): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return getLocalDateKeyFromDate(d);
}

function getLocalMonthKey(isoStr?: string): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return getLocalMonthKeyFromDate(d);
}

function computeCommissionLocal(
  job: ServiceJobData,
  settings: StoreSettings,
  staffMember?: StaffMember
): number {
  if (job.manualCommission !== undefined) return job.manualCommission;
  if (job.fixedCommission !== undefined) return job.fixedCommission;
  if (settings.commissionMode === 'percent') {
    const pct = settings.commissionPercent ?? 30;
    return Math.max(0, Math.round((job.rewardAmount * pct) / 100));
  }
  const loc: JobLocationType = job.locationType || 'shop';
  if (loc === 'onsite') {
    return staffMember?.fixedCommissionOnsite ?? settings.fixedOnsiteCommission ?? 100000;
  }
  return staffMember?.fixedCommissionShop ?? settings.fixedShopCommission ?? 50000;
}

function formatClockTime(d: Date): string {
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getJobRemainingText(job: ServiceJobData, nowMs: number): string {
  if (!job.deadlineAt) return '60p';
  const remMin = Math.round((new Date(job.deadlineAt).getTime() - nowMs) / 60000);
  if (remMin <= 0) return `QUÁ HẠN ${Math.abs(remMin)}p`;
  return `còn ${remMin}p`;
}

function countDaysOld(iso: string, nowMs: number): number {
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return 0;
  return Math.max(0, Math.floor((nowMs - ms) / 86400000));
}

export function buildFullCompanyTelegramReport(
  state: ErpState,
  now: Date = new Date()
): string {
  const nowMs = now.getTime();
  const todayKey = getLocalDateKeyFromDate(now);
  const monthKey = getLocalMonthKeyFromDate(now);
  const storeName = state.settings?.storeName || '2KCom';
  const lunch = isCompanyLunchBreakActive(state.settings, now);

  // 1. Staff
  const activeStaff = (state.staff || []).filter((s) => s.active);
  const idleStaff = activeStaff.filter((s) => (s.workStatus || 'idle') === 'idle');
  const shopStaff = activeStaff.filter((s) => s.workStatus === 'shop_job');
  const onsiteStaff = activeStaff.filter((s) => s.workStatus === 'onsite_job');
  const thresholdMin = Math.max(1, state.settings?.autoAssignIdleMinutes ?? 15);
  const eligibleIdle = idleStaff.filter(
    (s) => getStaffIdleMinutes(s, nowMs) >= thresholdMin
  );

  // 2. Chat Jobs
  const allJobs = (state.chatMessages || [])
    .filter((m) => m.type === 'job' && m.job)
    .map((m) => m.job!);
  const openJobs = allJobs.filter((j) => j.status === 'open');
  const claimedJobs = allJobs.filter((j) => j.status === 'claimed');
  const overdueJobs = claimedJobs.filter(
    (j) => j.deadlineAt && new Date(j.deadlineAt).getTime() <= nowMs
  );
  const completedJobsToday = allJobs.filter(
    (j) => j.status === 'completed' && getLocalDateKey(j.completedAt || j.claimedAt) === todayKey
  );

  // 3. Repairs & Storage (exclude active warranty claims from standard count if separated, or show clearly)
  const repairs = state.repairs || [];
  const standardActiveRepairs = repairs.filter(
    (r) => r.outcome === 'active' && !r.isWarrantyClaim
  );
  const storageLongRepairs = standardActiveRepairs.filter(
    (r) => countDaysOld(r.createdAt, nowMs) >= 7
  );
  const repairsCompletedToday = repairs.filter(
    (r) => r.outcome === 'completed' && getLocalDateKey(r.updatedAt) === todayKey
  );

  // 4. Warranty Returns
  const warrantyTickets = repairs.filter((r) => r.isWarrantyClaim);
  const activeWarranty = warrantyTickets.filter((r) => r.outcome === 'active');

  // 5. Devices & Parts Inventory
  const devices = state.devices || [];
  const laptopAvail = devices.filter((d) => d.kind === 'laptop' && d.status === 'available');
  const laptopReserved = devices.filter((d) => d.kind === 'laptop' && d.status === 'reserved');
  const pcAvail = devices.filter((d) => d.kind === 'pc' && d.status === 'available');
  const pcReserved = devices.filter((d) => d.kind === 'pc' && d.status === 'reserved');
  const defectiveDevices = devices.filter((d) => d.status === 'defective');
  const totalDeviceCost = [...laptopAvail, ...laptopReserved, ...pcAvail, ...pcReserved].reduce(
    (sum, d) => sum + (d.costPrice || 0),
    0
  );

  const parts = state.parts || [];
  const lowStockParts = parts.filter((p) => p.qty <= p.minQty);

  // 6. Financials (Today & Month)
  const repairRevToday = repairsCompletedToday.reduce((s, r) => s + (r.paidAmount || 0), 0);
  const ordersToday = (state.orders || []).filter(
    (o) => getLocalDateKey(o.createdAt) === todayKey
  );
  const salesRevToday = ordersToday.reduce((s, o) => s + (o.total || 0), 0);
  const expensesToday = (state.expenses || [])
    .filter((e) => getLocalDateKey(e.createdAt) === todayKey)
    .reduce((s, e) => s + (e.amount || 0), 0);

  const repairsMonth = repairs.filter(
    (r) => r.outcome === 'completed' && getLocalMonthKey(r.updatedAt) === monthKey
  );
  const repairRevMonth = repairsMonth.reduce((s, r) => s + (r.paidAmount || 0), 0);
  const salesRevMonth = (state.orders || [])
    .filter((o) => getLocalMonthKey(o.createdAt) === monthKey)
    .reduce((s, o) => s + (o.total || 0), 0);
  const expensesMonth = (state.expenses || [])
    .filter((e) => getLocalMonthKey(e.createdAt) === monthKey)
    .reduce((s, e) => s + (e.amount || 0), 0);

  const staffByName = new Map(activeStaff.map((s) => [s.name, s]));
  const commToday = completedJobsToday.reduce(
    (sum, j) =>
      sum + computeCommissionLocal(j, state.settings, j.claimedBy ? staffByName.get(j.claimedBy) : undefined),
    0
  );

  const stepSummary = ([1, 2, 3, 4, 5, 6] as const)
    .map((step) => {
      const cnt = standardActiveRepairs.filter((r) => r.step === step).length;
      return cnt > 0 ? `B${step}:${cnt}` : '';
    })
    .filter(Boolean)
    .join(' · ');

  const lines: string[] = [
    `🏢 [${storeName}] TÌNH TRẠNG TOÀN BỘ CÔNG TY`,
    `🕒 ${formatClockTime(now)} · ${now.toLocaleDateString('vi-VN')}`,
    lunch.active
      ? `☕ Trạng thái Cty: NGHỈ TRƯA (${lunch.startTime}–${lunch.endTime}) · Tạm dừng chia kèo`
      : `⚡ Trạng thái Cty: ĐANG HOẠT ĐỘNG · Tự động chia kèo ${
          state.settings?.autoAssignEnabled !== false ? `BẬT (≥${thresholdMin}p)` : 'TẮT'
        }`,
    '',
    `1️⃣ NHÂN SỰ (${activeStaff.length} trực):`,
    `• 🟢 Rảnh: ${idleStaff.length} (${eligibleIdle.length} rảnh ≥${thresholdMin}p) | 🔧 Tiệm: ${shopStaff.length} | 🛵 Ngoài: ${onsiteStaff.length}`,
    '',
    `2️⃣ KÈO DỊCH VỤ (1 TIẾNG):`,
    `• Chờ nhận: ${openJobs.length} | Đang làm: ${claimedJobs.length}${
      overdueJobs.length > 0 ? ` (⚠️ Quá hạn: ${overdueJobs.length})` : ''
    } | Xong hôm nay: ${completedJobsToday.length}`,
    '',
    `3️⃣ SỬA CHỮA 6 BƯỚC & LƯU KHO:`,
    `• Đang xử lý: ${standardActiveRepairs.length} máy${stepSummary ? ` (${stepSummary})` : ''}`,
    `• Lưu kho ≥7 ngày: ${storageLongRepairs.length} máy | Bàn giao hôm nay: ${repairsCompletedToday.length} máy`,
    '',
    `4️⃣ BẢO HÀNH LỖI LẠI:`,
    `• Đang xử lý BH: ${activeWarranty.length} phiếu | Tổng hồ sơ BH: ${warrantyTickets.length}`,
    '',
    `5️⃣ KHO MÁY & LINH KIỆN:`,
    `• 💻 Laptop: ${laptopAvail.length} sẵn bán${
      laptopReserved.length ? ` (${laptopReserved.length} giữ cọc)` : ''
    } | 🖥 PC: ${pcAvail.length} sẵn bán${
      pcReserved.length ? ` (${pcReserved.length} giữ cọc)` : ''
    }`,
    `• Giá trị tồn máy: ${formatVnd(totalDeviceCost)} | Máy lỗi/thanh lý: ${defectiveDevices.length}`,
    `• 🧩 Linh kiện: ${parts.length} mã | ⚠️ Sắp hết/Hết hàng: ${lowStockParts.length} mã`,
  ];

  if (lowStockParts.length > 0) {
    const topLow = lowStockParts
      .slice(0, 3)
      .map((p) => `${p.name} (${p.qty})`)
      .join(', ');
    lines.push(`   ↳ Cần nhập: ${topLow}${lowStockParts.length > 3 ? '...' : ''}`);
  }

  lines.push('');
  lines.push(`6️⃣ TÀI CHÍNH HÔM NAY & THÁNG ${now.getMonth() + 1}/${now.getFullYear()}:`);
  lines.push(
    `• Hôm nay: Thu ${formatVnd(repairRevToday + salesRevToday)} (Sửa ${formatVnd(
      repairRevToday
    )} + Bán ${formatVnd(salesRevToday)}) · Chi ${formatVnd(expensesToday)} · HH kèo ${formatVnd(
      commToday
    )}`
  );
  lines.push(
    `• Tháng này: Thu ${formatVnd(repairRevMonth + salesRevMonth)} · Chi phí ${formatVnd(
      expensesMonth
    )} · Lãi gộp ước tính ${formatVnd(repairRevMonth + salesRevMonth - expensesMonth)}`
  );
  lines.push('');
  lines.push('💡 Gõ lệnh trên Bot: /nhansu /keo /suachua /baohanh /kho /doanhthu /nghitrua /help');

  return lines.join('\n').slice(0, 4096);
}

export function buildStaffStageReport(state: ErpState, now: Date = new Date()): string {
  const nowMs = now.getTime();
  const storeName = state.settings?.storeName || '2KCom';
  const lunch = isCompanyLunchBreakActive(state.settings, now);
  const activeStaff = (state.staff || []).filter((s) => s.active);
  const claimedJobs = (state.chatMessages || []).filter(
    (m) => m.type === 'job' && m.job?.status === 'claimed'
  );
  const thresholdMin = Math.max(1, state.settings?.autoAssignIdleMinutes ?? 15);

  const idleCount = activeStaff.filter((s) => (s.workStatus || 'idle') === 'idle').length;
  const shopCount = activeStaff.filter((s) => s.workStatus === 'shop_job').length;
  const onsiteCount = activeStaff.filter((s) => s.workStatus === 'onsite_job').length;

  const lines: string[] = [
    `👥 [${storeName}] TRẠNG THÁI NHÂN SỰ (${activeStaff.length} người)`,
    `🕒 ${formatClockTime(now)} · ${now.toLocaleDateString('vi-VN')}`,
    lunch.active
      ? `☕ CẢ CÔNG TY ĐANG NGHỈ TRƯA (${lunch.startTime}–${lunch.endTime})`
      : `🟢 Rảnh: ${idleCount} | 🔧 Tại tiệm: ${shopCount} | 🛵 Kèo ngoài: ${onsiteCount}`,
    '',
  ];

  for (const s of activeStaff) {
    const st = s.workStatus || 'idle';
    const icon = lunch.active
      ? '☕'
      : st === 'onsite_job'
      ? '🛵'
      : st === 'shop_job'
      ? '🔧'
      : '🟢';
    const myJobs = claimedJobs
      .map((m) => m.job!)
      .filter((j) => j.claimedBy === s.name)
      .map((j) => `${j.code} (${getJobRemainingText(j, nowMs)})`)
      .join(', ');

    if (lunch.active) {
      lines.push(`${icon} ${s.name} (${s.role}): Nghỉ trưa cả Cty Off`);
    } else if (st === 'idle') {
      const idleMin = getStaffIdleMinutes(s, nowMs);
      const readyFlag =
        idleMin >= thresholdMin &&
        (state.settings?.autoAssignIncludeAllRoles || s.role === 'Kỹ thuật viên')
          ? ' ⚡Sẵn sàng chia kèo'
          : '';
      lines.push(
        `${icon} ${s.name} (${s.role}): Rảnh ${formatIdleDuration(idleMin)}${readyFlag}`
      );
    } else {
      const label = st === 'onsite_job' ? 'Đang kèo ngoài' : 'Đang kèo tại tiệm';
      lines.push(
        `${icon} ${s.name} (${s.role}): ${label}${
          myJobs ? ` — ${myJobs}` : s.workStatusNote ? ` — ${s.workStatusNote}` : ''
        }`
      );
    }
  }

  return lines.join('\n').slice(0, 4096);
}

export function buildJobsStageReport(state: ErpState, now: Date = new Date()): string {
  const nowMs = now.getTime();
  const todayKey = getLocalDateKeyFromDate(now);
  const storeName = state.settings?.storeName || '2KCom';
  const lunch = isCompanyLunchBreakActive(state.settings, now);
  const jobs = (state.chatMessages || [])
    .filter((m) => m.type === 'job' && m.job)
    .map((m) => m.job!);

  const openJobs = jobs.filter((j) => j.status === 'open');
  const claimedJobs = jobs.filter((j) => j.status === 'claimed');
  const completedToday = jobs.filter(
    (j) => j.status === 'completed' && getLocalDateKey(j.completedAt || j.claimedAt) === todayKey
  );
  const thresholdMin = Math.max(1, state.settings?.autoAssignIdleMinutes ?? 15);

  const lines: string[] = [
    `⚡ [${storeName}] TÌNH TRẠNG KÈO CHAT (GIỚI HẠN 1 TIẾNG)`,
    `🕒 ${formatClockTime(now)} · Tự động chia: ${
      lunch.active
        ? 'Tạm dừng (Nghỉ trưa)'
        : state.settings?.autoAssignEnabled !== false
        ? `BẬT (rảnh ≥${thresholdMin}p)`
        : 'TẮT'
    }`,
    `📌 Chờ nhận: ${openJobs.length} | Đang chạy 1h: ${claimedJobs.length} | Xong hôm nay: ${completedToday.length}`,
  ];

  lines.push('');
  lines.push('🟡 KÈO ĐANG CHỜ NHẬN:');
  if (openJobs.length === 0) {
    lines.push('• Không có kèo nào đang chờ.');
  } else {
    for (const j of openJobs.slice(0, 8)) {
      const loc = j.locationType === 'onsite' ? '🛵 Kèo ngoài' : '🏪 Tại tiệm';
      lines.push(
        `• ${j.code} [${loc}] ${j.title} — Công ${formatVnd(j.rewardAmount)}${
          j.customerAddress ? ` (${j.customerAddress})` : ''
        }`
      );
    }
  }

  lines.push('');
  lines.push('⏱ KÈO ĐANG THỰC HIỆN (1H):');
  if (claimedJobs.length === 0) {
    lines.push('• Chưa có kèo nào đang chạy.');
  } else {
    for (const j of claimedJobs.slice(0, 10)) {
      const loc = j.locationType === 'onsite' ? 'Ngoài' : 'Tiệm';
      lines.push(
        `• ${j.code} (${j.claimedBy || '—'} · ${loc}): ${j.title} — ${getJobRemainingText(
          j,
          nowMs
        )}`
      );
    }
  }

  if (completedToday.length > 0) {
    lines.push('');
    lines.push(`✅ ĐÃ XONG HÔM NAY (${completedToday.length}):`);
    for (const j of completedToday.slice(0, 6)) {
      lines.push(`• ${j.code} — ${j.claimedBy || '—'} (${j.title})`);
    }
  }

  return lines.join('\n').slice(0, 4096);
}

export function buildRepairsStageReport(state: ErpState, now: Date = new Date()): string {
  const nowMs = now.getTime();
  const todayKey = getLocalDateKeyFromDate(now);
  const storeName = state.settings?.storeName || '2KCom';
  const repairs = (state.repairs || []).filter((r) => !r.isWarrantyClaim);
  const active = repairs.filter((r) => r.outcome === 'active');
  const completedToday = repairs.filter(
    (r) => r.outcome === 'completed' && getLocalDateKey(r.updatedAt) === todayKey
  );
  const longStorage = active.filter((r) => countDaysOld(r.createdAt, nowMs) >= 7);

  const lines: string[] = [
    `🔧 [${storeName}] KHÂU SỬA CHỮA 6 BƯỚC & LƯU KHO`,
    `🕒 ${formatClockTime(now)} · Đang xử lý: ${active.length} máy | Lưu kho ≥7 ngày: ${longStorage.length} | Giao hôm nay: ${completedToday.length}`,
    '',
    '📊 PHÂN BỔ THEO TỪNG BƯỚC:',
  ];

  for (const step of [1, 2, 3, 4, 5, 6] as const) {
    const count = active.filter((r) => r.step === step).length;
    lines.push(`• ${REPAIR_STEP_LABELS[step]}: ${count} máy`);
  }

  if (active.length > 0) {
    lines.push('');
    lines.push('📋 TOP PHIẾU ĐANG SỬA:');
    for (const r of active.slice(0, 8)) {
      const days = countDaysOld(r.createdAt, nowMs);
      lines.push(
        `• ${r.code} [B${r.step}] ${r.deviceName} — Khách: ${r.customerName} (KTV: ${
          r.technician || 'Chưa gán'
        }${days >= 5 ? ` · Lưu ${days} ngày` : ''})`
      );
    }
  }

  return lines.join('\n').slice(0, 4096);
}

export function buildWarrantyStageReport(state: ErpState, now: Date = new Date()): string {
  const storeName = state.settings?.storeName || '2KCom';
  const allWarranty = (state.repairs || []).filter((r) => r.isWarrantyClaim);
  const active = allWarranty.filter((r) => r.outcome === 'active');
  const completed = allWarranty.filter((r) => r.outcome === 'completed');

  const lines: string[] = [
    `🛡️ [${storeName}] KHÂU BẢO HÀNH LỖI LẠI (4 BƯỚC)`,
    `🕒 ${formatClockTime(now)} · Đang bảo hành: ${active.length} | Đã trả máy: ${completed.length}`,
    '',
  ];

  for (const step of [1, 2, 3, 4] as const) {
    const count = active.filter((r) => (r.warrantyStep || 1) === step).length;
    lines.push(`• ${WARRANTY_STEP_LABELS[step]}: ${count} phiếu`);
  }

  if (active.length > 0) {
    lines.push('');
    lines.push('📋 PHIẾU BẢO HÀNH ĐANG XỬ LÝ:');
    for (const r of active.slice(0, 8)) {
      lines.push(
        `• ${r.code} (Gốc: ${r.parentTicketCode || '—'}) [B${r.warrantyStep || 1}] ${
          r.deviceName
        } — ${r.customerName} | Lỗi: ${r.issue}`
      );
    }
  } else {
    lines.push('');
    lines.push('✅ Hiện không có máy bảo hành lỗi lại tồn đọng.');
  }

  return lines.join('\n').slice(0, 4096);
}

export function buildInventoryStageReport(state: ErpState, now: Date = new Date()): string {
  const storeName = state.settings?.storeName || '2KCom';
  const devices = state.devices || [];
  const laptopAvail = devices.filter((d) => d.kind === 'laptop' && d.status === 'available');
  const laptopReserved = devices.filter((d) => d.kind === 'laptop' && d.status === 'reserved');
  const pcAvail = devices.filter((d) => d.kind === 'pc' && d.status === 'available');
  const pcReserved = devices.filter((d) => d.kind === 'pc' && d.status === 'reserved');
  const defective = devices.filter((d) => d.status === 'defective');
  const soldCount = devices.filter((d) => d.status === 'sold').length;

  const laptopCost = [...laptopAvail, ...laptopReserved].reduce(
    (s, d) => s + (d.costPrice || 0),
    0
  );
  const pcCost = [...pcAvail, ...pcReserved].reduce((s, d) => s + (d.costPrice || 0), 0);

  const parts = state.parts || [];
  const totalPartsQty = parts.reduce((s, p) => s + (p.qty || 0), 0);
  const partsCost = parts.reduce((s, p) => s + (p.qty || 0) * (p.costPrice || 0), 0);
  const outOfStock = parts.filter((p) => p.qty <= 0);
  const lowStock = parts.filter((p) => p.qty > 0 && p.qty <= p.minQty);

  const lines: string[] = [
    `📦 [${storeName}] KHO MÁY & LINH KIỆN`,
    `🕒 ${formatClockTime(now)}`,
    '',
    '💻 KHO LAPTOP & PC:',
    `• Laptop sẵn bán: ${laptopAvail.length} (Giữ cọc: ${laptopReserved.length}) · Vốn: ${formatVnd(laptopCost)}`,
    `• PC lắp ráp sẵn bán: ${pcAvail.length} (Giữ cọc: ${pcReserved.length}) · Vốn: ${formatVnd(pcCost)}`,
    `• Máy lỗi/thanh lý: ${defective.length} | Đã bán tổng: ${soldCount}`,
    '',
    '🧩 KHO LINH KIỆN & PHỤ KIỆN:',
    `• Tổng mã hàng: ${parts.length} | Tổng SL tồn: ${totalPartsQty} | Giá trị vốn: ${formatVnd(partsCost)}`,
    `• Hết hàng (=0): ${outOfStock.length} mã | Sắp hết (≤ định mức): ${lowStock.length} mã`,
  ];

  const needRestock = [...outOfStock, ...lowStock];
  if (needRestock.length > 0) {
    lines.push('');
    lines.push('⚠️ DANH SÁCH CẦN NHẬP THÊM:');
    for (const p of needRestock.slice(0, 10)) {
      lines.push(`• [${p.sku}] ${p.name}: còn ${p.qty} ${p.unit} (tối thiểu ${p.minQty})`);
    }
    if (needRestock.length > 10) {
      lines.push(`• ... và ${needRestock.length - 10} mã khác.`);
    }
  }

  return lines.join('\n').slice(0, 4096);
}

export function buildRevenueStageReport(state: ErpState, now: Date = new Date()): string {
  const todayKey = getLocalDateKeyFromDate(now);
  const monthKey = getLocalMonthKeyFromDate(now);
  const storeName = state.settings?.storeName || '2KCom';
  const staffMap = new Map((state.staff || []).map((s) => [s.name, s]));

  const repairs = state.repairs || [];
  const orders = state.orders || [];
  const expenses = state.expenses || [];
  const jobs = (state.chatMessages || [])
    .filter((m) => m.type === 'job' && m.job)
    .map((m) => m.job!);

  const repairsToday = repairs.filter(
    (r) => r.outcome === 'completed' && getLocalDateKey(r.updatedAt) === todayKey
  );
  const repairRevToday = repairsToday.reduce((s, r) => s + (r.paidAmount || 0), 0);
  const ordersToday = orders.filter((o) => getLocalDateKey(o.createdAt) === todayKey);
  const salesRevToday = ordersToday.reduce((s, o) => s + (o.total || 0), 0);
  const expensesToday = expenses
    .filter((e) => getLocalDateKey(e.createdAt) === todayKey)
    .reduce((s, e) => s + (e.amount || 0), 0);
  const jobsToday = jobs.filter(
    (j) => j.status === 'completed' && getLocalDateKey(j.completedAt || j.claimedAt) === todayKey
  );
  const commToday = jobsToday.reduce(
    (sum, j) =>
      sum +
      computeCommissionLocal(
        j,
        state.settings,
        j.claimedBy ? staffMap.get(j.claimedBy) : undefined
      ),
    0
  );

  const repairsMonth = repairs.filter(
    (r) => r.outcome === 'completed' && getLocalMonthKey(r.updatedAt) === monthKey
  );
  const repairRevMonth = repairsMonth.reduce((s, r) => s + (r.paidAmount || 0), 0);
  const ordersMonth = orders.filter((o) => getLocalMonthKey(o.createdAt) === monthKey);
  const salesRevMonth = ordersMonth.reduce((s, o) => s + (o.total || 0), 0);
  const expensesMonth = expenses
    .filter((e) => getLocalMonthKey(e.createdAt) === monthKey)
    .reduce((s, e) => s + (e.amount || 0), 0);
  const jobsMonth = jobs.filter(
    (j) =>
      j.status === 'completed' && getLocalMonthKey(j.completedAt || j.claimedAt) === monthKey
  );
  const commMonth = jobsMonth.reduce(
    (sum, j) =>
      sum +
      computeCommissionLocal(
        j,
        state.settings,
        j.claimedBy ? staffMap.get(j.claimedBy) : undefined
      ),
    0
  );

  const totalDebtReceivable = (state.customers || []).reduce(
    (s, c) => s + Math.max(0, (c.totalSpent || 0) - (c.totalPaid || 0)),
    0
  );

  const lines: string[] = [
    `💰 [${storeName}] DOANH THU, CHI PHÍ & HOA HỒNG`,
    `🕒 ${formatClockTime(now)} · ${now.toLocaleDateString('vi-VN')}`,
    '',
    `📅 HÔM NAY (${now.toLocaleDateString('vi-VN')}):`,
    `• Thu sửa chữa (${repairsToday.length} máy): ${formatVnd(repairRevToday)}`,
    `• Thu bán máy / POS (${ordersToday.length} đơn): ${formatVnd(salesRevToday)}`,
    `• Tổng doanh thu ngày: ${formatVnd(repairRevToday + salesRevToday)}`,
    `• Chi phí ngày: ${formatVnd(expensesToday)} | Hoa hồng kèo (${jobsToday.length}): ${formatVnd(commToday)}`,
    '',
    `📈 THÁNG ${now.getMonth() + 1}/${now.getFullYear()}:`,
    `• Thu sửa chữa (${repairsMonth.length} máy): ${formatVnd(repairRevMonth)}`,
    `• Thu bán máy / POS (${ordersMonth.length} đơn): ${formatVnd(salesRevMonth)}`,
    `• Tổng doanh thu tháng: ${formatVnd(repairRevMonth + salesRevMonth)}`,
    `• Tổng chi phí tháng: ${formatVnd(expensesMonth)}`,
    `• Tổng hoa hồng kèo tháng (${jobsMonth.length} kèo): ${formatVnd(commMonth)}`,
    `• Ước tính sau chi phí & hoa hồng: ${formatVnd(
      repairRevMonth + salesRevMonth - expensesMonth - commMonth
    )}`,
    `• Công nợ khách chưa thu: ${formatVnd(totalDebtReceivable)}`,
  ];

  return lines.join('\n').slice(0, 4096);
}

export function buildLunchStageReport(state: ErpState, now: Date = new Date()): string {
  const storeName = state.settings?.storeName || '2KCom';
  const lunch = isCompanyLunchBreakActive(state.settings, now);

  const lines: string[] = [
    `☕ [${storeName}] TRẠNG THÁI GIỜ NGHỈ TRƯA CÔNG TY`,
    `🕒 ${formatClockTime(now)}`,
    '',
    `• Trạng thái hiện tại: ${
      lunch.active
        ? lunch.mode === 'manual'
          ? '🔴 ĐANG OFF TOÀN CÔNG TY (Bật tay)'
          : `🔴 ĐANG NGHỈ TRƯA THEO LỊCH (${lunch.startTime}–${lunch.endTime}, còn ${lunch.minutesRemaining}p)`
        : '🟢 ĐANG LÀM VIỆC BÌNH THƯỜNG'
    }`,
    `• Lịch nghỉ trưa tự động: ${
      state.settings?.lunchBreakEnabled ? `BẬT (${lunch.startTime} – ${lunch.endTime})` : 'TẮT'
    }`,
    `• Chế độ chia kèo tự động (>15p rảnh): ${
      lunch.active
        ? 'Tạm ngưng trong giờ nghỉ trưa'
        : state.settings?.autoAssignEnabled !== false
        ? 'Đang hoạt động'
        : 'Đang tắt'
    }`,
    `• Ghi chú: ${lunch.note}`,
  ];

  return lines.join('\n').slice(0, 4096);
}

export function buildTelegramCommandHelp(
  storeName = '2KCom',
  chatId?: string,
  isAuthorized = true
): string {
  const lines: string[] = [
    `🤖 [${storeName}] DANH SÁCH CÂU LỆNH BOT TELEGRAM`,
    'Gõ trực tiếp các lệnh sau vào khung chat Bot để xem từng khâu:',
    '',
    ...TELEGRAM_BOT_COMMANDS.map((c) => `/${c.command} — ${c.description}`),
    '/id — Kiểm tra Chat ID hiện tại',
  ];

  if (chatId) {
    lines.push('');
    lines.push(`🆔 Chat ID của bạn: ${chatId}`);
    if (!isAuthorized) {
      lines.push(
        '⚠️ Chat ID này chưa được gắn làm kênh quản trị trên 2KCom. Hãy dán vào mục Admin / Quản lý nhân viên để mở khoá dữ liệu.'
      );
    }
  }

  return lines.join('\n').slice(0, 4096);
}

export function normalizeTelegramCommand(rawText: string): string {
  const firstToken = (rawText || '').trim().split(/\s+/)[0] || '';
  if (!firstToken.startsWith('/')) return '';
  return firstToken.split('@')[0].toLowerCase();
}

export function handleTelegramCommandText(
  rawText: string,
  stateSnapshot: ErpState | null,
  incomingChatId: string,
  configuredChatId: string,
  now: Date = new Date()
): string | null {
  const cmd = normalizeTelegramCommand(rawText);
  if (!cmd) return null;

  const storeName = stateSnapshot?.settings?.storeName || '2KCom';
  const normalizedIncoming = String(incomingChatId || '').trim();
  const normalizedConfigured = String(configuredChatId || '').trim();
  const isAuthorized =
    Boolean(normalizedConfigured) && normalizedIncoming === normalizedConfigured;

  if (cmd === '/id') {
    return [
      `🆔 Chat ID của đoạn chat này là: ${normalizedIncoming}`,
      isAuthorized
        ? `✅ Chat ID đã được xác thực quản trị cho ${storeName}.`
        : '👉 Copy số này dán vào mục Chat ID trong trang Admin hoặc Quản lý nhân viên (2KCom).',
    ].join('\n');
  }

  if (cmd === '/start') {
    return buildTelegramCommandHelp(storeName, normalizedIncoming, isAuthorized);
  }

  if (!isAuthorized) {
    return [
      `🔒 Chat ID (${normalizedIncoming}) chưa được cấp quyền xem báo cáo nội bộ của ${storeName}.`,
      'Vui lòng mở 2KCom → Quản trị / Nhân viên → tab Bot Telegram, nhập Chat ID này hoặc bấm "Dò Chat ID" rồi Lưu kết nối.',
    ].join('\n');
  }

  if (cmd === '/help' || cmd === '/menu') {
    return buildTelegramCommandHelp(storeName, normalizedIncoming, true);
  }

  if (!stateSnapshot) {
    return [
      `⏳ Hệ thống ${storeName} chưa nhận được dữ liệu đồng bộ từ trình duyệt.`,
      'Hãy mở ứng dụng web 2KCom đang hoạt động (dữ liệu sẽ tự đồng bộ trong 1–2 giây) rồi gõ lại lệnh.',
    ].join('\n');
  }

  switch (cmd) {
    case '/tongquan':
    case '/all':
    case '/cty':
      return buildFullCompanyTelegramReport(stateSnapshot, now);
    case '/nhansu':
    case '/nv':
      return buildStaffStageReport(stateSnapshot, now);
    case '/keo':
    case '/jobs':
      return buildJobsStageReport(stateSnapshot, now);
    case '/suachua':
    case '/sua':
      return buildRepairsStageReport(stateSnapshot, now);
    case '/baohanh':
    case '/bh':
      return buildWarrantyStageReport(stateSnapshot, now);
    case '/kho':
    case '/tonkho':
      return buildInventoryStageReport(stateSnapshot, now);
    case '/doanhthu':
    case '/taichinh':
      return buildRevenueStageReport(stateSnapshot, now);
    case '/nghitrua':
    case '/off':
      return buildLunchStageReport(stateSnapshot, now);
    default:
      return `❓ Lệnh "${cmd}" chưa được hỗ trợ.\nGõ /help để xem danh sách lệnh từng khâu của ${storeName}.`;
  }
}
