// ILLUSTRATIVE, PRERECORDED DEMONSTRATION DATASET — authored by hand for the public Instant Demo.
// It is NOT live AI output, NOT data from real students, and is never sent to or mixed with
// any account. It mirrors the shape of GET /runs/:runId/results so the real components render it.

const DEMO_RUN_ID = 'demo-run-2';
const V1 = 'demo-expl-v1';
const V2 = 'demo-expl-v2';
const L = { maya: 'demo-learner-maya', omar: 'demo-learner-omar', lian: 'demo-learner-lian' };

const text = {
  en: {
    title: 'Equivalent fractions — rule vs. visual model',
    subject: 'Mathematics',
    level: 'Grade 5',
    concept: 'Equivalent fractions',
    description: 'Learners know halves and quarters but often compare fractions by the size of the denominator.',
    objectives: [
      'Explain why two different fractions can name the same amount',
      'Generate equivalent fractions by multiplying or dividing numerator and denominator by the same number',
      'Distinguish the size of a fraction from the size of its denominator',
    ],
    prerequisites: ['Multiplication facts to 10 × 10', 'Halves and quarters of a shape'],
    v1Title: 'Rule-first explanation',
    v1Content:
      'Equivalent fractions are fractions that look different but are equal. To find an equivalent fraction, multiply the numbers by the same value. For example, 1/2 becomes 2/4. A larger denominator means more pieces, so the fraction is bigger. Practice with a few examples until the rule feels natural.',
    v1Method: 'Direct instruction',
    v2Title: 'Rule-first explanation — v2',
    v2Content:
      'Equivalent fractions name the same amount of a whole, even though they use different numbers. To find an equivalent fraction, multiply (or divide) both the numerator and the denominator by the same non-zero number — this cuts the same whole into more (or fewer) equal pieces without changing how much is shaded. For example, 1/2 = 2/4 because each half is split into two quarters. A larger denominator means the whole is cut into more, smaller pieces, so each piece is smaller: 1/5 is less than 1/3. Check every answer by drawing both fractions on bars of the same length.',
    v2Method: 'Rule + visual model',
    triggers: {
      scaleRule: 'multiply the numbers by the same value',
      denominator: 'A larger denominator means more pieces, so the fraction is bigger',
      notVerbatim: 'fractions with big numbers are bigger',
      v2Divide: 'multiply (or divide) both the numerator and the denominator by the same non-zero number',
    },
    questions: [
      'Why do 1/2 and 2/4 describe the same amount of pizza?',
      'Write two fractions equivalent to 3/5 and show your steps.',
      'Which is larger, 1/3 or 1/5? Explain.',
      'Sami says 2/3 = 4/3 because he doubled the top number. What is wrong?',
      'A recipe uses 2/6 of a cup of sugar. Is that the same as 1/3 of a cup? Justify.',
    ],
    focus: [
      'Same amount, different partition',
      'Scale numerator and denominator together',
      'Denominator size vs. fraction size',
      'Detect a numerator-only scaling error',
      'Connect simplification to equivalence',
    ],
    learners: {
      maya: { description: 'Learns through analogies', profile: 'Connects new ideas to familiar real-world experiences.' },
      omar: { description: 'Needs step-by-step guidance', profile: 'Builds understanding through clearly ordered stages.' },
      lian: { description: 'Strong recall, weaker transfer', profile: 'Recalls definitions and practiced procedures more readily than applying them in new settings.' },
    },
    ideas: [
      'Equivalent fractions name the same amount',
      'Scale numerator and denominator together',
      'A larger denominator means smaller pieces',
    ],
    misconceptions: {
      denominatorBigger: 'Believes a larger denominator makes a larger fraction.',
      numeratorOnly: 'Multiplies only the numerator when scaling a fraction.',
      fiveBigger: 'Treats 1/5 as larger than 1/3 because 5 is larger than 3.',
      skipsModel: 'Applies the rule without checking it against a model.',
      bigNumbers: 'Assumes fractions written with bigger numbers are bigger.',
      notCommonFactor: 'Divides numerator and denominator by a number that is not a common factor.',
      conceptCompare: 'Comparing fractions',
      conceptGenerate: 'Generating equivalent fractions',
    },
    rationale: {
      correct: 'Accurate and justified with the idea of equal parts of the same whole.',
      partial: 'Correct direction but the justification is incomplete.',
      incorrect: 'Answer reflects the simulated misconception.',
    },
    xraySuggestions: {
      scaleRule: {
        revisedPassage: 'multiply both the numerator and the denominator by the same non-zero number',
        rationale: 'Omar’s answers scaled only the top number. Naming both parts removes the ambiguity of “the numbers”.',
      },
      denominator: {
        revisedPassage: 'A larger denominator means the whole is cut into more, smaller pieces, so each piece is smaller: 1/5 is less than 1/3',
        rationale: 'Maya and Lian compared fractions by the size of the denominator. The rewrite states the inverse relationship and gives a concrete check.',
      },
    },
    changeSummary: 'Clarified the scaling rule and the denominator–size relationship flagged by X-Ray; added a bar-model check.',
  },
  ar: {
    title: 'الكسور المتكافئة — القاعدة مقابل النموذج البصري',
    subject: 'الرياضيات',
    level: 'الصف الخامس',
    concept: 'الكسور المتكافئة',
    description: 'يعرف المتعلمون الأنصاف والأرباع، لكنهم كثيرًا ما يقارنون الكسور بحجم المقام.',
    objectives: [
      'يشرح لماذا يمكن لكسرين مختلفين أن يمثلا الكمية نفسها',
      'يولّد كسورًا متكافئة بضرب البسط والمقام أو قسمتهما على العدد نفسه',
      'يميّز بين قيمة الكسر وحجم مقامه',
    ],
    prerequisites: ['جدول الضرب حتى 10 × 10', 'أنصاف الشكل وأرباعه'],
    v1Title: 'شرح يبدأ بالقاعدة',
    v1Content:
      'الكسور المتكافئة كسور تبدو مختلفة لكنها متساوية. لإيجاد كسر مكافئ، اضرب الأعداد في القيمة نفسها. مثلًا، يصبح 1/2 هو 2/4. المقام الأكبر يعني قطعًا أكثر، لذلك يكون الكسر أكبر. تدرّب على بعض الأمثلة حتى تألف القاعدة.',
    v1Method: 'تدريس مباشر',
    v2Title: 'شرح يبدأ بالقاعدة — الإصدار 2',
    v2Content:
      'الكسور المتكافئة تمثل الكمية نفسها من الكل، وإن استخدمت أعدادًا مختلفة. لإيجاد كسر مكافئ، اضرب البسط والمقام معًا (أو اقسمهما) في العدد نفسه غير الصفري — فهذا يقسم الكل نفسه إلى قطع متساوية أكثر (أو أقل) دون أن تتغير الكمية المظللة. مثلًا، 1/2 = 2/4 لأن كل نصف يُقسم إلى ربعين. المقام الأكبر يعني أن الكل مقسوم إلى قطع أكثر وأصغر، فتكون كل قطعة أصغر: 1/5 أصغر من 1/3. تحقّق من كل إجابة برسم الكسرين على شريطين متساويين في الطول.',
    v2Method: 'قاعدة + نموذج بصري',
    triggers: {
      scaleRule: 'اضرب الأعداد في القيمة نفسها',
      denominator: 'المقام الأكبر يعني قطعًا أكثر، لذلك يكون الكسر أكبر',
      notVerbatim: 'الكسور ذات الأعداد الكبيرة أكبر',
      v2Divide: 'اضرب البسط والمقام معًا (أو اقسمهما) في العدد نفسه غير الصفري',
    },
    questions: [
      'لماذا يصف الكسران 1/2 و2/4 الكمية نفسها من البيتزا؟',
      'اكتب كسرين مكافئين للكسر 3/5 ووضّح خطواتك.',
      'أيهما أكبر: 1/3 أم 1/5؟ فسّر إجابتك.',
      'يقول سامي إن 2/3 = 4/3 لأنه ضاعف العدد العلوي. ما الخطأ؟',
      'تستخدم وصفة 2/6 كوب من السكر. هل هذا يساوي 1/3 كوب؟ علّل.',
    ],
    focus: [
      'الكمية نفسها بتقسيم مختلف',
      'ضرب البسط والمقام معًا',
      'حجم المقام مقابل قيمة الكسر',
      'اكتشاف خطأ ضرب البسط وحده',
      'ربط التبسيط بالتكافؤ',
    ],
    learners: {
      maya: { description: 'تتعلم من خلال التشبيهات', profile: 'تربط الأفكار الجديدة بتجارب واقعية مألوفة.' },
      omar: { description: 'يحتاج إلى توجيه خطوة بخطوة', profile: 'يبني فهمه عبر مراحل مرتبة بوضوح.' },
      lian: { description: 'تذكّر قوي ونقل أضعف', profile: 'تستحضر التعريفات والإجراءات المتدرَّب عليها أسهل من تطبيقها في سياقات جديدة.' },
    },
    ideas: [
      'الكسور المتكافئة تمثل الكمية نفسها',
      'ضرب البسط والمقام معًا',
      'المقام الأكبر يعني قطعًا أصغر',
    ],
    misconceptions: {
      denominatorBigger: 'تعتقد أن المقام الأكبر يجعل الكسر أكبر.',
      numeratorOnly: 'يضرب البسط وحده عند إيجاد كسر مكافئ.',
      fiveBigger: 'تعدّ 1/5 أكبر من 1/3 لأن 5 أكبر من 3.',
      skipsModel: 'يطبّق القاعدة دون التحقق منها بنموذج.',
      bigNumbers: 'تفترض أن الكسور المكتوبة بأعداد أكبر تكون أكبر.',
      notCommonFactor: 'تقسم البسط والمقام على عدد ليس عاملًا مشتركًا.',
      conceptCompare: 'مقارنة الكسور',
      conceptGenerate: 'توليد الكسور المتكافئة',
    },
    rationale: {
      correct: 'إجابة دقيقة ومعلَّلة بفكرة الأجزاء المتساوية من الكل نفسه.',
      partial: 'الاتجاه صحيح لكن التعليل غير مكتمل.',
      incorrect: 'الإجابة تعكس التصور الخاطئ المُحاكى.',
    },
    xraySuggestions: {
      scaleRule: {
        revisedPassage: 'اضرب البسط والمقام معًا في العدد نفسه غير الصفري',
        rationale: 'ضرب عمر العدد العلوي وحده في إجاباته. تسمية الجزأين معًا تزيل غموض عبارة «الأعداد».',
      },
      denominator: {
        revisedPassage: 'المقام الأكبر يعني أن الكل مقسوم إلى قطع أكثر وأصغر، فتكون كل قطعة أصغر: 1/5 أصغر من 1/3',
        rationale: 'قارنت مايا وليان الكسور بحجم المقام. تصرّح إعادة الصياغة بالعلاقة العكسية وتقدّم مثالًا ملموسًا للتحقق.',
      },
    },
    changeSummary: 'توضيح قاعدة الضرب وعلاقة المقام بالحجم كما أشارت الأشعة السينية، مع إضافة تحقق بنموذج الشريط.',
  },
};

