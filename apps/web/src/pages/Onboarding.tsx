import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Check,
  Code2,
  Download,
  FolderGit2,
  GraduationCap,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Target,
  Trash2,
  User,
  WandSparkles,
  X,
} from 'lucide-react';
import api from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { ThemeSwitcher } from '@/components/theme/ThemeSwitcher';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { LatexResumeTemplate } from '@/components/dashboard/resume/LatexResumeTemplate';
import { StructuredResumeTemplate } from '@/components/dashboard/resume/StructuredResumeTemplate';
import type {
  OnboardingEducationInput,
  OnboardingExperienceInput,
  OnboardingProfileInput,
  OnboardingProjectInput,
  StructuredResume,
} from '@repo/types';

const SUGGESTED_ROLES = [
  'Software Engineer',
  'Junior Software Engineer',
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Data Analyst',
  'DevOps Engineer',
  'Machine Learning Engineer',
];

const SUGGESTED_SKILLS = [
  'JavaScript',
  'TypeScript',
  'React',
  'Node.js',
  'Python',
  'Java',
  'SQL',
  'PostgreSQL',
  'Docker',
  'Git',
  'Tailwind CSS',
  'REST APIs',
];

const EXPERIENCE_LEVELS: Array<{
  value: OnboardingProfileInput['experienceLevel'];
  label: string;
  desc: string;
}> = [
  { value: 'student_fresher', label: 'Student / Fresher', desc: '0 years, projects & coursework' },
  { value: 'junior', label: 'Junior', desc: '0–2 years experience' },
  { value: 'mid', label: 'Mid-Level', desc: '2–5 years experience' },
  { value: 'senior', label: 'Senior', desc: '5+ years experience' },
];

const STEPS = [
  { num: 1, title: 'Profile & Links', icon: User },
  { num: 2, title: 'Target Roles & Skills', icon: Target },
  { num: 3, title: 'Education & Experience', icon: GraduationCap },
  { num: 4, title: 'LaTeX & PDF Preview', icon: Sparkles },
];

function emptyEducation(): OnboardingEducationInput {
  return { institution: '', degree: '', location: '', startDate: '', endDate: '', gpa: '' };
}

function emptyProject(): OnboardingProjectInput {
  return { name: '', technologies: [], description: '', link: '' };
}

function emptyExperience(): OnboardingExperienceInput {
  return { company: '', title: '', location: '', startDate: '', endDate: '', description: '' };
}

