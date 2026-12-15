export const LOCALIZED_LEARNER_FIELDS = Object.freeze([
  'name', 'description', 'cognitiveProfile', 'initialKnowledge', 'strengths', 'weaknesses',
  'commonMisconceptions', 'learningBehavior', 'responsePatterns',
]);

/** Profile text in `language` when a translation exists; base (English) text otherwise. */
export function localizeLearner(learner, language) {
  const translation = language && language !== 'en' ? learner?.translations?.[language] : null;
  if (!translation || typeof translation !== 'object') return { ...learner, language: 'en' };
  const localized = { ...learner, language };
  for (const field of LOCALIZED_LEARNER_FIELDS) {
    const value = translation[field];
    if (Array.isArray(value) ? value.length > 0 : typeof value === 'string' && value.trim()) {
      localized[field] = Array.isArray(value) ? [...value] : value;
    }
  }
  return localized;
}

export function toVirtualLearnerDto(rawLearner, language = 'en') {
  const learner = localizeLearner(rawLearner, language);
  return {
    id: String(learner._id ?? learner.id),
    name: learner.name,
    avatar: learner.avatar ?? '',
    description: learner.description ?? '',
    cognitiveProfile: learner.cognitiveProfile ?? '',
    initialKnowledge: learner.initialKnowledge ?? '',
    strengths: Array.isArray(learner.strengths) ? [...learner.strengths] : [],
    weaknesses: Array.isArray(learner.weaknesses) ? [...learner.weaknesses] : [],
    commonMisconceptions: Array.isArray(learner.commonMisconceptions)
      ? [...learner.commonMisconceptions]
      : [],
    learningBehavior: learner.learningBehavior ?? '',
    responsePatterns: learner.responsePatterns ?? '',
    language: learner.language,
  };
}
