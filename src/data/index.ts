import type { KnowledgeNode } from "../types/knowledge";
import { findPath, flatten } from "../utils/knowledge";
import { awsDomain } from "./domains/aws";
import { hpcDomain } from "./domains/hpc";
import { mlDomain } from "./domains/ml";
import { haskellDomain } from "./domains/haskell";
import { frontendDomain } from "./domains/frontend";
import { databaseDomain } from "./domains/database";
import { distributedDomain } from "./domains/distributed";
import { agentsDomain } from "./domains/agents";
import { behaviorDomain } from "./domains/behavior";
import { englishReviewDomain } from "./domains/englishReview";

export const knowledge: KnowledgeNode[] = [
  awsDomain,
  hpcDomain,
  mlDomain,
  haskellDomain,
  frontendDomain,
  databaseDomain,
  distributedDomain,
  agentsDomain,
  behaviorDomain,
  englishReviewDomain,
];

export const allNodes: KnowledgeNode[] = flatten(knowledge);
export const topicCount: number = allNodes.length - knowledge.length;
export const nodeById: ReadonlyMap<string, KnowledgeNode> = new Map(
  allNodes.map((node) => [node.id, node]),
);
export const pathById: ReadonlyMap<string, KnowledgeNode[]> = new Map(
  allNodes.map((node) => [node.id, findPath(knowledge, node.id)]),
);
export const domainIds: ReadonlySet<string> = new Set(
  knowledge.map((node) => node.id),
);
