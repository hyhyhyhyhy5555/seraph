insert into categories (parent_id, slug, slug_path, name, depth, sort_order)
values (
  (select id from categories where slug_path = 'computer'),
  'input-device', 'computer/input-device', '입력 장치', 2, 30
)
on conflict (slug_path) do nothing;
