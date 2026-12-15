/* eslint-disable @stylistic/max-len -- one wording per line, as tried in
   doc/research/hot-and-cold-jobs.md: split, they cannot be compared. */

// What postings say, in English and Portuguese, that tells if there is
// a seat to fill. Run them on text with its spaces collapsed.

export const POOL_TITLE = /\b(?:talent (?:pool|community|pipeline|bank|network)|general (?:application|interest)|open application|future (?:opportunit(?:y|ies)|openings?|roles?)|expressions? of interest|speculative application|evergreen|always hiring)\b|banco de (?:talentos|curr[íi]culos)|candidatura espont[âa]nea|cadastro (?:de )?reserva|vagas? futuras?/i;
export const NOT_OPEN = /\b(?:not (?:for |tied to )?(?:an? )?(?:current|existing|active) (?:vacancy|opening)|future opportunity that may not|proactively building (?:our|a) pipeline|building (?:our|a) talent (?:pool|pipeline)|join(?:ing)? our talent (?:pool|community)|this is an evergreen|anticipate (?:beginning )?(?:formal )?hiring (?:next|later|in))\b|n[ãa]o (?:se trata de|[ée]) uma vaga (?:aberta|imediata)|para (?:futuras (?:vagas|oportunidades)|oportunidades futuras)|forma[çc][ãa]o de banco/i;
export const ALWAYS = /\b(?:we(?:'re|’re| are) always (?:hiring|recruiting|on the lookout)|always hiring|(?:ongoing|rolling|continuous) recruitment)\b|estamos sempre (?:em busca|contratando|procurando)/i;
export const EXISTING = /\b(?:for|fill) an? (?:(?:active|current|open), )?(?:existing|current|active) (?:vacancy|opening|position)\b/i;
export const URGENT = /\b(?:start(?:ing)? (?:immediately|asap|as soon as possible|right away)|immediate (?:start|hire|joiners?|availability)|available (?:to start )?immediately|urgently hiring|urgent (?:hire|hiring need|role)|hiring (?:urgently|immediately|asap))\b|(?:in[íi]cio|come[çc]o|contrata[çc][ãa]o) imediat[oa]|vaga urgente|contrata-se com urg[êe]ncia|disponibilidade (?:para in[íi]cio )?imediata/i;
export const BACKFILL = /\b(?:this (?:role |position )?is a (?:backfill|replacement)|backfill (?:role|position|hire|for a)|replacement (?:hire|role|position)|(?:maternity|paternity|parental)(?: leave)? cover)\b|(?:vaga|posi[çc][ãa]o) de substitui[çc][ãa]o|em substitui[çc][ãa]o a/i;
export const FIRST_TITLE = /\b(?:founding|first|1st)\b.*\b(?:engineer|developer|hire)\b|primeir[oa] (?:engenheir|desenvolvedor|dev\b)/i;
export const FIRST = /\b(?:(?:as|be|become|hiring|for) (?:our|the|a) (?:founding|first|second|1st|2nd) (?:[\w-]+ ){0,2}(?:engineer|developer|technical hire|engineering hire)|(?:report(?:ing|s)?|work(?:ing)?) directly (?:to|with) (?:the |our )?(?:co-?founders?|founders?|ceo|cto))\b|(?:direto|diretamente) (?:com|ao|aos) (?:o |os )?(?:fundador(?:es)?|s[óo]cios?|cto|ceo)/i;
export const SEVERAL = /\b(?:multiple|several|two|three|four|[2-9]) (?:open )?(?:openings|vacancies|seats)\b|hiring for (?:multiple|several|two|three) (?:positions|roles)|\(x[2-9]\)|\b(?:v[áa]rias|duas|tr[êe]s|[2-9]) vagas\b/i;
export const PAY_TO_WORK = /\b(?:pay (?:an?|the) (?:\w+ ){0,2}(?:registration|application|training|onboarding|processing) fee|refundable (?:deposit|fee)|deposit (?:the|a|this) che(?:ck|que)|(?:buy|purchase) (?:your |the )?(?:own )?equipment.{0,60}reimburs)|(?:pagar|pagamento d[ea]|cobramos).{0,20}taxa|taxa de (?:inscri[çc][ãa]o|libera[çc][ãa]o|cadastro)/i;
export const CHAT_ONLY = /\b(?:t\.me|wa\.me|chat\.whatsapp\.com)\/|\b(?:contact|message|reach|text|dm|apply|interview)\b.{0,30}\b(?:telegram|whatsapp)\b|(?:chame|envie|mande|contato|candidat).{0,30}\b(?:whats ?app|zap|telegram)\b/i;
export const FREE_MAIL = /[\w.+-]+@(?:gmail|googlemail|outlook|hotmail|yahoo|proton(?:mail)?|icloud|bol|uol)\.(?:com(?:\.br)?|me)\b/i;
export const SHORT_LINK = /\b(?:bit\.ly|tinyurl\.com|t\.ly|cutt\.ly|rb\.gy|is\.gd|shorturl\.at)\//i;
export const ID_FIRST = /\b(?:send|provide|submit|upload)\b.{0,40}\b(?:passport|bank (?:account|details)|social security|id card|driver'?s licen[cs]e)\b|(?:envi(?:e|ar)|mand(?:e|ar)).{0,40}(?:foto d[eo] (?:documento|rg|cnh)|dados banc[áa]rios)/i;
export const RUN_REPO = /\b(?:clone|download|install|run) (?:the|this|our) (?:repo(?:sitory)?|project|app|package)\b.{0,60}\b(?:before|prior to|test|assessment|interview|apply)\b/i;
export const EASY_MONEY = /\b(?:no experience (?:needed|required|necessary)|earn (?:up to )?\$\s?\d[\d,]* (?:per|a) (?:day|week))\b|renda extra|ganhe at[ée]/i;
