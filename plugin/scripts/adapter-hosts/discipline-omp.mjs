const __discCore = createDisciplineCore(__E, __node, {
  harness: 'omp',
  traceBeforeParts: false,
  settle: false,
  arming: true,
  armMarker: 'Trust Layer — delegated-execution contract',
  noticeIntro: 'trust-layer mandatory-gate flagged this request against the MANDATORY domains (keyword signal — verify, it is not proof of a violation):',
  settlementMode: 'block',
});

export const stripHostInstructions = __discCore.stripHostInstructions;
export const classifyPrompt = __discCore.classifyPrompt;
export const buildPromptNotice = __discCore.buildPromptNotice;
export const settlementMessages = __discCore.settlementMessages;
export const extractFloor = __discCore.extractFloor;
export const resolveFloor = __discCore.resolveFloor;
export const routeMandatorySkills = __discCore.routeMandatorySkills;

export default function factory(pi) {
  __discCore.installPi(pi);
}
