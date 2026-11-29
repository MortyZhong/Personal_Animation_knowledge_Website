import type { KnowledgeNode } from "../../types/knowledge";

export const mlDomain: KnowledgeNode = {
  id: "ml",
  title: "Machine Learning",
  subtitle: "Find patterns, make possibilities",
  icon: "brain",
  description: "A journey from data to understanding. Discover models that learn patterns and turn them into predictions.",
  children: [
    {
      id: "knn",
      title: "KNN",
      description: "Predict using the labels or values of nearby examples. Feature scaling and the choice of k matter.",
      children: [
        {
          id: "knn-distance",
          title: "Distance & Scaling",
          description: "KNN compares examples with a distance measure, so feature scales affect which examples count as neighbours.",
          keyPoints: [
            "Standardise numeric features when their units differ.",
            "Choose a metric that fits the feature representation.",
          ],
          questions: [
            {
              question: "Why can one feature dominate KNN?",
              answer: "A feature with much larger numeric values can dominate the distance calculation even when it is not more informative.",
            },
          ],
          children: [
            {
              id: "knn-preprocessing",
              title: "Fit Preprocessing on Training Data",
              description: "Learn scaling parameters from the training fold and apply them unchanged to validation data.",
              keyPoints: [
                "Keep validation data out of preprocessing fit steps.",
                "A pipeline helps repeat the same transformation during evaluation and prediction.",
              ],
            },
          ],
        },
        {
          id: "knn-k-choice",
          title: "Choosing k",
          description: "The neighbour count controls how local and sensitive the prediction is.",
          keyPoints: [
            "Small k can be noisy.",
            "Large k can smooth away useful local structure.",
          ],
        },
      ],
    },
    {
      id: "logistic",
      title: "Logistic Regression",
      description: "Model the probability of a class using a weighted combination of input features and a logistic function.",
      children: [
        {
          id: "logistic-probability",
          title: "Probabilities & Thresholds",
          description: "A logistic model converts a linear score to a probability for binary classification.",
          keyPoints: [
            "The decision threshold need not be 0.5.",
            "Evaluate precision and recall for the actual cost of errors.",
          ],
          questions: [
            {
              question: "Does logistic regression predict a continuous target?",
              answer: "In its usual binary classification form it models class probability, then a threshold can turn that probability into a class label.",
            },
          ],
        },
        {
          id: "logistic-regularisation",
          title: "Regularisation",
          description: "Penalise overly large coefficients to improve stability and generalisation.",
          keyPoints: [
            "Tune penalty strength on validation data.",
            "Feature scaling helps make coefficient penalties comparable.",
          ],
        },
      ],
    },
    {
      id: "decision-tree",
      title: "Decision Tree",
      description: "Split data through a sequence of feature-based decisions to make a prediction.",
      children: [
        {
          id: "tree-splits",
          title: "Splitting Features",
          description: "Choose tests that separate training examples into more useful groups.",
          keyPoints: [
            "Classification trees can use impurity measures such as Gini impurity.",
            "A split is evaluated using the examples reaching that node.",
          ],
          questions: [
            {
              question: "Why can deep trees overfit?",
              answer: "They can keep splitting until leaves describe small quirks of the training set rather than patterns that generalise.",
            },
          ],
        },
        {
          id: "tree-pruning",
          title: "Pruning & Limits",
          description: "Limit tree complexity with depth, leaf-size, or pruning choices.",
          keyPoints: [
            "Use validation data to choose complexity.",
            "A simpler tree is often easier to explain.",
          ],
        },
      ],
    },
    {
      id: "neural",
      title: "Neural Networks",
      description: "Learn representations through layers of weighted transformations and nonlinear activations.",
      children: [
        {
          id: "neural-forward",
          title: "Forward Pass",
          description: "Each layer transforms its inputs and passes activations to the next layer.",
          keyPoints: [
            "Weights and biases are learned parameters.",
            "Nonlinear activations let stacked layers model nonlinear relationships.",
          ],
          questions: [
            {
              question: "Why are nonlinear activations useful?",
              answer: "Without them, a stack of linear layers collapses to one linear transformation and cannot express richer nonlinear functions.",
            },
          ],
        },
        {
          id: "neural-backprop",
          title: "Backpropagation",
          description: "Use the chain rule to compute how the loss changes with each parameter.",
          keyPoints: [
            "Gradients point to local changes in the loss.",
            "An optimiser uses gradients to update parameters.",
          ],
        },
      ],
    },
    {
      id: "softmax",
      title: "Softmax",
      description: "Convert a vector of scores into positive values that sum to one, commonly used for multiclass predictions.",
      children: [
        {
          id: "softmax-scores",
          title: "Scores to Probabilities",
          description: "Exponentiate class scores and normalise them so the outputs sum to one.",
          keyPoints: [
            "Adding the same constant to every score leaves softmax unchanged.",
            "Use stable implementations rather than exponentiating large raw values.",
          ],
          questions: [
            {
              question: "Why subtract the maximum score first?",
              answer: "It keeps exponentials in a safer numeric range while leaving the resulting probabilities unchanged.",
            },
          ],
        },
        {
          id: "softmax-loss",
          title: "Cross-Entropy Loss",
          description: "Measure how much probability a model assigns to the correct class.",
          keyPoints: [
            "Confident incorrect predictions receive a large penalty.",
            "Use logits-aware library functions for numerical stability.",
          ],
        },
      ],
    },
    {
      id: "cross-validation",
      title: "Cross Validation",
      description: "Evaluate a model across multiple training and validation splits to estimate generalisation.",
      children: [
        {
          id: "cv-kfold",
          title: "K-Fold Evaluation",
          description: "Rotate which fold is held out and summarise model performance across runs.",
          keyPoints: [
            "Train a fresh model for each fold.",
            "Use stratified folds when class balance matters.",
          ],
          questions: [
            {
              question: "What does cross-validation estimate?",
              answer: "It estimates how a training procedure may perform on unseen data, subject to the sampling and split design.",
            },
          ],
        },
        {
          id: "cv-leakage",
          title: "Avoiding Leakage",
          description: "Keep information from validation or test examples out of model fitting and preprocessing.",
          keyPoints: [
            "Fit scalers and imputers within each training fold.",
            "Use time-aware splits for forecasting data.",
          ],
        },
      ],
    },
  ],
};
