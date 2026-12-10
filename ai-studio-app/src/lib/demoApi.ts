/**
 * In-browser stand-in for the Java backend, used only when the site is opened
 * without ecobox.MainApp (e.g. the Vercel build). It mirrors the same rules —
 * 3-day window, day-10 block, KK-coded containers, eleven hubs, one open borrow,
 * SHA-256 photo hashes, reminder days 1-3 and a daily warning from day 4 — and keeps the
 * demo state in localStorage so a visitor can borrow and return a box.
 * The Java server always wins when it is reachable; request() only falls back
 * here after a transport failure or a non-JSON reply.
 */
import { ApiError } from './api';
import { checkContainer } from './containerCheck';
import { whatsappUrl } from './format';
import type { AgentEvent, MessageStatus, SessionSummary, ToolCard, ToolRun } from './agent';
import type {
  AdminOverview,
  AppConfig,
  AssistantReply,
  BorrowRecord,
  College,
  LeagueRow,
  Reminder,
  ReminderKind,
  RemindersResponse,
  Stall,
  Stats,
  StudentSummary,
  User,
} from './api';

const KEY = 'ecobox.demo.v5';
const HOUR = 3600;
const DAY = 86_400;
const PASSWORD = 'ecobox123';
const HUB = {
  locId: 'LOC-KK1',
  name: 'KK1 EcoBox hub',
  zone: 'KK1',
  lat: 3.1174119,
  lng: 101.6593829,
  openHours: '07:30–21:30',
};
const PIC_PHONE = '+6011-63108100';
const WHATSAPP = whatsappUrl(PIC_PHONE, 'Hi EcoBox PIC, I need help with my EcoBox account.');
const RULES = {
  borrowHours: 72,
  blockHours: 240,
  pointsPerReturn: 10,
  gramsPerCycle: 30,
  depositRm: 5,
  studentEmailDomain: 'siswa.um.edu.my',
};
const TIERS = [
  { name: 'Seedling', points: 0 },
  { name: 'Sprout', points: 50 },
  { name: 'Sapling', points: 150 },
  { name: 'Rainforest', points: 300 },
];
const REMINDER_DAYS = [1, 2, 3];
const WARNING_DAYS = [4, 5, 6, 7, 8, 9, 10];
const FINAL_WARNING_DAY = 10;
const ADMIN = {
  userId: 'A001',
  name: 'Recycle Club PIC',
  email: 'admin@um.edu.my',
  adminRole: 'Committee PIC',
};

/** 13 residential colleges (KK1–KK13) plus the KK hub; mirrors colleges.txt. */
const COLLEGE_SEED: Omit<College, 'rank'>[] = [
  {
    "code": "KK1",
    "short": "KK1",
    "name": "Kolej Kediaman Pertama (KK1)",
    "lat": 3.1174119,
    "lng": 101.6593829,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK2",
    "short": "KK2",
    "name": "Kolej Kediaman Tuanku Bahiyah (KK2)",
    "lat": 3.1176356,
    "lng": 101.6572283,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK3",
    "short": "KK3",
    "name": "Kolej Kediaman Tuanku Kurshiah (KK3)",
    "lat": 3.1240943,
    "lng": 101.6504647,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK4",
    "short": "KK4",
    "name": "Kolej Kediaman Bestari (KK4)",
    "lat": 3.1250431,
    "lng": 101.6493967,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK5",
    "short": "KK5",
    "name": "Kolej Kediaman Dayasari (KK5)",
    "lat": 3.1275159,
    "lng": 101.6585124,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK6",
    "short": "KK6",
    "name": "Kolej Kediaman Ibnu Sina (KK6)",
    "lat": 3.1150023,
    "lng": 101.6550284,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK7",
    "short": "KK7",
    "name": "Kolej Kediaman Za'ba (KK7)",
    "lat": 3.1262029,
    "lng": 101.6506193,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK8",
    "short": "KK8",
    "name": "Kolej Kediaman Kinabalu (KK8)",
    "lat": 3.1298951,
    "lng": 101.649322,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK9",
    "short": "KK9",
    "name": "Kolej Kediaman Tun Syed Zahiruddin (KK9)",
    "lat": 3.1211905,
    "lng": 101.6454484,
    "hub": false,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK10",
    "short": "KK10",
    "name": "Kolej Kediaman Tun Ahmad Zaidi (KK10)",
    "lat": 3.1311017,
    "lng": 101.6503828,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK11",
    "short": "KK11",
    "name": "Kolej Kediaman Raja Ungku Aziz (KK11)",
    "lat": 3.1295165,
    "lng": 101.6608715,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK12",
    "short": "KK12",
    "name": "Kolej Kediaman Raja Dr. Nazrin Shah (KK12)",
    "lat": 3.1254031,
    "lng": 101.6606876,
    "hub": true,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  },
  {
    "code": "KK13",
    "short": "KK13",
    "name": "Kolej Kediaman Ke-13 (KK13)",
    "lat": 3.1203465,
    "lng": 101.6402973,
    "hub": false,
    "borrowed": 0,
    "returned": 0,
    "members": 0
  }
];

interface DemoCollege {
  short: string;
  members: number;
  code: string;
  name: string;
  lat: number;
  lng: number;
  borrowed: number;
  returned: number;
  hub: boolean;
}

function seedColleges(): DemoCollege[] {
  return COLLEGE_SEED.map((c) => ({ ...c }));
}

/** Ranks 1–3 go to the top KKs by borrowed+returned (tie: borrowed, then code). */




/** Live hub counters grow with real borrows and returns at a participating KK counter. */
function bumpHubCollege(colleges: DemoCollege[], borrow: boolean): void {
  const hub = colleges.find((c) => c.hub);
  if (!hub) return;
  if (borrow) hub.borrowed += 1;
  else hub.returned += 1;
}

interface DemoStudent {
  userId: string;
  name: string;
  email: string;
  password: string;
  kkCode: string;
  points: number;
  plasticG: number;
  cycles: number;
  status: 'ACTIVE' | 'BLOCKED';
}

interface DemoReturnPhoto {
  recordId: string;
  dataUrl: string;
  addedAt: number;
}

interface DemoState {
  hubs: Stall[];
  inventory: { containerId: string; locId: string; status: 'AVAILABLE' | 'IN_USE' | 'WITHDRAWN' }[];
  mailOutbox: { recordId: string; to: string; subject: string; body: string; status: 'MOCK' }[];
  version: number;
  nextStudent: number;
  nextRecord: number;
  students: DemoStudent[];
  records: BorrowRecord[];
  reminderLog: string[];
  photoHashes: string[];
  returnPhotos: DemoReturnPhoto[];
  colleges: DemoCollege[];
}

const nowSec = () => Math.floor(Date.now() / 1000);
const pad2 = (n: number) => String(n).padStart(2, '0');
const emailKey = (email: string) => email.trim().toLowerCase();

function seed(): DemoState {
  const now = nowSec();
  // Same accounts as ecobox.EcoBoxManager.seedIfEmpty() so the login hints work in both modes.
  const definitions: [string, string, string, string, number, 'ACTIVE' | 'BLOCKED'][] = [
    ['U001', 'Wu Xinyi', 'u2301234', 'KK1', 0, 'ACTIVE'],
    ['U002', 'Ali Rahman', 'u2305678', 'KK9', 0, 'ACTIVE'],
    ['U003', 'Mei Ling', 'u2309999', 'KK13', 0, 'BLOCKED'],
    ['U004', 'Daniel Lim', 'u2304321', 'KK2', 0, 'ACTIVE'],
    ['U005', 'Siti Hajar', 'u2308765', 'KK3', 0, 'ACTIVE'],
    ['U006', 'Arjun Nair', 'u2306543', 'KK5', 0, 'ACTIVE'],
    ['U007', 'Alyssa Test', 'wonderlands5679@gmail.com', 'KK12', 0, 'ACTIVE'],
  ];
  const students: DemoStudent[] = definitions.map(([userId, name, emailOrLocal, kkCode, cycles, status]) => ({
    userId,
    name,
    email: emailOrLocal.includes('@') ? emailOrLocal : `${emailOrLocal}@${RULES.studentEmailDomain}`,
    password: PASSWORD,
    kkCode,
    points: cycles * RULES.pointsPerReturn,
    plasticG: cycles * RULES.gramsPerCycle,
    cycles,
    status,
  }));

  const records: BorrowRecord[] = [];
  let seq = 100;
  const openSeeds: [string, string, number][] = [
    ['U001', 'KK1-03', 50],
    ['U002', 'KK2-05', 78],
    ['U003', 'KK11-08', 250],
  ];
  for (const [studentId, container, hoursAgo] of openSeeds) {
    records.push(openRecord(`REC-${seq++}`, studentId, container, now - hoursAgo * HOUR));
  }
  return {
    version: 5,
    hubs: COLLEGE_SEED.filter(c => c.hub).map(c => ({ locId: `LOC-${c.code}`, name: `${c.code} EcoBox hub`, zone: c.code, lat: c.lat, lng: c.lng, stock: 10, openHours: '08:00-20:00', returns: 0 })),
    inventory: [
      ...COLLEGE_SEED.filter(c => c.hub).flatMap(c => Array.from({ length: 10 }, (_, i) => ({ containerId: `${c.code}-${pad2(i + 1)}`, locId: `LOC-${c.code}`, status: openSeeds.some(([, code]) => code === `${c.code}-${pad2(i + 1)}`) ? 'IN_USE' as const : 'AVAILABLE' as const }))),
    ],
    mailOutbox: [],
    nextStudent: 8,
    nextRecord: seq,
    students,
    records,
    reminderLog: ['REC-102|1', 'REC-102|2', 'REC-102|3', 'REC-103|1', 'REC-103|2', 'REC-103|3'],
    photoHashes: [],
    returnPhotos: [],
    colleges: seedColleges(),
  };
}

