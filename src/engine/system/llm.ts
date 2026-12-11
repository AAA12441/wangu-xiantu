// 大语言模型扩展接口（预留，当前未启用）。
// 默认的「系统」完全在本地用规则引擎 + 知识库 + 游戏状态分析作答，不下载任何模型、不连任何服务器。
// 将来若要接入浏览器端模型（如 WebLLM、Transformers.js），实现 LLMProvider 并调用 setLLMProvider 即可：
//   · 只把 facts（系统已整理好的、宿主已知的事实）交给模型润色或补充，模型不能读取存档中未公开的信息；
//   · 模型返回 null 或超时，系统回落到本地回答；
//   · 应由玩家在设置中主动开启，并提示下载体积，避免影响手机端。
export interface LLMRequest { question: string; /** 本地引擎生成的回答（已按信息权限过滤） */ draft: string; /** 可供参考的已知事实 */ facts: string[] }
export interface LLMProvider { name: string; answer(req: LLMRequest, signal?: AbortSignal): Promise<string | null> }
let provider: LLMProvider | null = null;
export const setLLMProvider = (p: LLMProvider | null) => { provider = p; };
export const llmProvider = () => provider;
