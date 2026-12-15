import { aiProviderError } from '../../shared/errors/app-error.js';
import { mockPhrases } from './mock.phrases.js';

// Every builder writes in input.language ('ar' | 'en', default English). The provider
// service sets input.language from the experiment language.

function buildMockConceptAnalysis(input) {
  const P = mockPhrases(input?.language);
  const experiment = input?.experimentSnapshot ?? {};
  const explanations = Array.isArray(input?.explanationSnapshots) ? input.explanationSnapshots : [];
  const concept = experiment.concept || P.targetConcept;
  const objectives =
    Array.isArray(experiment.learningObjectives) && experiment.learningObjectives.length > 0
      ? experiment.learningObjectives
      : [P.understand(concept)];
  const prerequisites = Array.isArray(experiment.prerequisites) ? experiment.prerequisites : [];

  return {
    keyIdeas: [
      P.coreDefinition(concept),
      ...objectives.slice(0, 3).map((obj) => P.operationalGrasp(obj)),
    ],
    requiredInformation: [
      P.foundationalFraming(concept, experiment.subject || P.theSubject),
      ...prerequisites.slice(0, 3).map((pre) => P.prerequisiteLink(pre)),
    ],
    targetSkills: objectives.map((obj) => P.demonstrate(obj)),
    relatedConcepts: [
      P.fundamentals(experiment.subject || P.domain, concept),
      ...prerequisites.slice(0, 2),
    ],
    evaluationCriteria: [...P.criteria],
    explanationAnalyses: explanations.map((exp) => ({
      explanationId: String(exp.explanationId),
      title: exp.title,
      coreClaims: [
        P.presents(exp.title, concept),
        ...(Array.isArray(exp.examples) && exp.examples.length > 0
          ? [P.usesExamples(exp.examples.length)]
          : [P.narrative]),
      ],
      pedagogicalApproach: exp.teachingMethod || P.structured,
      potentialFrictionPoints: [
        ...(Array.isArray(exp.examples) && exp.examples.length === 0 ? [P.limitedExamples] : []),
        ...(Array.isArray(exp.analogies) && exp.analogies.length === 0 ? [P.noAnalogy] : []),
        P.transition,
      ],
    })),
  };
}

function splitSentences(text) {
  return String(text ?? '')
    .split(/(?<=[.!?؟])\s+|\n+/u)
    .map((part) => part.trim())
    .filter((part) => part.length >= 8);
}

function buildMockLearnerSimulation(input) {
  const P = mockPhrases(input?.language);
  const experiment = input?.experimentSnapshot ?? {};
  const explanation = input?.explanationSnapshot ?? {};
  const learner = input?.learnerSnapshot ?? {};
  const analysis = input?.conceptAnalysis ?? {};

  const concept = experiment.concept || P.targetConcept;
  const keyIdeas =
    Array.isArray(analysis.keyIdeas) && analysis.keyIdeas.length > 0
      ? analysis.keyIdeas
      : [P.coreDefinition(concept)];

  const hasExamples = Array.isArray(explanation.examples) && explanation.examples.length > 0;
  const hasAnalogies = Array.isArray(explanation.analogies) && explanation.analogies.length > 0;
  const weakness = learner.weaknesses?.[0] || P.defaultWeakness;
  const strength = learner.strengths?.[0] || P.defaultStrength;
  const commonMisconception = learner.commonMisconceptions?.[0] || P.overgeneralizing(concept);

  const understoodConcepts = [keyIdeas[0]];
  if (hasExamples || hasAnalogies) {
    understoodConcepts.push(P.concreteFraming(explanation.title, strength));
  }

  const misunderstoodConcepts = [
    hasExamples ? P.generalizing(explanation.title, weakness) : P.translating(explanation.title, weakness),
  ];

  return {
    learningProcess: [
      {
        stage: P.stageReception,
        observation: P.approached(
          learner.name,
          explanation.title,
          learner.initialKnowledge || P.definedBaseline,
          learner.learningBehavior || P.standardProcessing
        ),
      },
      {
        stage: P.stageMeaning,
        observation: hasAnalogies ? P.connectedAnalogies(explanation.title, concept) : P.parsedDirectly(strength),
      },
      {
        stage: P.stageFriction,
        observation: P.friction(weakness, concept),
      },
    ],
    understoodConcepts,
    misunderstoodConcepts,
    misconceptions: [
      {
        concept,
        description: commonMisconception,
        // Deterministic verbatim quote from the explanation (mock data; enables X-Ray tracing tests)
        triggerInExplanation: (() => {
          const sentences = splitSentences(explanation.content);
          if (sentences.length === 0) return '';
          return sentences[String(learner.name ?? '').length % sentences.length].slice(0, 300);
        })(),
      },
    ],
    errorsMade: [P.incompleteStep(explanation.title)],
    keyIdeaUnderstanding: keyIdeas.slice(0, 4).map((idea, idx) => ({
      idea,
      level: idx === 0 ? 'strong' : hasExamples || hasAnalogies ? 'partial' : 'weak',
      evidence: P.groundedIn(explanation.title, learner.cognitiveProfile || learner.name),
    })),
    ideaConnections: hasAnalogies ? P.linkedAnalogies(concept, explanation.title) : P.localLinks(explanation.title),
    theoryToApplicationTransition: hasExamples
      ? P.moderateTransition(explanation.title, weakness)
      : P.constrainedTransition(explanation.title),
    groundedRationale: P.simRationale(learner.name, explanation.title, concept),
  };
}

