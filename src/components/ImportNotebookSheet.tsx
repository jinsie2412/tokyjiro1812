import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Link2, Loader2, Upload, X } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';
import { NotebookStoreData } from '../types';
import {
  NotebookImportPreview,
  NotebookImportRow,
  parseNotebookImportFromCsv,
  parseNotebookImportFromFile,
} from '../utils/notebookExcel';

interface ImportNotebookSheetProps {
  isOpen: boolean;
  initialMode: 'file' | 'sheet';
  notebookStore: NotebookStoreData;
  onConfirmImport: (rows: NotebookImportRow[]) => void;
  onClose: () => void;
}

export function ImportNotebookSheet({
  isOpen,
  initialMode,
  notebookStore,
  onConfirmImport,
  onClose,
}: ImportNotebookSheetProps) {
  useScrollLock(isOpen);

  const [sheetUrl, setSheetUrl] = useState('');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<NotebookImportPreview | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setPreview(null);
    setSelectedFileName('');
    setSheetUrl('');
    setIsLoading(false);

    if (initialMode === 'sheet') {
      const t = window.setTimeout(() => {
        urlInputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(t);
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSelectedFileName(file.name);
    setErrorMsg(null);
    setPreview(null);
    setIsLoading(true);
    try {
      const nextPreview = await parseNotebookImportFromFile(file, notebookStore);
      setPreview(nextPreview);
      if (nextPreview.totalRows === 0) {
        setErrorMsg('Không tìm thấy dữ liệu nào trong file đã chọn.');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể đọc file đã chọn.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadGoogleSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = sheetUrl.trim();
    if (!trimmed) {
      setErrorMsg('Vui lòng dán link Google Sheet.');
      return;
    }

    setErrorMsg(null);
    setPreview(null);
    setSelectedFileName('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/import/google-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await res.json()) as { csvText?: string; error?: string };
      if (!res.ok || !data.csvText) {
        setErrorMsg(
          data.error || 'Không thể tải Google Sheet. Vui lòng kiểm tra lại đường liên kết.'
        );
        return;
      }

      const nextPreview = parseNotebookImportFromCsv(data.csvText, notebookStore);
      setPreview(nextPreview);
      if (nextPreview.totalRows === 0) {
        setErrorMsg('Google Sheet không có dòng dữ liệu nào.');
      }
    } catch {
      setErrorMsg('Lỗi kết nối khi tải Google Sheet. Vui lòng thử lại.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirm = () => {
    if (!preview || preview.validRows.length === 0) return;
    onConfirmImport(preview.validRows);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#19172E]/50 backdrop-blur-xs p-0 sm:p-4 overflow-hidden overscroll-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Nhập từ vựng"
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-[#19172E]">
              Nhập từ vựng
            </h3>
            <p className="text-xs text-[#6E7187] mt-0.5">
              Hỗ trợ file .xlsx, .csv (UTF-8) hoặc link Google Sheet công khai
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-[#F4F6FB] text-[#19172E] hover:bg-[#EAEEF6] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Option 1: File (.xlsx / .csv) */}
        <div
          className={`rounded-2xl border p-3.5 space-y-2.5 ${
            initialMode === 'file'
              ? 'border-[#DFCEFD] bg-[#F8F6FE]'
              : 'border-[#E2E6F2] bg-[#F8F9FD]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <FileSpreadsheet className="w-4 h-4 text-[#24114E] shrink-0" />
              <span className="text-xs font-semibold text-[#19172E] truncate">
                Chọn file (.xlsx / .csv)
              </span>
            </div>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#24114E] text-white text-xs font-medium hover:bg-[#311869] disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Chọn file</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
          </div>
          {selectedFileName && (
            <p className="text-[11px] text-[#5E6178] truncate">
              Đã chọn: {selectedFileName}
            </p>
          )}
        </div>

        {/* Option 2: Google Sheet link */}
        <form
          onSubmit={(e) => void handleLoadGoogleSheet(e)}
          className={`rounded-2xl border p-3.5 space-y-2.5 ${
            initialMode === 'sheet'
              ? 'border-[#DFCEFD] bg-[#F8F6FE]'
              : 'border-[#E2E6F2] bg-[#F8F9FD]'
          }`}
        >
          <label
            htmlFor="google-sheet-url-input"
            className="flex items-center gap-2 text-xs font-semibold text-[#19172E]"
          >
            <Link2 className="w-4 h-4 text-[#24114E] shrink-0" />
            <span>Link Google Sheet</span>
          </label>
          <div className="flex items-center gap-2">
            <input
              ref={urlInputRef}
              id="google-sheet-url-input"
              type="url"
              value={sheetUrl}
              onChange={(e) => setSheetUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="flex-1 min-w-0 h-10 rounded-full border border-[#E2E6F2] bg-white px-3.5 text-base text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED]"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="h-10 px-4 rounded-full bg-[#24114E] text-white text-xs font-medium hover:bg-[#311869] disabled:opacity-50 shrink-0 cursor-pointer"
            >
              Nhập
            </button>
          </div>
        </form>

        {isLoading && (
          <div className="rounded-2xl bg-[#F4F6FB] border border-[#E2E6F2] px-4 py-3 flex items-center gap-2 text-xs text-[#24114E]">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>Đang đọc và kiểm tra dữ liệu...</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-[#FDE5D8] border border-[#FAD4C2] px-3.5 py-2.5 text-xs text-[#7D311B] leading-relaxed">
            {errorMsg}
          </div>
        )}

        {preview && preview.totalRows > 0 && (
          <div className="rounded-2xl bg-[#F8F9FD] border border-[#E2E6F2] p-3.5 space-y-2">
            <p className="text-xs font-semibold text-[#19172E] leading-relaxed">
              Tìm thấy {preview.totalRows} dòng · hợp lệ {preview.validRows.length} · trùng{' '}
              {preview.duplicateCount} · lỗi {preview.errors.length}
            </p>
            {preview.errors.length > 0 && (
              <ul className="space-y-1 text-[11px] text-[#7D311B]">
                {preview.errors.slice(0, 5).map((errText, idx) => (
                  <li key={idx}>• {errText}</li>
                ))}
                {preview.errors.length > 5 && (
                  <li className="text-[#6E7187]">
                    … và {preview.errors.length - 5} lỗi khác
                  </li>
                )}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-xs font-medium text-[#5E6178] hover:text-[#19172E] cursor-pointer"
          >
            Hủy
          </button>
          {preview && (
            <button
              type="button"
              disabled={isLoading || preview.validRows.length === 0}
              onClick={handleConfirm}
              className="h-10 px-5 rounded-full bg-[#24114E] text-white text-xs font-medium hover:bg-[#311869] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              Nhập {preview.validRows.length} mục
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
