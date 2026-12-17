'use client';
/** CSV をその場で作ってダウンロードする（Excel で文字化けしないよう BOM 付き） */
export function CsvDownload({ csv, filename }: { csv: string; filename: string }) {
  return (
    <button type="button" className="btn-mustard w-fit text-sm" onClick={() => {
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }}>CSVをダウンロード（会計ソフト取込み用）</button>
  );
}
