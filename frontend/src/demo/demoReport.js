// ILLUSTRATIVE, PRERECORDED REPORT for the guided demo. Written by hand in advance; it is not
// AI output. Scores are aggregated from the prerecorded assessments of demoData.js, so every
// number on the demo report matches the evidence shown in the demo insights.

const TEXT = {
  en: {
    caveat:
      'Demo mode: this report and all learner evidence were prepared in advance for illustration. No AI analysed anything and nothing is saved. Create an account to test your own explanations.',
    keyFindings: [
      'The visual-model version raised the mean overall score for every virtual learner.',
      'Comparing fractions by the size of the denominator was the most frequent simulated misconception.',
    ],
    insights: [
      'Naming both the numerator and the denominator in the scaling rule removed numerator-only errors.',
      'Lian recalls the rule well but still struggles to transfer it to a recipe context.',
    ],
    strengths: [
      'Both explanations state the scaling rule with a concrete example (1/2 = 2/4).',
      'The visual-model version links every rule to a check on equal-length bars.',
    ],
    weaknesses: [
      'The rule-first version claims that a larger denominator makes a bigger fraction.',
      'Neither version contrasts a correct and an incorrect scaling side by side.',
    ],
    analyses: {
      v1: {
        strengths: ['Short and easy to follow.', 'Gives one worked example.'],
        weaknesses: ['States an incorrect comparison rule about denominators.', '“Multiply the numbers” does not say which numbers.'],
        supportingElements: ['The 1/2 = 2/4 example.'],
        difficultyElements: ['“A larger denominator means more pieces, so the fraction is bigger.”'],
        resultingMisconceptions: ['A larger denominator makes a larger fraction.', 'Only the numerator needs to be multiplied.'],
        benefited: ['Strong recall, weaker transfer'],
        struggling: ['Needs step-by-step guidance', 'Learns through analogies'],
      },
      v2: {
        strengths: ['Explains why the amount stays the same.', 'Corrects the denominator comparison with 1/5 < 1/3.'],
        weaknesses: ['Longer, with more ideas per sentence.'],
        supportingElements: ['Equal-length bars as a self-check.', 'Explicit “both numerator and denominator”.'],
        difficultyElements: ['Division is mentioned but not illustrated.'],
        resultingMisconceptions: ['Divides by a number that is not a common factor.'],
        benefited: ['Learns through analogies', 'Needs step-by-step guidance'],
        struggling: ['Strong recall, weaker transfer'],
      },
    },
    learners: {
      maya: 'The bar model gave Maya a familiar picture; her answers moved from guesses to justified comparisons.',
      omar: 'Omar followed the ordered steps of the second version and stopped scaling only the numerator.',
      lian: 'Lian scored well on recall in both versions; transfer questions remained her weakest area.',
    },
    recommendations: [
      {
        target: 'v1',
        title: 'Replace the denominator comparison rule',
        action: 'Remove “a larger denominator means a bigger fraction” and contrast 1/3 with 1/5 on equal bars.',
        rationale: 'Two of three virtual learners repeated this rule in the comparison questions.',
        priority: 'high',
        profiles: ['Learns through analogies', 'Needs step-by-step guidance'],
      },
      {
        target: 'v2',
        title: 'Add a transfer example',
        action: 'Add one real-life context (a recipe or a map scale) where learners must decide if two fractions are equal.',
        rationale: 'Transfer remained the weakest rubric dimension, especially for Lian.',
        priority: 'medium',
        profiles: ['Strong recall, weaker transfer'],
      },
    ],
  },
  ar: {
    caveat:
      'وضع العرض التجريبي: هذا التقرير وكل أدلة المتعلمين مُعدّة مسبقًا للتوضيح. لم يحلّل الذكاء الاصطناعي أي شيء ولا يُحفظ أي شيء. أنشئ حسابًا لاختبار شروحك أنت.',
    keyFindings: [
      'رفعت النسخة المعتمدة على النموذج البصري متوسط الدرجة الكلية لكل متعلم افتراضي.',
      'كانت مقارنة الكسور بحجم المقام أكثر تصور خاطئ تكرارًا في المحاكاة.',
    ],
    insights: [
      'ذِكر البسط والمقام صراحة في قاعدة الضرب أزال أخطاء ضرب البسط وحده.',
      'تتذكر ليان القاعدة جيدًا لكنها ما زالت تجد صعوبة في نقلها إلى سياق وصفة طعام.',
    ],
    strengths: [
      'يقدّم الشرحان قاعدة الضرب مع مثال محسوس (1/2 = 2/4).',
      'تربط نسخة النموذج البصري كل قاعدة بتحقق على أشرطة متساوية الطول.',
    ],
    weaknesses: [
      'تدّعي النسخة التي تبدأ بالقاعدة أن المقام الأكبر يعني كسرًا أكبر.',
      'لا تقارن أي من النسختين بين ضرب صحيح وآخر خاطئ جنبًا إلى جنب.',
    ],
    analyses: {
      v1: {
        strengths: ['قصير وسهل المتابعة.', 'يقدّم مثالًا محلولًا واحدًا.'],
        weaknesses: ['يذكر قاعدة مقارنة خاطئة عن المقامات.', 'عبارة «اضرب الأعداد» لا تحدد أي أعداد.'],
        supportingElements: ['مثال 1/2 = 2/4.'],
        difficultyElements: ['«المقام الأكبر يعني أجزاء أكثر، لذا يكون الكسر أكبر.»'],
        resultingMisconceptions: ['المقام الأكبر يجعل الكسر أكبر.', 'يكفي ضرب البسط وحده.'],
        benefited: ['تذكّر قوي ونقل أضعف'],
        struggling: ['يحتاج إلى توجيه خطوة بخطوة', 'يتعلم من خلال التشبيهات'],
      },
      v2: {
        strengths: ['يشرح لماذا تبقى الكمية نفسها.', 'يصحّح مقارنة المقامات بمثال 1/5 < 1/3.'],
        weaknesses: ['أطول، وفيه أفكار أكثر في كل جملة.'],
        supportingElements: ['الأشرطة المتساوية الطول وسيلةً للتحقق الذاتي.', 'عبارة صريحة «البسط والمقام معًا».'],
        difficultyElements: ['القسمة مذكورة لكنها غير موضّحة بمثال.'],
        resultingMisconceptions: ['يقسم على عدد ليس عاملًا مشتركًا.'],
        benefited: ['يتعلم من خلال التشبيهات', 'يحتاج إلى توجيه خطوة بخطوة'],
        struggling: ['تذكّر قوي ونقل أضعف'],
      },
    },
    learners: {
      maya: 'منح نموذج الأشرطة مايا صورة مألوفة؛ فانتقلت إجاباتها من التخمين إلى مقارنات مبرَّرة.',
      omar: 'اتبع عمر الخطوات المرتبة في النسخة الثانية وتوقف عن ضرب البسط وحده.',
      lian: 'حققت ليان درجات جيدة في التذكر في النسختين؛ وبقيت أسئلة النقل أضعف جوانبها.',
    },
    recommendations: [
      {
        target: 'v1',
        title: 'استبدل قاعدة مقارنة المقامات',
        action: 'احذف عبارة «المقام الأكبر يعني كسرًا أكبر» وقارن 1/3 مع 1/5 على أشرطة متساوية.',
        rationale: 'كرّر اثنان من ثلاثة متعلمين افتراضيين هذه القاعدة في أسئلة المقارنة.',
        priority: 'high',
        profiles: ['يتعلم من خلال التشبيهات', 'يحتاج إلى توجيه خطوة بخطوة'],
      },
      {
        target: 'v2',
        title: 'أضف مثالًا على النقل',
        action: 'أضف سياقًا واقعيًا واحدًا (وصفة طعام أو مقياس خريطة) يقرر فيه المتعلم إن كان كسران متساويين.',
        rationale: 'بقي النقل أضعف بُعد في سلّم التقدير، خاصة لدى ليان.',
        priority: 'medium',
        profiles: ['تذكّر قوي ونقل أضعف'],
      },
    ],
  },
};

