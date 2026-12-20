insert into categories (parent_id, slug, slug_path, name, depth, sort_order)
select id, 'microscope', slug_path || '/microscope', '현미경', depth + 1, 40
from categories
where slug_path = 'digital-mobile'
on conflict (slug_path) do nothing;
