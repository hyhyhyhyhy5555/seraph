insert into categories (parent_id, slug, slug_path, name, depth, sort_order)
values (
  (select id from categories where slug_path = 'digital-mobile'),
  'camera', 'digital-mobile/camera', '카메라', 2, 30
)
on conflict (slug_path) do nothing;
