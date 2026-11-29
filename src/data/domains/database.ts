import type { KnowledgeNode } from "../../types/knowledge";

export const databaseDomain: KnowledgeNode = {
  id: "database",
  title: "Database",
  subtitle: "Give your data a home",
  icon: "database",
  description: "Organise, query, and protect information. Make sense of the systems behind reliable data.",
  children: [
    {
      id: "indexes",
      title: "Indexes",
      description: "Speed up selected queries with additional data structures, trading storage and write overhead for faster reads.",
      children: [
        {
          id: "db-btree",
          title: "B-Tree Indexes",
          description: "A B-tree organises keys so many equality, range, and ordering queries can avoid scanning every row.",
          keyPoints: [
            "Index useful predicates and ordering patterns.",
            "Check the query plan rather than assuming an index will be used.",
          ],
          questions: [
            {
              question: "Why not index every column?",
              answer: "Indexes consume space and must be maintained on writes, so each one needs a useful query benefit.",
            },
          ],
          children: [
            {
              id: "db-composite-index",
              title: "Composite Indexes",
              description: "Combine multiple columns in one index when query patterns benefit from their order.",
              keyPoints: [
                "Column order matters for efficient scans.",
                "Design from real WHERE and ORDER BY patterns.",
              ],
            },
          ],
        },
        {
          id: "db-index-cost",
          title: "Index Trade-offs",
          description: "An index can improve reads while increasing storage and write work.",
          keyPoints: [
            "Measure representative queries before and after a change.",
            "Remove indexes that add cost without serving important queries.",
          ],
        },
      ],
    },
    {
      id: "transactions",
      title: "Transactions",
      description: "Group operations into a unit of work with atomicity, consistency, isolation, and durability guarantees.",
      children: [
        {
          id: "db-acid",
          title: "ACID Guarantees",
          description: "Transactions group changes so they commit together under defined consistency and durability rules.",
          keyPoints: [
            "Atomicity prevents a partial commit of one transaction.",
            "Durability means committed changes survive according to the database's guarantees.",
          ],
          questions: [
            {
              question: "What does rollback do?",
              answer: "It discards uncommitted changes made by the transaction.",
            },
          ],
        },
        {
          id: "db-isolation",
          title: "Isolation Levels",
          description: "Isolation rules control which effects concurrent transactions may observe.",
          keyPoints: [
            "Higher isolation can prevent more anomalies but may require more coordination.",
            "Choose based on the correctness needs of the operation.",
          ],
        },
      ],
    },
    {
      id: "concurrency",
      title: "Concurrency",
      description: "Coordinate overlapping operations through techniques such as locks and multiversion concurrency control.",
      children: [
        {
          id: "db-locks",
          title: "Locks & Deadlocks",
          description: "Locks coordinate conflicting work, but circular waits can stop transactions from progressing.",
          keyPoints: [
            "Keep transactions short.",
            "Use a consistent lock order when practical.",
          ],
          questions: [
            {
              question: "What is a deadlock?",
              answer: "Two or more transactions each wait for a lock held by another, so the database must break the cycle, usually by aborting one transaction.",
            },
          ],
        },
        {
          id: "db-mvcc",
          title: "MVCC",
          description: "Multiversion concurrency control lets transactions read an appropriate version of data while updates continue.",
          keyPoints: [
            "A snapshot defines what a read can see.",
            "MVCC reduces some read-write blocking but does not remove every conflict.",
          ],
        },
      ],
    },
    {
      id: "postgres",
      title: "PostgreSQL",
      description: "An open-source relational database with expressive SQL, rich types, and extensibility.",
      children: [
        {
          id: "pg-schema",
          title: "Schema & Constraints",
          description: "Define tables, types, keys, and constraints so the database can reject invalid data.",
          keyPoints: [
            "Use primary and foreign keys to express relationships.",
            "Add NOT NULL and CHECK constraints where the domain requires them.",
          ],
          questions: [
            {
              question: "Why validate in the database too?",
              answer: "Multiple clients may write data, so database constraints protect invariants regardless of the application path.",
            },
          ],
        },
        {
          id: "pg-query-plans",
          title: "Query Plans",
          description: "Use EXPLAIN to see the planned scans, joins, and sorts; EXPLAIN ANALYZE also runs the query and reports actual work.",
          keyPoints: [
            "Compare estimated and actual row counts when diagnosing slow queries.",
            "Tune queries and indexes based on evidence.",
          ],
        },
      ],
    },
  ],
};