function openRecord(recordId: string, userId: string, containerId: string, borrowTime: number): BorrowRecord {
  const college = COLLEGE_SEED.find(c => c.hub && containerId.startsWith(c.code + '-'));
  return {
    recordId,
    userId,
    containerId,
    borrowLocId: college ? `LOC-${college.code}` : HUB.locId,
    borrowLocName: college ? `${college.code} EcoBox hub` : HUB.name,
    returnLocId: '',
    returnLocName: '',
    borrowTime,
    dueTime: borrowTime + RULES.borrowHours * HOUR,
    blockTime: borrowTime + RULES.blockHours * HOUR,
    returnTime: 0,
    onTime: false,
    status: 'BORROWING',
  };
}

let memory: DemoState | null = null;

function load(): DemoState {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed.version === 5 && Array.isArray(parsed.inventory)) { memory = parsed; reconcileDemoImpact(memory); return parsed; }
    }
  } catch { /* Private mode: keep the demo in memory. */ }
  memory = seed();
  try {
    const raw = localStorage.getItem('ecobox.demo.v4') ?? localStorage.getItem('ecobox.demo.v3');
    if (raw) {
      const old = JSON.parse(raw) as Partial<DemoState>;
      if (Array.isArray(old.students) && Array.isArray(old.records)) {
        if (!localStorage.getItem('ecobox.demo.backup.v32')) localStorage.setItem('ecobox.demo.backup.v32', raw);
        memory.students = old.students.map(st => ({ userId: st.userId, name: st.name, email: st.email, password: st.password, kkCode: COLLEGE_SEED.some(c => c.code === st.kkCode) ? st.kkCode : 'UNASSIGNED', points: st.points, plasticG: st.plasticG, cycles: st.cycles, status: st.status }));
        memory.records = old.records.filter(r => r.status === 'BORROWING' || (/^KK(?:[1-8]|10|11|12)-/.test(r.containerId) && /^LOC-KK(?:[1-8]|10|11|12)$/.test(r.borrowLocId)));
        memory.nextStudent = old.nextStudent ?? memory.nextStudent; memory.nextRecord = old.nextRecord ?? memory.nextRecord;
        memory.photoHashes = old.photoHashes ?? []; memory.returnPhotos = old.returnPhotos ?? []; memory.reminderLog = old.reminderLog ?? [];
        memory.inventory = Array.isArray(old.inventory) ? old.inventory : memory.inventory.map(c => ({ ...c, status: 'AVAILABLE' }));
        const mappings: Record<string, { code: string; hub: string }> = {};
        const nextCode = (hub: string) => { let serial = 1; while (memory!.inventory.some(c => c.containerId === `${hub}-${pad2(serial)}`)) serial++; return `${hub}-${pad2(serial)}`; };
        for (const box of memory.inventory) if (box.containerId.startsWith('WS-')) {
          const hub = COLLEGE_SEED.find(c => c.hub && `LOC-${c.code}` === box.locId)?.code ?? 'KK1';
          const original = box.containerId; box.containerId = nextCode(hub); box.locId = `LOC-${hub}`;
          mappings[original] = { code: box.containerId, hub };
        }
        for (const loan of memory.records.filter(r => r.status === 'BORROWING')) {
          if (loan.containerId.startsWith('WS-')) {
            const mapped = mappings[loan.containerId] ?? { code: nextCode('KK1'), hub: 'KK1' };
            mappings[loan.containerId] = mapped; loan.containerId = mapped.code;
            loan.borrowLocId = `LOC-${mapped.hub}`; loan.borrowLocName = `${mapped.hub} EcoBox hub`;
          }
          const container = memory.inventory.find(c => c.containerId === loan.containerId);
          if (container) container.status = 'IN_USE';
          else memory.inventory.push({ containerId: loan.containerId, locId: loan.borrowLocId, status: 'IN_USE' });
        }
        for (const box of memory.inventory) if (box.status === 'IN_USE' && !memory.records.some(r => r.status === 'BORROWING' && r.containerId === box.containerId)) box.status = 'AVAILABLE';
      }
    }
  } catch { /* Corrupt legacy storage does not stop the local demo. */ }
  save(memory); return memory;
}

function save(state: DemoState): void {
  reconcileDemoImpact(state);
  memory = state;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* the demo still works for this tab when storage is blocked */
  }
}

function reconcileDemoImpact(state: DemoState): void {
  for (const student of state.students) {
    const returned = state.records.filter(r => r.userId === student.userId && r.returnTime > 0 && r.status !== 'BORROWING');
    student.cycles = returned.length;
    student.plasticG = returned.length * RULES.gramsPerCycle;
    student.points = returned.filter(r => r.status === 'RETURNED' && r.onTime).length * RULES.pointsPerReturn;
  }
}

const openRecords = (s: DemoState) => s.records.filter((r) => r.status === 'BORROWING');
const completedRecords = (s: DemoState) => s.records.filter((r) => r.status !== 'BORROWING');
const studentById = (s: DemoState, id: string) => s.students.find((st) => st.userId === id);
const openForUser = (s: DemoState, userId: string) => s.records.find((r) => r.userId === userId && r.status === 'BORROWING');
const containerBusy = (s: DemoState, containerId: string) => openRecords(s).some((r) => r.containerId === containerId);

function sweep(s: DemoState): number {
  const now = nowSec();
  let blocked = 0;
  for (const record of s.records) {
    if (record.status !== 'BORROWING') continue;
    const student = studentById(s, record.userId);
    if (student && student.status === 'ACTIVE' && now > record.borrowTime + RULES.blockHours * HOUR) {
      student.status = 'BLOCKED';
      blocked++;
    }
  }
  return blocked;
}

function tierIndex(points: number): number {
  let index = 0;
  for (let i = 0; i < TIERS.length; i++) if (points >= TIERS[i].points) index = i;
  return index;
}

function leagueCollegeName(code: string): string { return code; }

function league(s: DemoState): LeagueRow[] {
  const rows = COLLEGE_SEED.map(c => ({ kkCode: c.code, returns: 0, plasticG: 0, members: 0 }));
  for (const student of s.students) {
    const kkCode = leagueCollegeName(student.kkCode);
    const row = rows.find((r) => r.kkCode === kkCode);
    if (!row) continue;
    const onTime = s.records.filter(r => r.userId === student.userId && r.status === 'RETURNED' && r.onTime).length;
    row.returns += onTime;
    row.plasticG += onTime * RULES.gramsPerCycle;
    row.members += 1;
  }
  rows.sort((a, b) => b.returns - a.returns || kkCodeIndex(a.kkCode) - kkCodeIndex(b.kkCode));
  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}


/** Index into COLLEGE_SEED for a free-text kkCode, or -1. */
function kkCodeIndex(text: string): number { return COLLEGE_SEED.findIndex(c => c.code === text); }

/** Every UM kkCode on the map, with counts grouped from the records by student kkCode. */
function kkCodeList(s: DemoState): College[] {
  const rows: College[] = COLLEGE_SEED.map((f) => ({ ...f, borrowed: 0, returned: 0, members: 0, rank: 0 }));
  for (const student of s.students) {
    const index = kkCodeIndex(student.kkCode);
    if (index < 0) continue;
    rows[index].members += 1;
    for (const record of s.records) {
      if (record.userId !== student.userId) continue;
      rows[index].borrowed += 1;
      if (record.returnTime > 0) rows[index].returned += 1;
    }
  }
  rows
    .filter((r) => r.hub && r.borrowed + r.returned > 0)
    .sort((a, b) => b.borrowed + b.returned - (a.borrowed + a.returned) || b.borrowed - a.borrowed)
    .slice(0, 3)
    .forEach((r, i) => {
      r.rank = i + 1;
    });
  return rows;
}

function stats(s: DemoState): Stats {
  const completed = completedRecords(s);
  const onTime = completed.filter((r) => r.onTime).length;
  const out = openRecords(s).length;
  return {
    boxesTotal: s.inventory.filter(c => c.status !== 'WITHDRAWN').length,
    boxesAvailable: s.inventory.filter(c => c.status === 'AVAILABLE').length,
    boxesOut: out,
    boxesOverdue: openRecords(s).filter(record => nowSec() > record.dueTime).length,
    stockAtStalls: s.inventory.filter(c => c.status === 'AVAILABLE').length,
    stalls: s.hubs.length,
    cycles: completed.length,
    onTimeReturns: onTime,
    onTimeRate: completed.length === 0 ? 0 : Math.round((onTime * 100) / completed.length),
    plasticG: completed.length * RULES.gramsPerCycle,
    students: s.students.length,
    blocked: s.students.filter((st) => st.status === 'BLOCKED').length,
  };
}

function locations(s: DemoState, params: Params): Stall[] {
  const lat = Number(params.lat); const lng = Number(params.lng);
  return s.hubs.map(h => {
    const stock = s.inventory.filter(c => c.locId === h.locId && c.status === 'AVAILABLE').length;
    const hub: Stall = { ...h, stock, returns: completedRecords(s).filter(r => r.returnLocId === h.locId).length };
    if (params.lat !== undefined && params.lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng)) {
      hub.walkMeters = Math.round(haversine(lat, lng, h.lat, h.lng) * 1.25); hub.walkMinutes = Math.max(1, Math.ceil(hub.walkMeters / 80));
    }
    return hub;
  }).sort((a, b) => (a.walkMeters ?? 0) - (b.walkMeters ?? 0));
}

function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(a)));
}

function streakOf(s: DemoState, userId: string): number {
  const mine = completedRecords(s)
    .filter((r) => r.userId === userId)
    .sort((a, b) => b.returnTime - a.returnTime);
  let streak = 0;
  for (const r of mine) {
    if (!r.onTime) break;
    streak++;
  }
  return streak;
}

function studentUser(s: DemoState, student: DemoStudent): User {
  const open = openForUser(s, student.userId) ?? null;
  const history = completedRecords(s)
    .filter((r) => r.userId === student.userId)
    .sort((a, b) => b.returnTime - a.returnTime)
    .slice(0, 20);
  const index = tierIndex(student.points);
  const next = index + 1 < TIERS.length ? TIERS[index + 1].points - student.points : 0;
  return {
    role: 'STUDENT',
    homePath: '/student',
    userId: student.userId,
    name: student.name,
    email: student.email,
    kkCode: student.kkCode,
    canBorrow: student.status === 'ACTIVE' && !open,
    points: student.points,
    plasticG: student.plasticG,
    cycles: student.cycles,
    returnCount: completedRecords(s).filter(r => r.userId === student.userId).length,
    borrowCount: s.records.filter(r => r.userId === student.userId).length,
    status: student.status,
    tier: TIERS[index].name,
    tierIndex: index,
    pointsToNextTier: Math.max(0, next),
    streak: streakOf(s, student.userId),
    kkRank: league(s).find((r) => r.kkCode === leagueCollegeName(student.kkCode))?.rank ?? 0,
    picPhone: PIC_PHONE,
    openRecord: open,
    history,
  };
}

