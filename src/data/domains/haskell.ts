import type { KnowledgeNode } from "../../types/knowledge";

export const haskellDomain: KnowledgeNode = {
  id: "haskell",
  title: "Haskell",
  subtitle: "A different way to think",
  icon: "code",
  description: "Small functions, expressive types, and beautiful composition. Explore the functional way of thinking.",
  children: [
    {
      id: "pattern",
      title: "Pattern Matching",
      description: "Define behaviour by matching the structure of a value.",
      children: [
        {
          id: "pattern-constructors",
          title: "Constructor Patterns",
          description: "Match a value by the constructor that created it and bind its contained values.",
          keyPoints: [
            "Patterns can unpack lists, tuples, and custom data constructors.",
            "Order clauses so specific cases are handled deliberately.",
          ],
          questions: [
            {
              question: "What happens if no pattern matches?",
              answer: "The evaluation fails at runtime, so handling every constructor is safer for total functions.",
            },
          ],
          children: [
            {
              id: "pattern-exhaustive",
              title: "Exhaustive Cases",
              description: "Cover every possible constructor or provide an appropriate fallback.",
              keyPoints: [
                "Compiler warnings can reveal missing patterns.",
                "Total functions are easier to reason about than partial ones.",
              ],
            },
          ],
        },
        {
          id: "pattern-guards",
          title: "Guards",
          description: "Use Boolean conditions to choose among results after a function's arguments match.",
          keyPoints: [
            "Guards read like named cases.",
            "Include an otherwise branch when no earlier guard is guaranteed to hold.",
          ],
        },
      ],
    },
    {
      id: "higher-order",
      title: "Higher-order Functions",
      description: "Functions can receive other functions as arguments or return them as results.",
      children: [
        {
          id: "higher-map-filter",
          title: "Map & Filter",
          description: "Transform each element with map or keep selected elements with filter.",
          keyPoints: [
            "Pass behaviour as a function instead of repeating traversal logic.",
            "Composition can build a processing pipeline from small functions.",
          ],
          questions: [
            {
              question: "What makes a function higher-order?",
              answer: "It takes a function as an argument, returns one, or both.",
            },
          ],
        },
        {
          id: "higher-folds",
          title: "Folds",
          description: "Collapse a structure by repeatedly combining an accumulator with its elements.",
          keyPoints: [
            "Choose an accumulator type and identity that match the task.",
            "The fold direction matters for non-associative operations and lazy evaluation.",
          ],
        },
      ],
    },
    {
      id: "recursion",
      title: "Recursion",
      description: "Solve a problem by reducing it to smaller instances, with base cases that stop the process.",
      children: [
        {
          id: "recursion-base",
          title: "Base Cases",
          description: "Give the smallest inputs a direct result so recursive calls can stop.",
          keyPoints: [
            "Each recursive step should move toward a base case.",
            "List functions often handle [] and (x:xs) separately.",
          ],
          questions: [
            {
              question: "What causes infinite recursion?",
              answer: "A path that keeps calling the function without reaching a terminating case.",
            },
          ],
        },
        {
          id: "recursion-structure",
          title: "Structural Recursion",
          description: "Follow the shape of a recursive data type such as a list or tree.",
          keyPoints: [
            "Solve smaller substructures and combine their results.",
            "A fold can capture common list-recursion patterns.",
          ],
        },
      ],
    },
    {
      id: "adt",
      title: "Algebraic Data Types",
      description: "Represent alternatives and combinations using sum and product types.",
      children: [
        {
          id: "adt-sum-product",
          title: "Sum & Product Types",
          description: "A sum offers alternatives; a product groups values that occur together.",
          keyPoints: [
            "Maybe models a value that may be absent.",
            "A record groups named fields into one value.",
          ],
          questions: [
            {
              question: "Why use Maybe instead of a null value?",
              answer: "Its type makes the missing case explicit, so callers must handle it through pattern matching or combinators.",
            },
          ],
        },
        {
          id: "adt-domain-model",
          title: "Model Valid States",
          description: "Choose constructors that represent allowed situations directly.",
          keyPoints: [
            "Separate alternatives instead of combining unrelated Boolean flags.",
            "A precise type can rule out invalid combinations.",
          ],
        },
      ],
    },
    {
      id: "type-classes",
      title: "Type Classes",
      description: "Describe shared behaviour through interfaces that different types can implement.",
      children: [
        {
          id: "classes-instances",
          title: "Classes & Instances",
          description: "A class describes operations; an instance provides them for a particular type.",
          keyPoints: [
            "Eq describes equality; Show describes a textual representation.",
            "An instance must give the required operations coherent behaviour.",
          ],
          questions: [
            {
              question: "Is a type class an object-oriented class?",
              answer: "No. It groups operations over types; data representation is defined separately by each type.",
            },
          ],
        },
        {
          id: "classes-constraints",
          title: "Type Constraints",
          description: "A signature can require capabilities such as Eq a before using equality on values of type a.",
          keyPoints: [
            "Constraints document what an operation needs.",
            "Prefer the smallest useful constraint.",
          ],
        },
      ],
    },
  ],
};
