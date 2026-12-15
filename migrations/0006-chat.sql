-- Conversations with the assistant.
CREATE TABLE chats (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL DEFAULT '',
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);

-- `steps` is what the assistant did before it answered:
-- [{ "tool": "find_jobs", "label": "...", "ok": true }]
CREATE TABLE chat_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    chat_id uuid NOT NULL REFERENCES chats ON DELETE CASCADE,
    role text NOT NULL,
    text text NOT NULL,
    steps jsonb NOT NULL DEFAULT '[]',
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_messages_chat_idx ON chat_messages (chat_id, utc_created_on);
