/**
 * The only thing pages and features talk to for data. Block I adds a showcase implementation
 * (read-only, replaying an exported session) without touching any page.
 */
import type {
  AskRequest,
  AskResponse,
  DomainName,
  DomainPack,
  DomainPackSummary,
  DomainView,
  Observation,
  ObservationDetail,
  ObservationQuery,
  ReviewRequest,
  ReviewResult,
} from "./schemas";

export interface DataSource {
  mode: "live" | "showcase";
  listObservations(query: ObservationQuery): Promise<Observation[]>;
  getObservation(id: string): Promise<ObservationDetail>;
  review(id: string, request: ReviewRequest): Promise<ReviewResult>;
  getDomainView(id: string, domain: DomainName): Promise<DomainView>;
  listDomainPacks(): Promise<DomainPackSummary[]>;
  getDomainPack(id: string): Promise<DomainPack>;
  ask(request: AskRequest): Promise<AskResponse>;
  evidenceUrl(evidenceId: string): string;
}