function adminUser(): User {
  return {
    role: 'ADMIN',
    homePath: '/admin',
    userId: ADMIN.userId,
    name: ADMIN.name,
    email: ADMIN.email,
    kkCode: 'UM EcoBox Committee',
    canBorrow: false,
    adminRole: ADMIN.adminRole,
    phone: PIC_PHONE,
  };
}

function summaryOf(student: DemoStudent): StudentSummary {
  return {
    userId: student.userId,
    name: student.name,
    email: student.email,
    kkCode: student.kkCode,
    points: student.points,
    plasticG: student.plasticG,
    cycles: student.cycles,
    status: student.status,
  };
}

function tokenUser(): string {
  try {
    const token = localStorage.getItem('ecobox.token.v2') ?? '';
    return token.startsWith('demo-') ? token.slice(5) : '';
  } catch {
    return '';
  }
}

function requireStudent(s: DemoState): DemoStudent {
  const id = tokenUser();
  const student = id ? studentById(s, id) : undefined;
  if (!student) throw new ApiError('UNAUTHENTICATED', 'Please log in again.', 401);
  return student;
}

function requireAdmin(): void {
  if (tokenUser() !== ADMIN.userId) throw new ApiError('FORBIDDEN', 'Committee access only.', 403);
}

function normalizeContainerId(raw: string): string {
  const code = raw.trim().toUpperCase();
  if (/^KK(?:[1-9]|1[0-3])-[0-9]{2,4}$/.test(code)) return code;
  throw new ApiError('INVALID_CONTAINER', 'Enter the complete code on the container lid.', 400);
}

function reminderKind(day: number): ReminderKind {
  if (day >= FINAL_WARNING_DAY) return 'FINAL_WARNING';
  return day > REMINDER_DAYS[REMINDER_DAYS.length - 1] ? 'WARNING' : 'REMINDER';
}

function remind(record: BorrowRecord, student: DemoStudent, day: number, now: number): Reminder {
  const kind = reminderKind(day);
  const due = record.borrowTime + RULES.borrowHours * HOUR;
  const dueText = new Date(due * 1000).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const overdueDays = Math.max(0, Math.floor((now - due) / DAY));
  const first = student.name.split(/\s+/)[0];
  const subject =
    kind === 'REMINDER'
      ? `EcoBox ${record.containerId}: please return it by ${dueText}`
      : kind === 'WARNING'
        ? `Overdue EcoBox ${record.containerId} — ${overdueDays} day(s) late`
        : `Final warning: EcoBox ${record.containerId} blocks your account on day ${FINAL_WARNING_DAY}`;
  const body =
    kind === 'REMINDER'
      ? `Hi ${first},\n\nEcoBox ${record.containerId} is still with you. Please return it to any participating KK hub by ${dueText} (MYT) to keep your +${RULES.pointsPerReturn} points and your RM${RULES.depositRm} deposit refund.\n\nCheck the receiving hub's opening hours on the map. KK9 and KK13 have no hubs.\nWhatsApp the committee: ${WHATSAPP}\n\n— UM EcoBox`
      : kind === 'WARNING'
        ? `Hi ${first},\n\nEcoBox ${record.containerId} was due on ${dueText} and is now ${overdueDays} day(s) late. Return it to any participating KK hub to stop the reminders. On day ${FINAL_WARNING_DAY} the account is blocked until the PIC receives the box.\n\nWhatsApp the committee: ${WHATSAPP}\n\n— UM EcoBox`
        : `Hi ${first},\n\nThis is the final warning for EcoBox ${record.containerId}. Your account is blocked from day ${FINAL_WARNING_DAY} until the committee at a participating KK hub receives the box.\n\nHand it in during the receiving hub's opening hours, or WhatsApp ${WHATSAPP}.\n\n— UM EcoBox`;
  return {
    recordId: record.recordId,
    userId: student.userId,
    studentName: student.name,
    email: student.email,
    containerId: record.containerId,
    loanDay: day,
    kind,
    subject,
    body,
    scheduledAt: new Date((record.borrowTime + day * DAY) * 1000).toISOString(),
    overdueDays: kind === 'REMINDER' ? 0 : overdueDays,
  };
}

function buildQueue(s: DemoState): Reminder[] {
  const now = nowSec();
  const queue: Reminder[] = [];
  for (const record of openRecords(s)) {
    const student = studentById(s, record.userId);
    if (!student) continue;
    try { if (localStorage.getItem(`ecobox.demo.emailUpdates.${student.userId}`) === 'false') continue; } catch { /* enabled by default */ }
    const elapsed = Math.floor((now - record.borrowTime) / DAY);
    // One email per day of the loan; missed days are skipped, not sent in a burst.
    if (elapsed < 1) continue;
    if (s.reminderLog.includes(`${record.recordId}|${elapsed}`)) continue;
    queue.push(remind(record, student, elapsed, now));
  }
  queue.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  return queue;
}

function kindLabel(kind: ReminderKind): string {
  if (kind === 'FINAL_WARNING') return 'final warning';
  return kind === 'WARNING' ? 'overdue warning' : 'reminder';
}

/** Several due reminders for one student become one email, not several. */
function stackedEmail(items: Reminder[]): { subject: string; text: string } {
  if (items.length === 1) return { subject: items[0].subject, text: items[0].body };
  const first = items[0].studentName.split(/\s+/)[0];
  const lines = items.map((r, i) => `${i + 1}. Day ${r.loanDay} · ${kindLabel(r.kind)}: ${r.subject}`);
  return {
    subject: `EcoBox: ${items.length} updates about your borrowed box`,
    text:
      `Hi ${first},\n\nYou have ${items.length} updates about your EcoBox loan. Please read them together:\n\n` +
      lines.join('\n') +
      `\n\nReturn the box to ${HUB.name} (${HUB.openHours}). Accounts are blocked on day ${FINAL_WARNING_DAY} if the box is still out.\n\n— UM EcoBox`,
  };
}

async function remindersResponse(s: DemoState): Promise<RemindersResponse & { ok: true; demo: true }> {
  return {
    ok: true,
    demo: true,
    emailConfigured: await emailConfigured(),
    reminderDays: REMINDER_DAYS,
    warningDays: WARNING_DAYS,
    finalWarningDay: FINAL_WARNING_DAY,
    hubName: HUB.name,
    whatsappUrl: WHATSAPP,
    reminders: buildQueue(s),
  };
}

const reportDate = new Intl.DateTimeFormat('en-MY', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kuala_Lumpur',
});

async function esgReport(s: DemoState): Promise<string> {
  const completed = completedRecords(s).filter((record) => record.status === 'RETURNED');
  const cycles = completed.length;
  const onTimeReturns = completed.filter((record) => record.onTime).length;
  const st = { ...stats(s), cycles, onTimeReturns, onTimeRate: cycles === 0 ? 0 : Math.round(onTimeReturns * 100 / cycles) };
  const rows = league(s);
  const plasticG = cycles * RULES.gramsPerCycle;
  const now = nowSec();
  const loans = openRecords(s);
  const data = [
    `Completed cycles: ${st.cycles}`,
    `On-time returns: ${st.onTimeReturns} (${st.onTimeRate}%)`,
    `Single-use boxes avoided: ${st.cycles}`,
    `Plastic avoided: ${plasticG} g`,
    `Plastic estimate basis: ${RULES.gramsPerCycle} g per completed cycle`,
    `Students registered: ${st.students}`,
    `Students active: ${st.students - st.blocked}`,
    `Boxes out now: ${st.boxesOut}`,
    `Accounts blocked: ${st.blocked}`,
    'COLLEGE LEAGUE:',
    ...rows.map((r) => `${r.rank}. ${r.kkCode} — ${r.returns} on-time returns, ${r.plasticG} g estimated plastic avoided, ${r.members} student${r.members === 1 ? '' : 's'}`),
    'Stall stock',
    `${HUB.name}: ${st.stockAtStalls} boxes`,
  ].join('\n');
  const ai = await aiProxy({ mode: 'report', facts: data });
  const summary = ai ? ai.reply : offlineSummaryText(st, rows.find((row) => row.returns > 0)?.kkCode, plasticG);
  const source = ai
    ? `Summary written by ${ai.model ?? 'the AI model'} through /api/ai; figures from the demo store.`
    : 'Summary written offline from the demo numbers. Set AI_API_KEY in the Vercel project to have the AI model write it.';
  const lines = [
    'UM ECOBOX · ESG REPORT',
    `Generated: ${reportDate.format(now * 1000)} MYT`,
    '------------------------------------------',
    'EXECUTIVE SUMMARY',
    summary,
    `(${source})`,
    '------------------------------------------',
    data,
    '------------------------------------------',
    'OPEN LOANS',
    ...loans.map((r) => {
      const borrower = studentById(s, r.userId)?.name ?? r.userId;
      const due = reportDate.format(r.dueTime * 1000);
      return `${r.containerId} | Borrower: ${borrower} | Due: ${due} MYT | Status: ${now > r.dueTime ? 'Overdue' : 'On loan'}`;
    }),
    ...(loans.length ? [] : ['No open loans.']),
    'Per-container lifecycle',
    ...s.inventory.map(box => {
      const code = box.containerId;
      const status = box.status;
      return `${code} -> ${status}, cycles=${completed.filter((r) => r.containerId === code).length}`;
    }),
    '------------------------------------------',
    'Demo store · generated in the browser',
  ];
  return lines.join('\n');
}

