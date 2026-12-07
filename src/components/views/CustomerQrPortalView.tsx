import React from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  Wrench,
  PhoneCall,
  MapPin,
  ArrowLeft,
  RotateCcw,
  ClipboardCheck,
  Laptop,
  AlertTriangle,
} from 'lucide-react';
import { QrTicketSnapshot } from '../../utils/qrPayload';
import { formatDate, formatDateTime, formatVnd } from '../../utils/format';
import { PartIconBadge } from '../common/PartIcon';

interface CustomerQrPortalViewProps {
  snapshot: QrTicketSnapshot;
  onExitToAdmin: () => void;
}

const REPAIR_STAGE_LABELS = [
  'Tiếp nhận máy',
  'Kiểm tra & Báo giá',
  'Đang sửa chữa',
  'Test máy (QC)',
  'Bàn giao & Bảo hành',
  'Chăm sóc sau bán',
];

const WARRANTY_STAGE_LABELS = [
  'Tiếp nhận & Đối chiếu',
  'Kiểm tra lỗi lại',
  'Sửa / Đổi linh kiện',
  'QC & Bàn giao lại',
];

export const CustomerQrPortalView: React.FC<CustomerQrPortalViewProps> = ({
  snapshot,
  onExitToAdmin,
}) => {
  const isCompleted = snapshot.outcome === 'completed';
  const isReturnedUnrepaired = snapshot.outcome === 'returned_unrepaired';
  const isWarranty = !!snapshot.isW;

  const stages = isWarranty ? WARRANTY_STAGE_LABELS : REPAIR_STAGE_LABELS;
  const activeStage = isWarranty
    ? isCompleted
      ? 4
      : snapshot.wStep || 1
    : isCompleted
    ? Math.max(5, snapshot.step || 5)
    : snapshot.step || 1;

  const warrantyStillValid =
    snapshot.wUntil && new Date(snapshot.wUntil).getTime() >= Date.now();

  const statusHeadline = isReturnedUnrepaired
    ? 'Đã trả máy (Không sửa)'
    : isCompleted
    ? isWarranty
      ? 'Đã hoàn tất bảo hành & Bàn giao lại máy'
      : 'Đã sửa xong & Kích hoạt bảo hành'
    : isWarranty
    ? `Đang xử lý bảo hành lỗi lại (Bước ${activeStage}/4)`
    : snapshot.waitParts
    ? `Đang chờ linh kiện về${snapshot.waitPartName ? `: ${snapshot.waitPartName}` : ''}`
    : `Đang xử lý sửa chữa (Bước ${activeStage}/6 — ${stages[activeStage - 1] || ''})`;

  const resolutionText =
    snapshot.wRes === 'free_warranty'
      ? 'Bảo hành miễn phí (Lỗi cũ)'
      : snapshot.wRes === 'part_replaced'
      ? 'Đổi mới linh kiện bảo hành'
      : snapshot.wRes === 'paid_new_fault'
      ? 'Phát sinh lỗi mới (Có tính phí)'
      : 'Đang kiểm tra';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0b111b] text-slate-900 dark:text-slate-100 py-6 px-4">
      <div className="max-w-2xl mx-auto space-y-4">
        {/* Top Navigation Back (when previewing or on shop device) */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExitToAdmin}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111927] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-amber-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Mở hệ thống quản lý cửa hàng</span>
          </button>
          <span className="text-[11px] font-mono text-slate-400">
            Cập nhật: {formatDateTime(snapshot.updated)}
          </span>
        </div>

        {/* Store Banner */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111927] p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white font-bold text-base">
                2K
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 dark:text-white">
                  {snapshot.store} — Tra cứu Trạng thái Máy
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <PhoneCall className="h-3 w-3 text-emerald-400" />
                    Hotline: <strong className="font-mono">{snapshot.hotline}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-amber-400" />
                    {snapshot.addr}
                  </span>
                </div>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Mã phiếu</div>
              <div className="font-mono text-base font-bold text-amber-400">{snapshot.code}</div>
              {snapshot.parent && (
                <div className="text-[11px] font-mono text-sky-400">
                  Phiếu gốc: {snapshot.parent}
                </div>
              )}
            </div>
          </div>

          {/* Status Banner */}
          <div
            className={`rounded-xl border p-4 flex items-start gap-3 ${
              isReturnedUnrepaired
                ? 'border-slate-500/40 bg-slate-500/10 text-slate-300'
                : isCompleted
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : isWarranty
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            {isReturnedUnrepaired ? (
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            ) : isCompleted ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            ) : isWarranty ? (
              <RotateCcw className="h-5 w-5 shrink-0 mt-0.5" />
            ) : (
              <Wrench className="h-5 w-5 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div className="text-sm font-bold">{statusHeadline}</div>
              <div className="text-xs opacity-90">
                {isWarranty
                  ? `Phân loại: ${resolutionText}`
                  : isCompleted
                  ? 'Thiết bị đã vượt qua quy trình kiểm tra kỹ thuật và sẵn sàng / đã bàn giao.'
                  : 'Kỹ thuật viên đang xử lý theo quy trình chuẩn. Vui lòng liên hệ hotline nếu cần gấp.'}
              </div>
            </div>
          </div>

          {/* Progress Stepper */}
          {!isReturnedUnrepaired && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-400 uppercase">
                {isWarranty ? 'Tiến độ xử lý bảo hành (4 bước)' : 'Tiến độ sửa chữa (6 bước)'}
              </div>
              <div
                className={`grid gap-2 ${
                  isWarranty ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'
                }`}
              >
                {stages.map((label, idx) => {
                  const stepNum = idx + 1;
                  const done = stepNum < activeStage || (isCompleted && stepNum <= activeStage);
                  const current = stepNum === activeStage && !isCompleted;
                  return (
                    <div
                      key={label}
                      className={`rounded-lg border p-2.5 text-xs ${
                        current
                          ? 'border-amber-500 bg-amber-500/15 text-amber-300 font-semibold'
                          : done
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-400'
                      }`}
                    >
                      <div className="text-[10px] opacity-80">
                        {done ? '✓ Hoàn thành' : current ? '● Hiện tại' : `Bước ${stepNum}`}
                      </div>
                      <div className="truncate mt-0.5">{label}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Device & Customer Details */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0e1523] p-4 space-y-3 text-xs">
            <div className="font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
              <Laptop className="h-4 w-4 text-amber-400" />
              <span>Thông tin thiết bị &amp; Tình trạng tiếp nhận</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <span className="text-slate-400">Khách hàng:</span>{' '}
                <strong>{snapshot.cust}</strong>
              </div>
              <div>
                <span className="text-slate-400">Số điện thoại:</span>{' '}
                <strong className="font-mono text-emerald-400">{snapshot.phone}</strong>
              </div>
              <div>
                <span className="text-slate-400">Tên thiết bị:</span>{' '}
                <strong>
                  {snapshot.dev} ({snapshot.color})
                </strong>
              </div>
              <div>
                <span className="text-slate-400">IMEI / Serial:</span>{' '}
                <strong className="font-mono">{snapshot.sn}</strong>
              </div>
              <div>
                <span className="text-slate-400">Ngày tiếp nhận:</span>{' '}
                <span className="tabular-nums">{formatDateTime(snapshot.created)}</span>
              </div>
              <div>
                <span className="text-slate-400">Kỹ thuật viên:</span>{' '}
                <strong>{snapshot.tech}</strong>
              </div>
            </div>
            <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5 space-y-1.5">
              <div>
                <span className="text-slate-400">Tình trạng lỗi báo:</span>{' '}
                <span className="text-rose-400 font-medium">{snapshot.issue}</span>
              </div>
              {snapshot.notes && (
                <div>
                  <span className="text-slate-400">Ghi chú kỹ thuật:</span>{' '}
                  <span className="text-slate-700 dark:text-slate-200">{snapshot.notes}</span>
                </div>
              )}
            </div>
          </div>

          {/* Parts Used */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-xs">
            <div className="font-semibold text-sm flex items-center justify-between">
              <span>Linh kiện đã thay thế / sử dụng ({snapshot.parts.length})</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                <ClipboardCheck className="h-3.5 w-3.5" />
                QC kiểm tra: {snapshot.qc}/11 tiêu chí
              </span>
            </div>
            {snapshot.parts.length === 0 ? (
              <div className="text-slate-400">Chưa phát sinh thay thế linh kiện mới.</div>
            ) : (
              <div className="space-y-1.5">
                {snapshot.parts.map((p, idx) => (
                  <div
                    key={`${p.name}-${idx}`}
                    className="flex items-center justify-between rounded-lg bg-slate-100 dark:bg-[#0e1523] px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <PartIconBadge icon={p.icon} size="sm" />
                      <span className="font-medium">{p.name}</span>
                    </div>
                    <span className="font-mono text-amber-400 font-semibold">SL: {p.qty}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Warranty & Billing Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
              <div className="text-slate-400">Chi phí báo giá</div>
              <div className="mt-1 text-base font-bold font-mono tabular-nums">
                {snapshot.quote > 0 ? formatVnd(snapshot.quote) : '0đ (Miễn phí BH)'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
              <div className="text-slate-400">Đã thanh toán</div>
              <div className="mt-1 text-base font-bold font-mono tabular-nums text-emerald-400">
                {formatVnd(snapshot.paid)}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
              <div className="text-emerald-300 flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Chế độ bảo hành</span>
              </div>
              <div className="mt-1 text-sm font-bold text-white tabular-nums">
                {snapshot.wUntil
                  ? warrantyStillValid
                    ? `Còn BH đến ${formatDate(snapshot.wUntil)}`
                    : `Hết hạn (${formatDate(snapshot.wUntil)})`
                  : `${snapshot.wMonths} tháng sau bàn giao`}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
