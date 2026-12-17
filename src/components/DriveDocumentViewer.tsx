import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Presentation,
  ShieldCheck,
} from 'lucide-react';
import { LmsLesson } from '../types';
import { GoogleDriveFileRenderer } from './GoogleDriveFileRenderer';

interface DriveDocumentViewerProps {
  lesson: LmsLesson;
  isCompleted: boolean;
  onMarkStudied: (lessonId: string) => void;
}

export const DriveDocumentViewer: React.FC<DriveDocumentViewerProps> = ({
  lesson,
  isCompleted,
  onMarkStudied,
}) => {
  const [slideIndex, setSlideIndex] = useState(0);
  const [zoomPercent, setZoomPercent] = useState(100);

  const hasLiveDriveFile = Boolean(lesson.driveFileId && lesson.driveMimeType);

  if (hasLiveDriveFile) {
    return (
      <GoogleDriveFileRenderer
        fileId={lesson.driveFileId!}
        fileName={lesson.driveFileName || lesson.title}
        mimeType={lesson.driveMimeType!}
        resourceType={lesson.driveResourceType}
        webViewLink={lesson.driveWebViewLink}
        xpReward={lesson.xpReward}
        isCompleted={isCompleted}
        onMarkStudied={() => onMarkStudied(lesson.id)}
      />
    );
  }

  const slides = lesson.slidesContent || [];
  const docSections = lesson.docSections || [];
  const pdf = lesson.pdfSummary;

  const formatLabel =
    lesson.mediaType === 'drive_slides'
      ? 'Google Slides / PPT Viewer'
      : lesson.mediaType === 'drive_pdf'
      ? 'In-App PDF Monograph Reader'
      : lesson.mediaType === 'drive_sheet'
      ? 'Google Sheets / Ledger Reader'
      : lesson.mediaType === 'drive_folder'
      ? 'Google Drive Folder Vault'
      : 'Google Docs / Specification Reader';

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden"
    >
      {/* Viewer Top Bar */}
      <div className="px-4 py-2.5 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-200">
          {lesson.mediaType === 'drive_slides' ? (
            <Presentation className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          ) : lesson.mediaType === 'drive_pdf' ? (
            <BookOpen className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          ) : (
            <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          )}
          <span className="font-semibold">{formatLabel}</span>
          {lesson.driveFileName && (
            <>
              <span className="text-neutral-400" aria-hidden="true">·</span>
              <span className="text-neutral-600 dark:text-neutral-400 truncate max-w-[220px]">
                {lesson.driveFileName}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 border border-neutral-300 dark:border-neutral-700 rounded px-2 py-0.5 text-[11px] tabular-nums">
            <button
              type="button"
              onClick={() => setZoomPercent((z) => Math.max(80, z - 10))}
              className="px-1 hover:text-amber-600 cursor-pointer"
              aria-label="Zoom out"
            >
              -
            </button>
            <span>{zoomPercent}%</span>
            <button
              type="button"
              onClick={() => setZoomPercent((z) => Math.min(130, z + 10))}
              className="px-1 hover:text-amber-600 cursor-pointer"
              aria-label="Zoom in"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={() => onMarkStudied(lesson.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
              isCompleted
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                : 'bg-neutral-900 dark:bg-amber-400 hover:bg-neutral-800 dark:hover:bg-amber-300 text-white dark:text-neutral-950'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{isCompleted ? 'Material Studied' : `Mark Studied (+${lesson.xpReward} XP)`}</span>
          </button>
        </div>
      </div>

      {lesson.mediaType === 'drive_slides' && slides.length > 0 ? (
        /* Interactive Slides / PPT Deck Stage */
        <div className="p-5 sm:p-6 bg-neutral-50 dark:bg-neutral-900/40 space-y-4">
          <div
            style={{ fontSize: `${zoomPercent}%` }}
            className="p-6 sm:p-8 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 min-h-[260px] flex flex-col justify-between gap-6 transition-all"
          >
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-2">
                Slide {slideIndex + 1} of {slides.length} · {lesson.skillTag}
              </div>
              <h4 className="text-base sm:text-lg font-semibold text-neutral-950 dark:text-neutral-100">
                {slides[slideIndex].title}
              </h4>
              <ul className="mt-4 space-y-2.5 text-xs sm:text-sm text-neutral-700 dark:text-neutral-300">
                {slides[slideIndex].bullets.map((b, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="font-mono text-amber-600 dark:text-amber-400 font-bold">
                      0{i + 1}.
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-600 dark:text-neutral-400">
              <strong className="font-mono uppercase text-[10px] text-neutral-800 dark:text-neutral-200 mr-2">
                Speaker Note:
              </strong>
              {slides[slideIndex].speakerNote}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs font-mono">
            <button
              type="button"
              disabled={slideIndex === 0}
              onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous Slide</span>
            </button>
            <span className="tabular-nums text-neutral-600 dark:text-neutral-400">
              Deck Progress: {slideIndex + 1} / {slides.length}
            </span>
            <button
              type="button"
              disabled={slideIndex >= slides.length - 1}
              onClick={() => setSlideIndex((i) => Math.min(slides.length - 1, i + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 disabled:opacity-40 cursor-pointer"
            >
              <span>Next Slide</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : lesson.mediaType === 'drive_pdf' && pdf ? (
        /* Structured In-App PDF Monograph Reader */
        <div className="p-5 sm:p-6 bg-neutral-50 dark:bg-neutral-900/40 space-y-4">
          <div
            style={{ fontSize: `${zoomPercent}%` }}
            className="p-6 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800 text-xs font-mono">
              <span className="font-semibold text-neutral-950 dark:text-neutral-100">
                {lesson.driveFileName || `${lesson.title}.pdf`}
              </span>
              <span className="tabular-nums text-neutral-500">{pdf.pages} Pages</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                  Document Outline
                </div>
                <ul className="space-y-1.5 text-neutral-800 dark:text-neutral-200 font-mono text-[11px]">
                  {pdf.outline.map((item, i) => (
                    <li key={i} className="p-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                  Verified Key Takeaways
                </div>
                <ul className="space-y-2 text-neutral-700 dark:text-neutral-300">
                  {pdf.keyTakeaways.map((kt, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>{kt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Google Docs / Structured Brief Reader */
        <div className="p-5 sm:p-6 bg-neutral-50 dark:bg-neutral-900/40">
          <div
            style={{ fontSize: `${zoomPercent}%` }}
            className="p-6 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-5"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800 text-xs font-mono text-neutral-600 dark:text-neutral-400">
              <FileSpreadsheet className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>{lesson.driveFileName || lesson.title}</span>
            </div>
            {docSections.length > 0 ? (
              docSections.map((sec, idx) => (
                <div key={idx} className="space-y-1.5">
                  <h5 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                    {sec.heading}
                  </h5>
                  <p className="text-xs sm:text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                    {sec.body}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {lesson.summary}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
