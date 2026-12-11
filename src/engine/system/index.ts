// 「系统」智能修仙助手：对外入口。
// AdvisorEngine/ActionScorer → rank.ts；PlayerAnalyzer/WorldAnalyzer → analyze.ts；KnowledgeBase → kb.ts；
// IntentParser/ChatEngine → chat.ts；GoalPlanner → plan.ts；NotificationManager → notify.ts。
import { afterAdvance } from '../time';
import { checkSystem } from './notify';
export * from './state';
export { recommend, CAT_NAMES, type SysAction } from './rank';
export { analyzePlayer, analyzeWorld } from './analyze';
export { makePlan, routeTo, type Plan } from './plan';
export { ask, answer, QUICK_QUESTIONS, type Answer } from './chat';
export { checkSystem, unread } from './notify';
// 时间推进后做一次每日检查（内部有节流）
const hook = (g: Parameters<typeof checkSystem>[0]) => void checkSystem(g);
if (!afterAdvance.some(h => (h as { sys?: boolean }).sys)) afterAdvance.push(Object.assign(hook, { sys: true }));
export { setLLMProvider, llmProvider, type LLMProvider, type LLMRequest } from './llm';
