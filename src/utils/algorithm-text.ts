/**
 * What the platform says about an algorithm, in the language of the page. A built-in algorithm carries its words in both languages; a text
 * somebody wrote on a page has one and is shown as it is.
 */
import { getLocale } from '@/locales';

const chinese = () => getLocale() === 'zh-CN';
const pick = (zh: string | undefined, en: string | undefined) => (chinese() ? zh || en : en || zh) || '';

type Definition = Api.Forecast.AlgorithmDefinition;

export const algorithmDescription = (a: Definition) => pick(a.description, a.description_en);
export const algorithmMethod = (a: Definition) => pick(a.method, a.method_en);
export const algorithmComplexity = (a: Definition) => pick(a.complexity_zh, a.complexity);
export const algorithmMinHistory = (a: Definition) => pick(a.min_history_zh, a.min_history);
export const paramDescription = (p: Api.Forecast.ParamSpec) => pick(p.description, p.description_en);

const UNITS: Record<string, string> = {
  steps: '步',
  points: '点',
  s: '秒',
  seconds: '秒',
  minutes: '分钟',
  h: '小时',
  hours: '小时',
  days: '天',
  cores: '核',
  bytes: '字节',
  count: '个',
  gpus: '卡'
};
/** the unit of a parameter or a metric in the language of the page; one with no word of its own is written as it is */
export const unitWord = (unit: string | null | undefined) => (chinese() && UNITS[unit || '']) || unit || '';
