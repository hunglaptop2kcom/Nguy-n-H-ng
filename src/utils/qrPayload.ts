import { RepairTicket, StoreSettings } from '../types/erp';

export interface QrTicketSnapshot {
  code: string;
  cust: string;
  phone: string;
  dev: string;
  color: string;
  sn: string;
  issue: string;
  tech: string;
  step: number;
  outcome: RepairTicket['outcome'];
  isW?: boolean;
  parent?: string;
  wStep?: number;
  wRes?: string;
  waitParts?: boolean;
  waitPartName?: string;
  quote: number;
  paid: number;
  wMonths: number;
  wUntil?: string;
  promised?: string;
  qc: number;
  parts: { name: string; qty: number; icon?: string }[];
  notes: string;
  created: string;
  updated: string;
  store: string;
  hotline: string;
  addr: string;
}

export function ticketToSnapshot(
  ticket: RepairTicket,
  settings: StoreSettings
): QrTicketSnapshot {
  const qcPassed = Object.values(ticket.qcChecklist || {}).filter(Boolean).length;
  return {
    code: ticket.code,
    cust: ticket.customerName,
    phone: ticket.customerPhone,
    dev: ticket.deviceName,
    color: ticket.color,
    sn: ticket.imeiOrSn,
    issue: ticket.issue,
    tech: ticket.technician,
    step: ticket.step,
    outcome: ticket.outcome,
    isW: ticket.isWarrantyClaim,
    parent: ticket.parentTicketCode,
    wStep: ticket.warrantyStep,
    wRes: ticket.warrantyResolution,
    waitParts: ticket.waitingForParts,
    waitPartName: ticket.waitingPartName,
    quote: ticket.quotedPrice,
    paid: ticket.paidAmount,
    wMonths: ticket.warrantyMonths,
    wUntil: ticket.warrantyUntil,
    promised: ticket.promisedDate,
    qc: qcPassed,
    parts: ticket.partsUsed.map((p) => ({
      name: p.name,
      qty: p.qty,
      icon: p.icon,
    })),
    notes: ticket.notes,
    created: ticket.createdAt,
    updated: ticket.updatedAt,
    store: settings.storeName,
    hotline: settings.phone,
    addr: settings.address,
  };
}

function encodeBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64UrlUtf8(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function buildTicketQrUrl(ticket: RepairTicket, settings: StoreSettings): string {
  const snapshot = ticketToSnapshot(ticket, settings);
  const encoded = encodeBase64UrlUtf8(JSON.stringify(snapshot));
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://2kcom.app';
  return `${origin}/?tra-cuu=${encodeURIComponent(ticket.code)}&d=${encoded}`;
}

export function decodeQrSnapshot(encoded: string | null): QrTicketSnapshot | null {
  if (!encoded) return null;
  try {
    const json = decodeBase64UrlUtf8(encoded);
    const parsed = JSON.parse(json) as QrTicketSnapshot;
    if (parsed && typeof parsed.code === 'string' && typeof parsed.dev === 'string') {
      return parsed;
    }
  } catch {
    // fallback if malformed
  }
  return null;
}