function buildMockAssessmentGeneration(input) {
  const P = mockPhrases(input?.language);
  const experiment = input?.experimentSnapshot ?? {};
  const explanations = Array.isArray(input?.explanationSnapshots) ? input.explanationSnapshots : [];
  const conceptAnalysis = input?.conceptAnalysis ?? {};

  const concept = experiment.concept || P.targetConcept;
  const objectives =
    Array.isArray(experiment.learningObjectives) && experiment.learningObjectives.length > 0
      ? experiment.learningObjectives
      : [P.understandApply(concept)];
  const evaluationCriteria =
    Array.isArray(conceptAnalysis.evaluationCriteria) && conceptAnalysis.evaluationCriteria.length > 0
      ? conceptAnalysis.evaluationCriteria
      : [...P.defaultCriteria];

  const specs = [
    ['q1', 'concept_understanding', 'foundational', P.q1, P.q1Focus],
    ['q2', 'recall_comprehension', 'foundational', P.q2, P.q2Focus],
    ['q3', 'concept_distinction', 'intermediate', P.q3, P.q3Focus],
    ['q4', 'error_detection_correction', 'intermediate', P.q4, P.q4Focus],
    ['q5', 'application_new_context', 'transfer', P.q5, P.q5Focus],
    ['q6', 'reasoning_connection', 'transfer', P.q6, P.q6Focus],
  ];

  return {
    sharedObjectives: objectives,
    evaluationCriteria,
    setsByExplanation: explanations.map((exp, expIdx) => {
      const variantLabel = String.fromCharCode(65 + (expIdx % 26));
      return {
        explanationId: String(exp.explanationId),
        questions: specs.map(([suffix, type, difficulty, frame, focus], qIdx) => ({
          questionId: `${suffix}-${variantLabel}`,
          type,
          objective: objectives[qIdx % objectives.length],
          difficulty,
          prompt: `${P.variant(variantLabel)} ${frame(concept)}`,
          expectedFocus: focus(concept),
        })),
      };
    }),
  };
}

