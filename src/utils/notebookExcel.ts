import { NotebookItem, NotebookStoreData, SavedPhrase } from '../types';
import {
  findDuplicateSense,
  normalizeNotebookText,
  normalizePosOptional,
} from '../data/store';

export const NOTEBOOK_IMPORT_HEADERS = [
  'Từ vựng(W)',
  'Nghĩa(M)',
  'Giới tính(G)',
  'Phát âm(P)',
  'Loại từ(POS)',
  'Câu ví dụ(E)',
  'phái sinh(DER)',
  'Tương tự(SIM)',
  'Từ đồng nghĩa(S)',
  'Từ trái nghĩa(A)',
  'Mô tả(D)',
  'Đánh dấu(B)',
  'Ngày(C)',
  'Hình ảnh(I)',
] as const;

export const MAX_IMPORT_ROWS = 500;

export interface NotebookImportRow {
  text: string;
  meaningVi: string;
  pronunciation: string;
  pos: string;
  exampleEn: string;
  derivatives: string;
  similarWords: string;
  synonymsText: string;
  antonyms: string;
  noteVi: string;
  starred: boolean;
  createdAt: number;
  imageUrl: string;
}

export interface NotebookImportPreview {
  totalRows: number;
  validRows: NotebookImportRow[];
  duplicateCount: number;
  errors: string[];
}

type ColumnKey =
  | 'word'
  | 'meaning'
  | 'gender'
  | 'pronunciation'
  | 'pos'
  | 'example'
  | 'derivatives'
  | 'similar'
  | 'synonyms'
  | 'antonyms'
  | 'note'
  | 'starred'
  | 'date'
  | 'image';

const COLUMN_ORDER: readonly ColumnKey[] = [
  'word',
  'meaning',
  'gender',
  'pronunciation',
  'pos',
  'example',
  'derivatives',
  'similar',
  'synonyms',
  'antonyms',
  'note',
  'starred',
  'date',
  'image',
] as const;

type ExcelJsModule = typeof import('exceljs');

async function loadExcelJs() {
  const mod = (await import('exceljs')) as ExcelJsModule & {
    default?: ExcelJsModule;
  };
  const Workbook = mod.Workbook ?? mod.default?.Workbook;
  if (!Workbook) {
    throw new Error('Không thể khởi tạo thư viện Excel.');
  }
  return { Workbook };
}

