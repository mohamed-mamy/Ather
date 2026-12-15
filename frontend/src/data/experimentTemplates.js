/**
 * Starter templates for the experiment wizard. They are authoring scaffolds only:
 * a concept, objectives and a first explanation the teacher reviews and edits.
 * They contain no results, scores or learner data.
 */
const TEMPLATES = {
  en: [
    {
      id: 'fractions',
      label: 'Equivalent fractions',
      summary: 'Mathematics · Grade 5 — compare a rule-first and a visual explanation.',
      values: {
        title: 'Equivalent fractions — rule vs. visual model',
        subject: 'Mathematics',
        educationLevel: 'Grade 5',
        concept: 'Equivalent fractions',
        description: 'Learners know halves and quarters but often compare fractions by the size of the denominator alone.',
        learningObjectives: [
          'Explain why two different fractions can name the same amount',
          'Generate equivalent fractions by multiplying or dividing numerator and denominator by the same number',
          'Distinguish the size of a fraction from the size of its denominator',
        ],
        prerequisites: ['Halves and quarters', 'Multiplication facts to 10 × 10'],
      },
      explanation: {
        title: 'Visual model first',
        teachingMethod: 'Bar model, then rule',
        content: 'Draw two bars of the same length. Shade half of the first bar. Split the second bar into four equal pieces and shade two of them: the shaded amount is the same, so 1/2 = 2/4. Splitting every piece into the same number of smaller pieces multiplies both the numerator and the denominator by the same number without changing the amount.',
      },
    },
    {
      id: 'photosynthesis',
      label: 'Photosynthesis',
      summary: 'Biology · Middle school — where does a plant’s mass come from?',
      values: {
        title: 'Photosynthesis — where plant mass comes from',
        subject: 'Biology',
        educationLevel: 'Grade 8',
        concept: 'Photosynthesis',
        description: 'Many learners believe plants take their food or most of their mass from the soil.',
        learningObjectives: [
          'Describe the inputs and outputs of photosynthesis',
          'Explain that most of a plant’s mass comes from carbon dioxide in the air',
          'Apply the idea to predict what happens to a plant kept in the dark',
        ],
        prerequisites: ['Plant structure: roots, stem, leaves'],
      },
      explanation: {
        title: 'Story of a carbon atom',
        teachingMethod: 'Narrative with a worked prediction',
        content: 'Follow one carbon atom. It starts in the air as part of carbon dioxide, enters a leaf through tiny pores, and, using energy from light, is joined with water to build sugar. The plant uses that sugar to grow, so most of the plant’s new mass was once in the air, not in the soil. The soil mainly supplies water and small amounts of minerals.',
      },
    },
    {
      id: 'newton',
      label: 'Newton’s first law',
      summary: 'Physics · Secondary — motion without a continuing push.',
      values: {
        title: 'Newton’s first law — does motion need a force?',
        subject: 'Physics',
        educationLevel: 'Secondary year 1',
        concept: 'Inertia and Newton’s first law',
        description: 'Learners often think a moving object needs a constant force to keep moving.',
        learningObjectives: [
          'State Newton’s first law in your own words',
          'Explain why a sliding object slows down on a real floor',
          'Predict the motion of an object when all forces are balanced',
        ],
        prerequisites: ['Speed and direction', 'Friction as a force'],
      },
      explanation: {
        title: 'Ice-rink thought experiment',
        teachingMethod: 'Thought experiment',
        content: 'Slide a puck on carpet, then on wood, then on ice. Each time it travels further, because there is less friction. Imagine a surface with no friction at all: the puck would keep moving in a straight line at the same speed. Objects keep their motion unless a net force changes it; a force is needed to change motion, not to keep it.',
      },
    },
  ],
  ar: [
    {
      id: 'fractions',
      label: 'الكسور المتكافئة',
      summary: 'الرياضيات · الصف الخامس — مقارنة شرح يبدأ بالقاعدة بشرح بصري.',
      values: {
        title: 'الكسور المتكافئة — القاعدة مقابل النموذج البصري',
        subject: 'الرياضيات',
        educationLevel: 'الصف الخامس',
        concept: 'الكسور المتكافئة',
        description: 'يعرف المتعلمون الأنصاف والأرباع، لكنهم كثيرًا ما يقارنون الكسور بحجم المقام وحده.',
        learningObjectives: [
          'تفسير لماذا يمكن لكسرين مختلفين أن يمثلا الكمية نفسها',
          'توليد كسور متكافئة بضرب البسط والمقام أو قسمتهما على العدد نفسه',
          'التمييز بين حجم الكسر وحجم مقامه',
        ],
        prerequisites: ['الأنصاف والأرباع', 'جدول الضرب حتى 10 × 10'],
      },
      explanation: {
        title: 'النموذج البصري أولًا',
        teachingMethod: 'نموذج الشريط ثم القاعدة',
        content: 'ارسم شريطين بالطول نفسه. ظلّل نصف الشريط الأول. قسّم الشريط الثاني إلى أربعة أجزاء متساوية وظلّل جزأين منها: الكمية المظللة واحدة، إذن 1/2 = 2/4. تقسيم كل جزء إلى العدد نفسه من الأجزاء الأصغر يضرب البسط والمقام في العدد نفسه دون أن تتغير الكمية.',
      },
    },
    {
      id: 'photosynthesis',
      label: 'البناء الضوئي',
      summary: 'الأحياء · المرحلة المتوسطة — من أين تأتي كتلة النبات؟',
      values: {
        title: 'البناء الضوئي — من أين تأتي كتلة النبات',
        subject: 'الأحياء',
        educationLevel: 'الصف الثامن',
        concept: 'البناء الضوئي',
        description: 'يعتقد كثير من المتعلمين أن النبات يأخذ غذاءه أو معظم كتلته من التربة.',
        learningObjectives: [
          'وصف مدخلات البناء الضوئي ونواتجه',
          'تفسير أن معظم كتلة النبات تأتي من ثاني أكسيد الكربون في الهواء',
          'تطبيق الفكرة للتنبؤ بما يحدث لنبات يُحفظ في الظلام',
        ],
        prerequisites: ['تركيب النبات: الجذر والساق والأوراق'],
      },
      explanation: {
        title: 'قصة ذرة كربون',
        teachingMethod: 'سرد مع تنبؤ محلول',
        content: 'تتبّع ذرة كربون واحدة. تبدأ في الهواء جزءًا من ثاني أكسيد الكربون، وتدخل الورقة عبر ثغور صغيرة، ثم تتحد مع الماء بطاقة الضوء لتكوين السكر. يستخدم النبات هذا السكر للنمو، لذلك فإن معظم كتلته الجديدة كانت في الهواء لا في التربة. أما التربة فتوفر الماء وكميات قليلة من الأملاح المعدنية.',
      },
    },
    {
      id: 'newton',
      label: 'قانون نيوتن الأول',
      summary: 'الفيزياء · الثانوي — الحركة دون دفع مستمر.',
      values: {
        title: 'قانون نيوتن الأول — هل تحتاج الحركة إلى قوة؟',
        subject: 'الفيزياء',
        educationLevel: 'السنة الأولى ثانوي',
        concept: 'القصور الذاتي وقانون نيوتن الأول',
        description: 'كثيرًا ما يظن المتعلمون أن الجسم المتحرك يحتاج إلى قوة ثابتة ليستمر في الحركة.',
        learningObjectives: [
          'صياغة قانون نيوتن الأول بكلماتك',
          'تفسير تباطؤ جسم منزلق على أرضية حقيقية',
          'التنبؤ بحركة جسم عندما تكون القوى المؤثرة متزنة',
        ],
        prerequisites: ['السرعة والاتجاه', 'الاحتكاك بوصفه قوة'],
      },
      explanation: {
        title: 'تجربة ذهنية على حلبة جليد',
        teachingMethod: 'تجربة ذهنية',
        content: 'حرّك قرصًا على سجادة، ثم على خشب، ثم على جليد. في كل مرة يقطع مسافة أطول لأن الاحتكاك أقل. تخيّل سطحًا بلا احتكاك إطلاقًا: سيستمر القرص في الحركة في خط مستقيم بالسرعة نفسها. تحافظ الأجسام على حركتها ما لم تغيّرها قوة محصلة؛ فالقوة لازمة لتغيير الحركة لا لاستمرارها.',
      },
    },
  ],
};

export function getExperimentTemplates(locale) {
  const language = TEMPLATES[locale] ? locale : 'en';
  // Each template is written in one language, so the experiment it seeds generates in that language.
  return TEMPLATES[language].map((template) => ({ ...template, values: { ...template.values, language } }));
}
