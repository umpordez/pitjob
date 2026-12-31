import type { BoardKind } from '#shared/boards.js';
import { AshbyBoard } from './ashby.js';
import type { CompanyBoard } from './base-board.js';
import { BreezyBoard } from './breezy.js';
import { GemBoard } from './gem.js';
import { GreenhouseBoard } from './greenhouse.js';
import { LeverBoard } from './lever.js';
import { ManatalBoard } from './manatal.js';
import { RecruiteeBoard } from './recruitee.js';
import { RipplingBoard } from './rippling.js';
import { SmartRecruitersBoard } from './smartrecruiters.js';
import { TeamtailorBoard } from './teamtailor.js';
import { WorkableBoard } from './workable.js';

export const BOARDS: Record<BoardKind, CompanyBoard> = {
    teamtailor: new TeamtailorBoard(),
    manatal: new ManatalBoard(),
    breezy: new BreezyBoard(),
    gem: new GemBoard(),
    workable: new WorkableBoard(),
    recruitee: new RecruiteeBoard(),
    rippling: new RipplingBoard(),
    smartrecruiters: new SmartRecruitersBoard(),
    greenhouse: new GreenhouseBoard(),
    lever: new LeverBoard(),
    ashby: new AshbyBoard()
};
