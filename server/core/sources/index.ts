import { braintrust } from './braintrust.js';
import { fourdayweek } from './fourdayweek.js';
import { freehire } from './freehire.js';
import { getonbrd } from './getonbrd.js';
import { github } from './github.js';
import { hackernews, ycombinator } from './hackernews.js';
import { himalayas } from './himalayas.js';
import { jobicy } from './jobicy.js';
import { programathor } from './programathor.js';
import { remotar } from './remotar.js';
import { remotefirstjobs } from './remotefirstjobs.js';
import { remotejobs } from './remotejobs.js';
import { remoteok } from './remoteok.js';
import { remotive } from './remotive.js';
import {
    FEEDS, norteremoto, realworkfromanywhere, weworkremotely
} from './rss.js';
import type { Source } from './types.js';
import { workable } from './workable.js';
import { workingnomads } from './workingnomads.js';

export { boardSources, findBoards, ownBoard, postingOf } from './boards.js';
export {
    employerIn, readCompany, siteIn, type Company
} from './company.js';
export { fits, relevance } from './fits.js';
export { toText } from './text.js';
export type { FoundJob, Source } from './types.js';

export const SOURCES: Source[] = [
    himalayas,
    getonbrd,
    freehire,
    workable,
    norteremoto,
    fourdayweek,
    remotejobs,
    remotefirstjobs,
    braintrust,
    ycombinator,
    remotar,
    programathor,
    jobicy,
    weworkremotely,
    remoteok,
    hackernews,
    realworkfromanywhere,
    workingnomads,
    remotive,
    github,
    ...FEEDS
];