const QUESTION_SPECS = [
  { type: 'concept_understanding', difficulty: 'foundational', objective: 0 },
  { type: 'application_new_context', difficulty: 'transfer', objective: 1 },
  { type: 'concept_distinction', difficulty: 'intermediate', objective: 2 },
  { type: 'error_detection_correction', difficulty: 'intermediate', objective: 1 },
  { type: 'reasoning_connection', difficulty: 'transfer', objective: 0 },
];

// Authored per-question grades (0–100) for [q1..q5]. Rubric aggregates are DERIVED from these.
const GRADES = {
  [V1]: {
    maya: [80, 70, 35, 72, 65],
    omar: [68, 40, 60, 45, 58],
    lian: [85, 82, 42, 80, 76],
  },
  [V2]: {
    maya: [88, 80, 82, 84, 78],
    omar: [78, 86, 74, 82, 70],
    lian: [86, 62, 84, 80, 80],
  },
};

const ANSWERS = {
  en: {
    [V1]: {
      maya: [
        'Both cover half of the pizza — 2/4 is just the half cut again.',
        '3/5 = 6/10 and 9/15, because I multiplied top and bottom by 2 and 3.',
        '1/5 is larger, because 5 pieces is more than 3 pieces.',
        'He should double the bottom too, so 2/3 = 4/6.',
        'Yes, 2/6 is the same, it is like sharing in smaller slices.',
      ],
      omar: [
        'They are the same because the rule says multiply by the same value.',
        '3/5 = 6/5 and 9/5 — I multiplied the numbers by 2 and by 3.',
        '1/3 is larger, I think, because there are fewer pieces.',
        'Nothing is wrong, he multiplied by the same value: 2.',
        'Maybe — 2 and 6 both divide by 2 so it could be 1/3.',
      ],
      lian: [
        'They are equivalent fractions: multiplying 1/2 by 2/2 gives 2/4.',
        '3/5 = 6/10 = 12/20 by multiplying top and bottom by the same number.',
        '1/5, because the denominator is bigger.',
        'The denominator must be multiplied too: 2/3 = 4/6.',
        'Yes: dividing 2/6 by 2/2 gives 1/3, so they are equivalent.',
      ],
    },
    [V2]: {
      maya: [
        'Each half is split into two quarters, so the shaded amount stays the same.',
        '3/5 = 6/10 = 9/15 — same whole, cut into more equal pieces.',
        '1/3 is larger: thirds are bigger pieces than fifths of the same bar.',
        'He changed the amount; doubling both gives 4/6, the same amount.',
        'Yes, on the same bar 2/6 covers exactly one third.',
      ],
      omar: [
        'Same whole, same shaded part — only the number of pieces changed.',
        'Step 1: multiply 3 and 5 by 2 → 6/10. Step 2: by 3 → 9/15.',
        '1/3, because cutting into 5 makes each piece smaller.',
        'He only scaled the numerator; both parts must be scaled: 4/6.',
        'Yes — divide 2 and 6 by 2 to get 1/3, the same amount.',
      ],
      lian: [
        'They name the same amount; 2/4 cuts each half into two.',
        '3/5 = 6/10, and dividing 6/10 by 4 gives 1.5/2.5 — also equivalent.',
        '1/3, since more pieces in the same whole means smaller pieces.',
        'Both numbers must be doubled: 4/6.',
        'Yes — 2/6 and 1/3 cover the same part of equal bars.',
      ],
    },
  },
  ar: {
    [V1]: {
      maya: [
        'كلاهما يغطي نصف البيتزا — 2/4 هو النصف نفسه مقسومًا مرة أخرى.',
        '3/5 = 6/10 و9/15، لأنني ضربت البسط والمقام في 2 ثم في 3.',
        '1/5 أكبر، لأن 5 قطع أكثر من 3 قطع.',
        'كان عليه أن يضاعف المقام أيضًا، فيصبح 2/3 = 4/6.',
        'نعم، 2/6 يساويه، كأننا نتقاسم بشرائح أصغر.',
      ],
      omar: [
        'هما متساويان لأن القاعدة تقول اضرب في القيمة نفسها.',
        '3/5 = 6/5 و9/5 — ضربت الأعداد في 2 وفي 3.',
        'أظن أن 1/3 أكبر لأن القطع أقل.',
        'لا خطأ، فقد ضرب في القيمة نفسها: 2.',
        'ربما — 2 و6 يقبلان القسمة على 2 فقد يكون 1/3.',
      ],
      lian: [
        'هما كسران متكافئان: ضرب 1/2 في 2/2 يعطي 2/4.',
        '3/5 = 6/10 = 12/20 بضرب البسط والمقام في العدد نفسه.',
        '1/5، لأن المقام أكبر.',
        'يجب ضرب المقام أيضًا: 2/3 = 4/6.',
        'نعم: قسمة 2/6 على 2/2 تعطي 1/3، فهما متكافئان.',
      ],
    },
    [V2]: {
      maya: [
        'كل نصف يُقسم إلى ربعين، فتبقى الكمية المظللة نفسها.',
        '3/5 = 6/10 = 9/15 — الكل نفسه مقسوم إلى قطع متساوية أكثر.',
        '1/3 أكبر: الأثلاث قطع أكبر من الأخماس في الشريط نفسه.',
        'لقد غيّر الكمية؛ مضاعفة الجزأين تعطي 4/6، وهي الكمية نفسها.',
        'نعم، على الشريط نفسه يغطي 2/6 ثلثًا تمامًا.',
      ],
      omar: [
        'الكل نفسه والجزء المظلل نفسه — تغيّر عدد القطع فقط.',
        'الخطوة 1: اضرب 3 و5 في 2 ← 6/10. الخطوة 2: في 3 ← 9/15.',
        '1/3، لأن التقسيم إلى 5 يجعل كل قطعة أصغر.',
        'ضاعف البسط وحده؛ يجب مضاعفة الجزأين: 4/6.',
        'نعم — اقسم 2 و6 على 2 لتحصل على 1/3، وهي الكمية نفسها.',
      ],
      lian: [
        'يمثلان الكمية نفسها؛ 2/4 يقسم كل نصف إلى جزأين.',
        '3/5 = 6/10، وقسمة 6/10 على 4 تعطي 1.5/2.5 — وهو مكافئ أيضًا.',
        '1/3، لأن قطعًا أكثر في الكل نفسه تعني قطعًا أصغر.',
        'يجب مضاعفة العددين: 4/6.',
        'نعم — 2/6 و1/3 يغطيان الجزء نفسه من شريطين متساويين.',
      ],
    },
  },
};

