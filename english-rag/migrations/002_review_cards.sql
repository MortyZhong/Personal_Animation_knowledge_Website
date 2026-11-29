-- Run once on an existing database before seeding review expressions.
-- New review cards are derived from messages already stored in PostgreSQL.
CREATE TABLE IF NOT EXISTS review_cards (
    source_conversation_id uuid NOT NULL,
    source_user_message_id uuid NOT NULL,
    chinese text NOT NULL CHECK (btrim(chinese) <> ''),
    english text NOT NULL CHECK (btrim(english) <> ''),
    PRIMARY KEY (source_conversation_id, source_user_message_id),
    FOREIGN KEY (source_conversation_id, source_user_message_id)
        REFERENCES messages(conversation_id, message_id) ON DELETE CASCADE
);
