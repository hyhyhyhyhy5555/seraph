insert into categories (parent_id, slug, slug_path, name, depth, sort_order)
select id, 'energy-monitor', slug_path || '/energy-monitor', '에너지 모니터', depth + 1, 440
from categories
where slug_path = 'appliances'
on conflict (slug_path) do nothing;
