create table chat_answer_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references chat_messages(id) on delete cascade,
  reason text not null check (reason in ('incorrect', 'unsafe', 'offensive', 'other')),
  detail text check (char_length(detail) between 1 and 500),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index chat_answer_reports_pending_idx
  on chat_answer_reports(created_at, id) where reviewed_at is null;
