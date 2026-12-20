import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { 
  InterviewStartRequest, 
  InterviewChatRequest, 
} from '@repo/types';

@Injectable()
export class InterviewService {
  constructor(
    private prisma: PrismaService,
    private aiService: AiService,
  ) {}

  async startSession(userId: string, data: InterviewStartRequest) {
    // Create the session
    const session = await this.prisma.interviewSession.create({
      data: {
        userId,
        resumeId: data.resumeId,
        jobTitle: data.jobTitle,
        jobDescription: data.jobDescription,
        mode: data.mode,
        language: data.language,
        status: 'active',
      },
    });

    // Get resume text
    const resume = await this.prisma.resume.findUnique({ where: { id: data.resumeId } });
    if (!resume) throw new NotFoundException('Resume not found');

    const focusClaim = data.focusClaim?.trim() || undefined;
    if (focusClaim) {
      await this.prisma.interviewMessage.create({
        data: {
          sessionId: session.id,
          role: 'system',
          content: `[FOCUS_CLAIM]: ${focusClaim}`,
        },
      });
    }

    // Generate first question
    const firstTurn = await this.aiService.generateInterviewResponse(
      [],
      resume.rawText || '',
      data.jobDescription,
      data.jobTitle,
      data.mode,
      data.language || undefined,
      focusClaim,
    );

    // Save assistant message
    const message = await this.prisma.interviewMessage.create({
      data: {
        sessionId: session.id,
        role: 'assistant',
        content: firstTurn.question,
      },
    });

    return {
      session,
      message,
      liveScores: {
        technicalScore: null,
        communicationScore: null,
        feedback: null,
      },
    };
  }

  async recommendDuration(userId: string, data: InterviewStartRequest) {
    const resume = await this.prisma.resume.findUnique({ where: { id: data.resumeId } });
    if (!resume) throw new NotFoundException('Resume not found');

    const ownerCheck = await this.prisma.resume.findFirst({
      where: { id: data.resumeId, userId },
      select: { id: true },
    });
    if (!ownerCheck) throw new NotFoundException('Resume not found');

    return this.aiService.recommendInterviewDuration(
      resume.rawText || '',
      data.jobDescription,
      data.jobTitle,
      data.mode,
    );
  }

  async chat(userId: string, data: InterviewChatRequest) {
    const session = await this.prisma.interviewSession.findUnique({
      where: { id: data.sessionId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });

    if (!session || session.userId !== userId) {
      throw new NotFoundException('Session not found');
    }

    // Save user message
    await this.prisma.interviewMessage.create({
      data: {
        sessionId: session.id,
        role: 'user',
        content: data.message,
      },
    });

    const resume = await this.prisma.resume.findUnique({ where: { id: session.resumeId } });

    const focusMsg = session.messages.find(
      (m) => m.role === 'system' && m.content.startsWith('[FOCUS_CLAIM]: '),
    );
    const focusClaim = focusMsg
      ? focusMsg.content.replace('[FOCUS_CLAIM]: ', '').trim()
      : undefined;

    // Updated history for AI (exclude internal system messages)
    const history = [
      ...session.messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: data.message },
    ];

    const nextTurn = await this.aiService.generateInterviewResponse(
      history,
      resume?.rawText || '',
      session.jobDescription,
      session.jobTitle,
      session.mode,
      session.language || undefined,
      focusClaim,
      {
        technicalScore: session.technicalScore,
        communicationScore: session.communicationScore,
      },
    );

    if (
      nextTurn.technicalScore !== null ||
      nextTurn.communicationScore !== null
    ) {
      await this.prisma.interviewSession.update({
        where: { id: session.id },
        data: {
          technicalScore: nextTurn.technicalScore ?? session.technicalScore,
          communicationScore:
            nextTurn.communicationScore ?? session.communicationScore,
        },
      });
    }

    const assistantMessage = await this.prisma.interviewMessage.create({
      data: {
        sessionId: session.id,
        role: 'assistant',
        content: nextTurn.question,
      },
    });

    return {
      sessionId: session.id,
      message: assistantMessage,
      status: 'active',
      liveScores: {
        technicalScore: nextTurn.technicalScore,
        communicationScore: nextTurn.communicationScore,
        feedback: nextTurn.feedback,
      },
    };
  }

