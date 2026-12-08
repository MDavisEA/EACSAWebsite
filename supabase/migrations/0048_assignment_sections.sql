-- Restrict an FRQ assignment to some of its course's sections (blocks), the
-- same way 0041 does for coding problems. Empty = everyone in the course, the
-- original behavior. Enforced server-side in assignments, submissions,
-- student-work and courses (see _shared/sectionAudience.ts).
alter table assignments
  add column if not exists section_ids uuid[] not null default '{}';
