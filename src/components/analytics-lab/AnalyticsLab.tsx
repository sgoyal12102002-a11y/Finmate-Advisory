import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileText,
  FlaskConical,
  Loader2,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ThemeMode } from '../../hooks/useTheme';
import { analyzeDatasetWithGemini } from '../../lib/apiClient';
import { profileDataset } from '../../lib/dataProfiler';
import { parseDatasetFile, SheetSelectionRequired } from '../../lib/datasetParser';
import { downloadMarkdownReport, downloadPdfReport } from '../../lib/reportExporter';
import { ChatMessage, DatasetProfile, GeminiAnalysisResult } from '../../types/analytics';
import { AlgorithmsView } from '../AlgorithmsView';
import { ErrorBoundary } from '../ErrorBoundary';
import { FollowUpChat } from '../FollowUpChat';
import { ObjectivesView } from '../ObjectivesView';
import { ProfileView } from '../ProfileView';
import { QualityView } from '../QualityView';
import {
  BusinessImpactView,
  LimitationsView,
  StatisticalTechniquesView,
} from '../TechniquesImpactView';
import { UploadWorkspace } from '../UploadWorkspace';

type ResultTab =
  | 'profile'
  | 'quality'
  | 'objectives'
  | 'rankings'
  | 'best'
  | 'techniques'
  | 'impact'
  | 'limitations';

const RESULT_TABS: { id: ResultTab; label: string; requiresAi: boolean }[] = [
  { id: 'profile', label: 'Data Profile', requiresAi: false },
  { id: 'quality', label: 'Data Quality', requiresAi: false },
  { id: 'objectives', label: 'Objectives', requiresAi: true },
  { id: 'rankings', label: 'Algorithm Rankings', requiresAi: true },
  { id: 'best', label: 'Best Choice per Objective', requiresAi: true },
  { id: 'techniques', label: 'Statistical Techniques', requiresAi: true },
  { id: 'impact', label: 'Business Impact', requiresAi: true },
  { id: 'limitations', label: 'Limitations', requiresAi: true },
];

interface AnalyticsLabProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLogout: () => Promise<void>;
  resetNonce: number;
}