function formatDateYmd(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatNotebookDateTime(timestamp: number): string {
  const date = new Date(Number.isFinite(timestamp) ? timestamp : Date.now());
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  const second = String(date.getSeconds()).padStart(2, '0');
  return `${year}.${month}.${day} ${hour}:${minute}:${second}`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportPhrasesToExcel(phrases: SavedPhrase[]): Promise<void> {
  const { Workbook } = await loadExcelJs();
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet('Từ vựng');

  sheet.columns = [
    { header: NOTEBOOK_IMPORT_HEADERS[0], key: 'word', width: 28 },
    { header: NOTEBOOK_IMPORT_HEADERS[1], key: 'meaning', width: 30 },
    { header: NOTEBOOK_IMPORT_HEADERS[2], key: 'gender', width: 12 },
    { header: NOTEBOOK_IMPORT_HEADERS[3], key: 'pronunciation', width: 20 },
    { header: NOTEBOOK_IMPORT_HEADERS[4], key: 'pos', width: 15 },
    { header: NOTEBOOK_IMPORT_HEADERS[5], key: 'example', width: 38 },
    { header: NOTEBOOK_IMPORT_HEADERS[6], key: 'derivatives', width: 22 },
    { header: NOTEBOOK_IMPORT_HEADERS[7], key: 'similar', width: 22 },
    { header: NOTEBOOK_IMPORT_HEADERS[8], key: 'synonyms', width: 24 },
    { header: NOTEBOOK_IMPORT_HEADERS[9], key: 'antonyms', width: 22 },
    { header: NOTEBOOK_IMPORT_HEADERS[10], key: 'note', width: 30 },
    { header: NOTEBOOK_IMPORT_HEADERS[11], key: 'starred', width: 12 },
    { header: NOTEBOOK_IMPORT_HEADERS[12], key: 'date', width: 22 },
    { header: NOTEBOOK_IMPORT_HEADERS[13], key: 'image', width: 26 },
  ];

  sheet.getRow(1).font = { bold: true };

  for (const item of phrases) {
    const synonymsJoined =
      item.synonymsText?.trim() ||
      (item.synonymTexts && item.synonymTexts.length > 0
        ? item.synonymTexts.join(', ')
        : '');
    const example =
      item.exampleEn?.trim() ||
      (item.scenarioTitleVi &&
      normalizeNotebookText(item.scenarioTitleVi) !== normalizeNotebookText(item.phraseEn)
        ? item.scenarioTitleVi.trim()
        : '');

    sheet.addRow({
      word: item.phraseEn,
      meaning: item.meaningVi,
      gender: '',
      pronunciation: item.pronunciation || '',
      pos: item.pos || '',
      example,
      derivatives: item.derivatives || '',
      similar: item.similarWords || '',
      synonyms: synonymsJoined,
      antonyms: item.antonyms || '',
      note: item.noteVi || '',
      starred: item.starred ? 1 : 0,
      date: formatNotebookDateTime(item.savedAt || Date.now()),
      image: item.imageUrl || '',
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `lingomate-so-tay-${formatDateYmd(Date.now())}.xlsx`);
}

export async function downloadNotebookTemplateExcel(): Promise<void> {
  const { Workbook } = await loadExcelJs();
  const workbook = new Workbook();

  // Sheet 1: Từ vựng
  const sheet = workbook.addWorksheet('Từ vựng');
  sheet.columns = [
    { header: NOTEBOOK_IMPORT_HEADERS[0], key: 'word', width: 28 },
    { header: NOTEBOOK_IMPORT_HEADERS[1], key: 'meaning', width: 30 },
    { header: NOTEBOOK_IMPORT_HEADERS[2], key: 'gender', width: 12 },
    { header: NOTEBOOK_IMPORT_HEADERS[3], key: 'pronunciation', width: 22 },
    { header: NOTEBOOK_IMPORT_HEADERS[4], key: 'pos', width: 16 },
    { header: NOTEBOOK_IMPORT_HEADERS[5], key: 'example', width: 42 },
    { header: NOTEBOOK_IMPORT_HEADERS[6], key: 'derivatives', width: 20 },
    { header: NOTEBOOK_IMPORT_HEADERS[7], key: 'similar', width: 20 },
    { header: NOTEBOOK_IMPORT_HEADERS[8], key: 'synonyms', width: 22 },
    { header: NOTEBOOK_IMPORT_HEADERS[9], key: 'antonyms', width: 18 },
    { header: NOTEBOOK_IMPORT_HEADERS[10], key: 'note', width: 34 },
    { header: NOTEBOOK_IMPORT_HEADERS[11], key: 'starred', width: 12 },
    { header: NOTEBOOK_IMPORT_HEADERS[12], key: 'date', width: 22 },
    { header: NOTEBOOK_IMPORT_HEADERS[13], key: 'image', width: 24 },
  ];
  sheet.getRow(1).font = { bold: true };

  const sampleDate = '2026.05.27 17:25:14';
  const sampleRows = [
    {
      word: 'sound',
      meaning: 'nghe có vẻ',
      gender: '',
      pronunciation: '/saʊnd/',
      pos: 'v',
      example: 'That sounds like a great plan.',
      derivatives: 'soundly, soundless',
      similar: 'seem, appear',
      synonyms: 'seem, appear',
      antonyms: 'silent',
      note: 'Dùng khi nhận xét về một ý tưởng hoặc kế hoạch',
      starred: 0,
      date: sampleDate,
      image: '',
    },
    {
      word: 'so far',
      meaning: 'cho đến bây giờ',
      gender: '',
      pronunciation: '/səʊ fɑːr/',
      pos: 'phrase',
      example: 'Everything has been going smoothly so far.',
      derivatives: '',
      similar: 'until now',
      synonyms: 'thus far, up to now',
      antonyms: '',
      note: 'Thường đặt ở đầu hoặc cuối câu',
      starred: 0,
      date: sampleDate,
      image: '',
    },
    {
      word: 'look forward to',
      meaning: 'mong đợi điều gì',
      gender: '',
      pronunciation: '/lʊk ˈfɔːrwərd tuː/',
      pos: 'phrasal_verb',
      example: 'I look forward to hearing from you soon.',
      derivatives: '',
      similar: 'expect, anticipate',
      synonyms: 'anticipate, await',
      antonyms: 'dread',
      note: 'Theo sau là danh từ hoặc V-ing',
      starred: 1,
      date: sampleDate,
      image: '',
    },
    {
      word: 'What are you doing later?',
      meaning: 'Lát nữa bạn định làm gì?',
      gender: '',
      pronunciation: '',
      pos: '',
      example: 'My favorite band is playing live tonight. What are you doing later?',
      derivatives: '',
      similar: 'What are you up to later?',
      synonyms: '',
      antonyms: '',
      note: 'Câu hỏi kế hoạch sắp tới thân mật',
      starred: 0,
      date: sampleDate,
      image: '',
    },
    {
      word: "I can't help but + V-ing",
      meaning: 'Tôi không thể ngừng / nhịn được...',
      gender: '',
      pronunciation: '',
      pos: 'pattern',
      example: "I can't help but smile whenever I see that photo.",
      derivatives: '',
      similar: "can't help + V-ing",
      synonyms: '',
      antonyms: '',
      note: 'Diễn tả hành động hoặc cảm xúc khó kìm nén',
      starred: 1,
      date: sampleDate,
      image: '',
    },
  ];
  for (const row of sampleRows) {
    sheet.addRow(row);
  }

  // Sheet 2: Hướng dẫn
  const guideSheet = workbook.addWorksheet('Hướng dẫn');
  guideSheet.columns = [
    { header: 'Tên cột', key: 'col', width: 24 },
    { header: 'Yêu cầu', key: 'req', width: 16 },
    { header: 'Mô tả chi tiết', key: 'desc', width: 68 },
  ];
  guideSheet.getRow(1).font = { bold: true };

  const guideRows = [
    {
      col: 'Từ vựng(W)',
      req: 'Bắt buộc',
      desc: 'Từ, cụm từ hoặc câu tiếng Anh cần lưu vào Sổ tay. Dòng trống cột này sẽ bị bỏ qua.',
    },
    {
      col: 'Nghĩa(M)',
      req: 'Tùy chọn',
      desc: 'Nghĩa tiếng Việt tương ứng. Nếu để trống, AI sẽ tự động bổ sung sau khi nhập.',
    },
    {
      col: 'Giới tính(G)',
      req: 'Tùy chọn',
      desc: 'Không dùng cho tiếng Anh; giữ nguyên cột để tương thích, nội dung sẽ được bỏ qua.',
    },
    {
      col: 'Phát âm(P)',
      req: 'Tùy chọn',
      desc: 'Phiên âm IPA (ví dụ: /saʊnd/). Nếu để trống, AI sẽ tự động bổ sung.',
    },
    {
      col: 'Loại từ(POS)',
      req: 'Tùy chọn',
      desc: 'Giá trị hợp lệ: n, v, adj, adv, phrase, idiom, phrasal_verb, pattern — hoặc tiếng Việt: danh từ, động từ, tính từ, trạng từ, cụm từ, thành ngữ, cụm động từ, mẫu câu. Giá trị khác sẽ để trống để AI tự điền.',
    },
    {
      col: 'Câu ví dụ(E)',
      req: 'Tùy chọn',
      desc: 'Câu ví dụ tiếng Anh minh họa cách dùng. Nếu để trống, AI sẽ tự tạo câu phù hợp.',
    },
    {
      col: 'phái sinh(DER)',
      req: 'Tùy chọn',
      desc: 'Các dạng từ phái sinh / họ từ (ví dụ: soundly, soundless).',
    },
    {
      col: 'Tương tự(SIM)',
      req: 'Tùy chọn',
      desc: 'Từ tương tự hoặc dễ nhầm lẫn.',
    },
    {
      col: 'Từ đồng nghĩa(S)',
      req: 'Tùy chọn',
      desc: 'Các từ đồng nghĩa (phân tách bằng dấu phẩy).',
    },
    {
      col: 'Từ trái nghĩa(A)',
      req: 'Tùy chọn',
      desc: 'Các từ trái nghĩa (phân tách bằng dấu phẩy).',
    },
    {
      col: 'Mô tả(D)',
      req: 'Tùy chọn',
      desc: 'Ghi chú ngữ cảnh hoặc sắc thái sử dụng bằng tiếng Việt.',
    },
    {
      col: 'Đánh dấu(B)',
      req: 'Tùy chọn',
      desc: 'Nhập 1 để đánh dấu sao quan trọng, 0 (hoặc để trống) nếu không đánh dấu.',
    },
    {
      col: 'Ngày(C)',
      req: 'Tùy chọn',
      desc: 'Định dạng hỗ trợ: YYYY.MM.DD HH:mm:ss (ví dụ: 2026.05.27 17:25:14), ISO (2026-05-27T17:25:14Z), hoặc DD/MM/YYYY (27/05/2026). Nếu không đọc được, hệ thống dùng thời điểm nhập.',
    },
    {
      col: 'Hình ảnh(I)',
      req: 'Tùy chọn',
      desc: 'Đường dẫn URL hình ảnh minh họa (chỉ lưu trữ, không hiển thị trên thẻ).',
    },
  ];
  for (const r of guideRows) {
    guideSheet.addRow(r);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, 'lingomate-mau-nhap-tu.xlsx');
}

function cellValueToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val).trim();
  if (val instanceof Date) return formatNotebookDateTime(val.getTime());
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) =>
          part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string'
            ? (part as { text: string }).text
            : ''
        )
        .join('')
        .trim();
    }
    if (typeof obj.text === 'string') return obj.text.trim();
    if ('result' in obj) return cellValueToString(obj.result);
  }
  return String(val).trim();
}

