/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Coffee } from 'lucide-react';
import { ErpProvider, useErpStore } from './store/useErpStore';
import { AuthProvider, useAuthStore } from './store/useAuthStore';
import { NavTab } from './types/erp';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { ToastContainer } from './components/common/ToastContainer';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { Modal } from './components/common/Modal';
import { LoginGate } from './components/auth/LoginGate';
import { OverviewView } from './components/views/OverviewView';
import { PartsInventoryView } from './components/views/PartsInventoryView';
import { DeviceInventoryView } from './components/views/DeviceInventoryView';
import { PosView } from './components/views/PosView';
import { InboundView } from './components/views/InboundView';
import { RepairWorkflowView } from './components/views/RepairWorkflowView';
import { DiagnosticsView } from './components/views/DiagnosticsView';
import { CustomersView } from './components/views/CustomersView';
import { LoyalTechniciansView } from './components/views/LoyalTechniciansView';
import { WarrantyReturnsView } from './components/views/WarrantyReturnsView';
import { CustomerQrPortalView } from './components/views/CustomerQrPortalView';
import { ExpensesView } from './components/views/ExpensesView';
import { SystemViews } from './components/views/SystemViews';
import { TeamChatView } from './components/views/TeamChatView';
import { StaffManagementView } from './components/views/StaffManagementView';
import { MultiDeviceSyncView } from './components/views/MultiDeviceSyncView';
import { formatVnd } from './utils/format';
import { RepairTicket } from './types/erp';
import { decodeQrSnapshot, QrTicketSnapshot, ticketToSnapshot } from './utils/qrPayload';
import { isCompanyLunchBreakActive } from './utils/dispatchAndSchedule';
import { canAccessNavTab, getFirstAllowedTab } from './utils/permissions';