function buildMockLearnerAnswers(input) {
  const P = mockPhrases(input?.language);
  const learner = input?.learnerSnapshot ?? {};
  const simulation = input?.simulation ?? {};
  const questions = Array.isArray(input?.questions) ? input.questions : [];

  const understood = Array.isArray(simulation.understoodConcepts) ? simulation.understoodConcepts : [];
  const misunderstood = Array.isArray(simulation.misunderstoodConcepts) ? simulation.misunderstoodConcepts : [];
  const misconceptions = Array.isArray(simulation.misconceptions) ? simulation.misconceptions : [];
  const keyIdeaRatings = Array.isArray(simulation.simulationOutput?.keyIdeaUnderstanding)
    ? simulation.simulationOutput.keyIdeaUnderstanding
    : [];

  const strongOrPartialCount = keyIdeaRatings.filter(
    (item) => item.level === 'strong' || item.level === 'partial'
  ).length;
  const hasStrongGrasp = understood.length >= 2 && strongOrPartialCount >= 2;
  const primaryMisconception = misconceptions[0]?.description || misunderstood[0] || P.uncertainBoundary;

  return {
    answers: questions.map((question) => {
      const isFoundational = question.difficulty === 'foundational';
      const isTransfer = question.difficulty === 'transfer';

      if (isFoundational) {
        return {
          questionId: question.questionId,
          responseText: P.explainsFoundational(
            understood[0] || P.theCoreDefinition,
            learner.name,
            question.expectedFocus || question.objective
          ),
          groundedKnowledgeUsed: understood.slice(0, 2),
          reflectsMisconception: false,
          confidenceLevel: hasStrongGrasp ? 'high' : 'medium',
        };
      }

      if (isTransfer && !hasStrongGrasp) {
        return {
          questionId: question.questionId,
          responseText: P.fallsBack(learner.name, primaryMisconception),
          groundedKnowledgeUsed: understood.slice(0, 1),
          reflectsMisconception: true,
          confidenceLevel: 'low',
        };
      }

      return {
        questionId: question.questionId,
        responseText: hasStrongGrasp
          ? P.connects(learner.name, understood.join(P.joiner), question.objective, misunderstood[0] || P.edgeCases)
          : P.partially(learner.name, question.objective, primaryMisconception),
        groundedKnowledgeUsed: understood.slice(0, 2),
        reflectsMisconception: !hasStrongGrasp,
        confidenceLevel: hasStrongGrasp ? 'medium' : 'low',
      };
    }),
  };
}

function buildMockAssessmentGrading(input) {
  const P = mockPhrases(input?.language);
  const questions = Array.isArray(input?.questions) ? input.questions : [];
  const answers = Array.isArray(input?.answers) ? input.answers : [];
  const answerById = new Map(answers.map((a) => [a.questionId, a]));

  const perQuestion = questions.map((q) => {
    const ans = answerById.get(q.questionId);
    const reflectsMisconception = Boolean(ans?.reflectsMisconception);
    const confidence = ans?.confidenceLevel ?? 'medium';

    let score = 70;
    let correctness = 'partial';
    if (!reflectsMisconception && confidence === 'high') {
      score = 92;
      correctness = 'correct';
    } else if (!reflectsMisconception && confidence === 'medium') {
      score = 78;
      correctness = 'partial';
    } else if (reflectsMisconception && confidence === 'low') {
      score = 42;
      correctness = 'incorrect';
    } else {
      score = 55;
      correctness = 'partial';
    }

    return {
      questionId: q.questionId,
      score,
      correctness,
      rationale: reflectsMisconception
        ? P.rationaleMisconception(P.typeLabel(q.type), P.difficultyLabel(q.difficulty))
        : P.rationaleGrounded(P.typeLabel(q.type), P.difficultyLabel(q.difficulty)),
    };
  });

  const avgOf = (predicate, fallback) => {
    const subset = questions
      .filter(predicate)
      .map((q) => perQuestion.find((p) => p.questionId === q.questionId)?.score)
      .filter((s) => typeof s === 'number');
    if (subset.length === 0) return fallback;
    return Math.round(subset.reduce((sum, val) => sum + val, 0) / subset.length);
  };

  const overall =
    perQuestion.length > 0
      ? Math.round(perQuestion.reduce((sum, item) => sum + item.score, 0) / perQuestion.length)
      : 0;

  const conceptualUnderstanding = avgOf(
    (q) => q.type === 'concept_understanding' || q.type === 'recall_comprehension',
    overall
  );
  const applicationCorrectness = avgOf((q) => q.type === 'application_new_context', overall);
  const conceptDistinction = avgOf(
    (q) => q.type === 'concept_distinction' || q.type === 'error_detection_correction',
    overall
  );
  const reasoningQuality = avgOf((q) => q.type === 'reasoning_connection', overall);
  const transferScore = avgOf((q) => q.difficulty === 'transfer', applicationCorrectness);
  const answerCorrectness = overall;

  const misconceptionItems = answers.filter((a) => a.reflectsMisconception);

  return {
    scores: {
      overall,
      answerCorrectness,
      conceptualUnderstanding,
      applicationCorrectness,
      reasoningQuality,
      conceptDistinction,
      transferScore,
      perQuestion,
    },
    feedback: {
      summary: P.gradedSummary(perQuestion.length, overall),
      strengths: [P.strongestFoundational(conceptualUnderstanding)],
      weaknesses: [P.greatestOpportunity(transferScore)],
      misconceptionNotes:
        misconceptionItems.length > 0 ? [P.itemsReflected(misconceptionItems.length)] : [P.noMisconceptions],
      groundedRationale: P.gradingRationale,
    },
  };
}

