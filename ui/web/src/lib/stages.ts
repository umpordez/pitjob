import {
    Archive, CircleX, MessagesSquare, Send, Trophy, type LucideIcon
} from 'lucide-react';
import type { Status } from '@shared/jobs';

export interface Stage {
    status: Status;
    icon: LucideIcon;
    tone: 'quiet' | 'action' | 'maybe' | 'go' | 'blocker';
}

export const STEPS: Stage[] = [
    { status: 'applied', icon: Send, tone: 'action' },
    { status: 'interview', icon: MessagesSquare, tone: 'maybe' },
    { status: 'offer', icon: Trophy, tone: 'go' }
];

export const REJECTED: Stage = { status: 'rejected', icon: CircleX, tone: 'blocker' };

export const ARCHIVED: Stage = { status: 'archived', icon: Archive, tone: 'quiet' };

export const STAGES: Stage[] = [...STEPS, REJECTED];

export function likelyNext(status: Status): Stage[] {
    const index = STEPS.findIndex(step => step.status === status);
    const next = STEPS[index + 1];
    return index >= 0 && next ? [next, REJECTED] : [];
}