  async endSession(userId: string, sessionId: string) {
    const session = await this.prisma.interviewSession.findUnique({
      where: { id: sessionId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });

    if (!session || session.userId !== userId) {
      throw new NotFoundException('Session not found');
    }

    const resume = await this.prisma.resume.findUnique({ where: { id: session.resumeId } });

    const previousSession = await this.prisma.interviewSession.findFirst({
      where: {
        userId,
        status: 'completed',
        id: { not: sessionId },
        overallScore: { not: null },
      },
      orderBy: { createdAt: 'desc' },
      select: { overallScore: true },
    });

    const evaluation = await this.aiService.evaluateInterview(
      session.messages.map(m => ({ role: m.role, content: m.content })),
      resume?.rawText || '',
      session.jobDescription,
      session.jobTitle,
    );

    const deltaFromPrevious =
      previousSession?.overallScore !== null &&
      previousSession?.overallScore !== undefined
        ? evaluation.overall_score - previousSession.overallScore
        : null;

    const reportPayload = {
      ...evaluation,
      delta_from_previous: deltaFromPrevious,
    };

    const updatedSession = await this.prisma.interviewSession.update({
      where: { id: sessionId },
      data: {
        status: 'completed',
        overallScore: evaluation.overall_score,
        technicalScore: evaluation.technical_score,
        communicationScore: evaluation.communication_score,
        report: reportPayload as any,
      },
    });

    return updatedSession;
  }

  async getHistory(userId: string) {
    return this.prisma.interviewSession.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getSession(userId: string, sessionId: string) {
    const session = await this.prisma.interviewSession.findUnique({
      where: { id: sessionId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });

    if (!session || session.userId !== userId) {
      throw new NotFoundException('Session not found');
    }

    return session;
  }

  async generateCodingPractice(userId: string, sessionId: string, overrideLanguage?: string) {
    const session = await this.prisma.interviewSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw new NotFoundException('Session not found');
    }

    const resume = await this.prisma.resume.findUnique({ where: { id: session.resumeId } });

    const effectiveLanguage = overrideLanguage || session.language || 'JavaScript';

    return this.aiService.generateCodingPracticeQuestions(
      resume?.rawText || '',
      session.jobDescription,
      session.jobTitle,
      effectiveLanguage,
    );
  }

  async evaluateCodingPractice(
    userId: string,
    sessionId: string,
    question: string,
    code: string,
    language: string,
  ) {
    const session = await this.prisma.interviewSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw new NotFoundException('Session not found');
    }

    const result = await this.aiService.evaluateCodingSubmission(question, code, language);

    await this.prisma.interviewMessage.create({
      data: {
        sessionId: session.id,
        role: 'user',
        content: `[Coding Challenge Submitted]\nQuestion: ${question}\nLanguage: ${language}\nCode:\n\`\`\`${language}\n${code}\n\`\`\`\n\nAI Evaluation: Score ${result.score}/100. Time Complexity: ${result.time_complexity}. Space Complexity: ${result.space_complexity}. Feedback: ${result.feedback}`,
      },
    });

    return result;
  }

  async getCodingHint(
    userId: string,
    sessionId: string,
    question: string,
    code: string,
    language: string,
  ) {
    const session = await this.prisma.interviewSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw new NotFoundException('Session not found');
    }
    return this.aiService.getCodingHint(question, code, language);
  }

  async debugCodingPractice(
    userId: string,
    sessionId: string,
    question: string,
    code: string,
    language: string,
  ) {
    const session = await this.prisma.interviewSession.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw new NotFoundException('Session not found');
    }
    return this.aiService.debugCodingSubmission(question, code, language);
  }
}