function detectCsvDelimiter(headerLine: string): ',' | ';' {
  let commas = 0;
  let semis = 0;
  let inQuotes = false;
  for (let i = 0; i < headerLine.length; i += 1) {
    const ch = headerLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commas += 1;
      if (ch === ';') semis += 1;
    }
  }
  return semis > commas ? ';' : ',';
}

export function parseCsvRows(rawText: string): string[][] {
  const clean = rawText.replace(/^\uFEFF/, '');
  const firstNewline = clean.search(/\r?\n/);
  const firstLine = firstNewline >= 0 ? clean.slice(0, firstNewline) : clean;
  const delimiter = detectCsvDelimiter(firstLine);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  if (rows.length > 1) {
    const last = rows[rows.length - 1];
    if (last.every((cell) => cell === '')) {
      rows.pop();
    }
  }

  return rows;
}

function normalizeHeaderText(raw: string): string {
  return raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function mapHeaderColumn(rawHeader: string): ColumnKey | null {
  const norm = normalizeHeaderText(rawHeader);
  if (!norm) return null;

  // Match code in parentheses e.g. (W), (POS), (DER)
  const codeMatch = norm.match(/\(([a-z]+)\)\s*$/);
  const code = codeMatch ? codeMatch[1] : norm;

  const labelOnly = norm.replace(/\s*\([^)]*\)\s*$/, '').trim();

  if (
    code === 'w' ||
    labelOnly === 'tu vung' ||
    labelOnly === 'english' ||
    labelOnly === 'tieng anh'
  ) {
    return 'word';
  }
  if (code === 'm' || labelOnly === 'nghia' || labelOnly === 'vietnamese') {
    return 'meaning';
  }
  if (code === 'g' || labelOnly === 'gioi tinh') {
    return 'gender';
  }
  if (code === 'p' || labelOnly === 'phat am' || labelOnly === 'ipa') {
    return 'pronunciation';
  }
  if (code === 'pos' || labelOnly === 'loai tu' || labelOnly === 'part of speech') {
    return 'pos';
  }
  if (code === 'e' || labelOnly === 'cau vi du' || labelOnly === 'vi du' || labelOnly === 'example') {
    return 'example';
  }
  if (code === 'der' || labelOnly === 'phai sinh' || labelOnly === 'derivatives') {
    return 'derivatives';
  }
  if (code === 'sim' || labelOnly === 'tuong tu' || labelOnly === 'similar') {
    return 'similar';
  }
  if (code === 's' || labelOnly === 'tu dong nghia' || labelOnly === 'synonyms') {
    return 'synonyms';
  }
  if (code === 'a' || labelOnly === 'tu trai nghia' || labelOnly === 'antonyms') {
    return 'antonyms';
  }
  if (code === 'd' || labelOnly === 'mo ta' || labelOnly === 'ghi chu' || labelOnly === 'note') {
    return 'note';
  }
  if (code === 'b' || labelOnly === 'danh dau' || labelOnly === 'starred') {
    return 'starred';
  }
  if (
    code === 'c' ||
    labelOnly === 'ngay' ||
    labelOnly === 'ngay luu' ||
    labelOnly === 'saved_date' ||
    labelOnly === 'saved date'
  ) {
    return 'date';
  }
  if (code === 'i' || labelOnly === 'hinh anh' || labelOnly === 'image') {
    return 'image';
  }

  return null;
}

