insert into categories (parent_id, slug, slug_path, name, depth, sort_order)
select parent.id, child.slug, parent.slug_path || '/' || child.slug, child.name, parent.depth + 1, child.sort_order
from (values
  ('computer', 'display', '디스플레이', 40),
  ('computer', 'expansion-board', '확장 보드', 50),
  ('appliances', 'air-quality-monitor', '공기질 측정기', 430)
) as child(parent_path, slug, name, sort_order)
join categories parent on parent.slug_path = child.parent_path
on conflict (slug_path) do nothing;