function buildMockReportAnalysis(input) {
  const P = mockPhrases(input?.language);
  const experiment = input?.experimentSnapshot ?? {};
  const comparisons = Array.isArray(input?.explanationComparisons) ? input.explanationComparisons : [];
  const learnerSummaries = Array.isArray(input?.learnerComparisons) ? input.learnerComparisons : [];
  const overall = input?.overallResults ?? {};

  const best =
    comparisons.find((c) => String(c.explanationId) === String(overall.bestExplanationId)) ?? comparisons[0];

  const keyFindings = [
    best
      ? P.bestFinding(best.title, best.overallPerformance, overall.learnersParticipated ?? learnerSummaries.length)
      : P.analyzedFinding(comparisons.length, learnerSummaries.length),
    P.averagesFinding(overall.averageUnderstandingScore ?? 0, overall.averageApplicationScore ?? 0),
  ];

  const insights = comparisons.map((comp) => P.insight(comp.title, comp.understandingScore, comp.transferScore));

  const explanationAnalyses = comparisons.map((comp) => {
    const benefited = learnerSummaries
      .filter((l) => String(l.bestExplanationId) === String(comp.explanationId))
      .map((l) => `${l.learnerName} (${l.cognitiveProfile || P.profile})`);
    const struggling = learnerSummaries
      .filter((l) => {
        const outcome = (l.outcomesByExplanation ?? []).find(
          (o) => String(o.explanationId) === String(comp.explanationId)
        );
        return outcome && outcome.overallScore < 70;
      })
      .map((l) => `${l.learnerName} (${l.cognitiveProfile || P.profile})`);

    return {
      explanationId: String(comp.explanationId),
      strengths: [P.achievedUnderstanding(comp.understandingScore, experiment.concept || P.theConcept)],
      weaknesses: [comp.transferScore < 75 ? P.lowerTransfer(comp.transferScore) : P.minorGaps],
      supportingElements: [P.clearFraming(comp.title)],
      difficultyElements: [P.transitionDifficulty],
      resultingMisconceptions: [P.residualConfusion],
      benefitedLearnerProfiles:
        benefited.length > 0 ? benefited : learnerSummaries.slice(0, 1).map((l) => l.learnerName),
      strugglingLearnerProfiles: struggling,
    };
  });

  const learnerDifferenceExplanations = learnerSummaries.map((learner) => ({
    learnerId: String(learner.learnerId),
    differenceExplanation: learner.bestExplanationTitle
      ? P.performedBest(
          learner.learnerName,
          learner.cognitiveProfile || P.definedProfile,
          learner.bestExplanationTitle,
          learner.bestOverallScore
        )
      : P.outcomesReflect(learner.learnerName),
  }));

  const recommendations = comparisons.map((comp) => ({
    explanationId: String(comp.explanationId),
    title: P.recTitle(comp.title),
    action: P.recAction,
    rationale: P.recRationale(comp.transferScore, comp.conceptDistinctionScore, comp.title),
    targetLearnerProfiles: learnerSummaries.map((l) => l.learnerName),
    priority: comp.overallPerformance < 75 ? 'high' : 'medium',
  }));

  return {
    keyFindings,
    strengths: [P.consistentComprehension(experiment.concept || P.theConcept)],
    weaknesses: [P.transferLagged],
    insights,
    explanationAnalyses,
    learnerDifferenceExplanations,
    recommendations,
  };
}

