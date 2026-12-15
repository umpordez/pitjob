/** A form question and how this person answers it. */
export interface AnswerInput {
    question: string;
    answer: string;
}

export interface Answer extends AnswerInput {
    id: string;
    utc_created_on: string;
    utc_updated_on: string;
}