export default function OnboardingPage() {
  const { user, updateUser, logout } = useAuthStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const savedProfile = user?.profileData;

  const [step, setStep] = useState<number>(1);
  const [studioTab, setStudioTab] = useState<'export' | 'edit'>('export');
  const [fullName, setFullName] = useState(savedProfile?.fullName || user?.fullName || '');
  const [email, setEmail] = useState(savedProfile?.email || user?.email || '');
  const [phone, setPhone] = useState(savedProfile?.phone || '');
  const [location, setLocation] = useState(savedProfile?.location || '');
  const [linkedin, setLinkedin] = useState(savedProfile?.linkedin || '');
  const [github, setGithub] = useState(savedProfile?.github || '');
  const [portfolio, setPortfolio] = useState(savedProfile?.portfolio || '');
  const [additionalLinks, setAdditionalLinks] = useState<Array<{ label: string; url: string }>>(
    savedProfile?.additionalLinks || [],
  );

  const [targetRoles, setTargetRoles] = useState<string[]>(savedProfile?.targetRoles || []);
  const [roleInput, setRoleInput] = useState('');
  const [experienceLevel, setExperienceLevel] =
    useState<OnboardingProfileInput['experienceLevel']>(
      savedProfile?.experienceLevel || 'student_fresher',
    );
  const [skills, setSkills] = useState<string[]>(savedProfile?.skills || []);
  const [skillInput, setSkillInput] = useState('');
  const [summaryNotes, setSummaryNotes] = useState(savedProfile?.summaryNotes || '');

  const [education, setEducation] = useState<OnboardingEducationInput[]>(
    savedProfile?.education?.length ? savedProfile.education : [emptyEducation()],
  );
  const [projects, setProjects] = useState<OnboardingProjectInput[]>(
    savedProfile?.projects?.length ? savedProfile.projects : [emptyProject()],
  );
  const [projectTechDrafts, setProjectTechDrafts] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {};
    (savedProfile?.projects || []).forEach((p, idx) => {
      initial[idx] = (p.technologies || []).join(', ');
    });
    return initial;
  });
  const [experience, setExperience] = useState<OnboardingExperienceInput[]>(
    savedProfile?.experience?.length ? savedProfile.experience : [],
  );
  const [achievements, setAchievements] = useState<string[]>(
    savedProfile?.achievements || [],
  );
  const [achievementInput, setAchievementInput] = useState('');

  const [builtResumeId, setBuiltResumeId] = useState<string | null>(null);
  const [structuredResume, setStructuredResume] = useState<StructuredResume | null>(null);
  const [templateMode, setTemplateMode] = useState<'latex' | 'standard'>('latex');

  const [isBuilding, setIsBuilding] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `${(fullName || 'Resume').trim().replace(/\s+/g, '_')}_Resume`,
    pageStyle: `
      @page {
        size: letter portrait;
        margin: 0;
      }
      @media print {
        html, body {
          width: 100% !important;
          height: auto !important;
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
      }
    `,
  });

  // Load existing built resume if user returns to edit their profile/resume
  useEffect(() => {
    let mounted = true;
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (!mounted || !data) return;
        updateUser(data);
        if (data.profileData) {
          const p = data.profileData as OnboardingProfileInput;
          if (p.fullName) setFullName(p.fullName);
          if (p.email) setEmail(p.email);
          if (p.phone) setPhone(p.phone);
          if (p.location) setLocation(p.location);
          if (p.linkedin) setLinkedin(p.linkedin);
          if (p.github) setGithub(p.github);
          if (p.portfolio) setPortfolio(p.portfolio);
          if (p.additionalLinks?.length) setAdditionalLinks(p.additionalLinks);
          if (p.targetRoles?.length) setTargetRoles(p.targetRoles);
          if (p.experienceLevel) setExperienceLevel(p.experienceLevel);
          if (p.skills?.length) setSkills(p.skills);
          if (p.summaryNotes) setSummaryNotes(p.summaryNotes);
          if (p.education?.length) setEducation(p.education);
          if (p.projects?.length) {
            setProjects(p.projects);
            const drafts: Record<number, string> = {};
            p.projects.forEach((pr, i) => {
              drafts[i] = (pr.technologies || []).join(', ');
            });
            setProjectTechDrafts(drafts);
          }
          if (p.experience?.length) setExperience(p.experience);
          if (p.achievements?.length) setAchievements(p.achievements);
        }
      })
      .catch(() => {});

    api
      .get('/resume/latest')
      .then(({ data }) => {
        if (!mounted || !data) return;
        if (data.structuredResume) {
          setBuiltResumeId(data.resumeId);
          setStructuredResume(data.structuredResume);
          if (searchParams.get('step') === '4') {
            setStep(4);
          }
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  const flashSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const addRole = (raw?: string) => {
    const val = (raw ?? roleInput).trim();
    if (!val) return;
    if (!targetRoles.some((r) => r.toLowerCase() === val.toLowerCase())) {
      setTargetRoles((prev) => [...prev, val]);
    }
    if (!raw) setRoleInput('');
  };

  const addSkillsFromInput = (raw?: string) => {
    const source = raw ?? skillInput;
    const parts = source
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setSkills((prev) => {
      const next = [...prev];
      for (const item of parts) {
        if (!next.some((s) => s.toLowerCase() === item.toLowerCase())) {
          next.push(item);
        }
      }
      return next;
    });
    if (!raw) setSkillInput('');
  };

  const addAchievement = () => {
    const val = achievementInput.trim();
    if (!val) return;
    setAchievements((prev) => [...prev, val]);
    setAchievementInput('');
  };

  const buildPayload = (): OnboardingProfileInput => {
    const normalizedProjects = projects
      .map((p, idx) => ({
        ...p,
        technologies: (projectTechDrafts[idx] ?? p.technologies.join(', '))
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      }))
      .filter((p) => p.name.trim() || p.description.trim());

    return {
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      location: location.trim(),
      linkedin: linkedin.trim(),
      github: github.trim(),
      portfolio: portfolio.trim(),
      additionalLinks: additionalLinks
        .filter((l) => l.url.trim())
        .map((l) => ({
          label: l.label.trim() || 'Profile',
          url: l.url.trim(),
        })),
      targetRoles,
      experienceLevel,
      summaryNotes: summaryNotes.trim(),
      skills,
      education: education.filter((ed) => ed.institution.trim() || ed.degree.trim()),
      projects: normalizedProjects,
      experience: experience.filter((ex) => ex.company.trim() || ex.title.trim()),
      achievements: achievements.filter(Boolean),
    };
  };

  const handleNextStep = () => {
    setErrorMsg(null);
    if (step === 1) {
      if (!fullName.trim() || !email.trim()) {
        setErrorMsg('Please enter your Full Name and Email before continuing.');
        return;
      }
    }
    if (step === 2) {
      if (targetRoles.length === 0) {
        setErrorMsg('Please add at least one target job role (e.g., Software Engineer).');
        return;
      }
      if (skills.length === 0) {
        setErrorMsg('Please add at least one skill so the AI can craft your resume.');
        return;
      }
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const handleBuildResume = async () => {
    setErrorMsg(null);
    const payload = buildPayload();
    if (!payload.fullName) {
      setErrorMsg('Full name is required.');
      setStep(1);
      return;
    }

    setIsBuilding(true);
    try {
      const { data } = await api.post('/resume/build-from-profile', payload);
      setBuiltResumeId(data.resumeId);
      setStructuredResume(data.structuredResume);
      if (data.user) {
        updateUser(data.user);
      } else {
        updateUser({ onboardingCompleted: true, profileData: payload });
      }
      setStep(4);
      flashSuccess('Your AI-crafted LaTeX resume is ready!');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string | string[] } } };
      const msg = e.response?.data?.message;
      setErrorMsg(
        Array.isArray(msg) ? msg.join(', ') : msg || 'Failed to build resume. Please try again.',
      );
    } finally {
      setIsBuilding(false);
    }
  };

  const handleSaveStructuredEdits = async () => {
    if (!builtResumeId || !structuredResume) return;
    setIsSavingEdit(true);
    setErrorMsg(null);
    try {
      await api.patch(`/resume/${builtResumeId}/structured`, { structuredResume });
      flashSuccess('Resume edits saved.');
    } catch {
      setErrorMsg('Could not save your edits. Please try again.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleSkipOnboarding = async () => {
    setIsSkipping(true);
    try {
      const { data } = await api.post('/auth/skip-onboarding');
      if (data?.user) {
        updateUser(data.user);
      } else {
        updateUser({ onboardingCompleted: true });
      }
      navigate('/dashboard?new=true');
    } catch {
      updateUser({ onboardingCompleted: true });
      navigate('/dashboard?new=true');
    } finally {
      setIsSkipping(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--dash-bg)', transition: 'background 200ms ease' }}
    >
      {/* ── Top Bar ── */}
      <header
        className="sticky top-0 z-30 border-b px-6 py-3.5 backdrop-blur-md print:hidden"
        style={{
          background: 'var(--dash-topbar-bg)',
          borderColor: 'var(--dash-topbar-border)',
        }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {user?.onboardingCompleted && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/home')}
                  className="rounded-full text-slate-600 dark:text-slate-300"
                >
                  <ArrowLeft className="h-4 w-4 mr-1" />
                  Home
                </Button>
                <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
              </>
            )}
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 shadow-md shadow-blue-500/20">
                <WandSparkles className="h-4 w-4 text-white" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  HiredLens
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Profile &amp; AI Resume Studio
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeSwitcher />
            <Button
              variant="outline"
              size="sm"
              onClick={handleSkipOnboarding}
              disabled={isSkipping}
              className="rounded-full text-xs border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Skip — I already have a PDF
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={logout}
              className="rounded-full text-xs text-slate-600 dark:text-slate-300"
            >
              <LogOut className="h-4 w-4 mr-1" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {/* Heading + Stepper */}
        <div className="mb-8 text-center print:hidden">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Let&apos;s build your career profile &amp; ATS resume
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
            Fill in your background, skills, and target roles. We&apos;ll synthesize a clean LaTeX-formatted resume that powers your ATS scans, Roadmaps, and Mock Interviews.
          </p>

          {/* Stepper */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            {STEPS.map((s) => {
              const Icon = s.icon;
              const isCurrent = step === s.num;
              const isDone = step > s.num || (s.num === 4 && !!structuredResume);
              const canClick = s.num < 4 || !!structuredResume;
              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={!canClick}
                  onClick={() => canClick && setStep(s.num)}
                  className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all border ${
                    isCurrent
                      ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-600/25'
                      : isDone
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:opacity-90'
                        : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                  } ${!canClick ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  {isDone && !isCurrent ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Icon className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {s.num}. {s.title}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mx-auto mt-4 h-1.5 w-full max-w-xl overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 transition-all duration-500"
              style={{ width: `${(step / 4) * 100}%` }}
            />
          </div>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="mb-6 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 print:hidden">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 print:hidden">
            {successMsg}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════ */}
        {/* STEP 1: PERSONAL INFO & LINKS                                  */}
        {/* ════════════════════════════════════════════════════════════════ */}
        {step === 1 && (
          <Card className="mx-auto max-w-3xl border-slate-200 bg-white shadow-xl shadow-slate-200/40 dark:border-slate-800 dark:bg-[#161b27] dark:shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-slate-900 dark:text-white">
                <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Step 1: Personal Details &amp; Contact Links
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Full Name *
                  </label>
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Punith Kumar"
                    className="h-11 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Email *
                  </label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-11 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Phone Number
                  </label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="h-11 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Location
                  </label>
                  <Input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Bengaluru, India"
                    className="h-11 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Professional Links (Optional)
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      LinkedIn URL
                    </label>
                    <Input
                      value={linkedin}
                      onChange={(e) => setLinkedin(e.target.value)}
                      placeholder="https://linkedin.com/in/..."
                      className="h-10 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      GitHub URL
                    </label>
                    <Input
                      value={github}
                      onChange={(e) => setGithub(e.target.value)}
                      placeholder="https://github.com/username"
                      className="h-10 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Portfolio / Website
                    </label>
                    <Input
                      value={portfolio}
                      onChange={(e) => setPortfolio(e.target.value)}
                      placeholder="https://yourportfolio.dev"
                      className="h-10 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Coding & Competitive Profiles */}
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Coding &amp; Other Profiles
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Add LeetCode, HackerRank, CodeChef, Kaggle, GeeksforGeeks, etc.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {['LeetCode', 'HackerRank', 'CodeChef', 'Kaggle'].map((platform) => (
                        <button
                          key={platform}
                          type="button"
                          onClick={() =>
                            setAdditionalLinks((prev) => [...prev, { label: platform, url: '' }])
                          }
                          className="rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 transition"
                        >
                          + {platform}
                        </button>
                      ))}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setAdditionalLinks((prev) => [...prev, { label: '', url: '' }])
                        }
                        className="h-7 rounded-full px-2.5 text-[11px] border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white"
                      >
                        <Plus className="h-3 w-3 mr-1" /> Custom Link
                      </Button>
                    </div>
                  </div>

                  {additionalLinks.length > 0 && (
                    <div className="space-y-2.5">
                      {additionalLinks.map((item, idx) => (
                        <div key={idx} className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                          <Input
                            value={item.label}
                            onChange={(e) =>
                              setAdditionalLinks((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, label: e.target.value } : row,
                                ),
                              )
                            }
                            placeholder="Platform (e.g. LeetCode)"
                            className="h-10 sm:w-44 shrink-0 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                          />
                          <Input
                            value={item.url}
                            onChange={(e) =>
                              setAdditionalLinks((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, url: e.target.value } : row,
                                ),
                              )
                            }
                            placeholder="https://leetcode.com/u/yourname"
                            className="h-10 flex-1 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setAdditionalLinks((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 hover:border-rose-300 dark:hover:border-rose-800 transition"
                            title="Remove link"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-3">
                <Button
                  onClick={handleNextStep}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-6 h-11 font-semibold"
                >
                  Continue to Roles &amp; Skills
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ════════════════════════════════════════════════════════════════ */}
        {/* STEP 2: TARGET ROLES & SKILLS                                  */}
        {/* ════════════════════════════════════════════════════════════════ */}
        {step === 2 && (
          <Card className="mx-auto max-w-3xl border-slate-200 bg-white shadow-xl shadow-slate-200/40 dark:border-slate-800 dark:bg-[#161b27] dark:shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-slate-900 dark:text-white">
                <Target className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Step 2: Targeted Jobs, Level &amp; Core Skills
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Target Roles */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Targeted Job Roles *
                </label>
                <div className="flex gap-2">
                  <Input
                    value={roleInput}
                    onChange={(e) => setRoleInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addRole();
                      }
                    }}
                    placeholder="Type a role (e.g. Junior Software Engineer) and press Enter"
                    className="h-11 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                  <Button
                    type="button"
                    onClick={() => addRole()}
                    variant="outline"
                    className="h-11 px-4 border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <Plus className="h-4 w-4 mr-1" /> Add
                  </Button>
                </div>

                {targetRoles.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {targetRoles.map((role) => (
                      <span
                        key={role}
                        className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800 dark:bg-blue-900/50 dark:text-blue-200"
                      >
                        {role}
                        <button
                          type="button"
                          onClick={() => setTargetRoles((p) => p.filter((r) => r !== role))}
                          className="hover:text-rose-500"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                    Popular:
                  </span>
                  {SUGGESTED_ROLES.filter((r) => !targetRoles.includes(r)).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => addRole(r)}
                      className="rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 transition"
                    >
                      + {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Experience Level */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Experience Level
                </label>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {EXPERIENCE_LEVELS.map((lvl) => {
                    const active = experienceLevel === lvl.value;
                    return (
                      <button
                        key={lvl.value}
                        type="button"
                        onClick={() => setExperienceLevel(lvl.value)}
                        className={`rounded-xl border p-3 text-left transition-all ${
                          active
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:border-blue-500'
                            : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <p
                          className={`text-xs font-bold ${
                            active
                              ? 'text-blue-700 dark:text-blue-300'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {lvl.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {lvl.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Skills */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Technical &amp; Soft Skills *
                </label>
                <div className="flex gap-2">
                  <Input
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSkillsFromInput();
                      }
                    }}
                    placeholder="Type skills separated by commas (e.g. React, TypeScript, Docker)"
                    className="h-11 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                  <Button
                    type="button"
                    onClick={() => addSkillsFromInput()}
                    variant="outline"
                    className="h-11 px-4 border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <Plus className="h-4 w-4 mr-1" /> Add
                  </Button>
                </div>

                {skills.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() => setSkills((p) => p.filter((s) => s !== skill))}
                          className="hover:text-rose-500"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                    Quick add:
                  </span>
                  {SUGGESTED_SKILLS.filter((s) => !skills.includes(s)).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => addSkillsFromInput(s)}
                      className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition"
                    >
                      + {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Summary Notes */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Short Bio / Career Goal (Optional)
                </label>
                <Textarea
                  value={summaryNotes}
                  onChange={(e) => setSummaryNotes(e.target.value)}
                  placeholder="Briefly describe your strengths or career goal (or leave blank and our AI will generate a sharp summary for your target roles)."
                  className="min-h-[84px] bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-between pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(1)}
                  className="rounded-xl px-5 h-11 border-slate-300 dark:border-slate-700 dark:text-slate-200"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back
                </Button>
                <Button
                  onClick={handleNextStep}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-6 h-11 font-semibold"
                >
                  Continue to Education &amp; Experience
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ════════════════════════════════════════════════════════════════ */}
        {/* STEP 3: EDUCATION, PROJECTS, EXPERIENCE & ACHIEVEMENTS         */}
        {/* ════════════════════════════════════════════════════════════════ */}
        {step === 3 && (
          <div className="mx-auto max-w-4xl space-y-6">
            {/* Education */}
            <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#161b27]">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="flex items-center gap-2 text-base text-slate-900 dark:text-white">
                  <GraduationCap className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  Education
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEducation((p) => [...p, emptyEducation()])}
                  className="rounded-lg text-xs border-slate-300 dark:border-slate-700 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Education
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {education.map((ed, idx) => (
                  <div
                    key={idx}
                    className="relative rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60 space-y-3"
                  >
                    {education.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setEducation((p) => p.filter((_, i) => i !== idx))}
                        className="absolute right-3 top-3 text-slate-400 hover:text-rose-500"
                        title="Remove"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        value={ed.institution}
                        onChange={(e) =>
                          setEducation((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, institution: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Institution (e.g. VTU / ABC Institute of Technology)"
                        className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <Input
                        value={ed.degree}
                        onChange={(e) =>
                          setEducation((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, degree: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Degree (e.g. B.E. in Computer Science)"
                        className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Input
                        value={ed.location || ''}
                        onChange={(e) =>
                          setEducation((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, location: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="City"
                        className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <Input
                        value={ed.startDate || ''}
                        onChange={(e) =>
                          setEducation((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, startDate: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Start (e.g. 2021)"
                        className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <Input
                        value={ed.endDate || ''}
                        onChange={(e) =>
                          setEducation((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, endDate: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="End (e.g. 2025)"
                        className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <Input
                        value={ed.gpa || ''}
                        onChange={(e) =>
                          setEducation((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, gpa: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="CGPA / % (Optional)"
                        className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Projects */}
            <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#161b27]">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="flex items-center gap-2 text-base text-slate-900 dark:text-white">
                  <FolderGit2 className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                  Key Projects
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setProjects((p) => [...p, emptyProject()])}
                  className="rounded-lg text-xs border-slate-300 dark:border-slate-700 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Project
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {projects.map((proj, idx) => (
                  <div
                    key={idx}
                    className="relative rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60 space-y-3"
                  >
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setProjects((p) => p.filter((_, i) => i !== idx))}
                        className="absolute right-3 top-3 text-slate-400 hover:text-rose-500"
                        title="Remove"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <Input
                        value={proj.name}
                        onChange={(e) =>
                          setProjects((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Project Name"
                        className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <Input
                        value={projectTechDrafts[idx] ?? proj.technologies.join(', ')}
                        onChange={(e) =>
                          setProjectTechDrafts((d) => ({ ...d, [idx]: e.target.value }))
                        }
                        placeholder="Tech stack (e.g. React, Node.js, PostgreSQL)"
                        className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <Input
                        value={proj.link || ''}
                        onChange={(e) =>
                          setProjects((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, link: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="GitHub / Live URL (Optional)"
                        className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                    </div>
                    <Textarea
                      value={proj.description}
                      onChange={(e) =>
                        setProjects((p) =>
                          p.map((item, i) =>
                            i === idx ? { ...item, description: e.target.value } : item,
                          ),
                        )
                      }
                      placeholder="Write rough notes on what you built & solved (AI will polish this into crisp ATS bullets)..."
                      className="min-h-[76px] bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Experience (Optional) */}
            <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#161b27]">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base text-slate-900 dark:text-white">
                    <Briefcase className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    Work Experience / Internships
                    <span className="ml-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Optional
                    </span>
                  </CardTitle>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setExperience((p) => [...p, emptyExperience()])}
                  className="rounded-lg text-xs border-slate-300 dark:border-slate-700 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Experience
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {experience.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No experience added yet. If you are a student or fresher, feel free to skip this or click &ldquo;+ Add Experience&rdquo; for internships.
                  </p>
                ) : (
                  experience.map((exp, idx) => (
                    <div
                      key={idx}
                      className="relative rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60 space-y-3"
                    >
                      <button
                        type="button"
                        onClick={() => setExperience((p) => p.filter((_, i) => i !== idx))}
                        className="absolute right-3 top-3 text-slate-400 hover:text-rose-500"
                        title="Remove"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Input
                          value={exp.title}
                          onChange={(e) =>
                            setExperience((p) =>
                              p.map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Job Title (e.g. Software Engineer Intern)"
                          className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                        <Input
                          value={exp.company}
                          onChange={(e) =>
                            setExperience((p) =>
                              p.map((item, i) =>
                                i === idx ? { ...item, company: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Company Name"
                          className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <Input
                          value={exp.location || ''}
                          onChange={(e) =>
                            setExperience((p) =>
                              p.map((item, i) =>
                                i === idx ? { ...item, location: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Location / Remote"
                          className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                        <Input
                          value={exp.startDate || ''}
                          onChange={(e) =>
                            setExperience((p) =>
                              p.map((item, i) =>
                                i === idx ? { ...item, startDate: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Start (e.g. Jun 2024)"
                          className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                        <Input
                          value={exp.endDate || ''}
                          onChange={(e) =>
                            setExperience((p) =>
                              p.map((item, i) =>
                                i === idx ? { ...item, endDate: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="End (e.g. Present)"
                          className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                      </div>
                      <Textarea
                        value={exp.description}
                        onChange={(e) =>
                          setExperience((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, description: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Describe what you worked on, tools used, and results..."
                        className="min-h-[76px] bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Achievements / Certifications */}
            <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#161b27]">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base text-slate-900 dark:text-white">
                  <Award className="h-5 w-5 text-amber-500" />
                  Certifications &amp; Achievements
                  <span className="ml-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    Optional
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <Input
                    value={achievementInput}
                    onChange={(e) => setAchievementInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addAchievement();
                      }
                    }}
                    placeholder="e.g. AWS Certified Cloud Practitioner, Winner of Smart India Hackathon"
                    className="bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={addAchievement}
                    className="border-slate-300 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Plus className="h-4 w-4 mr-1" /> Add
                  </Button>
                </div>
                {achievements.length > 0 && (
                  <ul className="space-y-2">
                    {achievements.map((ach, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 text-xs text-slate-700 dark:text-slate-300"
                      >
                        <span>• {ach}</span>
                        <button
                          type="button"
                          onClick={() => setAchievements((p) => p.filter((_, idx) => idx !== i))}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Footer Actions */}
            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(2)}
                className="rounded-xl px-5 h-11 border-slate-300 dark:border-slate-700 dark:text-slate-200"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Button>
              <Button
                onClick={handleBuildResume}
                disabled={isBuilding}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white px-7 h-12 font-bold shadow-lg shadow-blue-600/25"
              >
                {isBuilding ? (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    Building Your LaTeX Resume…
                  </>
                ) : (
                  <>
                    <WandSparkles className="mr-2 h-4 w-4" />
                    Build My Resume with AI
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════ */}
        {/* STEP 4: LIVE LATEX / PDF PREVIEW & EXPORT                      */}
        {/* ════════════════════════════════════════════════════════════════ */}
        {step === 4 && structuredResume && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start print:block">
            {/* Left Controls (Sticky on desktop) */}
            <div className="lg:col-span-4 lg:sticky lg:top-20 space-y-4 print:hidden">
              <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#161b27]">
                <CardHeader className="pb-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-base text-slate-900 dark:text-white">
                      <Code2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                      Resume Studio
                    </CardTitle>
                    {targetRoles.length > 0 && (
                      <span className="max-w-[150px] truncate rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                        {targetRoles[0]}
                      </span>
                    )}
                  </div>

                  {/* Export vs Inline Edit Switcher */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setStudioTab('export')}
                      className={`rounded-lg py-1.5 text-xs font-bold transition ${
                        studioTab === 'export'
                          ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-800 dark:text-blue-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Export &amp; Actions
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudioTab('edit')}
                      className={`rounded-lg py-1.5 text-xs font-bold transition ${
                        studioTab === 'edit'
                          ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-800 dark:text-blue-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Edit Sections
                    </button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {studioTab === 'export' ? (
                    <>
                      {/* Template Toggle */}
                      <div>
                        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Resume Layout
                        </label>
                        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                          <button
                            type="button"
                            onClick={() => setTemplateMode('latex')}
                            className={`rounded-lg py-2 text-xs font-bold transition ${
                              templateMode === 'latex'
                                ? 'bg-blue-600 text-white shadow'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            LaTeX Classic
                          </button>
                          <button
                            type="button"
                            onClick={() => setTemplateMode('standard')}
                            className={`rounded-lg py-2 text-xs font-bold transition ${
                              templateMode === 'standard'
                                ? 'bg-blue-600 text-white shadow'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            Modern Standard
                          </button>
                        </div>
                      </div>

                      {/* Quick Edit Summary */}
                      <div>
                        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Quick Edit Summary
                        </label>
                        <Textarea
                          value={structuredResume.summary || ''}
                          onChange={(e) =>
                            setStructuredResume((prev) =>
                              prev ? { ...prev, summary: e.target.value } : prev,
                            )
                          }
                          className="min-h-[96px] text-xs bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isSavingEdit}
                          onClick={handleSaveStructuredEdits}
                          className="mt-2 w-full rounded-lg text-xs border-slate-300 dark:border-slate-700 dark:text-slate-200"
                        >
                          <Save className="h-3.5 w-3.5 mr-1.5" />
                          {isSavingEdit ? 'Saving…' : 'Save Summary Edit'}
                        </Button>
                      </div>

                      {/* Export Buttons */}
                      <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                        <Button
                          type="button"
                          onClick={() => handlePrint()}
                          className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold h-10"
                        >
                          <Download className="h-4 w-4 mr-2" />
                          Download PDF
                        </Button>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          Tip: Choose <strong>Save as PDF</strong> in the print dialog so links remain clickable.
                        </p>
                      </div>

                      {/* Proceed to Workspace */}
                      <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                        <Button
                          type="button"
                          onClick={() =>
                            navigate(
                              builtResumeId
                                ? `/dashboard?new=true&resumeId=${builtResumeId}`
                                : '/dashboard?new=true',
                            )
                          }
                          className="w-full rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold h-11 shadow-md shadow-emerald-600/20"
                        >
                          Analyze Against a Job
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </Button>
                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setStep(3)}
                            className="text-xs text-slate-600 dark:text-slate-300"
                          >
                            <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Edit Details
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate('/home')}
                            className="text-xs text-slate-600 dark:text-slate-300"
                          >
                            Go to Home
                          </Button>
                        </div>
                      </div>
                    </>
                  ) : (
                    /* ── Inline Resume Section Editor ── */
                    <div className="space-y-4 max-h-[68vh] overflow-y-auto pr-1">
                      {/* Header Info */}
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Contact Info
                        </p>
                        <Input
                          value={structuredResume.personalInfo?.name || ''}
                          onChange={(e) =>
                            setStructuredResume((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    personalInfo: { ...prev.personalInfo, name: e.target.value },
                                  }
                                : prev,
                            )
                          }
                          placeholder="Full Name"
                          className="h-9 text-xs bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <Input
                            value={structuredResume.personalInfo?.phone || ''}
                            onChange={(e) =>
                              setStructuredResume((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      personalInfo: { ...prev.personalInfo, phone: e.target.value },
                                    }
                                  : prev,
                              )
                            }
                            placeholder="Phone"
                            className="h-9 text-xs bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                          />
                          <Input
                            value={structuredResume.personalInfo?.location || ''}
                            onChange={(e) =>
                              setStructuredResume((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      personalInfo: {
                                        ...prev.personalInfo,
                                        location: e.target.value,
                                      },
                                    }
                                  : prev,
                              )
                            }
                            placeholder="Location"
                            className="h-9 text-xs bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {/* Skills */}
                      {(structuredResume.skills?.length ?? 0) > 0 && (
                        <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Skills (Comma-Separated)
                          </p>
                          {structuredResume.skills.map((grp, idx) => (
                            <div key={idx} className="space-y-1">
                              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                {grp.category}
                              </span>
                              <Input
                                value={(grp.items || []).join(', ')}
                                onChange={(e) =>
                                  setStructuredResume((prev) => {
                                    if (!prev) return prev;
                                    const nextSkills = prev.skills.map((s, i) =>
                                      i === idx
                                        ? {
                                            ...s,
                                            items: e.target.value
                                              .split(',')
                                              .map((x) => x.trim())
                                              .filter(Boolean),
                                          }
                                        : s,
                                    );
                                    return { ...prev, skills: nextSkills };
                                  })
                                }
                                className="h-9 text-xs bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Experience Bullets */}
                      {(structuredResume.experience?.length ?? 0) > 0 && (
                        <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Experience Bullets (1 per line)
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/70 rounded-lg px-2.5 py-1.5 border border-slate-200 dark:border-slate-800">
                            Tip: Highlight text &amp; click <strong>Bold Selection</strong>, or wrap words in <code>**double asterisks**</code>.
                          </p>
                          {structuredResume.experience.map((exp, idx) => {
                            const textareaId = `edit-exp-bullets-${idx}`;
                            const applyExpBullets = (raw: string) =>
                              setStructuredResume((prev) => {
                                if (!prev) return prev;
                                const nextExp = prev.experience.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        bullets: raw
                                          .split('\n')
                                          .map((l) => l.trim())
                                          .filter(Boolean),
                                      }
                                    : item,
                                );
                                return { ...prev, experience: nextExp };
                              });

                            return (
                              <div key={idx} className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                                    {exp.title} — {exp.company}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const el = document.getElementById(textareaId) as HTMLTextAreaElement | null;
                                      if (!el) return;
                                      const start = el.selectionStart ?? 0;
                                      const end = el.selectionEnd ?? 0;
                                      if (start === end) return;
                                      const val = el.value;
                                      const selected = val.slice(start, end);
                                      const wrapped =
                                        selected.startsWith('**') && selected.endsWith('**')
                                          ? selected.slice(2, -2)
                                          : `**${selected}**`;
                                      applyExpBullets(val.slice(0, start) + wrapped + val.slice(end));
                                    }}
                                    className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    title="Select text inside the box below, then click to bold"
                                  >
                                    B Bold Selection
                                  </button>
                                </div>
                                <Textarea
                                  id={textareaId}
                                  value={(exp.bullets || []).join('\n')}
                                  onChange={(e) => applyExpBullets(e.target.value)}
                                  className="min-h-[84px] text-xs bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Project Bullets */}
                      {(structuredResume.projects?.length ?? 0) > 0 && (
                        <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Project Bullets (1 per line)
                          </p>
                          {(structuredResume.projects || []).map((proj, idx) => {
                            const textareaId = `edit-proj-bullets-${idx}`;
                            const applyProjBullets = (raw: string) =>
                              setStructuredResume((prev) => {
                                if (!prev) return prev;
                                const nextProj = (prev.projects || []).map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        bullets: raw
                                          .split('\n')
                                          .map((l) => l.trim())
                                          .filter(Boolean),
                                      }
                                    : item,
                                );
                                return { ...prev, projects: nextProj };
                              });

                            return (
                              <div key={idx} className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                                    {proj.name}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const el = document.getElementById(textareaId) as HTMLTextAreaElement | null;
                                      if (!el) return;
                                      const start = el.selectionStart ?? 0;
                                      const end = el.selectionEnd ?? 0;
                                      if (start === end) return;
                                      const val = el.value;
                                      const selected = val.slice(start, end);
                                      const wrapped =
                                        selected.startsWith('**') && selected.endsWith('**')
                                          ? selected.slice(2, -2)
                                          : `**${selected}**`;
                                      applyProjBullets(val.slice(0, start) + wrapped + val.slice(end));
                                    }}
                                    className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    title="Select text inside the box below, then click to bold"
                                  >
                                    B Bold Selection
                                  </button>
                                </div>
                                <Textarea
                                  id={textareaId}
                                  value={(proj.bullets || []).join('\n')}
                                  onChange={(e) => applyProjBullets(e.target.value)}
                                  className="min-h-[76px] text-xs bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="sticky bottom-0 bg-white dark:bg-[#161b27] pt-2 pb-1 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                        <Button
                          type="button"
                          disabled={isSavingEdit}
                          onClick={handleSaveStructuredEdits}
                          className="flex-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold h-9"
                        >
                          <Save className="h-3.5 w-3.5 mr-1.5" />
                          {isSavingEdit ? 'Saving…' : 'Save All Edits'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setStudioTab('export')}
                          className="rounded-xl text-xs border-slate-300 dark:border-slate-700 dark:text-slate-200 h-9"
                        >
                          Done
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right Paper Preview */}
            <div className="lg:col-span-8 print:w-full space-y-2.5">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs dark:border-slate-800 dark:bg-[#161b27] print:hidden">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Live Resume Sheet · {templateMode === 'latex' ? 'LaTeX Classic' : 'Modern Standard'}
                </span>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  ● Clickable Links Enabled
                </span>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-900/70 p-4 sm:p-6 overflow-x-auto print:border-none print:bg-transparent print:p-0">
                <div
                  ref={printRef}
                  className="mx-auto bg-white rounded-xl p-6 sm:p-8 shadow-xl print:p-0 print:m-0 print:shadow-none print:rounded-none"
                  style={{ maxWidth: '820px' }}
                >
                  {templateMode === 'latex' ? (
                    <LatexResumeTemplate data={structuredResume} />
                  ) : (
                    <StructuredResumeTemplate data={structuredResume} />
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
