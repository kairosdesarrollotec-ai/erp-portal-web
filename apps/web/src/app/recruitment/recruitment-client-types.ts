import type { components } from '../../api/recruitment.generated';
import type { VacancySource, VacancyStatus } from './recruitment-domain';

export type VacancyResponse = components['schemas']['VacancyResponse'];
export type VacancyDetail = components['schemas']['VacancyDetailResponse'];
export type CandidateResponse = components['schemas']['CandidateResponse'];
export type CandidateDetail = components['schemas']['CandidateDetailResponse'];
export type InterviewResponse = components['schemas']['CandidateInterviewResponse'];
export type Interviewer = components['schemas']['InterviewerResponse'];
export type OnboardingResponse = components['schemas']['OnboardingResponse'];
export type NegotiationResponse = components['schemas']['NegotiationResponse'];
export type CandidateCvMeta = components['schemas']['CandidateCvResponse'];
export type CandidateCvView = components['schemas']['CandidateCvViewResponse'];
export type CvUploadSession = components['schemas']['CandidateCvUploadSessionResponse'];
export type RecordNegotiationInput = Omit<components['schemas']['RecordNegotiationRequest'], 'companyId' | 'branchId'>;
export type SetProbationFeesInput = Omit<components['schemas']['SetProbationFeesRequest'], 'companyId' | 'branchId'>;

/** Contexto de trabajo (empresa/sede) que viaja en cada llamada. */
export interface RecruitmentScope {
  companyId: string;
  branchId: string;
}

export interface ListVacanciesOptions {
  status?: VacancyStatus;
  limit?: number;
  /** Paginacion keyset (cursorCreatedAt + cursorId del ultimo elemento). */
  cursor?: { createdAt: string; id: string };
}

export interface RegisterVacancyInput {
  title: string;
  department: string;
  source: VacancySource;
  isMechanic: boolean;
}

export interface PublishVacancyInput {
  profileDescription: string;
  baseSalary: number;
  scheduleDetails: string;
  channels: string[];
}

export interface RegisterCandidateInput {
  fullName: string;
  documentType?: string;
  documentNumber: string;
  email?: string;
  phone?: string;
  /** Obsoleto: el CV se sube con el visor (upload-session + record-cv). */
  cvDocumentId?: string;
  salaryExpectation?: number;
}

export interface ScheduleInterviewInput {
  scheduledAt: string;
  isVirtual: boolean;
  meetUrl?: string;
  location?: string;
  interviewerId: string;
}

export interface CompleteOnboardingInput {
  startDate: string;
  inductionScheduled: boolean;
  equipmentAssigned: boolean;
  responsibilityCardSigned: boolean;
  notarizedContractSigned: boolean;
}
