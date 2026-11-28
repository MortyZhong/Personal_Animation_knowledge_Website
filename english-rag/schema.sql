CREATE TABLE IF NOT EXISTS conversations (
    conversation_id uuid PRIMARY KEY,
    backing_conversation_id uuid,
    share_url text NOT NULL,
    title text,
    created_at timestamptz,
    updated_at timestamptz,
    fetched_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
    conversation_id uuid NOT NULL REFERENCES conversations(conversation_id),
    message_id uuid NOT NULL,
    position integer NOT NULL CHECK (position <> 0),
    parent_id uuid,
    role text,
    author_name text,
    recipient text,
    channel text,
    created_at timestamptz,
    updated_at timestamptz,
    content_type text,
    text text,
    content jsonb NOT NULL,
    status text,
    model text,
    raw_message jsonb NOT NULL,
    PRIMARY KEY (conversation_id, message_id),
    UNIQUE (conversation_id, position)
);

CREATE INDEX IF NOT EXISTS messages_order_idx
    ON messages (conversation_id, position);

-- ingest_share.py removes legacy cross-link copies before creating the unique
-- messages_global_id_idx index on message_id.

CREATE OR REPLACE VIEW rag_messages AS
SELECT conversation_id, message_id, position, parent_id, role,
       created_at, content_type, text
FROM messages
WHERE role IN ('user', 'assistant')
  AND text IS NOT NULL
  AND btrim(text) <> '';

CREATE TABLE IF NOT EXISTS knowledge_items (
    item_id uuid PRIMARY KEY,
    question text NOT NULL,
    answer text NOT NULL,
    normalized_question text NOT NULL,
    embedding_model text NOT NULL,
    embedding real[] NOT NULL,
    source_count integer NOT NULL CHECK (source_count > 0),
    refreshed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS knowledge_sources (
    conversation_id uuid NOT NULL,
    user_message_id uuid NOT NULL,
    assistant_message_id uuid NOT NULL,
    item_id uuid NOT NULL REFERENCES knowledge_items(item_id) ON DELETE CASCADE,
    user_position integer NOT NULL,
    assistant_position integer NOT NULL,
    question text NOT NULL,
    answer text NOT NULL,
    match_kind text NOT NULL CHECK (match_kind IN ('canonical', 'exact', 'semantic')),
    similarity real NOT NULL CHECK (similarity BETWEEN 0 AND 1),
    PRIMARY KEY (conversation_id, user_message_id),
    FOREIGN KEY (conversation_id, user_message_id)
        REFERENCES messages(conversation_id, message_id) ON DELETE CASCADE,
    FOREIGN KEY (conversation_id, assistant_message_id)
        REFERENCES messages(conversation_id, message_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS knowledge_sources_item_idx ON knowledge_sources(item_id);

CREATE OR REPLACE VIEW rag_documents AS
SELECT item_id, question, answer, source_count, embedding_model, embedding
FROM knowledge_items;
