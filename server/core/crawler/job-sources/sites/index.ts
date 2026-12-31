import type { Source } from '../types.js';
import { Braintrust } from './braintrust.js';
import { FourDayWeek } from './fourdayweek.js';
import { Freehire } from './freehire.js';
import { GetOnBoard } from './getonbrd.js';
import { GitHub } from './github.js';
import { HackerNews } from './hackernews.js';
import { Himalayas } from './himalayas.js';
import { JobData } from './jobdata.js';
import { Jobicy } from './jobicy.js';
import { ProgramaThor } from './programathor.js';
import { Remotar } from './remotar.js';
import { RemoteFirstJobs } from './remotefirstjobs.js';
import { RemoteJobs } from './remotejobs.js';
import { RemoteOk } from './remoteok.js';
import { Remotive } from './remotive.js';
import { Feed, NorteRemoto, WeWorkRemotely } from './rss.js';
import { Workable } from './workable.js';
import { WorkingNomads } from './workingnomads.js';
import { YCombinator } from './ycombinator.js';

export const SOURCES: Source[] = [
    new Himalayas(),
    new GetOnBoard(),
    new Freehire(),
    new JobData(),
    new Workable(),
    new NorteRemoto(),
    new FourDayWeek(),
    new RemoteJobs(),
    new RemoteFirstJobs(),
    new Braintrust(),
    new YCombinator(),
    new Remotar(),
    new ProgramaThor(),
    new Jobicy(),
    new WeWorkRemotely(),
    new RemoteOk(),
    new HackerNews(),
    new Feed('realworkfromanywhere', 'Real Work From Anywhere',
        'https://www.realworkfromanywhere.com',
        'https://www.realworkfromanywhere.com/rss.xml'),
    new WorkingNomads(),
    new Remotive(),
    new GitHub(),
    new Feed('remoteyeah', 'RemoteYeah', 'https://remoteyeah.com',
        'https://remoteyeah.com/rss.xml'),
    new Feed('cryptojobslist', 'Crypto Jobs List', 'https://cryptojobslist.com',
        'https://api.cryptojobslist.com/jobs.rss'),
    new Feed('cryptocurrencyjobs', 'Cryptocurrency Jobs',
        'https://cryptocurrencyjobs.co',
        'https://cryptocurrencyjobs.co/index.xml'),
    new Feed('trulyremotework', 'TrulyRemoteWork', 'https://trulyremotework.com',
        'https://trulyremotework.com/rss.xml?category=engineering')
];