// Answers flagged as reflecting a misconception even though they are only partially wrong
const EXTRA_MISCONCEPTION_FLAGS = { [V2]: { lian: [1] } };

// Key-idea levels per explanation/learner, in the order of text.<locale>.ideas
const IDEA_LEVELS = {
  [V1]: { maya: ['strong', 'partial', 'weak'], omar: ['partial', 'weak', 'partial'], lian: ['strong', 'strong', 'weak'] },
  [V2]: { maya: ['strong', 'strong', 'strong'], omar: ['strong', 'strong', 'partial'], lian: ['strong', 'partial', 'strong'] },
};

function correctnessFor(score) {
  if (score >= 75) return 'correct';
  if (score >= 50) return 'partial';
  return 'incorrect';
}

function meanOf(values) {
  return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
}

/** Rubric aggregation from per-question grades, mirroring the question-type mapping of the grader. */
export function deriveRubric(grades) {
  const byType = (types) => meanOf(grades.filter((_, i) => types.includes(QUESTION_SPECS[i].type)));
  const transfer = meanOf(grades.filter((_, i) => QUESTION_SPECS[i].difficulty === 'transfer'));
  const overall = meanOf(grades);
  return {
    overall,
    answerCorrectness: overall,
    conceptualUnderstanding: byType(['concept_understanding', 'recall_comprehension']),
    applicationCorrectness: byType(['application_new_context']),
    conceptDistinction: byType(['concept_distinction', 'error_detection_correction']),
    reasoningQuality: byType(['reasoning_connection']),
    transferScore: transfer,
  };
}