function buildMockSuggestExplanation(input) {
  const P = mockPhrases(input?.language);
  const experiment = input?.experiment ?? {};
  const objectives = Array.isArray(input?.learningObjectives)
    ? input.learningObjectives
    : experiment.learningObjectives ?? [];
  const instruction = input?.instruction ? P.teacherNote(input.instruction) : '';
  const concept = experiment.concept || P.theConcept;

  return {
    title: P.suggestTitle(experiment.concept || P.conceptWord),
    content: [P.suggestP1(concept), P.suggestP2(objectives.join(P.joiner)), P.suggestP3(concept, instruction)].join('\n\n'),
    examples: [P.suggestEx1(concept), P.suggestEx2(concept)],
    analogies: [P.suggestAnalogy(concept)],
  };
}

function buildMockXraySuggestion(input) {
  const P = mockPhrases(input?.language);
  const passage = input?.passage ?? '';
  const misconceptions = Array.isArray(input?.misconceptions) ? input.misconceptions : [];
  const concept = input?.concept || P.theConcept;
  return {
    revisedPassage: P.xrayRevised(passage, concept),
    rationale: P.xrayRationale(misconceptions.length),
    addressedMisconceptions: misconceptions.slice(0, 5).map((item) => String(item).slice(0, 500)),
  };
}

function buildMockImproveExplanation(input) {
  const P = mockPhrases(input?.language);
  const explanation = input?.explanation ?? {};
  const experiment = input?.experiment ?? {};
  const instruction = input?.instruction ? P.guidance(input.instruction) : '';
  const concept = experiment.concept || P.theConcept;

  return {
    title: P.improveTitle(explanation.title || P.explanationWord),
    content: [
      `${explanation.content || ''}`,
      P.improveHeader(concept),
      P.improve1,
      P.improve2(concept),
      P.improve3(instruction),
    ]
      .filter(Boolean)
      .join('\n\n'),
    examples: [
      ...(Array.isArray(explanation.examples) ? explanation.examples : []),
      P.improveEx(explanation.title || P.thisExplanation),
    ],
    analogies: [...(Array.isArray(explanation.analogies) ? explanation.analogies : []), P.improveAnalogy],
  };
}

/**
 * The mock provider cannot translate. It returns an honest, labelled placeholder in the
 * target language that quotes the original, so the UI flow is testable without
 * presenting fabricated translations as real ones.
 */
function buildMockTranslation(input) {
  const P = mockPhrases(input?.language);
  return {
    translations: (input?.items ?? []).map((item) => ({
      id: item.id,
      text: P.mockTranslation(item.text),
    })),
  };
}

export function createMockAdapter({ model = 'mock-deterministic-v1' } = {}) {
  return {
    providerName: 'mock',
    modelName: model,
    async generateJson({ operation, mockInput, temperature = 0.2, maxTokens = 2048 }) {
      let data;
      if (operation === 'concept_analysis') {
        data = buildMockConceptAnalysis(mockInput);
      } else if (operation === 'learner_simulation') {
        data = buildMockLearnerSimulation(mockInput);
      } else if (operation === 'assessment_generation') {
        data = buildMockAssessmentGeneration(mockInput);
      } else if (operation === 'learner_answer_simulation') {
        data = buildMockLearnerAnswers(mockInput);
      } else if (operation === 'assessment_grading') {
        data = buildMockAssessmentGrading(mockInput);
      } else if (operation === 'report_analysis') {
        data = buildMockReportAnalysis(mockInput);
      } else if (operation === 'suggest_explanation') {
        data = buildMockSuggestExplanation(mockInput);
      } else if (operation === 'improve_explanation') {
        data = buildMockImproveExplanation(mockInput);
      } else if (operation === 'xray_suggestion') {
        data = buildMockXraySuggestion(mockInput);
      } else if (operation === 'translate_content') {
        data = buildMockTranslation(mockInput);
      } else {
        throw aiProviderError(`Unsupported AI operation: ${operation}`);
      }

      return {
        data,
        metadata: {
          provider: 'mock',
          model,
          generationSettings: {
            temperature,
            maxOutputTokens: maxTokens,
          },
          usage: {
            promptTokens: null,
            completionTokens: null,
            totalTokens: null,
          },
        },
      };
    },
  };
}
