-- Backfill only the known revisions whose manifests define distinct model choices.
with choices(revision_key, source_url, model_names) as (
  values
    ('raspberry-pi-touch-display-2-743d086', 'https://www.raspberrypi.com/documentation/accessories/touch-display-2.html',
      array['Touch Display 2 5인치', 'Touch Display 2 7인치', 'Touch Display 2 10인치']),
    ('raspberry-pi-m2-hat-plus-743d086', 'https://www.raspberrypi.com/documentation/accessories/m2-hat-plus.html',
      array['Raspberry Pi M.2 HAT+', 'Raspberry Pi M.2 HAT+ Compact']),
    ('system76-darter-pro-darp10-5384f29', 'https://system76.com/tech-docs/models/darp10/specs/',
      array['Darter Pro darp10', 'Darter Pro darp10-b']),
    ('system76-lemur-pro-lemp13-5384f29', 'https://system76.com/tech-docs/models/lemp13/external-overview/',
      array['Lemur Pro lemp13', 'Lemur Pro lemp13-b']),
    ('system76-lemur-pro-lemp14-5384f29', 'https://system76.com/tech-docs/models/lemp14/external-overview/',
      array['Lemur Pro lemp14', 'Lemur Pro lemp14-b']),
    ('raspberry-pi-camera-module-3-743d086', 'https://www.raspberrypi.com/documentation/accessories/camera-module-3.html#camera-module-3',
      array['Raspberry Pi Camera Module 3', 'Raspberry Pi Camera Module 3 Wide', 'Raspberry Pi Camera Module 3 NoIR', 'Raspberry Pi Camera Module 3 NoIR Wide']),
    ('sidekick-user-guide-v1.2-2022-02-09', 'https://lulzbot.com/legacy-printers/sidekick-289',
      array['TAZ SideKick 289', 'TAZ SideKick 747']),
    ('sensecap-t1000-getting-started-6ce30d5', 'https://wiki.seeedstudio.com/Get_Started_with_SenseCAP_T1000_tracker/',
      array['SenseCAP T1000-A', 'SenseCAP T1000-B'])
)
update manual_revisions revision
set metadata = jsonb_set(revision.metadata, '{chatModelOptions}', to_jsonb(choices.model_names))
from choices
where revision.revision_key = choices.revision_key
  and revision.source_url = choices.source_url
  and not (revision.metadata ? 'chatModelOptions')
  and not exists (
    select from unnest(choices.model_names) name(model_name)
    where not exists (
      select from manual_applicability applicable
      where applicable.revision_id = revision.id and applicable.model_name = name.model_name
    )
  );
