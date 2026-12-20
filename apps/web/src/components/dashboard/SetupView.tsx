import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { ThemeSwitcher } from '@/components/theme/ThemeSwitcher';
import { ArrowLeft, CheckCircle2, FileText, LogOut, Sparkles, Target, UploadCloud, WandSparkles } from 'lucide-react';
import type { BuiltResumeSummary } from '@repo/types';

type SavedResumeItem = BuiltResumeSummary & { source?: string };

type Props = {
  file: File | null;
  fileName: string;
  jobTitle: string;
  jobDescription: string;
  status: 'idle' | 'uploading' | 'optimizing' | 'done';
  onFileSelect: (file?: File | null) => void;
  onJobTitleChange: (value: string) => void;
  onJobDescriptionChange: (value: string) => void;
  onSubmit: () => void;
  userName?: string;
  onLogout: () => void;
  savedResumes?: SavedResumeItem[];
  selectedResumeId?: string | null;
  onSelectSavedResume?: (resume: SavedResumeItem | null) => void;
};

export function SetupView({
  file,
  jobTitle,
  jobDescription,
  status,
  onFileSelect,
  onJobTitleChange,
  onJobDescriptionChange,
  onSubmit,
  userName,
  onLogout,
  fileName,
  savedResumes = [],
  selectedResumeId,
  onSelectSavedResume,
}: Props) {
  const navigate = useNavigate();
  const [isDragging, setIsDragging] = useState(false);
  const [sourceMode, setSourceMode] = useState<'saved' | 'upload'>(
    !file && (selectedResumeId || savedResumes.length > 0) ? 'saved' : 'upload',
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (selectedResumeId && !file) {
      setSourceMode('saved');
    }
  }, [selectedResumeId, file]);

  const effectiveMode: 'saved' | 'upload' =
    savedResumes.length === 0 ? 'upload' : file ? 'upload' : sourceMode;

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    setSourceMode('upload');
    onFileSelect(event.dataTransfer.files?.[0]);
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden px-6 py-8 sm:px-10">
      {/* Background blurs */}
      <div className="pointer-events-none absolute -left-32 top-10 h-96 w-96 rounded-full bg-cyan-300/20 blur-3xl dark:bg-cyan-500/5" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-80 w-80 rounded-full bg-sky-300/20 blur-3xl dark:bg-sky-500/5" />
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 rounded-full bg-indigo-300/10 blur-3xl dark:bg-indigo-500/5" />

      {/* Top bar */}
      <div className="relative z-10 mx-auto flex w-full max-w-3xl items-center justify-between">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/home')}
            className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Home</span>
          </Button>
          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-cyan-500 shadow-md shadow-sky-200 dark:shadow-sky-900/30">
              <Target className="h-4 w-4 text-white" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white leading-tight">HiredLens</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">Optimization Workspace</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ThemeSwitcher />
          {userName && (
            <span className="hidden rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300 sm:inline">
              {userName}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={onLogout}
            className="rounded-full border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Logout</span>
          </Button>
        </div>
      </div>

      {/* Main form */}
      <div className="relative z-10 mx-auto mt-8 flex w-full max-w-3xl flex-1 flex-col items-center justify-center">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            Analyze Your Resume
          </h1>
          <p className="mt-3 text-base text-slate-500 dark:text-slate-400">
            Upload your resume, paste the job description, and let AI do the heavy lifting.
          </p>
        </div>

        <Card className="w-full border-white/70 bg-white/90 shadow-2xl shadow-slate-200/40 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl text-slate-900 dark:text-white">
              <Target className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              Resume & Job Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Resume Source */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  1. Choose Resume
                </label>
                <div className="flex items-center gap-2">
                  {savedResumes.length > 0 && (
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setSourceMode('saved');
                          if (!selectedResumeId && savedResumes[0]) {
                            onSelectSavedResume?.(savedResumes[0]);
                          }
                        }}
                        className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                          effectiveMode === 'saved'
                            ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-400'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Saved / Built ({savedResumes.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSourceMode('upload');
                          onSelectSavedResume?.(null);
                        }}
                        className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                          effectiveMode === 'upload'
                            ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-400'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Upload New PDF
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/onboarding')}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/70 transition"
                  >
                    <WandSparkles className="h-3.5 w-3.5" />
                    Resume Studio
                  </button>
                </div>
              </div>

              {effectiveMode === 'saved' && savedResumes.length > 0 ? (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {savedResumes.map((r) => {
                    const isSelected = selectedResumeId === r.resumeId && !file;
                    const isBuilt = r.source === 'profile_builder';
                    return (
                      <div
                        key={r.resumeId}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectSavedResume?.(r)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectSavedResume?.(r);
                          }
                        }}
                        className={`w-full cursor-pointer flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                          isSelected
                            ? 'border-sky-500 bg-sky-50/80 ring-1 ring-sky-500/30 dark:border-sky-500 dark:bg-sky-950/30'
                            : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                              isBuilt
                                ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-400'
                                : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {isBuilt ? <WandSparkles className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                                {r.originalFilename}
                              </p>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  isBuilt
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {isBuilt ? 'AI Built' : 'PDF'}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                              {r.targetRoles?.length
                                ? `Target: ${r.targetRoles.join(', ')}`
                                : `Added ${new Date(r.createdAt).toLocaleDateString()}`}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isBuilt && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate('/onboarding?step=4');
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-blue-400 transition"
                            >
                              Preview / Edit
                            </button>
                          )}
                          {isSelected && (
                            <CheckCircle2 className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer rounded-xl border-2 border-dashed p-5 transition-all duration-200 ${
                    isDragging
                      ? 'border-sky-500 bg-sky-50 dark:border-sky-400 dark:bg-sky-950/30'
                      : 'border-slate-200 bg-slate-50 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-sky-600'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf"
                    className="hidden"
                    onChange={(e) => {
                      setSourceMode('upload');
                      onFileSelect(e.target.files?.[0]);
                    }}
                  />
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                        {file ? file.name : (fileName ? fileName : 'Drag and drop PDF here')}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {file ? `${(file.size / 1024).toFixed(1)} KB` : (fileName ? 'Previously uploaded' : 'or click to browse')}
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" className="rounded-full dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <UploadCloud className="h-4 w-4" />
                      Browse
                    </Button>
                  </div>
                </div>
              )}
              {savedResumes.length === 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Don&apos;t have a resume PDF yet?{' '}
                  <button
                    type="button"
                    onClick={() => navigate('/onboarding')}
                    className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    Build one with AI in Resume Studio →
                  </button>
                </p>
              )}
            </div>

            {/* Job title */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
                2. Target Job Title
              </label>
              <Input
                placeholder="e.g. Senior Frontend Engineer"
                className="h-11 rounded-xl border-slate-200 bg-white shadow-sm focus-visible:ring-sky-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
                value={jobTitle}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => onJobTitleChange(e.target.value)}
              />
            </div>

            {/* Job description */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
                3. Job Description
              </label>
              <Textarea
                placeholder="Paste the complete job description here..."
                className="min-h-[200px] rounded-xl border-slate-200 bg-white shadow-sm focus-visible:ring-sky-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
                value={jobDescription}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onJobDescriptionChange(e.target.value)}
              />
            </div>

            {/* Submit button */}
            <Button
              className="h-12 w-full rounded-xl bg-gradient-to-r from-sky-600 to-cyan-600 text-md font-semibold text-white shadow-lg shadow-sky-200 transition-all hover:from-sky-700 hover:to-cyan-700 dark:shadow-sky-900/30"
              onClick={onSubmit}
              disabled={status === 'uploading' || status === 'optimizing'}
            >
              <Sparkles className="h-4 w-4" />
              {status === 'idle' && 'Analyze & Optimize Resume'}
              {status === 'uploading' && 'Uploading PDF...'}
              {status === 'optimizing' && 'AI Engines Running...'}
              {status === 'done' && 'Re-run Analysis'}
            </Button>

            {(status === 'uploading' || status === 'optimizing') && (
              <div className="space-y-2">
                <Progress value={status === 'uploading' ? 30 : 80} className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800" />
                <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                  {status === 'uploading' ? 'Uploading your resume...' : 'Running AI analysis engines...'}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