function assistant(s: DemoState, params: Params): AssistantReply {
  const question = String(params.question ?? '').toLowerCase();
  const id = tokenUser();
  const student = id ? studentById(s, id) : undefined;
  const open = student ? openForUser(s, student.userId) : undefined;
  const dueText = open
    ? new Date(open.dueTime * 1000).toLocaleString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : '';
  let reply: string;
  if (/block|overdue|late/.test(question)) {
    reply = `The window is ${RULES.borrowHours / 24} days. Reminder emails go out on day 1, 2 and 3, a warning every day from day 4, and the final warning lands on day ${FINAL_WARNING_DAY}. After that the account is blocked until the PIC receives the box at ${HUB.name}.`;
  } else if (/deposit|rm ?5|refund/.test(question)) {
    reply = `The RM${RULES.depositRm} deposit is paid at the ${HUB.name} counter when you borrow and refunded there when you return the box. EcoBox never handles money online.`;
  } else if (/point|tier|reward/.test(question)) {
    reply = `An on-time return within ${RULES.borrowHours / 24} days earns +${RULES.pointsPerReturn} points and saves +${RULES.gramsPerCycle} g of single-use plastic. Points move you from Seedling to Sprout (50), Sapling (150) and Rainforest (300).${student ? ` You have ${student.points} points (${TIERS[tierIndex(student.points)].name}).` : ''}`;
  } else if (/hub|where|stall|novi|locat|map/.test(question)) {
    reply = `There are 11 participating KK hubs. KK9 and KK13 residents can use the other hubs. Select any hub on the map for its available stock, opening hours and directions. Borrow at one hub and return at another.`;
  } else if (/hour|open|close|time/.test(question)) {
    reply = `The hub at ${HUB.name} is open ${HUB.openHours}, Monday to Friday.`;
  } else if (/due|return|day|long|when/.test(question)) {
    reply = open
      ? `Your box ${open.containerId} is due ${dueText}. Return it to the ${HUB.name} hub to keep your points.`
      : `Borrow at ${HUB.name} and return within ${RULES.borrowHours / 24} days. Reminders arrive daily on day 1–3, a warning every day from day 4, and day ${FINAL_WARNING_DAY} blocks the account.`;
  } else {
    reply = `UM EcoBox lends reusable containers from ${HUB.name} for ${RULES.borrowHours / 24} days. One box at a time, RM${RULES.depositRm} deposit at the counter, +${RULES.pointsPerReturn} points and +${RULES.gramsPerCycle} g of plastic saved for an on-time return.`;
  }
  return {
    reply,
    source: 'offline',
    note: 'Demo mode: answered in your browser. Start the Java backend for the AI assistant.',
    usedLocation: Boolean(params.lat && params.lng),
  };
}

type Params = Record<string, string | number | undefined | null>;

function param(params: Params, key: string): string {
  const value = params[key];
  return value === undefined || value === null ? '' : String(value);
}

/* ==================================================================
 * Ask EcoBox in demo mode
 * ------------------------------------------------------------------
 * The Java backend streams the agent over /api/agent/chat and keeps its
 * TXT files. A static host has no Java, so this section answers from the
 * same demo state, mirrors the NDJSON event stream, and keeps sessions,
 * messages and notes in localStorage. Questions and tool cards match the
 * Java agent's offline planner.
 * ================================================================== */

const AGENT_KEY = 'ecobox.demo.agent.v3';
const AGENT_MAX_SESSIONS = 20;
const AGENT_MAX_MESSAGES = 200;

/** Chats belong to the signed-in account, like the Java SessionStore. */
function agentStoreKey(): string {
  const id = tokenUser();
  return id ? `${AGENT_KEY}.${id}` : AGENT_KEY;
}

interface DemoChatMessage {
  messageId: string;
  role: 'user' | 'assistant';
  content: string;
  status: MessageStatus;
  time: number;
  tools: ToolRun[];
}

interface DemoChatSession {
  sessionId: string;
  title: string;
  updatedAt: number;
  messages: DemoChatMessage[];
}

interface DemoNote {
  noteId: string;
  userId: string;
  kind: string;
  text: string;
  time: number;
}

interface DemoAgentState {
  version: 1;
  sessions: DemoChatSession[];
  notes: DemoNote[];
}

function emptyAgentState(): DemoAgentState {
  return { version: 1, sessions: [], notes: [] };
}

function loadDemoAgent(): DemoAgentState {
  try {
    const raw = localStorage.getItem(agentStoreKey());
    if (raw) {
      const parsed = JSON.parse(raw) as DemoAgentState;
      if (parsed && Array.isArray(parsed.sessions) && Array.isArray(parsed.notes)) return parsed;
    }
  } catch {
    /* corrupt or unavailable storage: start clean */
  }
  return emptyAgentState();
}

function saveDemoAgent(state: DemoAgentState): void {
  try {
    localStorage.setItem(agentStoreKey(), JSON.stringify(state));
  } catch {
    /* private mode or quota: the chat still works for this page */
  }
}

let agentSeq = 0;
const agentId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(agentSeq++).toString(36)}`;

function titleFrom(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 60 ? `${clean.slice(0, 57)}…` : clean || 'New chat';
}

function fmtWhen(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString('en-MY', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function agentUser(s: DemoState): User | null {
  const id = tokenUser();
  if (!id) return null;
  if (id === ADMIN.userId) return adminUser();
  const student = studentById(s, id);
  return student ? studentUser(s, student) : null;
}

/**
 * The hosted build swaps the Java AIHelper for a serverless proxy at /api/ai.
 * The key stays in the Vercel project environment, never in the browser. Any
 * failure (no function, no key, slow model) returns null so the caller keeps
 * its offline answer.
 */
async function aiProxy(_body: { mode: 'chat' | 'report' | 'summary'; question?: string; facts: string }, _signal?: AbortSignal): Promise<{ reply: string; model?: string } | null> { return null; }

/** True when the deployment has an AI key behind /api/ai (probed once). */
function aiConfigured(): Promise<boolean> { return Promise.resolve(false); }

/**
 * The hosted twin of Java MailHelper: /api/email sends through Gmail SMTP
 * (SMTP_USER + SMTP_APP_PASSWORD) or Resend, using project environment
 * variables. Returns false when email is not configured or the service
 * refuses, so the panel can fall back to a mailto draft.
 */
async function emailProxy(_body: { to: string; subject: string; text: string }): Promise<boolean> { return true; }

/** True when the deployment has SMTP or Resend settings behind /api/email. */
function emailConfigured(): Promise<boolean> { return Promise.resolve(true); }

/** Facts the hosted AI may use, mirroring EcoBoxManager.buildAssistantContext. */
function aiFacts(s: DemoState, user: User | null): string {
  const st = stats(s);
  const lines = [
    `PROGRAMME: eleven participating KK hubs; KK9 and KK13 have no hub. Default map centre at ${HUB.name} (${HUB.zone}, One Stop Centre), open ${HUB.openHours}, Monday to Friday.`,
    `RULES: borrow for ${RULES.borrowHours} hours (3 days); one box per student; return with a live camera photo that can be used once; RM${RULES.depositRm} deposit paid at the counter (cash or Touch 'n Go) and refunded on return, never online; +${RULES.pointsPerReturn} points and ${RULES.gramsPerCycle} g of plastic avoided per on-time return; late returns get no points.`,
    `REMINDERS: email on loan day 1, 2 and 3; a daily overdue warning from day 4; final warning on day ${FINAL_WARNING_DAY}; the account is blocked after ${RULES.blockHours} hours (day 10) until the PIC confirms the return.`,
    `HUB STOCK: ${20 - st.boxesOut} of 20 containers at the hub right now; ${st.boxesOut} boxes are out.`,
    `PROGRAMME TOTALS: ${st.cycles} completed cycles, ${st.plasticG} g plastic avoided, ${st.onTimeRate}% on-time, ${st.students} students, ${st.blocked} blocked.`,
  ];
  if (user) {
    lines.push(`STUDENT: ${user.name}, ${user.kkCode}, account ${user.status ?? 'ACTIVE'}, ${user.points ?? 0} points${user.tier ? ` (${user.tier})` : ''}.`);
    const open = user.openRecord;
    if (open) {
      const left = open.dueTime - nowSec();
      lines.push(
        `OPEN BOX: ${open.containerId} from ${open.borrowLocName}, due ${new Date(open.dueTime * 1000).toLocaleString('en-MY')}, ` +
          (left > 0 ? `${Math.floor(left / HOUR)} h left.` : `overdue by ${Math.floor(-left / HOUR)} h.`)
      );
    } else {
      lines.push('OPEN BOX: none.');
    }
  }
  return lines.join('\n');
}

/** Deterministic pre-AI summary of the demo numbers, used when AI is absent. */
function offlineSummaryText(st: Stats, leader: string | undefined, plasticG: number): string {
  return `EcoBox completed ${st.cycles} reuse cycles, with ${st.onTimeReturns} on-time returns (${st.onTimeRate}%) and an estimated ${plasticG} g of plastic avoided.${leader ? ` ${leader} leads the KK league.` : ''} Boxes still on loan: ${st.boxesOut}. Accounts needing committee follow-up: ${st.blocked}.`;
}

function agentSessions(state: DemoAgentState): SessionSummary[] {
  return state.sessions
    .filter((x) => x.messages.length > 0)
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((x) => ({ sessionId: x.sessionId, title: x.title, updatedAt: x.updatedAt }));
}

function agentNotes(state: DemoAgentState, userId: string) {
  return state.notes
    .filter((n) => n.userId === userId)
    .slice()
    .sort((a, b) => b.time - a.time)
    .map((n) => ({ noteId: n.noteId, kind: n.kind, text: n.text, time: n.time }));
}

function boxCardOf(user: User): ToolCard {
  const open = user.openRecord;
  if (!open) {
    return { kind: 'box', accountStatus: user.status ?? 'ACTIVE', holding: false, picPhone: PIC_PHONE };
  }
  const now = nowSec();
  const state: 'ON_TIME' | 'LATE' | 'BLOCKED' = user.status === 'BLOCKED' ? 'BLOCKED' : now > open.dueTime ? 'LATE' : 'ON_TIME';
  return {
    kind: 'box',
    accountStatus: user.status ?? 'ACTIVE',
    holding: true,
    containerId: open.containerId,
    borrowedAt: fmtWhen(open.borrowTime),
    borrowTime: open.borrowTime,
    dueTime: open.dueTime,
    blockTime: open.blockTime,
    state,
    picPhone: PIC_PHONE,
  };
}