export function parseImportDate(rawDate: string, fallbackTime: number): number {
  const trimmed = rawDate.trim();
  if (!trimmed) return fallbackTime;

  // YYYY.MM.DD HH:mm:ss or YYYY.MM.DD
  const dotMatch = trimmed.match(
    /^(\d{4})\.(\d{1,2})\.(\d{1,2})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/
  );
  if (dotMatch) {
    const year = Number(dotMatch[1]);
    const month = Number(dotMatch[2]);
    const day = Number(dotMatch[3]);
    const hour = dotMatch[4] ? Number(dotMatch[4]) : 0;
    const min = dotMatch[5] ? Number(dotMatch[5]) : 0;
    const sec = dotMatch[6] ? Number(dotMatch[6]) : 0;
    const d = new Date(year, month - 1, day, hour, min, sec);
    if (
      d.getFullYear() === year &&
      d.getMonth() === month - 1 &&
      d.getDate() === day
    ) {
      return d.getTime();
    }
  }

  // DD/MM/YYYY or DD/MM/YYYY HH:mm:ss
  const slashMatch = trimmed.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/
  );
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    const hour = slashMatch[4] ? Number(slashMatch[4]) : 0;
    const min = slashMatch[5] ? Number(slashMatch[5]) : 0;
    const sec = slashMatch[6] ? Number(slashMatch[6]) : 0;
    const d = new Date(year, month - 1, day, hour, min, sec);
    if (
      d.getFullYear() === year &&
      d.getMonth() === month - 1 &&
      d.getDate() === day
    ) {
      return d.getTime();
    }
  }

  // ISO or standard parseable timestamp
  const parsedIso = Date.parse(trimmed);
  if (Number.isFinite(parsedIso)) {
    return parsedIso;
  }

  return fallbackTime;
}

