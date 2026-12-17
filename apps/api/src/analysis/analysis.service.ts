import {
  BadRequestException,
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { OptimizationRequest, ResumeRegenerationRequest, ExtractedLink } from '@repo/types';
import { RedisService } from '../redis/redis.service';
import { createHash } from 'crypto';

@Injectable()
export class AnalysisService {
  constructor(
    private prisma: PrismaService,
    private aiService: AiService,
    private redisService: RedisService,
  ) {}

  private mapAnalysisOutput(analysis: any) {
    const rewrites = analysis.rewrites ?? {};
    return {
      ...analysis,
      analysisId: analysis.id,
      rewrites: {
        summary: rewrites.summary ?? '',
        experienceText: rewrites.experienceText ?? '',
        actionVerbUpgrades: rewrites.actionVerbUpgrades ?? [],
        measurableImpactSuggestions: rewrites.measurableImpactSuggestions ?? [],
        toolTechAdditions: rewrites.toolTechAdditions ?? [],
        weakAdjectivesToRemove: rewrites.weakAdjectivesToRemove ?? [],
      },
      skillGapRoadmap: rewrites.skillGapRoadmap,
      interviewQuestionSet: rewrites.interviewQuestionSet,
      skepticAudit: (analysis.gapAnalysis as any)?.skepticAudit,
    };
  }

  private async getResumeRawText(userId: string, resumeId: string) {
    const resume = await this.prisma.resume.findFirst({
      where: { id: resumeId, userId },
    });

    if (!resume || !resume.rawText) {
      throw new NotFoundException('Resume not found or not parsed');
    }

    return resume.rawText;
  }

  private parseGithubUsername(profileInput: string) {
    const normalizedInput = (profileInput ?? '').trim();
    if (!normalizedInput) {
      throw new BadRequestException('GitHub profile URL is required');
    }

    const usernamePattern = /^(?!-)(?!.*--)[A-Za-z0-9-]{1,39}(?<!-)$/;
    if (usernamePattern.test(normalizedInput)) {
      return normalizedInput;
    }

    let parsed: URL;
    try {
      const withScheme = /^https?:\/\//i.test(normalizedInput)
        ? normalizedInput
        : `https://${normalizedInput}`;
      parsed = new URL(withScheme);
    } catch {
      throw new BadRequestException('Invalid GitHub profile URL');
    }

    const host = parsed.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com') {
      throw new BadRequestException(
        'Only github.com profile URLs are supported',
      );
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    const username = segments[0] ?? '';
    if (!usernamePattern.test(username)) {
      throw new BadRequestException('Invalid GitHub username in profile URL');
    }

    return username;
  }

  async runAnalysis(userId: string, dto: OptimizationRequest) {
    // 1. Fetch the raw resume
    const resume = await this.prisma.resume.findFirst({
      where: { id: dto.resumeId, userId },
    });

    if (!resume || !resume.rawText) {
      throw new NotFoundException('Resume not found or not parsed');
    }

    // 2. Create pending Analysis record
    const analysis = await this.prisma.analysis.create({
      data: {
        resumeId: resume.id,
        jobTitle: dto.jobTitle,
        companyName: dto.companyName,
        jobDescription: dto.jobDescription,
        status: 'processing',
      },
    });

    // 3. Process AI (in production this should be a BullMQ background job)
    // Running inline for V1 Alpha MVP
    try {
      const aiResult = await this.aiService.optimizeResume(
        resume.rawText,
        dto.jobDescription,
      );

      const [skillGapRoadmapResult, interviewQuestionSetResult] =
        await Promise.allSettled([
          this.aiService.generateSkillGapRoadmap(
            resume.rawText,
            dto.jobTitle,
            dto.jobDescription,
          ),
          this.aiService.generateInterviewQuestions(
            resume.rawText,
            dto.jobTitle,
            dto.jobDescription,
          ),
        ]);

      const skillGapRoadmap =
        skillGapRoadmapResult.status === 'fulfilled'
          ? skillGapRoadmapResult.value
          : null;
      const interviewQuestionSet =
        interviewQuestionSetResult.status === 'fulfilled'
          ? interviewQuestionSetResult.value
          : null;

      const updated = await this.prisma.analysis.update({
        where: { id: analysis.id },
        data: {
          status: 'completed',
          matchScore: aiResult.matchScore,
          atsScore: aiResult.atsScore,
          gapAnalysis: aiResult.gapAnalysis,
          keywordAnalysis: aiResult.keywordAnalysis,
          rewrites: {
            ...aiResult.rewrites,
            skillGapRoadmap,
            interviewQuestionSet,
          },
        },
      });

      return this.mapAnalysisOutput(updated);
    } catch (e: any) {
      this.prisma.analysis
        .update({
          where: { id: analysis.id },
          data: { status: 'failed' },
        })
        .catch((err: unknown) => console.error(err));

      const message = String(e?.message || e || 'Analysis pipeline failed');
      if (
        message.toLowerCase().includes('503') ||
        message.toLowerCase().includes('service unavailable') ||
        message.toLowerCase().includes('429') ||
        message.toLowerCase().includes('quota') ||
        message.toLowerCase().includes('resource_exhausted')
      ) {
        throw new ServiceUnavailableException(
          'AI service is currently busy. Please retry in 1-2 minutes.',
        );
      }

      throw new InternalServerErrorException(
        'Analysis failed. Please retry, and verify your resume/JD inputs.',
      );
    }
  }

  async getAnalysis(userId: string, analysisId: string) {
    const analysis = await this.prisma.analysis.findUnique({
      where: { id: analysisId },
      include: { resume: true },
    });

    if (!analysis || analysis.resume.userId !== userId) {
      throw new NotFoundException('Analysis not found');
    }

    return this.mapAnalysisOutput(analysis);
  }

  async getUserHistory(userId: string) {
    const analyses = await this.prisma.analysis.findMany({
      where: { resume: { userId } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        jobTitle: true,
        companyName: true,
        status: true,
        matchScore: true,
        atsScore: true,
        createdAt: true,
        resume: {
          select: {
            originalFilename: true,
          }
        }
      }
    });
    return analyses;
  }

  async generateSkillGapRoadmap(userId: string, dto: OptimizationRequest) {
    const rawText = await this.getResumeRawText(userId, dto.resumeId);
    return this.aiService.generateSkillGapRoadmap(
      rawText,
      dto.jobTitle,
      dto.jobDescription,
    );
  }

  async generateInterviewQuestions(userId: string, dto: OptimizationRequest) {
    const rawText = await this.getResumeRawText(userId, dto.resumeId);
    return this.aiService.generateInterviewQuestions(
      rawText,
      dto.jobTitle,
      dto.jobDescription,
    );
  }

  async analyzeGithubPortfolio(
    userId: string,
    dto: OptimizationRequest,
    githubProfileUrl: string,
  ) {
    const rawText = await this.getResumeRawText(userId, dto.resumeId);
    const githubUsername = this.parseGithubUsername(githubProfileUrl);
    const githubHeaders = { 'User-Agent': 'ai-resume-optimizer' };
    const profileUrl = `https://api.github.com/users/${githubUsername}`;
    const reposUrl = `https://api.github.com/users/${githubUsername}/repos?type=owner&sort=updated&per_page=12`;

    const [profileRes, reposRes] = await Promise.all([
      fetch(profileUrl, { headers: githubHeaders }),
      fetch(reposUrl, { headers: githubHeaders }),
    ]);

    if (!profileRes.ok) {
      throw new NotFoundException('Could not fetch GitHub profile');
    }

    if (!reposRes.ok) {
      throw new NotFoundException('Could not fetch GitHub repositories');
    }

    const profileJson = await profileRes.json();
    const reposJson = (await reposRes.json()) as any[];
    const ownedRepos = Array.isArray(reposJson) ? reposJson : [];

    const topRepos = [...ownedRepos]
      .sort((a, b) => (b.stargazers_count ?? 0) - (a.stargazers_count ?? 0))
      .slice(0, 8);

    const languageBreakdown = topRepos.reduce<Record<string, number>>(
      (acc, repo: any) => {
        const lang = repo?.language;
        if (lang) {
          acc[lang] = (acc[lang] ?? 0) + 1;
        }
        return acc;
      },
      {},
    );

    const totalStars = topRepos.reduce(
      (sum, repo: any) => sum + (repo?.stargazers_count ?? 0),
      0,
    );
    const totalForks = topRepos.reduce(
      (sum, repo: any) => sum + (repo?.forks_count ?? 0),
      0,
    );

    const commitResponses = await Promise.all(
      topRepos.slice(0, 4).map((repo: any) =>
        fetch(
          `https://api.github.com/repos/${githubUsername}/${repo.name}/commits?per_page=3`,
          {
            headers: githubHeaders,
          },
        ),
      ),
    );

    const commitHighlights: Array<{ repo: string; recentCommits: string[] }> =
      [];
    for (let i = 0; i < commitResponses.length; i += 1) {
      const response = commitResponses[i];
      const repo = topRepos[i];
      if (!response.ok || !repo?.name) {
        continue;
      }
      const commits = (await response.json()) as any[];
      commitHighlights.push({
        repo: repo.name,
        recentCommits: commits
          .slice(0, 3)
          .map((c: any) => c?.commit?.message)
          .filter(Boolean),
      });
    }

    const githubContext = JSON.stringify({
      profile: {
        username: profileJson.login,
        name: profileJson.name,
        bio: profileJson.bio,
        company: profileJson.company,
        location: profileJson.location,
        blog: profileJson.blog,
        followers: profileJson.followers,
        following: profileJson.following,
        publicRepos: profileJson.public_repos,
      },
      accountSummary: {
        analyzedRepos: topRepos.length,
        totalStars,
        totalForks,
        languageBreakdown,
      },
      topRepositories: topRepos.map((repo: any) => ({
        name: repo.name,
        fullName: repo.full_name,
        description: repo.description,
        stars: repo.stargazers_count,
        forks: repo.forks_count,
        language: repo.language,
        topics: repo.topics,
        updatedAt: repo.updated_at,
      })),
      recentCommitHighlights: commitHighlights,
    });

    return this.aiService.analyzeGithubPortfolio(
      rawText,
      dto.jobTitle,
      dto.jobDescription,
      githubContext,
    );
  }

  getTemplates() {
    return [
      {
        id: 'classic-ats',
        name: 'Classic ATS',
        description:
          'Traditional ATS-safe format with clear hierarchy and concise sections.',
        atsSafe: true,
        tone: 'classic',
      },
      {
        id: 'modern-tech',
        name: 'Modern Tech',
        description:
          'Balanced modern layout optimized for engineering and product resumes.',
        atsSafe: true,
        tone: 'modern',
      },
      {
        id: 'compact-impact',
        name: 'Compact Impact',
        description:
          'High-density one-page format designed to maximize signal in short scans.',
        atsSafe: true,
        tone: 'compact',
      },
    ];
  }

  async getTeamAnalytics(userId: string, teamName = 'Career Cohort') {
    type AnalysisScoreRow = {
      matchScore: number | null;
      atsScore: number | null;
    };

    const analyses = await this.prisma.analysis.findMany({
      where: {
        resume: { userId },
        status: 'completed',
      },
      select: {
        matchScore: true,
        atsScore: true,
      },
    });

    const avg = (values: number[]) =>
      values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    const typedAnalyses = analyses as AnalysisScoreRow[];
    const matchScores = typedAnalyses.map((a) => Number(a.matchScore ?? 0));
    const atsScores = typedAnalyses.map((a) => Number(a.atsScore ?? 0));

    return {
      teamName,
      members: 1,
      avgMatchScore: Number(avg(matchScores).toFixed(2)),
      avgAtsScore: Number(avg(atsScores).toFixed(2)),
      highPerformers: typedAnalyses.filter(
        (a) => Number(a.matchScore ?? 0) >= 80,
      ).length,
    };
  }

  async regenerateResume(userId: string, dto: ResumeRegenerationRequest) {
    const resume = await this.prisma.resume.findFirst({
      where: { id: dto.resumeId, userId },
    });

    if (!resume || !resume.rawText) {
      throw new NotFoundException('Resume not found or not parsed');
    }

    const parsedData = (resume.parsedData as any) ?? {};
    const extractedLinks: ExtractedLink[] = Array.isArray(
      parsedData?.extractedLinks,
    )
      ? parsedData.extractedLinks
      : [];

    return this.aiService.regenerateResume(
      resume.rawText,
      dto.jobTitle,
      dto.jobDescription,
      dto.companyName,
      extractedLinks,
    );
  }

  async getReverseQuestions(userId: string, analysisId: string) {
    const analysis = (await this.prisma.analysis.findFirst({
      where: { id: analysisId, resume: { userId } },
      include: { reverseQuestions: true },
    })) as any;

    if (!analysis) {
      throw new NotFoundException('Analysis not found');
    }

    if ((analysis as any).reverseQuestions && (analysis as any).reverseQuestions.length > 0) {
      return (analysis as any).reverseQuestions[0].questions;
    }

    return null;
  }

  async generateReverseQuestions(userId: string, analysisId: string) {
    const analysis = (await this.prisma.analysis.findFirst({
      where: { id: analysisId, resume: { userId } },
      include: { resume: true, reverseQuestions: true },
    })) as any;

    if (!analysis) {
      throw new NotFoundException('Analysis not found');
    }

    const resumeText = analysis.resume?.rawText;
    if (!resumeText) {
      throw new BadRequestException('Resume text is missing');
    }

    const hash = createHash('sha256')
      .update(`${userId}:${analysis.jobDescription}:${resumeText}`)
      .digest('hex');
    const cacheKey = `reverse_questions:${hash}`;
    const cached = await this.redisService.get(cacheKey);

    if (cached) {
      const parsed = JSON.parse(cached);
      return this.saveReverseQuestions(userId, analysisId, parsed, (analysis as any).reverseQuestions[0]?.id);
    }

    const aiResult = await this.aiService.generateReverseQuestions(
      resumeText,
      analysis.jobDescription
    );

    if (!aiResult.team || !aiResult['role success'] || !aiResult.growth || !aiResult.culture) {
      throw new InternalServerErrorException('AI returned malformed JSON');
    }

    await this.redisService.set(cacheKey, JSON.stringify(aiResult), 86400); // 24h cache

    return this.saveReverseQuestions(userId, analysisId, aiResult, (analysis as any).reverseQuestions[0]?.id);
  }

  private async saveReverseQuestions(userId: string, analysisId: string, questions: any, existingId?: string) {
    if (existingId) {
      const updated = await this.prisma.reverseQuestionSet.update({
        where: { id: existingId },
        data: { questions },
      });
      return updated.questions;
    } else {
      const created = await this.prisma.reverseQuestionSet.create({
        data: {
          userId,
          analysisId,
          questions,
        },
      });
      return created.questions;
    }
  }

  async getSkepticAudit(userId: string, analysisId: string) {
    const analysis = await this.prisma.analysis.findFirst({
      where: { id: analysisId, resume: { userId } },
      select: { gapAnalysis: true },
    });

    if (!analysis) {
      throw new NotFoundException('Analysis not found');
    }

    return (analysis.gapAnalysis as any)?.skepticAudit ?? null;
  }

  async generateSkepticAudit(
    userId: string,
    analysisId: string,
    forceRefresh = false,
  ) {
    const analysis = await this.prisma.analysis.findFirst({
      where: { id: analysisId, resume: { userId } },
      include: { resume: true },
    });

    if (!analysis) {
      throw new NotFoundException('Analysis not found');
    }

    const existingGap = (analysis.gapAnalysis as Record<string, any>) || {};
    if (!forceRefresh && existingGap.skepticAudit) {
      return existingGap.skepticAudit;
    }

    const resumeText = analysis.resume?.rawText;
    if (!resumeText) {
      throw new BadRequestException('Resume text is missing');
    }

    const hash = createHash('sha256')
      .update(`${userId}:${analysis.jobTitle}:${analysis.jobDescription}:${resumeText}`)
      .digest('hex');
    const cacheKey = `skeptic_audit:${hash}`;

    if (!forceRefresh) {
      const cached = await this.redisService.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        await this.prisma.analysis.update({
          where: { id: analysis.id },
          data: {
            gapAnalysis: {
              ...existingGap,
              skepticAudit: parsed,
            } as any,
          },
        });
        return parsed;
      }
    }

    const audit = await this.aiService.generateSkepticAudit(
      resumeText,
      analysis.jobTitle,
      analysis.jobDescription,
    );

    await this.redisService.set(cacheKey, JSON.stringify(audit), 86400);
    await this.prisma.analysis.update({
      where: { id: analysis.id },
      data: {
        gapAnalysis: {
          ...existingGap,
          skepticAudit: audit,
        } as any,
      },
    });

    return audit;
  }
}
