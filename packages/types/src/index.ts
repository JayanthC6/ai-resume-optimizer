export interface UserProfile {
  id: string;
  email: string;
  fullName?: string;
  subscription: 'free' | 'pro';
  creditsRemaining?: number;
  onboardingCompleted?: boolean;
  profileData?: OnboardingProfileInput | null;
}

export interface OnboardingExperienceInput {
  company: string;
  title: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  description: string;
}

export interface OnboardingEducationInput {
  institution: string;
  degree: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  gpa?: string;
}

export interface OnboardingProjectInput {
  name: string;
  technologies: string[];
  description: string;
  link?: string;
}

export interface OnboardingProfileInput {
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  additionalLinks?: { label: string; url: string }[];
  targetRoles: string[];
  experienceLevel?: 'student_fresher' | 'junior' | 'mid' | 'senior';
  headline?: string;
  summaryNotes?: string;
  skills: string[];
  experience: OnboardingExperienceInput[];
  education: OnboardingEducationInput[];
  projects: OnboardingProjectInput[];
  achievements?: string[];
}

export interface BuiltResumeSummary {
  resumeId: string;
  originalFilename: string;
  rawText: string;
  structuredResume?: StructuredResume | null;
  targetRoles?: string[];
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: UserProfile;
}

export interface UploadResumeResponse {
  resumeId: string;
  status: 'processing' | 'completed' | 'failed';
}

export interface OptimizationRequest {
  resumeId: string;
  jobTitle: string;
  companyName?: string;
  jobDescription: string;
}

export interface ResumeRegenerationRequest {
  resumeId: string;
  jobTitle: string;
  companyName?: string;
  jobDescription: string;
}

export interface ExtractedLink {
  label: string;
  url: string;
}

export interface StructuredProject {
  name: string;
  technologies: string[];
  description?: string;
  bullets?: string[];
  link?: string;
  githubUrl?: string;
  liveUrl?: string;
}

export interface StructuredAchievement {
  label: string;
  text: string;
  githubUrl?: string;
}

export interface StructuredResume {
  personalInfo: {
    name: string;
    email: string;
    phone: string;
    location: string;
    linkedin?: string;
    github?: string;
    portfolio?: string;
    additionalLinks?: { label: string; url: string }[];
  };
  summary: string;
  experience: {
    company: string;
    title: string;
    location: string;
    startDate: string;
    endDate: string;
    bullets: string[];
  }[];
  education: {
    institution: string;
    degree: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    gpa?: string;
  }[];
  skills: {
    category: string;
    items: string[];
  }[];
  projects?: StructuredProject[];
  achievements?: StructuredAchievement[];
}

export interface ResumeRegenerationResponse {
  regeneratedResume: StructuredResume | string;
  updatedResume?: StructuredResume | string;
  highlights?: string[];
  changeLog?: {
    original: string;
    updated: string;
    reason: string;
  }[];
}

export interface KeywordAnalysis {
  matched: string[];
  missing: string[];
  suggestedAdditions: string[];
}

export interface GapAnalysis {
  missingSkills: string[];
  strengths: string[];
  keywordAnalysis?: KeywordAnalysis;
}

export interface RewriteSuggestions {
  summary: string;
  experienceText: string;
  actionVerbUpgrades?: string[];
  measurableImpactSuggestions?: string[];
  toolTechAdditions?: string[];
  weakAdjectivesToRemove?: string[];
}

export interface RoadmapResource {
  title: string;
  url: string;
  type?: 'YouTube' | 'GitHub' | 'Course' | 'Documentation' | 'Tutorial';
  meta?: string;
}

export interface RoadmapPhase {
  timeframe: '30_days' | '60_days' | '90_days';
  goals: string[];
  learningResources: (string | RoadmapResource)[];
  miniProjects: string[];
}

export interface SkillGapRoadmap {
  missingSkills: string[];
  phases: RoadmapPhase[];
}

export interface InterviewQuestion {
  question: string;
  whyAsked: string;
  sampleAnswer: string;
}

export interface InterviewQuestionSet {
  technical: InterviewQuestion[];
  behavioral: InterviewQuestion[];
  starAnswers: {
    situation: string;
    task: string;
    action: string;
    result: string;
  }[];
}

export interface GithubBulletSuggestion {
  original: string;
  improved: string;
  quantifiedContribution: string;
  techStackFraming: string;
}