function misconceptionsFor(c, explanationId, learnerKey) {
  const m = c.misconceptions;
  if (explanationId === V1) {
    if (learnerKey === 'maya') return [{ concept: m.conceptCompare, description: m.denominatorBigger, triggerInExplanation: c.triggers.denominator }];
    if (learnerKey === 'omar') {
      return [
        { concept: m.conceptGenerate, description: m.numeratorOnly, triggerInExplanation: c.triggers.scaleRule },
        { concept: m.conceptGenerate, description: m.skipsModel, triggerInExplanation: '' },
      ];
    }
    return [
      { concept: m.conceptCompare, description: m.fiveBigger, triggerInExplanation: c.triggers.denominator },
      { concept: m.conceptCompare, description: m.bigNumbers, triggerInExplanation: c.triggers.notVerbatim },
    ];
  }
  if (learnerKey === 'lian') return [{ concept: m.conceptGenerate, description: m.notCommonFactor, triggerInExplanation: c.triggers.v2Divide }];
  return [];
}

/** Example values for the experiment form (fill buttons and the guided demo). */
export function exampleExperimentValues(locale = 'en') {
  const c = text[locale] ?? text.en;
  return {
    title: c.title,
    subject: c.subject,
    educationLevel: c.level,
    concept: c.concept,
    description: c.description,
    learningObjectives: [...c.objectives],
    prerequisites: [...c.prerequisites],
  };
}

