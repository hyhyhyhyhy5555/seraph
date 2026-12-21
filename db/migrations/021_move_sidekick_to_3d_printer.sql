update manuals manual
set category_id = target.id
from categories previous, categories target
where manual.category_id = previous.id
  and previous.slug_path = 'computer/printer'
  and target.slug_path = 'computer/3d-printer'
  and manual.source_url = 'https://lulzbot.com/legacy-printers/sidekick-289'
  and exists (
    select 1 from manual_revisions revision
    where revision.manual_id = manual.id
      and revision.file_sha256 = '9ef45d18ff84f91cee609b584bac2a16299b00cb321474e771c2f520ffaf55b6'
  );