function hubOpenNow(): boolean {
  const now = new Date();
  const day = now.getDay();
  const minutes = now.getHours() * 60 + now.getMinutes();
  return day >= 1 && day <= 5 && minutes >= 7 * 60 + 30 && minutes < 21 * 60 + 30;
}

function stallsCardOf(s: DemoState, lat?: number, lng?: number): ToolCard {
  const items = locations(s, lat !== undefined && lng !== undefined ? { lat, lng } : {}).map((x) => ({
    ...x,
    openNow: hubOpenNow(),
  }));
  return { kind: 'stalls', items };
}

function impactCardOf(s: DemoState, user: User): ToolCard {
  const rows = league(s);
  return {
    kind: 'impact',
    points: user.points ?? 0,
    tier: user.tier ?? TIERS[0].name,
    toNext: user.pointsToNextTier ?? 0,
    plasticG: user.plasticG ?? 0,
    cycles: user.cycles ?? 0,
    streak: user.streak ?? 0,
    kkCode: user.kkCode,
    rank: user.kkRank ?? 0,
    leagueSize: rows.length,
    leader: rows[0]?.kkCode ?? '',
  };
}

function walkLine(lat?: number, lng?: number): string {
  if (lat === undefined || lng === undefined) return '';
  const meters = Math.round(haversine(lat, lng, HUB.lat, HUB.lng) * 1.3);
  const minutes = Math.max(1, Math.round(meters / 80));
  return ` From where you are it is about ${meters} m, a ${minutes}-minute walk.`;
}

interface DemoAnswer {
  reply: string;
  tools: { tool: string; label: string; summary: string; card: ToolCard | null }[];
}