function parseStarredFlag(raw: string): boolean {
  const clean = raw.trim().toLowerCase();
  return clean === '1' || clean === 'true' || clean === 'yes' || clean === 'co';
}

export function buildImportPreviewFromRows(
  rawRows: string[][],
  store: NotebookStoreData
): NotebookImportPreview {
  if (rawRows.length === 0) {
    return { totalRows: 0, validRows: [], duplicateCount: 0, errors: [] };
  }

  // Search the first 3 rows for header row
  let headerRowIdx = -1;
  let colIndex: Partial<Record<ColumnKey, number>> = {};

  for (let r = 0; r < Math.min(3, rawRows.length); r += 1) {
    const row = rawRows[r];
    const candidateMap: Partial<Record<ColumnKey, number>> = {};
    let matchCount = 0;
    row.forEach((cell, cIdx) => {
      const mapped = mapHeaderColumn(cell);
      if (mapped && candidateMap[mapped] === undefined) {
        candidateMap[mapped] = cIdx;
        matchCount += 1;
      }
    });

    if (matchCount >= 2 || candidateMap.word !== undefined) {
      headerRowIdx = r;
      colIndex = candidateMap;
      break;
    }
  }

  const dataStartIdx = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;
  if (headerRowIdx < 0) {
    COLUMN_ORDER.forEach((key, idx) => {
      colIndex[key] = idx;
    });
  }

  const nonEmptyEntries: { rowNum: number; row: string[] }[] = [];
  for (let r = dataStartIdx; r < rawRows.length; r += 1) {
    const row = rawRows[r];
    if (!row || row.every((cell) => !cell || !cell.trim())) {
      continue;
    }
    nonEmptyEntries.push({ rowNum: r + 1, row });
  }

  if (nonEmptyEntries.length > MAX_IMPORT_ROWS) {
    throw new Error(
      `File vượt quá giới hạn tối đa ${MAX_IMPORT_ROWS} dòng mỗi lần nhập (tìm thấy ${nonEmptyEntries.length} dòng). Vui lòng chia nhỏ file rồi thử lại.`
    );
  }

  const getCell = (row: string[], key: ColumnKey): string => {
    const idx = colIndex[key];
    if (idx === undefined) return '';
    return (row[idx] ?? '').trim();
  };

  const importTime = Date.now();
  const virtualStore: NotebookStoreData = {
    ...store,
    items: [...store.items],
  };

  const validRows: NotebookImportRow[] = [];
  const errors: string[] = [];
  let duplicateCount = 0;

  for (const { rowNum, row } of nonEmptyEntries) {
    const rawWord = getCell(row, 'word').replace(/\s+/g, ' ').trim();
    if (!rawWord) {
      errors.push(`Dòng ${rowNum}: Thiếu cột Từ vựng(W)`);
      continue;
    }

    const meaningVi = getCell(row, 'meaning');
    const pronunciation = getCell(row, 'pronunciation');
    const rawPos = getCell(row, 'pos');
    const normalizedPos = normalizePosOptional(rawPos);
    const exampleEn = getCell(row, 'example');
    const derivatives = getCell(row, 'derivatives');
    const similarWords = getCell(row, 'similar');
    const synonymsText = getCell(row, 'synonyms');
    const antonyms = getCell(row, 'antonyms');
    const noteVi = getCell(row, 'note');
    const starred = parseStarredFlag(getCell(row, 'starred'));
    const createdAt = parseImportDate(getCell(row, 'date'), importTime);
    const imageUrl = getCell(row, 'image');

    const dup = findDuplicateSense(
      virtualStore,
      rawWord,
      meaningVi,
      exampleEn,
      normalizedPos
    );
    if (dup) {
      duplicateCount += 1;
      continue;
    }

    const syntheticItem: NotebookItem = {
      id: `preview-${rowNum}`,
      kind: rawWord.split(/\s+/).filter(Boolean).length >= 5 || /[.?!]$/.test(rawWord)
        ? 'sentence'
        : rawWord.split(/\s+/).filter(Boolean).length >= 2
          ? 'phrase'
          : 'word',
      text: rawWord,
      lexeme_id: null,
      context_sentence: exampleEn,
      source: 'manual',
      meaning_vi: meaningVi,
      pos: normalizedPos,
      nuance: noteVi,
      cefr: '',
      is_spice: false,
      chunk_pattern: '',
      enrich_status: 'pending',
      correct_count: 0,
      last_correct_at: null,
      next_due_at: null,
      times_seen: 0,
      created_at: createdAt,
      updated_at: createdAt,
    };
    virtualStore.items.push(syntheticItem);

    validRows.push({
      text: rawWord,
      meaningVi,
      pronunciation,
      pos: normalizedPos,
      exampleEn,
      derivatives,
      similarWords,
      synonymsText,
      antonyms,
      noteVi,
      starred,
      createdAt,
      imageUrl,
    });
  }

  return {
    totalRows: nonEmptyEntries.length,
    validRows,
    duplicateCount,
    errors,
  };
}

