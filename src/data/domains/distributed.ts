import type { KnowledgeNode } from "../../types/knowledge";

export const distributedDomain: KnowledgeNode = {
  id: "distributed",
  title: "Distributed Systems",
  subtitle: "Connected, by design",
  icon: "network",
  description: "Independent machines, working together. Explore the trade-offs of building beyond a single computer.",
  children: [
    {
      id: "kubernetes",
      title: "Kubernetes",
      description: "Declare the desired state of containerised applications and let controllers reconcile it.",
      children: [
        {
          id: "k8s-controllers",
          title: "Desired State & Controllers",
          description: "Controllers observe cluster state and try to bring it toward the declared specification.",
          keyPoints: [
            "The API stores desired state in resources.",
            "Reconciliation repeats as the cluster changes.",
          ],
          questions: [
            {
              question: "What happens if a managed Pod disappears?",
              answer: "A controller can notice that actual state no longer matches the desired replica count and create a replacement.",
            },
          ],
          children: [
            {
              id: "k8s-deployments",
              title: "Deployments",
              description: "A Deployment manages replica sets for a group of application Pods.",
              keyPoints: [
                "Declare the desired number of replicas.",
                "Rolling updates can replace Pods gradually.",
              ],
            },
          ],
        },
        {
          id: "k8s-services",
          title: "Services",
          description: "A Service gives a stable way to reach a changing set of matching Pods.",
          keyPoints: [
            "Label selectors connect Services to Pods.",
            "Choose an exposure type that fits internal or external traffic.",
          ],
        },
      ],
    },
    {
      id: "redis",
      title: "Redis",
      description: "An in-memory data store used for caching and other workloads, with persistence and replication options.",
      children: [
        {
          id: "redis-cache",
          title: "Caching & TTL",
          description: "Store frequently needed values in memory and expire them when they become stale.",
          keyPoints: [
            "Set a time-to-live when cached data should age out.",
            "Plan invalidation when the source data changes.",
          ],
          questions: [
            {
              question: "What is a cache miss?",
              answer: "The requested value is absent or expired, so the application must fetch or calculate it from the source.",
            },
          ],
        },
        {
          id: "redis-persistence",
          title: "Persistence Options",
          description: "Choose snapshots, append-only logging, both, or neither according to recovery needs.",
          keyPoints: [
            "Redis can be used as a disposable cache or as a data store with configured persistence.",
            "Understand the possible data-loss window of each option.",
          ],
        },
      ],
    },
    {
      id: "elasticsearch",
      title: "Elasticsearch",
      description: "Index documents to support distributed search and analytics.",
      children: [
        {
          id: "search-inverted-index",
          title: "Inverted Index",
          description: "Map searchable terms to documents that contain them for fast text retrieval.",
          keyPoints: [
            "Text analysis affects which terms are indexed.",
            "Search relevance depends on both indexing and query design.",
          ],
          questions: [
            {
              question: "Why can a search miss an exact-looking word?",
              answer: "The field's analyzer may tokenize or normalise text differently from the query, so mappings and analysis need to match the use case.",
            },
          ],
        },
        {
          id: "search-shards",
          title: "Shards & Replicas",
          description: "Split an index into primary shards and optionally keep replica copies for availability and search capacity.",
          keyPoints: [
            "Shard choices affect distribution and overhead.",
            "Replicas are copies, not independent backups.",
          ],
        },
      ],
    },
    {
      id: "events",
      title: "Event-driven Systems",
      description: "Communicate changes through events, reducing direct coupling between producers and consumers.",
      children: [
        {
          id: "event-contracts",
          title: "Event Contracts",
          description: "Define what an event means and which fields consumers may rely on.",
          keyPoints: [
            "Name events for facts that happened.",
            "Evolve schemas without surprising older consumers.",
          ],
          questions: [
            {
              question: "What is the difference between an event and a command?",
              answer: "An event reports a past fact; a command asks a specific component to perform an action.",
            },
          ],
        },
        {
          id: "event-delivery",
          title: "Delivery & Ordering",
          description: "Consumers must account for delayed, duplicated, or out-of-order messages.",
          keyPoints: [
            "Design idempotent handlers where duplicates are possible.",
            "Use explicit ordering keys only when order is required.",
          ],
        },
      ],
    },
    {
      id: "queues",
      title: "Message Queues",
      description: "Buffer work between producers and consumers. Consider retries, ordering, and duplicate delivery.",
      children: [
        {
          id: "queue-acknowledgement",
          title: "Acknowledgement",
          description: "A consumer acknowledges completed work so the queue can stop offering that message.",
          keyPoints: [
            "A worker failure may cause redelivery.",
            "Acknowledge only after the intended side effect is safe.",
          ],
          questions: [
            {
              question: "Why might a message be processed twice?",
              answer: "A worker may finish the work but fail before its acknowledgement is recorded, causing the queue to redeliver it.",
            },
          ],
        },
        {
          id: "queue-retries",
          title: "Retries & Dead Letters",
          description: "Retry temporary failures and move repeatedly failing messages aside for investigation.",
          keyPoints: [
            "Use bounded retries and backoff.",
            "A dead-letter queue preserves messages that need manual or separate handling.",
          ],
        },
      ],
    },
  ],
};