export interface GithubAnalyzerResult {
  profile: string;
  achievements: string[];
  bulletSuggestions: GithubBulletSuggestion[];
}

export interface ResumeTemplate {
  id: string;
  name: string;
  description: string;
  atsSafe: boolean;
  tone: 'classic' | 'modern' | 'compact';
}

export interface TeamAnalytics {
  teamName: string;
  members: number;
  avgMatchScore: number;
  avgAtsScore: number;
  highPerformers: number;
}

export interface SkepticRedFlag {
  severity: 'critical' | 'warning' | 'minor';
  category: string;
  redFlag: string;
  evidenceFromResume: string;
  fixAction: string;
  verbalDefense: string;
}

export interface BulletTrapItem {
  bullet: string;
  section: string;
  riskLevel: 'high' | 'medium' | 'safe';
  whyGrillable: string;
  trapQuestions: string[];
  strongDefenseOutline: string;
}

export interface SkepticAuditResult {
  rejectionRiskScore: number;
  committeeVerdict: 'Strong Pass' | 'Borderline — Expect Grilling' | 'High Rejection Risk';
  committeeSummary: string;
  redFlags: SkepticRedFlag[];
  bulletTrapMap: BulletTrapItem[];
  generatedAt?: string;
}

export interface OptimizationResponse {
  analysisId: string;
  id?: string;
  resumeId?: string;
  matchScore?: number;
  atsScore?: number;
  keywordAnalysis?: KeywordAnalysis;
  gapAnalysis?: GapAnalysis;
  rewrites?: RewriteSuggestions;
  skillGapRoadmap?: SkillGapRoadmap;
  interviewQuestionSet?: InterviewQuestionSet;
  githubAnalyzer?: GithubAnalyzerResult;
  skepticAudit?: SkepticAuditResult;
  status: 'pending' | 'processing' | 'completed' | 'failed';
}

export interface InterviewMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: Date | string;
}

export interface InterviewPracticeAction {
  type: 'guide' | 'challenge' | 'drill';
  label: string;
  topic: string;
  focusPrompt?: string;
}

export interface InterviewEvaluation {
  overall_score: number;
  technical_score: number;
  communication_score: number;
  problem_solving_score?: number;
  core_strengths: string[];
  areas_for_improvement: string[];
  verdict_summary?: string;
  projected_score?: number;
  delta_from_previous?: number | null;
  recommended_practice?: InterviewPracticeAction[];
}

export interface InterviewSession {
  id: string;
  userId: string;
  resumeId: string;
  jobTitle: string;
  companyName?: string;
  jobDescription: string;
  mode: 'Behavioral' | 'Technical' | 'Mixed';
  language?: string;
  status: 'active' | 'completed' | 'failed';
  overallScore?: number;
  technicalScore?: number;
  communicationScore?: number;
  report?: InterviewEvaluation;
  messages?: InterviewMessage[];
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface InterviewStartRequest {
  resumeId: string;
  jobTitle: string;
  jobDescription: string;
  mode: 'Behavioral' | 'Technical' | 'Mixed';
  language?: string;
  durationMinutes?: number;
  focusClaim?: string;
}

export interface InterviewChatRequest {
  sessionId: string;
  message: string;
}

export interface InterviewLiveScores {
  technicalScore: number | null;
  communicationScore: number | null;
  feedback?: string | null;
}

export interface InterviewResponse {
  sessionId: string;
  message: InterviewMessage;
  status: 'active' | 'completed';
  evaluation?: InterviewEvaluation;
  liveScores?: InterviewLiveScores;
}

export interface InterviewDurationRecommendation {
  recommended_minutes: number;
  rationale: string;
  confidence: 'low' | 'medium' | 'high';
}

export interface CodingPracticeExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface CodingPracticeQuestion {
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  prompt: string;
  expected_topics: string[];
  category?: string;
  examples?: CodingPracticeExample[];
  constraints?: string[];
  starter_code?: string;
  optimization_tip?: string;
}

export interface CodingPracticeSet {
  questions: CodingPracticeQuestion[];
}

export interface CodingEvaluation {
  score: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  time_complexity: string;
  space_complexity: string;
}

export interface CodingHintResponse {
  hint: string;
  approach: string;
  complexity_tip?: string;
}

export interface CodingDebugResponse {
  has_issues: boolean;
  issues: string[];
  suggestions: string[];
  fixed_code?: string;
}