import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  HelpCircle,
  Loader2,
  Upload,
} from 'lucide-react';
import { SheetSelectionRequired } from '../lib/datasetParser';

interface UploadWorkspaceProps {
  onFileSelected: (file: File, sheetName?: string) => void;
  pendingSheetSelection: {
    file: File;
    selection: SheetSelectionRequired;
  } | null;
  onSelectSheet: (sheetName: string) => void;
  onCancelSheetSelection: () => void;
  loadingStage: 'idle' | 'parsing' | 'profiling' | 'analyzing';
  errorMessage: string | null;
  onClearError: () => void;
}

export function UploadWorkspace({
  onFileSelected,
  pendingSheetSelection,
  onSelectSheet,
  onCancelSheetSelection,
  loadingStage,
  errorMessage,
  onClearError,
}: UploadWorkspaceProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [chosenSheet, setChosenSheet] = useState<string>('');

  const isBusy = loadingStage !== 'idle';

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0 || isBusy) return;
    onClearError();
    onFileSelected(files[0]);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const stageLabel =
    loadingStage === 'parsing'
      ? 'Parsing file structure and normalizing headers...'
      : loadingStage === 'profiling'
        ? 'Computing column statistics, correlations, and quality diagnostics...'
        : loadingStage === 'analyzing'
          ? 'Generating dataset-specific algorithm rankings with Gemini...'
          : '';

  return (
    <div className="max-w-4xl mx-auto px-6 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
          Upload a dataset to begin analysis
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
          Drop any CSV or Excel workbook up to 50 MB. Schema inference, statistical profiling, and quality checks run locally in your browser before compact metadata is sent to Gemini for algorithm guidance.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 p-4 flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            <p className="font-medium">Unable to process dataset</p>
            <p className="text-rose-700 dark:text-rose-300">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={onClearError}
            className="text-xs font-medium underline hover:no-underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {pendingSheetSelection ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Select an Excel worksheet
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {pendingSheetSelection.selection.fileName}
                </span>{' '}
                contains {pendingSheetSelection.selection.sheetNames.length} worksheets. Choose which sheet to profile and analyze.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {pendingSheetSelection.selection.sheetNames.map((sheet, idx) => {
              const active = (chosenSheet || pendingSheetSelection.selection.sheetNames[0]) === sheet;
              return (
                <button
                  key={sheet}
                  type="button"
                  onClick={() => setChosenSheet(sheet)}
                  className={`text-left px-4 py-3 rounded-lg border text-sm transition-colors flex items-center justify-between gap-2 ${
                    active
                      ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 text-teal-900 dark:text-teal-100 font-medium'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="truncate">{sheet}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    Sheet {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setChosenSheet('');
                onCancelSheetSelection();
              }}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const target = chosenSheet || pendingSheetSelection.selection.sheetNames[0];
                setChosenSheet('');
                onSelectSheet(target);
              }}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-600 hover:bg-teal-700 text-white transition-colors"
            >
              Profile Selected Sheet
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isBusy) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !isBusy && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isBusy) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          aria-label="Upload CSV or Excel dataset"
          className={`rounded-xl border-2 border-dashed p-12 text-center transition-colors cursor-pointer ${
            isBusy
              ? 'border-teal-300 dark:border-teal-800 bg-white dark:bg-slate-900 cursor-wait'
              : isDragging
                ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500 dark:hover:border-teal-500'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {isBusy ? (
            <div className="space-y-4 max-w-md mx-auto">
              <Loader2 className="w-8 h-8 text-teal-600 dark:text-teal-400 animate-spin mx-auto" />
              <div className="space-y-1">
                <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {loadingStage === 'analyzing' ? 'Advisor is thinking' : 'Processing dataset'}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400">{stageLabel}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-900 flex items-center justify-center text-teal-600 dark:text-teal-400 mx-auto">
                <Upload className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Drag and drop your dataset here, or click to browse
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Supported formats: .csv, .xlsx, .xls · Max file size: 50 MB · Auto-detects delimiters &amp; encodings
                </p>
              </div>
              <div>
                <span className="inline-flex items-center px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition-colors">
                  Choose File
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setShowHowItWorks((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between text-left"
        >
          <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <HelpCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            How it works
          </span>
          {showHowItWorks ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {showHowItWorks && (
          <div className="px-6 pb-6 pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div className="space-y-1.5">
              <p className="font-medium text-slate-900 dark:text-white">
                01. Client-side parsing &amp; profiling
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Your CSV or Excel file is parsed locally in your browser. Column types, quartiles, skewness, histograms, correlations, and quality warnings are computed without sending the full dataset over the network.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-medium text-slate-900 dark:text-white">
                02. Compact metadata analysis
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Only the computed schema summary, column statistics, quality flags, and 20 representative sample rows are sent to Gemini to formulate custom ML objectives, preprocessing steps, and algorithm rankings.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-medium text-slate-900 dark:text-white">
                03. Interactive Q&amp;A and export
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Explore recommendations per objective, ask follow-up questions grounded in your schema, or export the full report as PDF or Markdown.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