export async function parseNotebookImportFromFile(
  file: File,
  store: NotebookStoreData
): Promise<NotebookImportPreview> {
  const lowerName = file.name.toLowerCase();
  let rawRows: string[][] = [];

  if (lowerName.endsWith('.csv') || file.type === 'text/csv') {
    const buffer = await file.arrayBuffer();
    const text = new TextDecoder('utf-8').decode(buffer);
    rawRows = parseCsvRows(text);
  } else if (lowerName.endsWith('.xlsx')) {
    const { Workbook } = await loadExcelJs();
    const workbook = new Workbook();
    const buffer = await file.arrayBuffer();
    await workbook.xlsx.load(buffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      return { totalRows: 0, validRows: [], duplicateCount: 0, errors: [] };
    }

    worksheet.eachRow({ includeEmpty: true }, (row) => {
      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      rawRows.push(values.map((v) => cellValueToString(v)));
    });
  } else {
    throw new Error('Chỉ hỗ trợ định dạng file .xlsx hoặc .csv.');
  }

  return buildImportPreviewFromRows(rawRows, store);
}

export function parseNotebookImportFromCsv(
  csvText: string,
  store: NotebookStoreData
): NotebookImportPreview {
  const rawRows = parseCsvRows(csvText);
  return buildImportPreviewFromRows(rawRows, store);
}