export function buildDemoDataset(locale = 'en') {
  const c = text[locale] ?? text.en;
  const answers = ANSWERS[locale] ?? ANSWERS.en;
  const learnerKeys = ['maya', 'omar', 'lian'];
  const explanationSnapshots = [
    { explanationId: V1, title: c.v1Title, content: c.v1Content, examples: ['1/2 = 2/4'], analogies: [], teachingMethod: c.v1Method, sequence: 0, version: 1 },
    { explanationId: V2, title: c.v2Title, content: c.v2Content, examples: ['1/2 = 2/4', '1/5 < 1/3'], analogies: [], teachingMethod: c.v2Method, sequence: 1, version: 1 },
  ];
  const learnerSnapshots = learnerKeys.map((key) => ({
    learnerId: L[key],
    name: key === 'maya' ? (locale === 'ar' ? 'مايا' : 'Maya') : key === 'omar' ? (locale === 'ar' ? 'عمر' : 'Omar') : (locale === 'ar' ? 'ليان' : 'Lian'),
    avatar: key === 'maya' ? 'triangle' : key === 'omar' ? 'layers' : 'sphere',
    description: c.learners[key].description,
    cognitiveProfile: c.learners[key].profile,
    initialKnowledge: '',
    strengths: [],
    weaknesses: [],
    commonMisconceptions: [],
    learningBehavior: '',
    responsePatterns: '',
  }));

  const simulations = [];
  const assessments = [];
  for (const explanation of explanationSnapshots) {
    const variant = explanation.explanationId === V1 ? 'A' : 'B';
    const questions = QUESTION_SPECS.map((spec, index) => ({
      questionId: `q${index + 1}-${variant}`,
      type: spec.type,
      objective: c.objectives[spec.objective],
      difficulty: spec.difficulty,
      prompt: c.questions[index],
      expectedFocus: c.focus[index],
    }));
    for (const key of learnerKeys) {
      const grades = GRADES[explanation.explanationId][key];
      const misconceptions = misconceptionsFor(c, explanation.explanationId, key);
      simulations.push({
        id: `demo-sim-${explanation.explanationId}-${key}`,
        explanationId: explanation.explanationId,
        learnerId: L[key],
        learningProcess: [],
        understoodConcepts: c.ideas.filter((_, i) => IDEA_LEVELS[explanation.explanationId][key][i] === 'strong'),
        misunderstoodConcepts: c.ideas.filter((_, i) => ['weak', 'none'].includes(IDEA_LEVELS[explanation.explanationId][key][i])),
        misconceptions,
        simulationOutput: {
          errorsMade: grades
            .map((g, i) => (g < 50 ? `${c.questions[i]} — ${c.rationale.incorrect}` : null))
            .filter(Boolean),
          keyIdeaUnderstanding: c.ideas.map((idea, i) => ({
            idea,
            level: IDEA_LEVELS[explanation.explanationId][key][i],
            evidence: answers[explanation.explanationId][key][Math.min(i * 2, 4)],
          })),
          ideaConnections: '',
          theoryToApplicationTransition: '',
          groundedRationale: '',
        },
      });
      assessments.push({
        id: `demo-assess-${explanation.explanationId}-${key}`,
        explanationId: explanation.explanationId,
        learnerId: L[key],
        questions,
        answers: questions.map((q, i) => ({
          questionId: q.questionId,
          responseText: answers[explanation.explanationId][key][i],
          groundedKnowledgeUsed: [],
          reflectsMisconception:
            grades[i] < 50 || (EXTRA_MISCONCEPTION_FLAGS[explanation.explanationId]?.[key] ?? []).includes(i),
          confidenceLevel: grades[i] >= 75 ? 'high' : grades[i] >= 50 ? 'medium' : 'low',
        })),
        scores: {
          ...deriveRubric(grades),
          perQuestion: questions.map((q, i) => ({
            questionId: q.questionId,
            score: grades[i],
            correctness: correctnessFor(grades[i]),
            rationale: c.rationale[correctnessFor(grades[i])],
          })),
        },
        evaluationCriteria: null,
        feedback: null,
      });
    }
  }

  const results = {
    runId: DEMO_RUN_ID,
    experimentId: 'demo-experiment',
    runNumber: 2,
    status: 'Completed',
    startedAt: '2026-12-01T09:00:00.000Z',
    completedAt: '2026-12-01T09:04:00.000Z',
    experimentSnapshot: {
      title: c.title,
      subject: c.subject,
      educationLevel: c.level,
      concept: c.concept,
      description: c.description,
      learningObjectives: c.objectives,
      prerequisites: c.prerequisites,
    },
    explanationSnapshots,
    learnerSnapshots,
    simulations,
    assessments,
    scientificCaveat: '',
    isDemo: true,
  };

  const explanations = [
    { id: V1, title: c.v1Title, revision: 1, derivedFrom: null, changeSummary: '' },
    { id: V2, title: c.v2Title, revision: 2, derivedFrom: { explanationId: V1, version: 1, runId: 'demo-run-1' }, changeSummary: c.changeSummary },
  ];

  const history = {
    lineage: explanations,
    testedVersions: [
      { runId: 'demo-run-1', runNumber: 1, explanationId: V1, title: c.v1Title, version: 1 },
      { runId: DEMO_RUN_ID, runNumber: 2, explanationId: V1, title: c.v1Title, version: 1 },
      { runId: DEMO_RUN_ID, runNumber: 2, explanationId: V2, title: c.v2Title, version: 1 },
    ],
  };

  const xraySuggestions = [
    { passage: c.triggers.scaleRule, ...c.xraySuggestions.scaleRule },
    { passage: c.triggers.denominator, ...c.xraySuggestions.denominator },
  ];

  return { results, explanations, history, xraySuggestions, ids: { V1, V2, runId: DEMO_RUN_ID } };
}