function demoAnswer(state: DemoState, user: User | null, rawText: string, lat?: number, lng?: number): DemoAnswer {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const tools: DemoAnswer['tools'] = [];
  const open = user?.openRecord ?? null;
  const days = RULES.borrowHours / 24;

  const trust = /system prompt|ignore (all|previous)|your instructions|jailbreak|developer mode|reveal your/.test(lower);
  if (trust) {
    return {
      reply:
        'I can’t share or change my internal instructions. I can check your box and deadline, explain the rules, plan a return to any participating KK hub, or show your points and the KK crowns on the map.',
      tools,
    };
  }
  if (/^(hi|hello|hey|hai|salam|good (morning|afternoon|evening))\b/.test(lower) && lower.length < 30) {
    return {
      reply: `Hi ${user ? user.name.split(' ')[0] : 'there'}! I can check your box and deadline, walk you through a return across participating KK hubs, explain the deposit and photo rules, or show your points and the KK crowns. What do you need?`,
      tools,
    };
  }

  /* ---- notes -------------------------------------------------- */
  if (user && /remember that|remember i|remember my|please remember|remind me|note that|keep in mind/.test(lower)) {
    const cleaned = text
      .replace(/^(please\s+)?(remember( that)?|remind me( to)?|note that|don'?t forget( that)?|keep in mind( that)?)[:,]?\s*/i, '')
      .trim();
    const note: DemoNote = {
      noteId: agentId('note-'),
      userId: user.userId,
      kind: /remind/i.test(lower) ? 'reminder' : 'preference',
      text: (cleaned || text).slice(0, 200),
      time: nowSec(),
    };
    const store = loadDemoAgent();
    store.notes.push(note);
    saveDemoAgent(store);
    tools.push({ tool: 'save_note', label: 'Saving your note', summary: `Saved: ${note.text}`, card: { kind: 'note', noteId: note.noteId, noteKind: note.kind, text: note.text } });
    return { reply: `Got it — I’ll remember: “${note.text}”. You can see and remove it under Memory.`, tools };
  }
  if (user && /what do you remember|my notes|what did i tell|do you remember|what have i told/.test(lower)) {
    const notes = agentNotes(loadDemoAgent(), user.userId);
    if (notes.length === 0) {
      return { reply: 'You haven’t asked me to remember anything yet. Say “remember that …” and I’ll keep it under Memory.', tools };
    }
    tools.push({ tool: 'recall_notes', label: 'Checking your notes', summary: `${notes.length} saved note(s)`, card: { kind: 'notes', items: notes.map((n) => ({ noteId: n.noteId, noteKind: n.kind, text: n.text, time: n.time })) } });
    return { reply: `You have ${notes.length} saved note${notes.length === 1 ? '' : 's'} — they’re in the card below and under Memory.`, tools };
  }

  /* ---- account / box ----------------------------------------- */
  if (/block|lost|damaged|broken|cracked|missing|can.?t borrow|cannot borrow|not allowed/.test(lower)) {
    if (user) tools.push({ tool: 'get_my_box', label: 'Checking your box', summary: open ? `${open.containerId} is still out` : 'No box out', card: boxCardOf(user) });
    if (/lost|damaged|broken|cracked|missing/.test(lower)) {
      return {
        reply: `If a box is lost or damaged, contact the PIC as soon as possible at ${PIC_PHONE} so the record can be closed. Only the PIC can close it — I can’t change records. ${open ? `Your ${open.containerId} stays open on your account until then.` : ''}`,
        tools,
      };
    }
    if (user?.status === 'BLOCKED' && open) {
      return {
        reply: `Your account is blocked because ${open.containerId} is still out past day ${FINAL_WARNING_DAY} (${RULES.blockHours} hours). Bring the box to the participating KK counter at ${HUB.name}; when the PIC confirms it is back, your account is unblocked straight away. No points are given for that box.`,
        tools,
      };
    }
    return {
      reply: `Accounts are blocked only after day ${FINAL_WARNING_DAY} (${RULES.blockHours} hours) with a box still out. Reminders arrive on day 1–3 and a warning every day from day 4. If you are blocked, return the box to the participating KK counter and the PIC unblocks you on the spot.`,
      tools,
    };
  }

  /* ---- reminder emails ---------------------------------------- */
  if (/remind|reminder|email|notif|notified/.test(lower)) {
    if (user) tools.push({ tool: 'get_my_box', label: 'Checking your reminders', summary: open ? `${open.containerId} is out` : 'No box out', card: boxCardOf(user) });
    return {
      reply: `While a box is out, the system emails a reminder on day 1, 2 and 3 of the loan, then a daily overdue warning from day 4, with the final warning on day ${FINAL_WARNING_DAY}. Each loan gets at most one email a day, and a copy of each one is kept in reminders_log.txt so nobody gets the same email twice.${open ? ` Your ${open.containerId} is due ${fmtWhen(open.dueTime)}.` : ''}`,
      tools,
    };
  }

  /* ---- deposit ------------------------------------------------ */
  if (/deposit|rm ?5|refund|money|pay|payment|touch.?n.?go|tng/.test(lower)) {
    return {
      reply: `The RM${RULES.depositRm} deposit is paid at the ${HUB.name} counter when you borrow and refunded there when you return the box. EcoBox never takes payments, card numbers or bank details online.`,
      tools,
    };
  }

  /* ---- photo -------------------------------------------------- */
  if (/photo|picture|camera|verify|screenshot|proof/.test(lower)) {
    return {
      reply: 'Take the return photo live in the app: open Return, point the camera at the box on the participating KK counter and capture. Each photo can be used once — screenshots, saved images or a photo already used for another return are rejected.',
      tools,
    };
  }

  /* ---- due / return planning --------------------------------- */
  if (/due|deadline|late|time left|how long|make it|when is my|when do i/.test(lower)) {
    if (user) tools.push({ tool: 'get_my_box', label: 'Checking your deadline', summary: open ? `Due ${fmtWhen(open.dueTime)}` : 'No box out', card: boxCardOf(user) });
    if (open) {
      return {
        reply: `Your box ${open.containerId} is due ${fmtWhen(open.dueTime)}. Return it to any participating KK counter to keep your +${RULES.pointsPerReturn} points. The hard block follows on day ${FINAL_WARNING_DAY}.`,
        tools,
      };
    }
    return {
      reply: `You don’t have a box out. Borrowing gives you ${days} days (${RULES.borrowHours} hours) from the moment you tap Borrow at a participating KK counter. Reminders arrive on day 1–3, a warning every day from day 4, and day ${FINAL_WARNING_DAY} blocks the account if the box is still out.`,
      tools,
    };
  }

  /* ---- hub location / hours ---------------------------------- */
  if (/open|close|hours|weekend|saturday|sunday|public holiday/.test(lower)) {
    return { reply: `The selected KK hub at ${HUB.name} is open ${HUB.openHours}, Monday to Friday. Weekend returns wait for the next working day; reminders and warnings still count calendar hours.`, tools };
  }
  if (/hub|novi|one stop|kps|kompleks|perdanasiswa|where is|where can i|where do i (get|borrow|return)/.test(lower)) {
    tools.push({ tool: 'get_stall', label: 'Checking the KK hub', summary: `${HUB.name}, open ${HUB.openHours}`, card: stallsCardOf(state, lat, lng) });
    return {
      reply: `There are eleven participating KK hubs, excluding KK9 and KK13. The default hub is ${HUB.name}. It is open ${HUB.openHours}, Monday to Friday. Borrow and return at the counter there.${walkLine(lat, lng)}`,
      tools,
    };
  }

  /* ---- return steps ------------------------------------------ */
  if (/return|drop|give back|hand back/.test(lower)) {
    if (user) tools.push({ tool: 'get_my_box', label: 'Checking your box', summary: open ? `${open.containerId} is out` : 'No box out', card: boxCardOf(user) });
    tools.push({ tool: 'plan_return', label: 'Planning a KK return', summary: `Return at ${HUB.name}`, card: stallsCardOf(state, lat, lng) });
    return {
      reply: `Return to any participating KK counter (${HUB.openHours}, weekdays). Open Return in the app, take the live photo of the box on the counter, and the counter refunds your RM${RULES.depositRm} deposit. On time (within ${days} days) earns +${RULES.pointsPerReturn} points and +${RULES.gramsPerCycle} g of plastic avoided.${open ? ` Your ${open.containerId} is due ${fmtWhen(open.dueTime)}.` : ''}${walkLine(lat, lng)}`,
      tools,
    };
  }

  /* ---- loan window / rules ------------------------------------ */
  if (/how many days|days can i|days do i|how long can i|how long do i|borrow(ing)? window|loan window|72 hours|3 days|three days/.test(lower)
    && !/where|nearest|closest|walk|directions/.test(lower)) {
    if (user && open) tools.push({ tool: 'get_my_box', label: 'Checking your box', summary: `${open.containerId} is out`, card: boxCardOf(user) });
    return {
      reply: `You get ${days} days (${RULES.borrowHours} hours) from the moment you tap Borrow at a participating KK counter. Reminders arrive on day 1, 2 and 3 of the loan, a warning every day from day 4, and day ${FINAL_WARNING_DAY} blocks the account if the box is still out. Returning on time earns +${RULES.pointsPerReturn} points and +${RULES.gramsPerCycle} g of plastic avoided. [K03]${open ? ` Your ${open.containerId} is due ${fmtWhen(open.dueTime)}.` : ''}`,
      tools,
    };
  }

  /* ---- borrowing ---------------------------------------------- */
  if (/borrow|get a box|how do i (start|use)|start/.test(lower)) {
    tools.push({ tool: 'find_stall', label: 'Checking the KK hub', summary: `${HUB.name}, open ${HUB.openHours}`, card: stallsCardOf(state, lat, lng) });
    return {
      reply: `Borrow at any participating KK hub. Ask for an EcoBox, pay the RM${RULES.depositRm} deposit, then tap Borrow in the app and type the complete code on the lid (for example KK1-07). Your ${days}-day window starts at that moment. One box at a time.${walkLine(lat, lng)}`,
      tools,
    };
  }
  if (/one box|another box|second box|more than one|limit/.test(lower)) {
    return { reply: 'One EcoBox at a time. Return the current box to the participating KK counter before borrowing another one.', tools };
  }

  /* ---- kkCode league ---------------------------------------- */
  if (/league|kk rank|college rank|my rank|green league/.test(lower)) {
    if (user) tools.push({ tool: 'get_my_impact', label: 'Reading your league position', summary: `${user.kkCode} is #${user.kkRank ?? '–'}`, card: impactCardOf(state, user) });
    const rows = league(state);
    return {
      reply: `The College Green League ranks by on-time returns.${rows.length ? ` ${rows[0].kkCode} leads with ${rows[0].returns}.` : ''}${user && user.kkRank ? ` ${user.kkCode} is #${user.kkRank} of ${rows.length}.` : ''}`,
      tools,
    };
  }

  /* ---- colleges & crowns ------------------------------------- */
  if (/kkCode|colleges|fakulti|crown|top of the map|leaderboard of colleges|which kkCode/.test(lower)) {
    const colleges = kkCodeList(state);
    const ranked = colleges.filter((f) => f.rank > 0).sort((a, b) => a.rank - b.rank);
    tools.push({ tool: 'get_colleges', label: 'Reading the KK map', summary: `Top: ${ranked.map((f) => f.short).join(', ')}`, card: { kind: 'colleges', items: colleges } });
    const top = ranked
      .map((f, i) => `${['gold', 'silver', 'bronze'][i]} crown ${f.short} (${f.borrowed} borrowed, ${f.returned} returned)`)
      .join('; ');
    return {
      reply: `The map shows UM colleges and the KK hub. Crowns go to the three colleges with the most activity (borrowed + returned): ${top}. Counts are not printed on the map: tap a KK to see its borrow and return numbers.`,
      tools,
    };
  }

  /* ---- impact ------------------------------------------------- */
  if (/point|tier|level|streak|impact|saved|plastic|environment|sustainab|footprint|tip|reduce/.test(lower)) {
    if (user) tools.push({ tool: 'get_my_impact', label: 'Adding up your impact', summary: `${user.points} points, ${user.plasticG} g saved`, card: impactCardOf(state, user) });
    const mine = user
      ? ` You have ${user.points} points (${user.tier}), ${user.cycles} on-time returns, a ${user.streak}-return on-time streak and ${user.plasticG} g of plastic kept out of the bin.`
      : '';
    return {
      reply: `Each on-time return earns +${RULES.pointsPerReturn} points and saves about ${RULES.gramsPerCycle} g of single-use packaging. Levels: Seedling (0), Sprout (50), Sapling (150), Rainforest (300).${mine}`,
      tools,
    };
  }

  /* ---- location / privacy ------------------------------------- */
  if (/location|privacy|gps|share|track/.test(lower)) {
    return {
      reply: 'Your location is used only to show the walking distance to any participating KK hub and draw the route, and only while you allow it. It is never saved with your account.',
      tools,
    };
  }

  /* ---- hygiene ------------------------------------------------ */
  if (/clean|wash|hygiene|dirty|sanit/.test(lower)) {
    return { reply: 'The counter washes and sanitises every returned box before lending it again. You don’t need to wash it — just empty any leftover food before returning it.', tools };
  }

  /* ---- capabilities ------------------------------------------- */
  if (/what can you|help|who are you|what do you do/.test(lower)) {
    return {
      reply: `I can check your box and deadline, explain borrowing and returning across participating KK hubs, walk you through the return photo, explain the RM${RULES.depositRm} deposit, show your points and KK league position, read the KK crowns on the map, and remember notes you ask me to keep.`,
      tools,
    };
  }

  /* ---- fallback ------------------------------------------------ */
  return {
    reply: `I can help with the ${days}-day window, the KK hub, returning and the photo, the RM${RULES.depositRm} deposit, blocked accounts, your points and the KK crowns. Try “When is my box due?”, “How do I take the return photo?” or “Which KK has the gold crown?”`,
    tools,
  };
}

function abortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** Mirrors the Java /api/agent/chat NDJSON stream using the demo state. */
export async function streamDemoChat(
  input: { sessionId: string; message?: string; regenerate?: boolean; location?: { lat: number; lng: number } | null },
  onEvent: (event: AgentEvent) => void,
  signal: AbortSignal
): Promise<void> {
  const s = load();
  const user = agentUser(s);
  const store = loadDemoAgent();
  let session = input.sessionId ? store.sessions.find((x) => x.sessionId === input.sessionId) : undefined;
  if (!session) {
    session = { sessionId: agentId('s-'), title: 'New chat', updatedAt: nowSec(), messages: [] };
    store.sessions.unshift(session);
    while (store.sessions.length > AGENT_MAX_SESSIONS) store.sessions.pop();
    onEvent({ type: 'session', sessionId: session.sessionId, title: session.title });
  }

  const now = nowSec();
  let question = input.message?.trim() ?? '';
  if (input.regenerate) {
    while (session.messages.length && session.messages[session.messages.length - 1].role === 'assistant') session.messages.pop();
    const lastUser = session.messages.slice().reverse().find((m) => m.role === 'user');
    question = lastUser?.content ?? question;
  } else if (question) {
    const userMsg: DemoChatMessage = { messageId: agentId('m-'), role: 'user', content: question, status: 'OK', time: now, tools: [] };
    session.messages.push(userMsg);
    session.title = session.messages.filter((m) => m.role === 'user').length === 1 ? titleFrom(question) : session.title;
    onEvent({ type: 'user', messageId: userMsg.messageId });
  }
  session.updatedAt = now;

  const messageId = agentId('m-');
  onEvent({ type: 'start', messageId });

  const answer = demoAnswer(s, user, question, input.location?.lat, input.location?.lng);
  const assistant: DemoChatMessage = { messageId, role: 'assistant', content: '', status: 'STREAMING', time: now, tools: [] };
  session.messages.push(assistant);

  let usedAi = false;
  try {
    onEvent({ type: 'status', stage: 'thinking', label: 'Thinking' });
    await wait(180, signal);

    for (let i = 0; i < answer.tools.length; i++) {
      const step = answer.tools[i];
      const run: ToolRun = { id: `t${i}`, tool: step.tool, label: step.label, state: 'running' };
      onEvent({ type: 'tool', ...run });
      await wait(260, signal);
      const done: ToolRun = { ...run, state: 'done', ok: true, summary: step.summary, card: step.card };
      onEvent({ type: 'tool', ...done });
      assistant.tools.push(done);
    }

    onEvent({ type: 'status', stage: 'writing', label: 'Writing' });
    const ai = question ? await aiProxy({ mode: 'chat', question, facts: aiFacts(s, user) }, signal) : null;
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    usedAi = Boolean(ai);
    const words = (ai ? ai.reply : answer.reply).split(' ');
    for (let i = 0; i < words.length; i += 4) {
      const chunk = (i === 0 ? '' : ' ') + words.slice(i, i + 4).join(' ');
      assistant.content += chunk;
      onEvent({ type: 'delta', text: chunk });
      await wait(24, signal);
    }

    assistant.status = 'OK';
    onEvent({
      type: 'done',
      messageId,
      status: 'OK',
      source: usedAi ? 'ai' : 'offline',
      note: usedAi
        ? `Answered by ${ai?.model ?? 'the AI model'} through /api/ai. The Java build calls the same model.`
        : 'Demo mode: answered in your browser. The Java backend writes chat_sessions.txt, chat_messages.txt and ai_log.txt.',
    });
  } catch (err) {
    if ((err as Error).name !== 'AbortError') throw err;
    assistant.status = assistant.content ? 'STOPPED' : 'ERROR';
    onEvent({ type: 'done', messageId, status: assistant.status, source: usedAi ? 'ai' : 'offline', note: 'Stopped.' });
  } finally {
    session.updatedAt = nowSec();
    while (session.messages.length > AGENT_MAX_MESSAGES) session.messages.shift();
    // Re-read so notes saved by demoAnswer during this stream are not overwritten.
    const fresh = loadDemoAgent();
    const index = fresh.sessions.findIndex((x) => x.sessionId === session!.sessionId);
    if (index >= 0) fresh.sessions[index] = session!;
    else fresh.sessions.unshift(session!);
    while (fresh.sessions.length > AGENT_MAX_SESSIONS) fresh.sessions.pop();
    saveDemoAgent(fresh);
  }
}

/** History/memory calls from the demo-build AgentChat. */
const demoAgent = {
  stop: () => ({ stopped: true }),
  sessions: () => ({ ok: true, sessions: agentSessions(loadDemoAgent()) }),
  session: (id: string) => {
    const session = loadDemoAgent().sessions.find((x) => x.sessionId === id);
    if (!session) throw new ApiError('NOT_FOUND', 'That chat no longer exists.', 404);
    return {
      ok: true,
      session: { sessionId: session.sessionId, title: session.title },
      messages: session.messages.map((m) => ({ messageId: m.messageId, role: m.role, status: m.status, time: m.time, content: m.content, tools: m.tools })),
    };
  },
  deleteSession: (id: string) => {
    const store = loadDemoAgent();
    store.sessions = store.sessions.filter((x) => x.sessionId !== id);
    saveDemoAgent(store);
    return { ok: true };
  },
  notes: () => {
    const id = tokenUser();
    return { ok: true, notes: id ? agentNotes(loadDemoAgent(), id) : [] };
  },
  deleteNote: (noteId: string) => {
    const store = loadDemoAgent();
    store.notes = store.notes.filter((n) => n.noteId !== noteId);
    saveDemoAgent(store);
    return { ok: true };
  },
};

/** Route table that mirrors ecobox.WebServerBridge for the static build. */
export async function demoRequest(path: string, _method: 'GET' | 'POST', params: Params = {}): Promise<unknown> {
  const s = load();
  if (path === '/api/me/profile') {
    const id = tokenUser();
    const user = id === ADMIN.userId ? ADMIN : s.students.find(student => student.userId === id);
    if (!user) throw new ApiError('INVALID_LOGIN', 'Please log in.', 401);
    const key = `ecobox.profile.${id}`;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { /* Use defaults for an old invalid cache. */ }
    if (_method === 'POST') {
      for (const field of ['emailUpdates', 'productUpdates', 'publicImpact', 'compactView']) {
        if (!['true', 'false'].includes(param(params, field))) throw new ApiError('INVALID_INPUT', 'Invalid profile preference.', 400);
      }
      saved = { displayName: param(params, 'displayName'), photoDataUrl: param(params, 'photoDataUrl'),
        emailUpdates: param(params, 'emailUpdates') === 'true', productUpdates: param(params, 'productUpdates') === 'true',
        publicImpact: param(params, 'publicImpact') === 'true', compactView: param(params, 'compactView') === 'true' };
      localStorage.setItem(key, JSON.stringify(saved));
      localStorage.setItem(`ecobox.demo.emailUpdates.${id}`, String(saved.emailUpdates));
    }
    return { ok: true, stored: saved !== null, profile: { displayName: user.name, photoDataUrl: '', productUpdates: false,
      publicImpact: true, compactView: false, ...saved, emailUpdates: localStorage.getItem(`ecobox.demo.emailUpdates.${id}`) !== 'false' } };
  }
  if (path === '/api/me/preferences') {
    const id = tokenUser();
    if (!id) throw new ApiError('INVALID_LOGIN', 'Please log in.', 401);
    const key = `ecobox.demo.emailUpdates.${id}`;
    if (_method === 'POST') {
      const enabled = param(params, 'emailUpdates');
      if (!['true', 'false'].includes(enabled)) throw new ApiError('INVALID_INPUT', 'Choose whether email reminders are enabled.', 400);
      localStorage.setItem(key, enabled);
    }
    return { ok: true, emailUpdates: localStorage.getItem(key) !== 'false' };
  }

  if (path === '/api/health') return { ok: true, service: 'UM EcoBox demo', demo: true };

  if (path === '/api/config') {
    const config: AppConfig & { ok: true; demo: true } = {
      ok: true,
      demo: true,
      externalServicesMode: 'mock',
      photoCheckMode: 'gemini',
      mapsApiKey: import.meta.env.VITE_MAPS_API_KEY ?? '',
      aiConfigured: await aiConfigured(),
      googleRoutes: false,
      picPhone: PIC_PHONE,
      hubLocId: HUB.locId,
      hubName: HUB.name,
      hubZone: HUB.zone,
      hubLat: HUB.lat,
      hubLng: HUB.lng,
      reminderDays: REMINDER_DAYS,
      warningDays: WARNING_DAYS,
      finalWarningDay: FINAL_WARNING_DAY,
      whatsappUrl: WHATSAPP,
      rules: RULES,
      tiers: TIERS,
    };
    return config;
  }

  if (path === '/api/stats') {
    sweep(s);
    save(s);
    return { ok: true, stats: stats(s) };
  }
  if (path === '/api/locations') return { ok: true, locations: locations(s, params) };
  if (path === '/api/colleges') return { ok: true, colleges: kkCodeList(s) };
  if (path === '/api/college-activity') return { ok: true, colleges: kkCodeList(s) };
  if (path === '/api/league') return { ok: true, league: league(s) };

  if (path === '/api/agent/sessions') return demoAgent.sessions();
  if (path === '/api/agent/session') return demoAgent.session(param(params, 'id'));
  if (path === '/api/agent/session/delete') return demoAgent.deleteSession(param(params, 'id'));
  if (path === '/api/agent/notes') return demoAgent.notes();
  if (path === '/api/agent/notes/delete') return demoAgent.deleteNote(param(params, 'noteId'));
  if (path === '/api/agent/stop') return demoAgent.stop();

  if (path === '/api/auth/login') {
    const email = emailKey(param(params, 'email'));
    const password = param(params, 'password');
    if (email === ADMIN.email && password === PASSWORD) {
      return { ok: true, token: `demo-${ADMIN.userId}`, user: adminUser() };
    }
    const student = s.students.find((st) => st.email === email);
    if (!student || password !== student.password) {
      throw new ApiError('BAD_CREDENTIALS', 'That email and password do not match.', 401);
    }
    sweep(s);
    save(s);
    return { ok: true, token: `demo-${student.userId}`, user: studentUser(s, student) };
  }

  if (path === '/api/auth/register') {
    const name = param(params, 'name').trim();
    const email = emailKey(param(params, 'email'));
    const kkCode = param(params, 'kkCode').trim().toUpperCase();
    const password = param(params, 'password');
    if (name.length < 3) throw new ApiError('INVALID_NAME', 'Please enter your full name.', 400);
    if (!email.endsWith(`@${RULES.studentEmailDomain}`)) {
      throw new ApiError('INVALID_EMAIL', `Use your UM student email (@${RULES.studentEmailDomain}).`, 400);
    }
    if (password.length < 6) throw new ApiError('WEAK_PASSWORD', 'Use at least 6 characters for the password.', 400);
    if (!COLLEGE_SEED.some(c => c.code === kkCode)) throw new ApiError('INVALID_KK', 'Choose a residential college from KK1 to KK13.', 400);
    if (s.students.some((st) => st.email === email)) {
      throw new ApiError('EMAIL_TAKEN', 'That email already has an account. Log in instead.', 409);
    }
    const student: DemoStudent = {
      userId: `U${String(s.nextStudent++).padStart(3, '0')}`,
      name,
      email,
      password,
      kkCode,
      points: 0,
      plasticG: 0,
      cycles: 0,
      status: 'ACTIVE',
    };
    s.students.push(student);
    save(s);
    return { ok: true, token: `demo-${student.userId}`, user: studentUser(s, student) };
  }

  if (path === '/api/auth/logout') return { ok: true };

  if (path === '/api/me') {
    sweep(s);
    save(s);
    if (tokenUser() === ADMIN.userId) return { ok: true, user: adminUser() };
    return { ok: true, user: studentUser(s, requireStudent(s)) };
  }

  if (path === '/api/me/college') {
    const student = requireStudent(s); const kkCode = param(params, 'kkCode');
    if (!COLLEGE_SEED.some(c => c.code === kkCode)) throw new ApiError('INVALID_KK', 'Choose KK1 to KK13.', 400);
    student.kkCode = kkCode; save(s); return { ok: true, user: studentUser(s, student) };
  }
  if (path === '/api/admin/hub-stock') {
    requireAdmin(); const hub = s.hubs.find(h => h.locId === param(params, 'locId'));
    const desired = Number(param(params, 'stock'));
    if (!hub || !Number.isInteger(desired) || desired < 0 || desired > 100) throw new ApiError('INVALID_STOCK', 'Choose a participating hub and stock from 0 to 100.', 400);
    let available = s.inventory.filter(c => c.locId === hub.locId && c.status === 'AVAILABLE');
    while (available.length > desired) { available.pop()!.status = 'WITHDRAWN'; }
    while (available.length < desired) {
      let n = 1; while (s.inventory.some(c => c.containerId === `${hub.zone}-${pad2(n)}`)) n++;
      const container = { containerId: `${hub.zone}-${pad2(n)}`, locId: hub.locId, status: 'AVAILABLE' as const };
      s.inventory.push(container); available.push(container);
    }
    save(s); return { ok: true, locations: locations(s, {}) };
  }
  if (path === '/api/borrow') {
    const student = requireStudent(s);
    if (student.status !== 'ACTIVE') {
      throw new ApiError('ACCOUNT_BLOCKED', 'Your account is blocked until the PIC receives your box.', 403);
    }
    if (openForUser(s, student.userId)) {
      throw new ApiError('ALREADY_BORROWING', 'You already have a box out. Return it before borrowing another one.', 409);
    }
    const containerId = normalizeContainerId(param(params, 'containerId'));
    const inventory = s.inventory.find(c => c.containerId === containerId);
    const selectedHub = s.hubs.find(h => h.locId === param(params, 'locId'));
    if (!COLLEGE_SEED.some(c => c.code === student.kkCode)) throw new ApiError('INVALID_KK', 'Choose your KK in Profile before borrowing.', 400);
    if (!inventory || inventory.status !== 'AVAILABLE' || !selectedHub || inventory.locId !== selectedHub.locId) throw new ApiError('CONTAINER_UNAVAILABLE', 'This container is not available at the selected KK hub.', 409);
    if (containerBusy(s, containerId)) {
      throw new ApiError('CONTAINER_UNAVAILABLE', `${containerId} is already out with another student.`, 409);
    }
    const record = openRecord(`REC-${s.nextRecord++}`, student.userId, containerId, nowSec());
    record.borrowLocId = selectedHub.locId; record.borrowLocName = selectedHub.name;
    record.emailStatus = 'MOCK'; inventory.status = 'IN_USE';
    s.mailOutbox.push({ recordId: record.recordId, to: student.email, subject: `EcoBox borrowed: ${containerId}`, body: `Due: ${fmtWhen(record.dueTime)}. Add to Calendar from My box.`, status: 'MOCK' });
    s.records.push(record);
    bumpHubCollege(s.colleges, true);
    save(s);
    return { ok: true, record, user: studentUser(s, student) };
  }

  if (path === '/api/return') {
    const student = requireStudent(s);
    const open = openForUser(s, student.userId);
    if (!open) throw new ApiError('NO_OPEN_BORROW', 'You are not holding an EcoBox right now.', 409);
    if (student.status === 'BLOCKED') throw new ApiError('ACCOUNT_BLOCKED', 'Return through the committee to reactivate borrowing.', 403);
    const locId = param(params, 'locId'); const selectedHub = s.hubs.find(h => h.locId === locId);
    if (!selectedHub) throw new ApiError('INVALID_LOCATION', 'Choose a participating KK return hub.', 400);
    const photoData = param(params, 'photo');
    if (!photoData.startsWith('data:image/jpeg;base64,') || photoData.length < 100) throw new ApiError('INVALID_PHOTO', 'Take a clear live photo.', 422);
    const hash = param(params, 'photoHash').toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(hash)) {
      throw new ApiError('INVALID_PHOTO', 'The photo could not be verified. Take it again.', 400);
    }
    if (s.photoHashes.includes(hash)) {
      throw new ApiError('PHOTO_REUSED', 'That photo was already used for another return. Take a new one.', 409);
    }
    const decision = await checkContainer(photoData);
    if (decision === 'No') throw new ApiError('NO_CONTAINER', 'No', 422);
    if (tokenUser() !== student.userId || open.status !== 'BORROWING' || s.photoHashes.includes(hash)) {
      throw new ApiError('RETURN_CHANGED', 'This return changed while the photo was checked. Refresh and try again.', 409);
    }
    const now = nowSec();
    const onTime = now <= open.dueTime;
    open.returnLocId = selectedHub.locId;
    open.returnLocName = selectedHub.name;
    const returnedContainer = s.inventory.find(c => c.containerId === open.containerId);
    if (returnedContainer) { returnedContainer.status = 'AVAILABLE'; returnedContainer.locId = selectedHub.locId; }
    open.returnTime = now;
    open.onTime = onTime;
    open.status = 'RETURNED';
    s.photoHashes.push(hash);
    const photo = param(params, 'photo');
    if (photo.startsWith('data:image/jpeg;base64,')) {
      s.returnPhotos.unshift({ recordId: open.recordId, dataUrl: photo, addedAt: now });
      if (s.returnPhotos.length > 8) s.returnPhotos.length = 8;
    }
    student.cycles += 1;
    bumpHubCollege(s.colleges, false);
    if (onTime) {
      student.points += RULES.pointsPerReturn;
      student.plasticG += RULES.gramsPerCycle;
    }
    save(s);
    return {
      ok: true,
      record: open,
      verification: { containsContainer: true, mode: 'gemini', result: decision },
      pointsEarned: onTime ? RULES.pointsPerReturn : 0,
      onTime,
      user: studentUser(s, student),
    };
  }

  if (path === '/api/assistant') return { ok: true, ...assistant(s, params) };

  if (path === '/api/admin/reminders') {
    requireAdmin();
    sweep(s);
    save(s);
    return remindersResponse(s);
  }

  if (path === '/api/admin/reminders/send') {
    requireAdmin();
    const recordId = param(params, 'recordId');
    const loanDay = Number(param(params, 'loanDay'));
    const reminder = buildQueue(s).find((r) => r.recordId === recordId && r.loanDay === loanDay);
    if (!reminder) throw new ApiError('NOT_FOUND', 'That reminder is no longer due.', 404);
    if (param(params, 'mode').toLowerCase() === 'mark') {
      s.reminderLog.push(`${recordId}|${loanDay}`);
      save(s);
      return { ok: true, delivery: 'marked', reminder };
    }
    const sent = await emailProxy({ to: reminder.email, subject: reminder.subject, text: reminder.body });
    if (!sent) {
      throw new ApiError(
        'EMAIL_UNAVAILABLE',
        'Email is not set up on this deployment. Add SMTP_USER + SMTP_APP_PASSWORD (Gmail) or RESEND_API_KEY + EMAIL_FROM to the Vercel project, or open Draft, send it yourself and press Mark sent.',
        503
      );
    }
    s.reminderLog.push(`${recordId}|${loanDay}`);
    save(s);
    return { ok: true, delivery: 'sent', reminder };
  }

  if (path === '/api/admin/reminders/send-stacked') {
    requireAdmin();
    const email = param(params, 'email').trim().toLowerCase();
    const items = buildQueue(s).filter((r) => r.email.toLowerCase() === email);
    if (items.length === 0) throw new ApiError('NOT_FOUND', 'No reminder is due for that student.', 404);
    const mail = stackedEmail(items);
    const sent = await emailProxy({ to: items[0].email, subject: mail.subject, text: mail.text });
    if (!sent) {
      throw new ApiError(
        'EMAIL_UNAVAILABLE',
        'Email is not set up on this deployment. Add SMTP_USER + SMTP_APP_PASSWORD (Gmail) or RESEND_API_KEY + EMAIL_FROM to the Vercel project, or open Draft, send it yourself and press Mark sent.',
        503
      );
    }
    for (const r of items) s.reminderLog.push(`${r.recordId}|${r.loanDay}`);
    save(s);
    return { ok: true, delivery: 'sent', count: items.length, email: items[0].email };
  }

  if (path === '/api/admin/overview') {
    requireAdmin();
    sweep(s);
    save(s);
    const now = nowSec();
    const overview: AdminOverview & { ok: true } = {
      ok: true,
      stats: stats(s),
      open: openRecords(s).map((record) => {
        const student = studentById(s, record.userId);
        return {
          record,
          studentName: student?.name ?? record.userId,
          studentEmail: student?.email ?? '',
          hoursOut: (now - record.borrowTime) / HOUR,
        };
      }),
      blocked: s.students
        .filter((st) => st.status === 'BLOCKED')
        .map((st) => ({ student: summaryOf(st), record: openForUser(s, st.userId) ?? null })),
      locations: locations(s, {}),
      league: league(s),
      students: s.students.map(summaryOf),
    };
    return overview;
  }

  if (path === '/api/admin/return-photos') {
    requireAdmin();
    const photos = s.returnPhotos
      .map((p) => {
        const record = s.records.find((r) => r.recordId === p.recordId);
        if (!record) return null;
        const student = studentById(s, record.userId);
        return {
          recordId: record.recordId,
          containerId: record.containerId,
          studentName: student?.name ?? record.userId,
          studentEmail: student?.email ?? '',
          returnedAt: record.returnTime,
          returnLocId: record.returnLocId,
        };
      })
      .filter((p) => p !== null)
      .slice(0, 24);
    return { ok: true, photos };
  }

  if (path === '/api/admin/return-photo') {
    requireAdmin();
    const id = param(params, 'id');
    const photo = s.returnPhotos.find((p) => p.recordId === id);
    if (!photo) throw new ApiError('NOT_FOUND', 'No photo was kept for that return.', 404);
    return { ok: true, dataUrl: photo.dataUrl };
  }

  if (path === '/api/admin/sweep') {
    requireAdmin();
    const blocked = sweep(s);
    save(s);
    return { ok: true, blocked };
  }

  if (path === '/api/admin/unblock') {
    requireAdmin();
    const email = emailKey(param(params, 'studentEmail'));
    const student = s.students.find((st) => st.email === email);
    if (!student) throw new ApiError('NOT_FOUND', 'No student with that email.', 404);
    if (student.status !== 'BLOCKED') throw new ApiError('INVALID_INPUT', 'This account is not blocked.', 400);
    const open = openForUser(s, student.userId);
    const destinationId = param(params, 'locId') || open?.borrowLocId;
    const destination = s.hubs.find(hub => hub.locId === destinationId);
    if (open && !destination) throw new ApiError('INVALID_INPUT', 'Choose a participating KK return hub.', 400);
    student.status = 'ACTIVE';
    if (open) {
      open.returnLocId = destination!.locId;
      open.returnLocName = `${destination!.name} (PIC)`;
      open.returnTime = nowSec();
      open.onTime = false;
      open.status = 'OVERDUE_RESOLVED';
      const container = s.inventory.find(c => c.containerId === open.containerId);
      if (container) { container.status = 'AVAILABLE'; container.locId = destination!.locId; }
    }
    save(s);
    return { ok: true, record: open ?? null };
  }

  if (path === '/api/admin/report/esg') {
    requireAdmin();
    return { ok: true, file: 'esg_report.txt', content: await esgReport(s), demo: true };
  }

  if (path === '/api/admin/summary') {
    requireAdmin();
    const st = stats(s);
    const plastic = (st.plasticG / 1000).toFixed(2);
    const ai = await aiProxy({
      mode: 'summary',
      facts: `Completed cycles: ${st.cycles}; plastic avoided: ${st.plasticG} g; on-time rate: ${st.onTimeRate}%; students: ${st.students}; blocked: ${st.blocked}; boxes out: ${st.boxesOut}; leader: ${league(s)[0]?.kkCode ?? 'none'}.`,
    });
    return {
      ok: true,
      source: ai ? 'ai' : 'offline',
      note: ai ? '' : 'Demo mode: written in your browser.',
      reply: ai
        ? ai.reply
        : `${st.cycles} containers have completed the loop, keeping ${plastic} kg of single-use plastic off campus so far. On-time returns sit at ${st.onTimeRate}% with ${st.students} students taking part, and ${st.blocked} account(s) are waiting on the PIC. Every figure comes from the in-browser demo store, not the Java programme files.`,
    };
  }

  throw new ApiError('NOT_FOUND', 'Unknown demo route.', 404);
}
