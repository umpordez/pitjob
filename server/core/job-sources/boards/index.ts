import type { BoardKind } from '../../../shared/boards.js';
import { ashby } from './ashby.js';
import { breezy } from './breezy.js';
import { gem } from './gem.js';
import { greenhouse } from './greenhouse.js';
import { lever } from './lever.js';
import { manatal } from './manatal.js';
import { recruitee } from './recruitee.js';
import { rippling } from './rippling.js';
import { smartrecruiters } from './smartrecruiters.js';
import { teamtailor } from './teamtailor.js';
import { workable } from './workable.js';
import type { Board } from '../types.js';

export const BOARDS: Record<BoardKind, Board> = {
    teamtailor,
    manatal,
    breezy,
    gem,
    workable,
    recruitee,
    rippling,
    smartrecruiters,
    greenhouse,
    lever,
    ashby
};
