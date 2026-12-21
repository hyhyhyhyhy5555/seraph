insert into categories (parent_id, slug, slug_path, name, depth, sort_order)
select id, 'synthesizer', slug_path || '/synthesizer', '신시사이저', depth + 1, 30
from categories
where slug_path = 'tv-audio'
on conflict (slug_path) do nothing;
