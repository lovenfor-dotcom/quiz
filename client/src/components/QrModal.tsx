import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, X } from 'lucide-react';

export function QrModal({
  sessionId,
  sessionTitle,
  onClose,
}: {
  sessionId: string;
  sessionTitle: string;
  onClose: () => void;
}) {
  const joinUrl = `${window.location.origin}/join/${sessionId}`;
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(joinUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#1e1b4b', light: '#ffffff' },
    })
      .then(setDataUrl)
      .catch(() => {});
  }, [joinUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl bg-white p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-xl font-black text-slate-900">학생 접속 QR코드</h3>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-sm font-bold text-indigo-600">{sessionTitle}</p>

        <div className="mx-auto mb-4 flex h-64 w-64 items-center justify-center rounded-2xl border-4 border-indigo-100 bg-white p-2 shadow-inner">
          {dataUrl ? (
            <img src={dataUrl} alt="QR Code" className="h-full w-full" />
          ) : (
            <div className="text-sm text-slate-400">QR 생성 중...</div>
          )}
        </div>

        <div className="mb-4 flex items-center gap-2 rounded-2xl bg-slate-100 px-3 py-2 text-xs font-mono text-slate-700">
          <span className="truncate flex-1 text-left">{joinUrl}</span>
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 font-sans font-bold text-indigo-600 shadow-sm hover:bg-indigo-50 cursor-pointer"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? '복사됨' : '복사'}
          </button>
        </div>

        <p className="text-xs text-slate-500">
          태블릿 카메라로 QR코드를 스캔하거나 메인 화면에서 활성 세션을 선택해 입장하세요.
        </p>
      </div>
    </div>
  );
}