const AppShell: React.FC = () => {
  const { state, updateSettings } = useErpStore();
  const { currentUser, updatePresenceTab } = useAuthStore();
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(true);
  const [clockTick, setClockTick] = useState<number>(() => Date.now());

  const [quickRepairOpen, setQuickRepairOpen] = useState(false);
  const [quickPartOpen, setQuickPartOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState('');
  const [qrViewSnapshot, setQrViewSnapshot] = useState<QrTicketSnapshot | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('tra-cuu');
    const encoded = params.get('d');
    if (encoded) {
      const decoded = decodeQrSnapshot(encoded);
      if (decoded) return decoded;
    }
    if (code) {
      return {
        code,
        cust: 'Khách hàng',
        phone: '',
        dev: 'Thiết bị đang tra cứu',
        color: '',
        sn: '',
        issue: '',
        tech: '',
        step: 1,
        outcome: 'active',
        quote: 0,
        paid: 0,
        wMonths: 1,
        qc: 0,
        parts: [],
        notes: '',
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        store: '2KCom',
        hotline: '0918 715 595',
        addr: 'Dĩ An, Bình Dương',
      };
    }
    return null;
  });

  const resolvedQrSnapshot = useMemo(() => {
    if (!qrViewSnapshot) return null;
    const liveTicket = state.repairs.find(
      (r) => r.code.toLowerCase() === qrViewSnapshot.code.toLowerCase()
    );
    if (liveTicket) {
      return ticketToSnapshot(liveTicket, state.settings);
    }
    return qrViewSnapshot;
  }, [qrViewSnapshot, state.repairs, state.settings]);

  const handleOpenCustomerQrPreview = (ticket: RepairTicket) => {
    setQrViewSnapshot(ticketToSnapshot(ticket, state.settings));
  };

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  useEffect(() => {
    const t = window.setInterval(() => setClockTick(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    if (!canAccessNavTab(currentUser, activeTab)) {
      const fallback = getFirstAllowedTab(currentUser);
      setActiveTab(fallback);
      updatePresenceTab(fallback);
      return;
    }
    updatePresenceTab(activeTab);
  }, [currentUser, activeTab, updatePresenceTab]);

  const lunchStatus = useMemo(
    () => isCompanyLunchBreakActive(state.settings, new Date(clockTick)),
    [state.settings, clockTick]
  );

  const quickLookupResults = useMemo(() => {
    const q = lookupQuery.trim().toLowerCase();
    if (!q) return { devices: [], parts: [], repairs: [] };
    return {
      devices: state.devices
        .filter((d) =>
          `${d.brand} ${d.model} ${d.imeiOrSerial}`.toLowerCase().includes(q)
        )
        .slice(0, 5),
      parts: state.parts
        .filter((p) => `${p.sku} ${p.barcode} ${p.name}`.toLowerCase().includes(q))
        .slice(0, 5),
      repairs: state.repairs
        .filter((r) =>
          `${r.code} ${r.customerName} ${r.customerPhone} ${r.deviceName} ${r.imeiOrSn}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 5),
    };
  }, [state.devices, state.parts, state.repairs, lookupQuery]);

  const renderMainView = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <OverviewView
            onNavigate={setActiveTab}
            onOpenNewRepair={() => {
              setActiveTab('repair-workflow');
              setQuickRepairOpen(true);
            }}
            onOpenNewPart={() => {
              setActiveTab('parts-inventory');
              setQuickPartOpen(true);
            }}
          />
        );
      case 'team-chat':
        return <TeamChatView onNavigate={setActiveTab} />;
      case 'inbound':
        return <InboundView />;
      case 'laptop-inventory':
        return <DeviceInventoryView key="laptop" kind="laptop" />;
      case 'pc-inventory':
        return <DeviceInventoryView key="pc" kind="pc" />;
      case 'warranty-returns':
        return <WarrantyReturnsView onPreviewCustomerQr={handleOpenCustomerQrPreview} />;
      case 'defective-liquidation':
        return <DeviceInventoryView key="defective" kind="laptop" presetFilter="defective" />;
      case 'pos':
        return <PosView key="pos" mode="pos" />;
      case 'device-sales':
        return <PosView key="device-sales" mode="device-sales" />;
      case 'parts-inventory':
        return (
          <PartsInventoryView
            key="parts-all"
            externalAddOpen={quickPartOpen}
            onCloseExternalAdd={() => setQuickPartOpen(false)}
          />
        );
      case 'repair-parts':
        return (
          <PartsInventoryView
            key="parts-low"
            defaultLowStockOnly
            externalAddOpen={quickPartOpen}
            onCloseExternalAdd={() => setQuickPartOpen(false)}
          />
        );
      case 'customers':
        return <CustomersView />;
      case 'loyal-technicians':
        return <LoyalTechniciansView onNavigate={setActiveTab} />;
      case 'quick-repair':
        return (
          <RepairWorkflowView
            key="quick"
            mode="quick"
            onNavigate={setActiveTab}
            externalCreateOpen={quickRepairOpen}
            onCloseExternalCreate={() => setQuickRepairOpen(false)}
            onPreviewCustomerQr={handleOpenCustomerQrPreview}
          />
        );
      case 'repair-workflow':
        return (
          <RepairWorkflowView
            key="workflow"
            mode="workflow"
            onNavigate={setActiveTab}
            externalCreateOpen={quickRepairOpen}
            onCloseExternalCreate={() => setQuickRepairOpen(false)}
            onPreviewCustomerQr={handleOpenCustomerQrPreview}
          />
        );
      case 'repair-storage':
        return (
          <RepairWorkflowView
            key="storage"
            mode="storage"
            onNavigate={setActiveTab}
            externalCreateOpen={quickRepairOpen}
            onCloseExternalCreate={() => setQuickRepairOpen(false)}
            onPreviewCustomerQr={handleOpenCustomerQrPreview}
          />
        );
      case 'diagnostics':
        return <DiagnosticsView />;
      case 'repair-expenses':
        return <ExpensesView />;
      case 'staff':
        return <StaffManagementView onNavigate={setActiveTab} />;
      case 'device-sync':
        return <MultiDeviceSyncView />;
      case 'catalog-admin':
      case 'business-model':
      case 'reports':
      case 'activity-log':
      case 'system-admin':
        return <SystemViews tab={activeTab} />;
    }
  };

  if (resolvedQrSnapshot) {
    return (
      <>
        <CustomerQrPortalView
          snapshot={resolvedQrSnapshot}
          onExitToAdmin={() => {
            setQrViewSnapshot(null);
            if (typeof window !== 'undefined' && window.location.search) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }}
        />
        <ToastContainer />
      </>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginGate />
        <ToastContainer />
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0b111b] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenHelp={() => setHelpOpen(true)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeTab={activeTab}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={setActiveTab}
          isDark={isDark}
          onToggleTheme={() => setIsDark((v) => !v)}
          onOpenQuickLookup={() => setLookupOpen(true)}
        />

        {lunchStatus.active && (
          <div className="border-b border-amber-500/40 bg-amber-500/12 px-4 lg:px-6 py-2 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2 min-w-0">
              <Coffee className="h-4 w-4 text-amber-400 shrink-0" />
              <span className="font-semibold text-amber-300">
                Cả công ty đang nghỉ trưa
              </span>
              <span className="text-slate-300 truncate">
                · {lunchStatus.mode === 'manual' ? 'Đang bật nghỉ thủ công' : `Khung giờ ${lunchStatus.startTime} – ${lunchStatus.endTime}`} · {lunchStatus.note}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {state.settings.lunchBreakManualOff && (
                <button
                  type="button"
                  onClick={() => updateSettings({ lunchBreakManualOff: false })}
                  className="rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap"
                >
                  Kết thúc nghỉ trưa
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('staff')}
                className="rounded-md border border-amber-500/40 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/15 whitespace-nowrap"
              >
                Cài đặt giờ nghỉ
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {renderMainView()}
        </main>
      </div>

      {/* Global Quick Lookup Modal */}
      <Modal
        open={lookupOpen}
        onClose={() => setLookupOpen(false)}
        title="Tra cứu nhanh toàn hệ thống"
        subtitle="Tìm kiếm tức thì theo IMEI, Serial, SKU, Mã phiếu SC-..., hoặc tên khách hàng"
        maxWidth="xl"
      >
        <div className="space-y-4 text-xs">
          <input
            type="text"
            autoFocus
            value={lookupQuery}
            onChange={(e) => setLookupQuery(e.target.value)}
            placeholder="Nhập từ khoá tìm kiếm..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
          />

          {lookupQuery.trim() && (
            <div className="space-y-3 max-h-[380px] overflow-y-auto">
              {quickLookupResults.repairs.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-amber-400">Phiếu sửa chữa</div>
                  {quickLookupResults.repairs.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setActiveTab('repair-workflow');
                        setLookupOpen(false);
                      }}
                      className="w-full flex justify-between items-center rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-left hover:border-amber-500"
                    >
                      <span>
                        <strong className="font-mono text-amber-400">{r.code}</strong> · {r.deviceName} ({r.customerName})
                      </span>
                      <span className="font-mono">{formatVnd(r.quotedPrice)}</span>
                    </button>
                  ))}
                </div>
              )}

              {quickLookupResults.parts.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-sky-400">Phụ kiện &amp; Linh kiện</div>
                  {quickLookupResults.parts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setActiveTab('parts-inventory');
                        setLookupOpen(false);
                      }}
                      className="w-full flex justify-between items-center rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-left hover:border-amber-500"
                    >
                      <span>
                        <strong className="font-mono">{p.sku}</strong> · {p.name}
                      </span>
                      <span className="font-mono text-emerald-400">
                        Tồn: {p.qty} · {formatVnd(p.retailPrice)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {quickLookupResults.devices.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-emerald-400">Laptop &amp; PC</div>
                  {quickLookupResults.devices.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(d.kind === 'laptop' ? 'laptop-inventory' : 'pc-inventory');
                        setLookupOpen(false);
                      }}
                      className="w-full flex justify-between items-center rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-left hover:border-amber-500"
                    >
                      <span>
                        <strong>{d.brand} {d.model}</strong> · SN: <span className="font-mono">{d.imeiOrSerial}</span>
                      </span>
                      <span className="font-mono text-emerald-400">{formatVnd(d.retailPrice)}</span>
                    </button>
                  ))}
                </div>
              )}

              {quickLookupResults.repairs.length === 0 &&
                quickLookupResults.parts.length === 0 &&
                quickLookupResults.devices.length === 0 && (
                  <p className="text-center text-slate-400 py-4">Không tìm thấy kết quả phù hợp.</p>
                )}
            </div>
          )}
        </div>
      </Modal>

      {/* Help Modal */}
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Hướng dẫn sử dụng & Đóng gói Web App"
        maxWidth="lg"
      >
        <div className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <p>
            <strong>1. Quản lý kho &amp; cảnh báo tồn:</strong> Trong mục <em>Kho Phụ kiện &amp; Linh kiện</em>, bạn có thể lọc nhanh theo thư mục dòng máy (DELL, HP, ASUS, MacBook...), nhập/xuất tệp CSV và bấm <em>+ Nhập</em> để bổ sung hàng ngay lập tức.
          </p>
          <p>
            <strong>2. Quy trình sửa chữa 6 bước:</strong> Mỗi phiếu sửa cho phép gắn linh kiện từ kho (tự động trừ tồn), chấm điểm QC 11 tiêu chí, thu tiền bàn giao, kích hoạt bảo hành và in biên nhận.
          </p>
          <p>
            <strong>3. Đóng gói như ứng dụng độc lập (PWA):</strong> Ứng dụng đã tích hợp Manifest &amp; Service Worker chạy ngoại tuyến. Bạn có thể bấm nút <em>Cài đặt Web App / Đóng gói Web App</em> ở góc trên hoặc thanh bên để cài vào màn hình chính trên Windows, macOS, Android và iOS.
          </p>
          <p>
            <strong>4. Sao lưu dữ liệu:</strong> Vào mục <em>Hệ thống &rarr; Quản trị &amp; Sao lưu</em> để tải xuống tệp JSON sao lưu hoặc khôi phục bất kỳ lúc nào.
          </p>
        </div>
      </Modal>

      <ToastContainer />
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <ErpProvider>
        <AppShell />
      </ErpProvider>
    </AuthProvider>
  );
}
