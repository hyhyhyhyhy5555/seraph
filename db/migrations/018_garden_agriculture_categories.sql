insert into categories (slug, slug_path, name, depth, sort_order)
values ('garden-agriculture', 'garden-agriculture', '정원/농업 장비', 1, 50)
on conflict (slug_path) do nothing;

insert into categories (parent_id, slug, slug_path, name, depth, sort_order)
select id, 'automated-garden', slug_path || '/automated-garden', '정원 자동화 장비', depth + 1, 10
from categories
where slug_path = 'garden-agriculture'
on conflict (slug_path) do nothing;