const mean = (values) => (values.length ? Math.round(values.reduce((sum, v) => sum + v, 0) / values.length) : 0);

export function demoCaveat(locale) {
  return (TEXT[locale] ?? TEXT.en).caveat;
}

/** Builds a GET /reports/:runId shaped report from the prerecorded demo dataset. */
export function buildDemoReport(dataset, locale, { experimentId }) {
  const c = TEXT[locale] ?? TEXT.en;
  const { results, ids } = dataset;
  const keyOf = (explanationId) => (explanationId === ids.V1 ? 'v1' : 'v2');
  const learnerKey = (learnerId) => learnerId.replace('demo-learner-', '');

  const explanationComparisons = results.explanationSnapshots.map((e) => {
    const rows = results.assessments.filter((a) => a.explanationId === e.explanationId).map((a) => a.scores);
    return {
      explanationId: e.explanationId,
      title: e.title,
      sequence: e.sequence,
      version: e.version,
      understandingScore: mean(rows.map((s) => s.conceptualUnderstanding)),
      applicationScore: mean(rows.map((s) => s.applicationCorrectness)),
      conceptDistinctionScore: mean(rows.map((s) => s.conceptDistinction)),
      transferScore: mean(rows.map((s) => s.transferScore)),
      reasoningQualityScore: mean(rows.map((s) => s.reasoningQuality)),
      answerCorrectnessScore: mean(rows.map((s) => s.answerCorrectness)),
      overallPerformance: mean(rows.map((s) => s.overall)),
    };
  });
  const best = [...explanationComparisons].sort((a, b) => b.overallPerformance - a.overallPerformance)[0];
  const all = results.assessments.map((a) => a.scores);

  const learnerComparisons = results.learnerSnapshots.map((learner) => {
    const outcomes = results.explanationSnapshots.map((e) => {
      const a = results.assessments.find((x) => x.explanationId === e.explanationId && x.learnerId === learner.learnerId);
      const sim = results.simulations.find((x) => x.explanationId === e.explanationId && x.learnerId === learner.learnerId);
      return {
        explanationId: e.explanationId,
        explanationTitle: e.title,
        understandingLevel: a.scores.conceptualUnderstanding,
        applicationLevel: a.scores.applicationCorrectness,
        conceptDistinctionLevel: a.scores.conceptDistinction,
        transferLevel: a.scores.transferScore,
        overallScore: a.scores.overall,
        understoodConcepts: sim.understoodConcepts,
        misunderstoodConcepts: sim.misunderstoodConcepts,
        errorsMade: sim.simulationOutput.errorsMade,
        misconceptions: sim.misconceptions.map((m) => m.description),
      };
    });
    const top = [...outcomes].sort((a, b) => b.overallScore - a.overallScore)[0];
    return {
      learnerId: learner.learnerId,
      learnerName: learner.name,
      cognitiveProfile: learner.cognitiveProfile,
      bestExplanationId: top.explanationId,
      bestExplanationTitle: top.explanationTitle,
      bestOverallScore: top.overallScore,
      outcomesByExplanation: outcomes,
      understoodConcepts: [...new Set(outcomes.flatMap((o) => o.understoodConcepts))],
      misunderstoodConcepts: [...new Set(outcomes.flatMap((o) => o.misunderstoodConcepts))],
      errorsMade: outcomes.find((o) => o.explanationId === top.explanationId)?.errorsMade ?? [],
      differenceExplanation: c.learners[learnerKey(learner.learnerId)] ?? '',
    };
  });

  const titleOf = (target) => results.explanationSnapshots.find((e) => keyOf(e.explanationId) === target)?.title ?? '';
  const idOf = (target) => results.explanationSnapshots.find((e) => keyOf(e.explanationId) === target)?.explanationId ?? null;

  return {
    id: 'demo-report',
    runId: results.runId,
    experimentId,
    runNumber: results.runNumber,
    experimentTitle: results.experimentSnapshot.title,
    concept: results.experimentSnapshot.concept,
    subject: results.experimentSnapshot.subject,
    educationLevel: results.experimentSnapshot.educationLevel,
    language: locale,
    overallResults: {
      explanationsTested: results.explanationSnapshots.length,
      learnersParticipated: results.learnerSnapshots.length,
      bestExplanationId: best.explanationId,
      bestExplanationTitle: best.title,
      bestExplanationOverallScore: best.overallPerformance,
      averageUnderstandingScore: mean(all.map((s) => s.conceptualUnderstanding)),
      averageApplicationScore: mean(all.map((s) => s.applicationCorrectness)),
      averageConceptDistinctionScore: mean(all.map((s) => s.conceptDistinction)),
      averageTransferScore: mean(all.map((s) => s.transferScore)),
      averageOverallScore: mean(all.map((s) => s.overall)),
      keyFindings: c.keyFindings,
    },
    explanationComparisons,
    explanationAnalyses: results.explanationSnapshots.map((e) => {
      const a = c.analyses[keyOf(e.explanationId)];
      return {
        explanationId: e.explanationId,
        title: e.title,
        strengths: a.strengths,
        weaknesses: a.weaknesses,
        supportingElements: a.supportingElements,
        difficultyElements: a.difficultyElements,
        resultingMisconceptions: a.resultingMisconceptions,
        benefitedLearnerProfiles: a.benefited,
        strugglingLearnerProfiles: a.struggling,
      };
    }),
    learnerComparisons,
    strengths: c.strengths,
    weaknesses: c.weaknesses,
    insights: c.insights,
    recommendations: c.recommendations.map((r) => ({
      explanationId: idOf(r.target),
      explanationTitle: titleOf(r.target),
      title: r.title,
      action: r.action,
      rationale: r.rationale,
      targetLearnerProfiles: r.profiles,
      priority: r.priority,
    })),
    scientificCaveat: c.caveat,
    generatedAt: results.completedAt,
    isDemo: true,
  };
}