export function AnalyticsLab({
  theme,
  onToggleTheme,
  onLogout,
  resetNonce,
}: AnalyticsLabProps) {
  const { user, getIdToken } = useAuth();

  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [availableSheets, setAvailableSheets] = useState<string[] | undefined>(undefined);
  const [pendingSheetSelection, setPendingSheetSelection] = useState<{
    file: File;
    selection: SheetSelectionRequired;
  } | null>(null);

  const [loadingStage, setLoadingStage] = useState<
    'idle' | 'parsing' | 'profiling' | 'analyzing'
  >('idle');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [geminiError, setGeminiError] = useState<string | null>(null);

  const [datasetProfile, setDatasetProfile] = useState<DatasetProfile | null>(null);
  const [analysisResult, setAnalysisResult] = useState<GeminiAnalysisResult | null>(null);
  const [activeTab, setActiveTab] = useState<ResultTab>('profile');
  const [selectedObjectiveId, setSelectedObjectiveId] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  const resetLabState = useCallback(() => {
    setCurrentFile(null);
    setAvailableSheets(undefined);
    setPendingSheetSelection(null);
    setLoadingStage('idle');
    setUploadError(null);
    setGeminiError(null);
    setDatasetProfile(null);
    setAnalysisResult(null);
    setActiveTab('profile');
    setSelectedObjectiveId('');
    setChatMessages([]);
  }, []);

  useEffect(() => {
    if (resetNonce > 0) {
      resetLabState();
    }
  }, [resetNonce, resetLabState]);

  const runGeminiAnalysis = useCallback(
    async (profile: DatasetProfile) => {
      setGeminiError(null);
      setLoadingStage('analyzing');
      try {
        const token = await getIdToken();
        const analysis = await analyzeDatasetWithGemini(profile, token);
        setAnalysisResult(analysis);
        if (analysis.algorithmRecommendations.length > 0) {
          setSelectedObjectiveId(analysis.algorithmRecommendations[0].objectiveId);
        }
      } catch (err) {
        setGeminiError(
          err instanceof Error
            ? err.message
            : 'Unable to generate AI recommendations right now.',
        );
      } finally {
        setLoadingStage('idle');
      }
    },
    [getIdToken],
  );

  const processDatasetFile = useCallback(
    async (file: File, sheetName?: string) => {
      setUploadError(null);
      setGeminiError(null);
      setAnalysisResult(null);
      setChatMessages([]);
      setSelectedObjectiveId('');
      setLoadingStage('parsing');

      try {
        const outcome = await parseDatasetFile(file, sheetName);
        if (outcome.kind === 'sheet_selection') {
          setPendingSheetSelection({ file, selection: outcome.selection });
          setLoadingStage('idle');
          return;
        }

        setPendingSheetSelection(null);
        setCurrentFile(file);
        setAvailableSheets(outcome.data.availableSheets);
        setLoadingStage('profiling');

        await new Promise((resolve) => setTimeout(resolve, 20));
        const profile = profileDataset(outcome.data);
        setDatasetProfile(profile);
        setActiveTab('profile');

        await runGeminiAnalysis(profile);
      } catch (err) {
        setDatasetProfile(null);
        setAnalysisResult(null);
        setUploadError(
          err instanceof Error
            ? err.message
            : 'Failed to parse or profile the uploaded dataset.',
        );
        setLoadingStage('idle');
      }
    },
    [runGeminiAnalysis],
  );

  const handleSelectSheet = (sheetName: string) => {
    if (!pendingSheetSelection) return;
    const file = pendingSheetSelection.file;
    setPendingSheetSelection(null);
    void processDatasetFile(file, sheetName);
  };

  const handleSwitchSheet = (sheetName: string) => {
    if (!currentFile) return;
    void processDatasetFile(currentFile, sheetName);
  };

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'User';
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="w-full">
      {/* Full-width Analytics Lab Header with User Profile & Logout */}
      <div className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                FinMate Analytics Lab
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                AI-Powered Data Analytics Advisor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
              {user?.photoURL && !avatarLoadError ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadError(true)}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-teal-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
              <span className="hidden sm:inline text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[140px] truncate">
                {displayName}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                resetLabState();
                void onLogout();
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </div>

      <ErrorBoundary onReset={resetLabState}>
        {!datasetProfile ? (
          <UploadWorkspace
            onFileSelected={(file, sheet) => void processDatasetFile(file, sheet)}
            pendingSheetSelection={pendingSheetSelection}
            onSelectSheet={handleSelectSheet}
            onCancelSheetSelection={() => setPendingSheetSelection(null)}
            loadingStage={loadingStage}
            errorMessage={uploadError}
            onClearError={() => setUploadError(null)}
          />
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Active dataset:
                </span>
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {datasetProfile.fileName}
                </span>
                {loadingStage === 'analyzing' && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-teal-600 dark:text-teal-400 font-medium pl-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Generating AI recommendations...
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => downloadMarkdownReport(datasetProfile, analysisResult)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Export Markdown</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadPdfReport(datasetProfile, analysisResult)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download report (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={resetLabState}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Analyze another dataset</span>
                </button>
              </div>
            </div>

            {geminiError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-rose-800 dark:text-rose-200"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium">AI analysis could not complete</p>
                    <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">{geminiError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void runGeminiAnalysis(datasetProfile)}
                  disabled={loadingStage === 'analyzing'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Analysis</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              {RESULT_TABS.map((tab) => {
                const disabled = tab.requiresAi && !analysisResult;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : disabled
                          ? 'text-slate-400 dark:text-slate-600 cursor-not-allowed'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                    {tab.id === 'quality' && ` (${datasetProfile.qualityIssues.length})`}
                  </button>
                );
              })}
            </div>

            {activeTab === 'profile' && (
              <ProfileView
                profile={datasetProfile}
                availableSheets={availableSheets}
                onSwitchSheet={handleSwitchSheet}
              />
            )}

            {activeTab === 'quality' && <QualityView profile={datasetProfile} />}

            {activeTab === 'objectives' && analysisResult && (
              <ObjectivesView
                analysis={analysisResult}
                onSelectObjectiveForAlgorithms={(objId) => {
                  setSelectedObjectiveId(objId);
                  setActiveTab('rankings');
                }}
              />
            )}

            {activeTab === 'rankings' && analysisResult && (
              <AlgorithmsView
                analysis={analysisResult}
                selectedObjectiveId={selectedObjectiveId}
                onSelectObjectiveId={setSelectedObjectiveId}
                mode="rankings"
              />
            )}

            {activeTab === 'best' && analysisResult && (
              <AlgorithmsView
                analysis={analysisResult}
                selectedObjectiveId={selectedObjectiveId}
                onSelectObjectiveId={(id) => {
                  setSelectedObjectiveId(id);
                  setActiveTab('rankings');
                }}
                mode="best"
              />
            )}

            {activeTab === 'techniques' && analysisResult && (
              <StatisticalTechniquesView analysis={analysisResult} />
            )}

            {activeTab === 'impact' && analysisResult && (
              <BusinessImpactView analysis={analysisResult} />
            )}

            {activeTab === 'limitations' && analysisResult && (
              <LimitationsView analysis={analysisResult} />
            )}

            {activeTab !== 'profile' &&
              activeTab !== 'quality' &&
              !analysisResult &&
              loadingStage === 'analyzing' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                  <Loader2 className="w-7 h-7 text-teal-600 dark:text-teal-400 animate-spin mx-auto" />
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Analyzing schema and generating recommendations...
                  </p>
                </div>
              )}

            <FollowUpChat
              profile={datasetProfile}
              analysis={analysisResult}
              messages={chatMessages}
              onAddMessages={(u, a) => setChatMessages((prev) => [...prev, u, a])}
            />
          </div>
        )}
      </ErrorBoundary>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-8 pt-2">
        <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
          Recommendations are AI-generated guidance; no models are trained in this app.
        </p>
      </div>
    </div>
  );
}
