insert into categories (parent_id, slug, slug_path, name, depth, sort_order)
select id, '3d-printer', slug_path || '/3d-printer', '3D 프린터', depth + 1, 60
from categories
where slug_path = 'computer'
on conflict (slug_path) do nothing;
