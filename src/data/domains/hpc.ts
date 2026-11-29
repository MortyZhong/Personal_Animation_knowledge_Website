import type { KnowledgeNode } from "../../types/knowledge";

export const hpcDomain: KnowledgeNode = {
  id: "hpc",
  title: "HPC",
  subtitle: "Think in parallel",
  icon: "cpu",
  description: "Many cores. One shared goal. Explore how parallel programs make the most of modern computing.",
  children: [
    {
      id: "openmp",
      title: "OpenMP",
      description: "Use compiler directives to express shared-memory parallelism in C, C++, and Fortran.",
      children: [
        {
          id: "omp-loops",
          title: "Parallel Loops",
          description: "Divide independent loop iterations among threads in a shared-memory process.",
          keyPoints: [
            "Check that iterations do not write conflicting data.",
            "Choose scheduling that balances work without excessive overhead.",
          ],
          questions: [
            {
              question: "When is a loop unsafe to parallelise?",
              answer: "When one iteration depends on a value produced by another, or iterations update shared state without a correct coordination strategy.",
            },
          ],
          children: [
            {
              id: "omp-scheduling",
              title: "Scheduling",
              description: "Static scheduling assigns chunks in advance; dynamic scheduling hands out work as threads finish.",
              keyPoints: [
                "Static scheduling is predictable for uniform work.",
                "Dynamic scheduling can improve balance when iteration costs vary.",
              ],
            },
          ],
        },
        {
          id: "omp-data-sharing",
          title: "Data Sharing",
          description: "Decide which variables are shared across threads and which are private to each thread.",
          keyPoints: [
            "Private variables avoid accidental cross-thread updates.",
            "Use reduction clauses for supported associative combinations.",
          ],
        },
      ],
    },
    {
      id: "mpi",
      title: "MPI",
      description: "Coordinate processes through explicit messages, often across multiple machines.",
      children: [
        {
          id: "mpi-point-to-point",
          title: "Point-to-Point Messages",
          description: "Processes exchange data with matching send and receive operations.",
          keyPoints: [
            "Match communicator, source or destination, and tag correctly.",
            "Plan blocking communication order to avoid deadlock.",
          ],
          questions: [
            {
              question: "What identifies a message?",
              answer: "A receive matches within a communicator using the sender rank and message tag, with wildcards available when appropriate.",
            },
          ],
        },
        {
          id: "mpi-collectives",
          title: "Collective Operations",
          description: "A group of processes participates in operations such as broadcast, gather, and all-reduce.",
          keyPoints: [
            "All required ranks must call compatible collective operations.",
            "Use a collective when its communication pattern matches the algorithm.",
          ],
        },
      ],
    },
    {
      id: "slurm",
      title: "Slurm",
      description: "Submit jobs and request compute resources through a cluster workload manager.",
      children: [
        {
          id: "slurm-jobs",
          title: "Jobs & Allocations",
          description: "Submit work with resource requests so the scheduler can place it on available nodes.",
          keyPoints: [
            "Request realistic CPU, memory, and time limits.",
            "A batch script records how the job should run.",
          ],
          questions: [
            {
              question: "Why not request every available core?",
              answer: "Oversized requests can wait longer in the queue and waste capacity if the program cannot use the resources.",
            },
          ],
        },
        {
          id: "slurm-monitoring",
          title: "Monitoring Jobs",
          description: "Inspect queued, running, and completed jobs to diagnose resource or program problems.",
          keyPoints: [
            "Review job state and exit status.",
            "Compare allocated resources with actual usage before changing requests.",
          ],
        },
      ],
    },
    {
      id: "reduction",
      title: "Parallel Reduction",
      description: "Combine partial results into a single result, such as the sum or maximum of an array.",
      children: [
        {
          id: "reduction-tree",
          title: "Reduction Trees",
          description: "Combine partial values in stages instead of sending every value to one worker.",
          keyPoints: [
            "A tree shortens the dependency chain for associative operations.",
            "The combination operation must match the intended result.",
          ],
          questions: [
            {
              question: "Why can parallel sums differ slightly?",
              answer: "Floating-point addition is not exactly associative, so changing the order of additions can change rounding.",
            },
          ],
        },
        {
          id: "reduction-identity",
          title: "Identity Values",
          description: "Start each partial result with an identity that leaves the reduction unchanged.",
          keyPoints: [
            "Use zero for addition and one for multiplication.",
            "For maximum, choose a suitable lowest starting value for the data type.",
          ],
        },
      ],
    },
    {
      id: "race",
      title: "Race Conditions",
      description: "Results can depend on execution timing when concurrent operations access shared state without suitable coordination.",
      children: [
        {
          id: "race-shared-state",
          title: "Shared State",
          description: "Concurrent reads and writes need a defined ordering or a safe synchronization strategy.",
          keyPoints: [
            "A shared counter increment is multiple operations, not automatically one atomic step.",
            "Minimise shared mutable state when possible.",
          ],
          questions: [
            {
              question: "Why is a race hard to reproduce?",
              answer: "Thread scheduling varies between runs, so the unsafe interleaving may appear only occasionally.",
            },
          ],
        },
        {
          id: "race-synchronisation",
          title: "Synchronisation",
          description: "Use atomics, locks, barriers, or reductions according to the operation being protected.",
          keyPoints: [
            "Keep critical sections small but correct.",
            "A barrier orders phases; it does not make every earlier access race-free.",
          ],
        },
      ],
    },
  ],
};
